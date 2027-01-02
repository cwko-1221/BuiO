import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import express from 'express';
import { Server } from 'socket.io';
import { chromium, webkit } from 'playwright';
import { requestJson, startQuestionSession } from '../tower-defense-app/public/js/session-start.js';

const root = resolve(import.meta.dirname, '..');
const output = resolve(process.env.TOWER_START_QA_OUT || 'tmp/tower-defense-ipad-audit-20261113');
mkdirSync(output, { recursive: true });
const baseline = process.argv.includes('--baseline');
const require = createRequire(import.meta.url);
const clientRequire = createRequire(resolve(root, 'whiteboard-app/client/package.json'));
const { io: connect } = clientRequire('socket.io-client');
// Import the real router/socket code behind strict local stubs. No .env, school
// database, credentials or existing JSON data are loaded by this fixture.
for (const [file, exports] of [['../config', { isProd: false }],
  ['../game-app/repositories/questionSets.repo', { pgAvailable: () => false,
    getSetWithQuestions: () => { throw new Error('Fixture must never access a school question bank'); } }]]) {
  const filename = require.resolve(file);
  require.cache[filename] = { id: filename, filename, loaded: true, exports };
}
const questions = require('../tower-defense-app/routes/questions');
const register = require('../tower-defense-app/server/socket');
const { rooms } = require('../tower-defense-app/lib/classrooms');
const app = express();
const policies = new Map(), responses = new Map(), attempts = new Map();
app.use(express.json());
app.use((req, _res, next) => {
  const cookie = req.headers.cookie?.split(';').map(value => value.trim()).find(value => value.startsWith('qa-student='));
  req.session = { studentId: req.get('x-qa-student') || cookie?.slice('qa-student='.length) || 'qa-default', role: 'student' };
  next();
});
app.get('/api/auth/me', (req, res) => res.json({ student: { id: req.session.studentId, name: 'Startup QA' } }));
app.post('/api/tower-defense/session', (req, res, next) => {
  const owner = req.session.studentId, policy = policies.get(owner) || {};
  const count = (attempts.get(owner) || 0) + 1;
  attempts.set(owner, count);
  if (policy.hang) return;
  if (count <= (policy.fail || 0)) return res.status(503).json({ success: false, message: 'Temporarily unavailable' });
  const json = res.json.bind(res);
  res.json = data => {
    const saved = responses.get(owner) || []; saved.push(data); responses.set(owner, saved);
    if (policy.drop && count === 1) { res.socket.destroy(); return res; }
    if (policy.delay) { setTimeout(() => json(data), policy.delay); return res; }
    return json(data);
  };
  next();
});
app.use('/api/tower-defense', questions);
// Managed worktrees live under .codex; sendFile otherwise ignores that ancestor.
app.get(['/tower-defense', '/tower-defense/preview'], (_req, res) => res.sendFile(resolve(root, 'tower-defense-app/public/index.html'), { dotfiles: 'allow' }));
app.get('/tower-defense/teacher/preview', (_req, res) => res.sendFile(resolve(root, 'tower-defense-app/public/teacher.html'), { dotfiles: 'allow' }));
if (baseline) {
  app.get('/tower-defense/js/main.js', (_req, res) => res.type('js').send(execFileSync('git',
    ['show', 'f6d569ec:tower-defense-app/public/js/main.js'], { encoding: 'utf8' })));
}
app.use('/tower-defense', express.static(resolve(root, 'tower-defense-app/public')));
app.use('/shared', express.static(resolve(root, 'shared')));
app.get('/vendor/phaser/4.2.1/phaser.min.js', (_req, res) => res.sendFile(resolve(root, 'node_modules/phaser/dist/phaser.min.js'), { dotfiles: 'allow' }));
app.use((error, _req, res, _next) => res.status(error.statusCode || 500).json({ success: false, message: error.message }));
const server = createServer(app), io = new Server(server);
register(io, app);
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const actors = [];
const socket = async () => {
  const actor = connect(`${base}/tower-defense`, { transports: ['websocket'], reconnection: false }); actors.push(actor);
  await new Promise((resolve, reject) => { actor.once('connect', resolve); actor.once('connect_error', reject); });
  return actor;
};
const emit = (actor, event, payload) => new Promise((resolve, reject) => {
  const ack = (error, data) => error ? reject(error) : resolve(data);
  if (payload === undefined) actor.timeout(5000).emit(event, ack);
  else actor.timeout(5000).emit(event, payload, ack);
});
async function classroom() {
  const teacher = await socket(), created = await emit(teacher, 'host:create', {});
  assert.equal(created.ok, true);
  return { teacher, code: created.code };
}
async function post(owner, path, body) {
  const response = await fetch(`${base}/api/tower-defense${path}`, { method: 'POST',
    headers: { 'content-type': 'application/json', 'x-qa-student': owner }, body: JSON.stringify(body) });
  return { status: response.status, data: await response.json() };
}
const chromePath = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean).find(existsSync);
const reports = [];
function record(value){ reports.push(value); writeFileSync(resolve(output,'report.json'),JSON.stringify({testedAt:new Date().toISOString(),reports},null,2)); console.log(JSON.stringify(value)); }

function blockedAudio({ mode }) {
  const Native = window.AudioContext || window.webkitAudioContext || class {
    constructor() { this.destination = {}; this.currentTime = 0; }
    createGain() { return { connect() {}, gain: { value: 1, cancelScheduledValues() {}, setTargetAtTime() {} } }; }
  };
  window.__qaAudioResumeCalls = 0;
  window.AudioContext = function () {
    const context = new Native();
    Object.defineProperty(context, 'state', { get: () => 'suspended' });
    context.resume = () => {
      window.__qaAudioResumeCalls++;
      if (mode === 'reject') return Promise.reject(new Error('Audio permission denied'));
      return new Promise(() => {});
    };
    return context;
  };
}
async function student(browser, owner, room, { audio = 'pending' } = {}) {
  const context = await browser.newContext({ viewport: baseline ? { width: 1366, height: 900 } : { width: 1024, height: 700 }, hasTouch: true, isMobile: true });
  await context.addCookies([{ name: 'qa-student', value: owner, url: base }]);
  if (audio) await context.addInitScript(blockedAudio, { mode: audio });
  const page = await context.newPage();
  page.on('pageerror', error => console.error('CLIENT ERROR', owner, error.message));
  page.on('dialog', dialog => void dialog.dismiss());
  await page.goto(`${base}/tower-defense?autojoin=1&room=${room.code}`);
  try { await page.waitForSelector('#menuScreen.active'); }
  catch (error) {
    await page.screenshot({ path: resolve(output, `${owner}-join-failure.png`) });
    console.error('JOIN DIAGNOSTIC', owner, await page.evaluate(() => ({ url: location.href,
      classroom: window.__towerDefense?.classroom, screen: document.querySelector('.screen.active')?.id,
      error: document.querySelector('#joinError')?.textContent,
      scripts: [...document.scripts].map(s => s.src) })));
    throw error;
  }
  await page.locator('[data-map="starport"]').tap();
  await page.waitForFunction(() => window.__towerDefense.classroom?.phase === 'lobby');
  for (let i = 0; i < 100 && !rooms.get(room.code)?.players.get(`s:${owner}`)?.mapId; i++) await page.waitForTimeout(20);
  assert.equal(rooms.get(room.code).players.get(`s:${owner}`).mapId, 'starport');
  return { context, page };
}
async function deployed(page) {
  try { await page.waitForSelector('#gameScreen.active canvas', { timeout: 15000 }); }
  catch(error){console.error('DEPLOY DIAGNOSTIC',await page.evaluate(()=>({url:location.href,classroom:window.__towerDefense?.classroom,audio:window.__towerDefense?.audioState,lastError:window.__towerDefense?.lastError,resumes:window.__qaAudioResumeCalls,button:document.querySelector('#startCampaignBtn')?.textContent,screen:document.querySelector('.screen.active')?.id})));throw error;}
  await page.waitForFunction(() => !!window.__towerDefense.scene);
}

try {
  const room=await classroom();
  const students=await Promise.all(Array.from({length:25},async(_,i)=>{
    const owner=`incident-${i}`,player=await socket();
    assert.equal((await emit(player,'player:join',{code:room.code,studentId:owner})).ok,true);
    assert.equal((await emit(player,'player:select-map',{mapId:'moonwood'})).ok,true);
    return {owner,player};
  }));
  await emit(room.teacher,'host:start');const started=performance.now();
  const replies=await Promise.all(students.map(({owner})=>post(owner,'/session',{roomCode:room.code,startRequestId:`incident-request-${owner}`})));
  assert(replies.every(r=>r.status===201));
  record({scenario:'25 simultaneous owner sessions; real router, isolated data',success:25,totalMs:Math.round(performance.now()-started),bodyBytes:JSON.stringify(replies[0].data).length});
  room.teacher.emit('host:close');
  const browser=await (process.env.TD_AUDIT_ENGINE==='webkit'?webkit:chromium).launch({headless:true,...(process.env.TD_AUDIT_ENGINE==='webkit'?{}:chromePath?{executablePath:chromePath}:{})});
  try {
    {
      const room=await classroom(),owner='decode-hang';
      const {context,page}=await student(browser,owner,room,{audio:null});
      await page.evaluate(()=>{
        const descriptor=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
        window.__qaHeldImages=[];
        Object.defineProperty(HTMLImageElement.prototype,'src',{...descriptor,set(value){
          if(String(value).startsWith('blob:'))window.__qaHeldImages.push([this,value]);else descriptor.set.call(this,value);
        }});
        window.__qaReleaseImages=()=>{for(const[image,url]of window.__qaHeldImages)descriptor.set.call(image,url);};
      });
      await emit(room.teacher,'host:start');await page.waitForSelector('#gameScreen.active');await page.waitForTimeout(23000);
      const state=await page.evaluate(()=>({sceneReady:!!window.__towerDefense.scene,canvas:!!document.querySelector('#gameCanvas canvas'),held:window.__qaHeldImages.length,recoveryPanels:document.querySelectorAll('.buio-loading-panel').length,loadingText:document.querySelector('#buio-loading-status')?.textContent,phase:window.__towerDefense.simulation.state.phase}));
      assert.equal(state.sceneReady,false);assert(state.held>0);assert.equal(state.recoveryPanels,0);
      assert.equal(rooms.get(room.code).players.get(`s:${owner}`).status,'playing');
      await page.screenshot({path:resolve(output,'decode-stall-23s.png')});
      record({scenario:'image decode stalls after successful download',afterMs:23000,teacherStatus:'playing',...state});
      await page.evaluate(()=>window.__qaReleaseImages());await deployed(page);
      await page.screenshot({path:resolve(output,'decode-released.png')});
      room.teacher.emit('host:close');await context.close();
    }
    {
      const room=await classroom(),owner='gpu-loss';
      const {context,page}=await student(browser,owner,room,{audio:null});await emit(room.teacher,'host:start');await deployed(page);
      const supported=await page.evaluate(()=>{
        const renderer=window.__towerDefense.scene.game.renderer;
        window.__qaLose=renderer.gl?.getExtension('WEBGL_lose_context');
        if(!window.__qaLose)return false;
        window.__qaBefore=window.__towerDefense.simulation.state.buildCountdown;window.__qaLose.loseContext();return true;
      });
      if(supported){
        await page.waitForTimeout(2500);
        const state=await page.evaluate(()=>({contextLost:window.__towerDefense.scene.game.renderer.contextLost,simulationPaused:window.__towerDefense.simulation.state.paused,countdownBefore:window.__qaBefore,countdownAfter:window.__towerDefense.simulation.state.buildCountdown,recoveryPanels:document.querySelectorAll('.buio-loading-panel').length,sceneReady:!!window.__towerDefense.scene}));
        assert.equal(state.contextLost,true);assert.equal(state.recoveryPanels,0);assert.equal(state.simulationPaused,false);
        await page.screenshot({path:resolve(output,'webgl-context-lost.png')});record({scenario:'real WebGL context loss after deployment',...state});
        await page.evaluate(()=>window.__qaLose.restoreContext());await page.waitForFunction(()=>!window.__towerDefense.scene.game.renderer.contextLost);
        await page.screenshot({path:resolve(output,'webgl-context-restored.png')});
      }else record({scenario:'WebGL loss',skipped:'extension unavailable'});
      room.teacher.emit('host:close');await context.close();
    }
    {
      if(process.env.TD_AUDIT_SKIP_BANK==='1'){console.log('Bank test skipped by explicit audit option');}else{
      const room=await classroom(),owner='bank-hang';policies.set(owner,{hang:true});
      const {context,page}=await student(browser,owner,room,{audio:null});const started=performance.now();await emit(room.teacher,'host:start');
      await page.waitForFunction(()=>document.querySelector('#startCampaignBtn span').textContent.match(/同步|Syncing/));
      await page.waitForFunction(()=>!document.querySelector('#startCampaignBtn').disabled,null,{timeout:27000});
      const firstMs=Math.round(performance.now()-started),before=attempts.get(owner);
      await page.locator('#startCampaignBtn').tap();await page.waitForFunction(()=>!document.querySelector('#startCampaignBtn').disabled,null,{timeout:27000});
      assert.equal(attempts.get(owner),before+2);await page.screenshot({path:resolve(output,'bank-retry-still-fails.png')});
      record({scenario:'HTTP stall while socket alive; Retry repeats same HTTP path',firstBoundedFailureMs:firstMs,attempts:attempts.get(owner),socketConnected:[...io.of('/tower-defense').sockets.values()].some(s=>s.data.playerKey===`s:${owner}`),serverPlayerStatus:rooms.get(room.code).players.get(`s:${owner}`).status});
      policies.delete(owner);await page.locator('#startCampaignBtn').tap();await deployed(page);
      record({scenario:'same page succeeds when HTTP recovers',attempts:attempts.get(owner)});room.teacher.emit('host:close');await context.close();
      }
    }
  } finally {await browser.close();}
  writeFileSync(resolve(output,'report.json'),JSON.stringify({testedAt:new Date().toISOString(),reports},null,2));console.log(JSON.stringify({output,reports},null,2));
} finally {
  for(const actor of actors)actor.disconnect();rooms.clear();io.disconnectSockets(true);
  server.closeAllConnections();await new Promise(resolve=>io.close(resolve));await new Promise(resolve=>server.close(resolve));
}


