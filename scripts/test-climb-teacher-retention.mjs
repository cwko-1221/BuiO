import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import express from 'express';
import cookieSession from 'cookie-session';
import { Server } from 'socket.io';
import { chromium, webkit } from 'playwright';

const root = path.resolve(import.meta.dirname,'..');
const require = createRequire(import.meta.url);
const { io: client } = createRequire(path.join(root,'whiteboard-app/client/package.json'))('socket.io-client');
const demoSet = require('../game-app/lib/demoSet');
const temp = await mkdtemp(path.join(os.tmpdir(),'buio-climb-lifecycle-'));
process.env.BUIO_JSON_DB_FILE = path.join(temp,'db.json');
process.env.SUPABASE_DB_URL = '';
process.env.NODE_ENV = 'development';
await writeFile(process.env.BUIO_JSON_DB_FILE,JSON.stringify({users:[]}));
const app = express();
const session = cookieSession({ name: 'fixture', keys: ['fixture-cookie-signing-key'], httpOnly: true });
const accounts = new Map([
  ['TEACHER1',{ id:'TEACHER1', name:'Host teacher', role:'teacher' }],
  ['TEACHER2',{ id:'TEACHER2', name:'Other teacher', role:'teacher' }],
  ['STUDENT1',{ id:'STUDENT1', name:'Fixture learner', role:'student' }],
]);
app.use(session);
app.post('/fixture/login/:id',(req,res) => {
  const user = accounts.get(req.params.id);
  if (!user) return res.sendStatus(404);
  req.session = { studentId:user.id, studentName:user.name, role:user.role };
  res.sendStatus(204);
});
app.get('/api/auth/me',(req,res) => res.json({ student:accounts.get(req.session.studentId) }));
app.get('/fixture/start',(_req,res) => res.send('Test start'));
app.get('/games',(_req,res) => res.send('Games lobby'));
app.get('/api/game/teacher/sets',(_req,res) => res.json({ success:true, dbAvailable:true,
  sets:[{ id: demoSet.id, title: demoSet.title, builtin:true, questionCount:demoSet.questions.length }] }));
app.get('/game/host',(_req,res) => res.sendFile('host.html',{root:path.join(root,'game-app/public')}));
app.get('/game',(_req,res) => res.sendFile('play.html',{root:path.join(root,'game-app/public')}));
app.use('/game',express.static(path.join(root,'game-app/public')));
app.use('/shared',express.static(path.join(root,'shared')));
app.use('/vendor/phaser/4.2.1',express.static(path.join(root,'node_modules/phaser/dist')));

const server = createServer(app);
const socketServer = new Server(server);
socketServer.engine.use(session);
const live = require('../game-app/server/socket')(socketServer,app,{ hostRejoinMs:4500, allowPreview:true });
server.listen(0,'127.0.0.1');
await once(server,'listening');
const base = 'http://127.0.0.1:' + server.address().port;
const sockets = [];
let browser;
const releaseIdentity = Promise.withResolvers();
const firstHandshake = Promise.withResolvers(), releaseHandshake = Promise.withResolvers();
const firstVendor = Promise.withResolvers(), releaseVendor = Promise.withResolvers();
const releasePetLookup = Promise.withResolvers();
const petRepo = require('../pet-app/repositories/pet.repo');
const readPetLooks = petRepo.activePetLooks;
let holdPetLook = false, petLookReads = 0;
petRepo.activePetLooks = ids => {
  if (!holdPetLook || !ids.includes('STUDENT1')) return readPetLooks(ids);
  petLookReads++;
  return releasePetLookup.promise;
};
const rpc = (socket,event,...args) => socket.timeout(3000).emitWithAck(event,...args);
const nextEvent = (socket,event) => once(socket,event,{signal:AbortSignal.timeout(4000)});
async function connect(id) {
  const cookie = id
    ? (await fetch(base+'/fixture/login/'+id,{ method:'POST' })).headers.getSetCookie().map(value => value.split(';')[0]).join('; ')
    : '';
  const socket = client(base+'/game',{ forceNew:true, reconnection:false, transports:['websocket'],
    extraHeaders:cookie ? {cookie} : undefined });
  sockets.push(socket);
  await nextEvent(socket,'connect');
  return socket;
}
async function until(condition,label) {
  for (let i=0; i<180; i++) {
    if (await condition()) return;
    await delay(50);
  }
  throw new Error(label);
}
const keeps = code => live.listSessions().some(room => room.code === code);
try {
  const teacher = await connect('TEACHER1');
  const duplicate = await connect('TEACHER1');
  const other = await connect('TEACHER2');
  let student = await connect('STUDENT1');
  assert.equal((await rpc(student,'host:create',{setId:demoSet.id})).ok,false);
  const room = await rpc(teacher,'host:create',{setId:demoSet.id});
  assert.equal(room.ok,true);
  assert.equal((await rpc(teacher,'host:create',{setId:demoSet.id})).code,room.code,
    'Duplicate host-create acknowledgements cannot leave orphan rooms');
  assert.equal((await rpc(duplicate,'host:resume',{code:room.code})).reason,'host-active');
  assert.equal((await rpc(other,'host:resume',{code:room.code})).reason,'room-unavailable');
  assert.equal((await rpc(student,'host:resume',{code:room.code})).reason,'room-unavailable');
  assert.equal((await rpc(duplicate,'host:close')).ok,false);
  assert.equal(keeps(room.code),true);
  assert.equal((await rpc(student,'player:join',{code:room.code})).ok,true);
  const starts = nextEvent(student,'game:start');
  assert.equal((await rpc(teacher,'host:start')).ok,true);
  const [original] = await starts;
  const question = await rpc(student,'player:question',{requestId:'continuing-climb'});
  assert.equal(question.ok,true);
  const gone = nextEvent(teacher,'disconnect');
  teacher.io.engine.close();
  await gone;
  await until(async () => (await rpc(duplicate,'host:resume',{code:room.code})).ok,
    'Owner must be able to reattach within the grace period');
  const recovered = await rpc(duplicate,'host:resume',{code:room.code});
  assert.equal(recovered.startedAt,original.startedAt);
  assert.equal(recovered.phase,'playing');
  assert.deepEqual(recovered.roster.map(user => user.studentId),['STUDENT1']);
  assert.equal((await rpc(student,'player:question',{requestId:'continuing-climb'})).questionId,question.questionId);
  const previousStudent = student;
  student = await connect('STUDENT1');
  assert.equal((await rpc(student,'player:join',{code:room.code})).playerKey,'s:STUDENT1');
  assert.equal((await rpc(previousStudent,'player:question',{requestId:'stale-connection'})).ok,false);
  const positions = nextEvent(duplicate,'game:positions');
  student.emit('player:state',{x:30,y:200,progress:.44});
  await positions;
  await until(async () => {
    const [frame] = await nextEvent(duplicate,'game:positions');
    return frame.some(player => player.progress===.44);
  },'The live board must receive positions from the existing players');
  const result = nextEvent(student,'game:over');
  assert.equal((await rpc(duplicate,'host:end')).ok,true);
  const [finished] = await result;
  assert.equal(finished.reason,'host');
  assert.equal(finished.leaderboard[0].bestProgress,.44);
  assert.equal((await rpc(duplicate,'host:resume',{code:room.code})).result.reason,'host');
  assert.equal((await rpc(duplicate,'host:close')).ok,true);
  assert.equal(keeps(room.code),false);
  const waiting = await rpc(duplicate,'host:create',{setId:demoSet.id});
  duplicate.disconnect();
  assert.equal(keeps(waiting.code),true);
  await until(() => !keeps(waiting.code),'An abandoned signed classroom expires');
  const expired = await connect('TEACHER1');
  assert.equal((await rpc(expired,'host:resume',{code:waiting.code})).ok,false);
  const legacy = await connect();
  const preview = await rpc(legacy,'host:create',{setId:demoSet.id});
  assert.equal(preview.ok,true);
  legacy.disconnect();
  await until(() => !keeps(preview.code),'Legacy unsigned local preview closes with its socket');

  const browserType = process.env.CLIMB_ENGINE === 'webkit' ? webkit : chromium;
  browser = await browserType.launch();
  const teacherCtx = await browser.newContext({baseURL:base});
  await teacherCtx.request.post('/fixture/login/TEACHER1');
  let heldInitialHandshake = false;
  await teacherCtx.route(url => url.pathname==='/socket.io/' && url.searchParams.get('transport')==='polling' &&
    !url.searchParams.has('sid'),async route => {
    if (!heldInitialHandshake) {
      heldInitialHandshake = true;
      firstHandshake.resolve();
      await releaseHandshake.promise;
    }
    await route.continue().catch(() => {});
  });
  await teacherCtx.addInitScript(() => {
    let io;
    window.fixtureCreateIds = [];
    Object.defineProperty(window,'io',{ configurable:true,get:()=>io,set:real => {
      io = (...args) => {
        const socket = window.fixtureHost = real(...args);
        const onack = socket.onack, emit = socket.emit;
        let firstCreateAckId;
        socket.emit = function (event,...values) {
          if (event==='host:create') {
            window.fixtureCreateIds.push(values[0].createId);
            if (window.fixtureCreateIds.length===1) firstCreateAckId=this.ids;
          }
          return emit.call(this,event,...values);
        };
        socket.onack = function (packet) {
          if (packet.data?.[0]?.reason==='host-active') window.fixtureHostActive=true;
          if (packet.id===firstCreateAckId && packet.data?.[0]?.ok) {
            window.fixtureFirstRoom = packet.data[0].code;
            firstCreateAckId = undefined;
            socket.io.engine.close();
            return;
          }
          return onack.call(this,packet);
        };
        return socket;
      };
    }});
  });
  const hostPage = await teacherCtx.newPage();
  let hostIdentityRequests = 0;
  hostPage.on('request',request => { if (new URL(request.url()).pathname==='/api/auth/me') hostIdentityRequests++; });
  await hostPage.goto('/game/host?hub=1&autocreate=1&setId='+demoSet.id);
  await firstHandshake.promise;
  await delay(9200);
  assert.deepEqual(await hostPage.evaluate(() => window.fixtureCreateIds),[],
    'The create ACK deadline must not start while the transport handshake is pending');
  releaseHandshake.resolve();
  await hostPage.locator('#lobbyScreen.active').waitFor();
  assert.equal(hostIdentityRequests,0);
  const code = await hostPage.evaluate(() => sessionStorage.getItem('buio:climb-host-room'));
  assert.ok(code && keeps(code));
  const creation = await hostPage.evaluate(() => ({ code:window.fixtureFirstRoom, sent:window.fixtureCreateIds }));
  assert.equal(creation.code,code);
  assert.equal(creation.sent.length,2);
  assert.equal(new Set(creation.sent).size,1);
  assert.equal(live.listSessions().length,1);
  const before = await hostPage.evaluate(() => {
    const id = fixtureHost.id;
    fixtureHost.io.engine.close();
    return id;
  });
  await hostPage.waitForFunction(id => fixtureHost.connected && fixtureHost.id !== id &&
    !document.getElementById('cancelRoomBtn').disabled, before);
  assert.equal(keeps(code),true);
  await hostPage.reload();
  await hostPage.locator('#lobbyScreen.active').waitFor();
  assert.equal(await hostPage.evaluate(() => sessionStorage.getItem('buio:climb-host-room')),code);

  const studentCtx = await browser.newContext({baseURL:base});
  holdPetLook = true;
  await studentCtx.request.post('/fixture/login/STUDENT1');
  await studentCtx.route('**/api/auth/me',async route => {
    await releaseIdentity.promise;
    await route.continue().catch(() => {});
  });
  let vendorRequests = 0;
  await studentCtx.route('**/vendor/phaser/4.2.1/phaser.min.js',async route => {
    vendorRequests++;
    firstVendor.resolve();
    await releaseVendor.promise;
    await route.continue().catch(() => {});
  });
  await studentCtx.addInitScript(() => {
    let io;
    window.fixtureJoinAttempts = 0;
    Object.defineProperty(window,'io',{ configurable:true,get:()=>io,set:real => {
      io = (...args) => {
        const socket = real(...args);
        const emit = socket.emit, onack = socket.onack;
        let droppedAckId;
        socket.emit = function (event,...values) {
          if (event==='player:join' && ++window.fixtureJoinAttempts===1) droppedAckId=this.ids;
          return emit.call(this,event,...values);
        };
        socket.onack = function (packet) {
          if (packet.id!==droppedAckId) return onack.call(this,packet);
        };
        return socket;
      };
    }});
  });
  const studentPage = await studentCtx.newPage();
  try {
    await studentPage.goto('/game?autojoin=1&room='+code);
    await studentPage.locator('#lobbyScreen.active').waitFor({timeout:15000});
    assert.equal(await studentPage.evaluate(() => window.fixtureJoinAttempts),2);
    await hostPage.getByText('Fixture learner',{exact:true}).waitFor();
    assert.equal(petLookReads,1,'The pet preview and admission must share a lookup');
    assert.equal(vendorRequests,0,'Admitted students do not download Phaser while waiting for the teacher');
    await hostPage.locator('#startGameBtn').click();
    await studentPage.locator('#gameScreen.active').waitFor();
    await firstVendor.promise;
    assert.equal(await studentPage.evaluate(() => Boolean(window.Phaser || window.__game)),false);
    releaseVendor.resolve();
    await studentPage.waitForFunction(() => window.__game?.scene.getScene('GameScene')?.player?.anims.currentAnim);
    assert.equal(vendorRequests,1);
  } finally {
    releaseIdentity.resolve();
    releasePetLookup.resolve(new Map());
  }
  hostPage.once('dialog',dialog => dialog.accept());
  await hostPage.locator('#endGameBtn').click();
  await hostPage.locator('#resultScreen.active').waitFor();
  await hostPage.locator('#playAgainBtn').click();
  await hostPage.waitForURL('**/games');
  assert.equal(keeps(code),false);

  // A second connection can arrive while the server still considers the old one active.
  const halfOpenRoom = await rpc(expired,'host:create',{setId:demoSet.id});
  const halfOpenPage = await teacherCtx.newPage();
  await halfOpenPage.goto('/fixture/start');
  await halfOpenPage.evaluate(saved => sessionStorage.setItem('buio:climb-host-room',saved),halfOpenRoom.code);
  await halfOpenPage.goto('/game/host?hub=1');
  await halfOpenPage.waitForFunction(() => window.fixtureHostActive);
  assert.equal(await halfOpenPage.locator('#cancelRoomBtn').isDisabled(),true);
  assert.equal(keeps(halfOpenRoom.code),true);
  expired.io.engine.close();
  await halfOpenPage.locator('#lobbyScreen.active').waitFor();
  assert.equal(await halfOpenPage.evaluate(() => sessionStorage.getItem('buio:climb-host-room')),halfOpenRoom.code);
  await halfOpenPage.locator('#cancelRoomBtn').click();
  await halfOpenPage.waitForURL('**/games');
  assert.equal(keeps(halfOpenRoom.code),false);
  console.log(JSON.stringify({ engine:browserType.name(), status:'passed', checks:[
    'signed room ownership','active host fencing and half-open recovery','transport and reload continuity',
    'hub entry does not request HTTP identity',
    'hold first handshake for 9.2s and lose create ACK without duplicating rooms',
    'room entry while optional DB reads are held and Phaser starts only when class begins',
    'same timer and question','continued gameplay','immediate explicit closure',
    'abandon expiry','legacy preview','lost first join ACK with stalled identity request',
  ] }));
} finally {
  releaseIdentity.resolve();
  releaseHandshake.resolve();
  releaseVendor.resolve();
  releasePetLookup.resolve(new Map());
  petRepo.activePetLooks = readPetLooks;
  await browser?.close();
  for (const socket of sockets) socket.disconnect();
  await new Promise(resolve => socketServer.close(resolve));
  await rm(temp,{recursive:true,force:true});
}
