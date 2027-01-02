// Isolated Web Audio test. Real MP3s, no account or GPU needed.
const { chromium } = require('playwright');
const ts = require(require.resolve('typescript',{paths:['./pet-app']}));
const express = require('express');
const fs = require('node:fs');
const { once } = require('node:events');
const assert = require('node:assert/strict');

async function run() {
  const app = express();
  app.use('/shared',express.static('shared'));
  app.get('/',(_,res)=>res.send('<script src="/shared/sound.js"></script><button>Start</button>'));
  for (const file of ['coast3d/island','life/coast-score','life/recording','life/tunes','life/sounds']) {
    const src = fs.readFileSync('pet-app/src/'+file+'.ts','utf8');
    const code = ts.transpile(src,{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022});
    app.get('/'+file,(_,res)=>res.type('js').send(code));
  }
  const server = app.listen(0,'127.0.0.1');
  await once(server,'listening');
  let browser;
  try {
    browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'});
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://127.0.0.1:'+server.address().port);
    await page.click('button');
    const log = await page.evaluate(async()=>{
      const { CoastScore } = await import('/life/coast-score');
      const { Sounds } = await import('/life/sounds');
      const context = new AudioContext();
      await context.resume();
      const audio = {};
      for (const [method,key] of [['ambientOutlet','ambience'],['musicOutlet','music'],['outlet','effects']]) {
        const node = BuiSound.bus(context.destination,key);
        audio[method]=()=>({context,node});
      }
      const loops=new Set(), loaded=[], steps=[];
      const start=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(...args) {
        if(this.loop && this.buffer.duration>5) {
          loops.add(this); loaded.push(Math.round(this.buffer.duration));
          this.addEventListener('ended',()=>loops.delete(this));
        }
        return start.apply(this,args);
      };
      const sounds=new Sounds(audio), play=sounds.play.bind(sounds);
      sounds.play=(name,pitch)=>{ steps.push(name); play(name,pitch); };
      const score=new CoastScore(audio,sounds,{night:()=>0,water:()=>null},()=>({hour:12,month:5}));
      const frame={x:121,y:4.5,z:95,district:'square',gait:'walk',speed:3,light:'day'};
      function move(input,seconds=2) {
        Object.assign(frame,input);
        for(let i=0;i<seconds*30;i++)score.update(1/30,frame);
      }
      const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
      async function until(test) {
        for(let i=0;i<120;i++) { if(test())return; await wait(50); }
        throw Error('Audio timeout: '+JSON.stringify({frame,loaded,steps}));
      }
      move({});
      await until(()=>loaded.includes(50)&&loaded.includes(20));
      move({district:'harbour'},.5);
      if(score.district!=='square')throw Error('Brief boundary crossing changed music');
      move({district:'harbour',x:146,z:236,gait:'idle'});
      await until(()=>loaded.includes(44));
      move({district:'future',x:22,z:238});
      await until(()=>loaded.includes(45));
      move({special:'snow',gait:'run',speed:5});
      await until(()=>loaded.includes(43)&&loaded.includes(18));
      move({special:'sky',gait:'fly'});
      await until(()=>loaded.includes(42));
      move({special:'sea',swimming:true});
      await until(()=>loaded.includes(41)&&loaded.includes(19));
      await until(()=>loops.size===2);
      const sea=[...loops].map(s=>Math.round(s.buffer.duration)).sort();
      move({focused:true});
      const quiet=score.tunes.scale;
      move({special:undefined,district:'garden',x:43,z:91,gait:'idle',light:'rain',focused:false,swimming:false});
      await until(()=>loaded.includes(22));
      move({special:'sky'});
      score.stop();
      await until(()=>loops.size===0);
      await wait(300);
      await context.close();
      return {loaded,sea,quiet,steps,remaining:loops.size};
    });
    assert.deepEqual(errors,[]);
    assert.deepEqual(log.sea,[19,41]);
    assert.equal(log.remaining,0);
    assert.ok(log.steps.includes('stone')&&log.steps.includes('snow'));
    assert.ok(log.quiet<.5);
    console.log('Coast transitions, sound layers, ducking, footsteps and disposal passed.',log.loaded);
  } finally {
    await browser?.close();
    server.close();
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
