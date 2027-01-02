// Run with Node and local Chrome. No school accounts or production endpoints.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const express = require('express');
const { once } = require('node:events');

async function run() {
  const app = express();
  app.use('/shared', express.static('shared'));
  for (const subject of ['english','chinese']) {
    app.use('/'+subject, express.static(subject+'-app/public'));
  }
  app.get('/', (_,res) => res.send(`<html lang="zh-HK"><script src="/shared/sound.js" data-arm></script>
    <buio-music track="school"></buio-music><buio-music track="lobby"></buio-music>
    <buio-sound compact></buio-sound></html>`));
  app.all(/^\/api\//, (_,res) => res.json({
    success:true, student:{id:'sample',role:'student',name:'Test'},
    assignment:{title:'Practice',items:[{id:'1',word:'cat',traditionalText:'山'}]},
    attempt:{id:'test',items:[]}, score:100
  }));
  const server = app.listen(0,'127.0.0.1');
  await once(server,'listening');
  let browser;
  try {
    const base = 'http://127.0.0.1:'+server.address().port;
    browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'});
    const page = await browser.newPage({viewport:{width:390,height:844}});
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(5000);
    await page.route('**/*', route => route.request().url().startsWith(base+'/')
      ? route.continue() : route.abort());
    await page.addInitScript(()=>{
      const NativeAudio = Audio;
      window.players = [];
      window.Audio = class extends NativeAudio {
        constructor(...args) { super(...args); players.push(this); }
      };
      window.HanziWriter = {create:()=>({quiz:({onComplete})=>{ window.finishChar=onComplete; }})};
      window.oscillators = 0;
      const start = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function(...args) { oscillators++; return start.apply(this,args); };
    });
    await page.goto(base);
    await page.evaluate(()=>BuiSound.setScene('school'));
    assert.equal(await page.evaluate(()=>players.length),0);
    await page.click('[track=school] button');
    await page.waitForFunction(()=>players[0]?.currentTime > .05);
    await page.click('buio-sound button');
    await page.waitForFunction(()=>players[0].paused);
    await page.click('buio-sound button');
    await page.evaluate(()=>BuiSound.setScene('lobby'));
    await page.waitForFunction(()=>players[0].paused);
    await page.click('[track=lobby] button');
    await page.waitForFunction(()=>players[0].currentSrc.includes('lobby.mp3') && players[0].currentTime > .05);
    assert.equal(await page.evaluate(()=>players.length),1);
    await page.reload();
    assert.equal(await page.getAttribute('[track=lobby] button','aria-pressed'),'true');
    async function practice(subject) {
      await page.goto(base+'/'+subject+'/practice.html?assignmentId=test');
      await page.evaluate(()=>{
        const play = BuiSound.play;
        window.eventsPlayed=[];
        BuiSound.play=name=>{ eventsPlayed.push(name); play(name); };
      });
    }
    await practice('english');
    for (const letter of 'cat') {
      await page.locator('.tile').filter({hasText:new RegExp('^'+letter+'$','i')}).first().click();
    }
    await page.waitForFunction(()=>eventsPlayed.includes('complete'));
    assert.deepEqual(await page.evaluate(()=>eventsPlayed),['tile','tile','word','complete']);
    assert.ok(await page.evaluate(()=>oscillators>0));
    // Do not add a reward on top of the teacher's voice or a recording.
    assert.equal(await page.evaluate(()=>{
      const before = oscillators;
      Object.defineProperty(window.speechSynthesis,'speaking',{configurable:true,value:true});
      BuiSound.play('word');
      delete window.speechSynthesis.speaking;
      const audio = document.body.appendChild(document.createElement('audio'));
      Object.defineProperty(audio,'paused',{value:false});
      BuiSound.play('complete');
      audio.remove();
      return oscillators-before;
    }),0);
    await practice('chinese');
    await page.waitForFunction(()=>window.finishChar);
    await page.keyboard.press('Tab');
    await page.evaluate(()=>finishChar());
    await page.waitForFunction(()=>eventsPlayed.includes('ink'));
    assert.deepEqual(await page.evaluate(()=>eventsPlayed),['ink']);
    assert.ok(await page.evaluate(()=>oscillators>0));
    await page.evaluate(()=>{
      state.hwDone=false;
      rec.requested=true;
      finishHandwriting();
    });
    assert.deepEqual(await page.evaluate(()=>eventsPlayed),['ink']);
    assert.deepEqual(errors,[]);
    console.log('Platform music, mute, spelling and handwriting checks passed.');
  } finally {
    await browser?.close();
    server.close();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
