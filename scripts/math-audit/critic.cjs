// Offline review of the actual student player, including wrong symbol choices.
// node scripts/math-audit/critic.cjs [--ipad] [--webkit] [--before] [--shots] [--id=...]
'use strict';
const fs=require('node:fs'),path=require('node:path'),pw=require('playwright');
const base=path.resolve(__dirname,'../..'),args=process.argv.slice(2);
const ipad=args.includes('--ipad'),webkit=args.includes('--webkit');
const dir=path.join(base,'tmp','hint-critic',args.includes('--before')?'before':'after');
fs.mkdirSync(dir,{recursive:true});
const name=(webkit?'webkit':'chromium')+'-'+(ipad?'ipad':'phone');
const fixtures=()=> {
  const cases=[],seen=new Set();
  for(const file of ['questions','questions-extra','hints-edge-fixtures','units','revised','repair','fresh','fresh-raw','more-raw']){
    for(const r of require('../../docs/math-audit/'+file+'.json')){
      const key=JSON.stringify({...r.question,id:undefined}),raw=file.endsWith('raw');
      if(raw&&seen.has(key))continue;
      seen.add(key);cases.push({id:(raw?'原稿-':'')+r.id,q:r.question});
    }
  }
  let seed=8317;
  const g=require('../../math-app/engine/questionGenerator'),random=Math.random;
  try{
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    for(const tag of g.ALL_TAGS){
      const q=g.generateQuestion(tag);
      cases.push({id:tag,drill:true,q:{prompt:q.questionText}});
    }
  }finally{Math.random=random;}
  return [...cases,{id:'candy',q:{type:'calc',prompt:'小明有45顆糖果，他給朋友12顆，又買了8顆。現在他有多少顆糖果？',answer:'41'}}];
};
module.exports=fixtures;
async function review(browser,drill,rows){
  const page=await browser.newPage({viewport:ipad?{width:820,height:1180}:{width:390,height:844},hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});
  const failures=[];
  page.on('pageerror',e=>failures.push(e.message));
  await page.route('**/*',route=>{
    const url=new URL(route.request().url()),p=url.pathname;
    if(url.origin!=='http://localhost')return route.abort();
    if(p==='/') {
      let html=fs.readFileSync(path.join(base,'online-homework-app/public/index.html'),'utf8')
        .replace(/<script type="module"[^>]*><\/script>/g,'');
      if(drill)html=html.replace('data-subject="homework"','data-subject="math"').replace('</body>','<div id="quiz-state"><h2 style="margin:130px 20px" id="question-text" data-exercise></h2></div></body>');
      return route.fulfill({contentType:'text/html',body:html});
    }
    if(p==='/api/ai-chat/screen-hints')return route.fulfill({json:{steps:[]}});
    if(p.endsWith('/html2canvas.min.js'))return route.fulfill({path:path.join(base,'node_modules/html2canvas/dist/html2canvas.min.js')});
    const file=path.resolve(base,'.'+p.replace(/^\/online-homework\//,'/online-homework-app/public/'));
    if(!file.startsWith(base+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:''});
    if(p==='/shared/rescue.js'){
      // Read the anchor actually used by layout, without modifying the plan.
      const body=fs.readFileSync(file,'utf8').replace('function layout() {','function layout() { window.auditMark={marker,step:steps?.[index]};');
      return route.fulfill({contentType:'text/javascript',body});
    }
    return route.fulfill({path:file});
  });
  await page.goto('http://localhost/');
  await page.evaluate(async drill=>{
    if(drill)document.querySelector('#app').hidden=true;
    else window.player=(await import('/online-homework/js/player.js')).createPlayer;
  },drill);
  for(const row of rows){
    try{
      const data=await page.evaluate(async ({q,drill})=>{
        const $=s=>document.querySelector(s),core=window.BuiHomeworkCore;
        const wait=async fn=>{for(let n=0;n<120;n++){if(fn())return;await new Promise(r=>setTimeout(r,12))}throw Error('timeout '+fn)};
        const runs=[];
        const render=answers=>{
          window.BuiRescue.reset();
          if(drill){
            const e=$('#question-text');e.textContent=e.dataset.exercise=q.prompt;
          }else{
            q.id='fixture';
            window.player($('#app'),{content:{title:'數學',subject:'math',questions:[q]},answers});
          }
          scrollTo(0,0);
        };
        const cycle=async stage=>{
          const steps=[];runs.push({stage,steps});
          await wait(()=>!$('#buio-rescue').hidden);
          $('#buio-rescue .launch').click();
          await wait(()=>!$('#buio-rescue .show').hidden);
          for(let i=0;i<24;i++){
            const note=$('#rescue-note'),ring=$('#buio-rescue ellipse');
            const {marker,step}=window.auditMark;
            const a=marker.anchor,box=note.getBoundingClientRect(),r=a.getBoundingClientRect();
            const on=getComputedStyle(ring).visibility==='visible',x=ring.cx.baseVal.value,y=ring.cy.baseVal.value;
            const target=a instanceof Range?a.toString():a.textContent.trim().slice(0,64);
            const selected=a instanceof Range?a.startContainer.parentElement:a;
            const board=note.querySelector('canvas');
            const item={source:note.querySelector('strong').innerText,caption:note.querySelector('p').innerText,formula:board.hidden?'':board.getAttribute('aria-label'),
              quote:step.quote,sign:step.choose,target:on?target:undefined,selector:step.selector,
              rect:on?[x,y,r.width,r.height].map(Math.round):undefined,
              fallback:!!step.quote&&!(a instanceof Range)||undefined,
              option:!!selected.closest('[data-option],.tray')||undefined,
              covered:on&&box.left<x&&box.right>x&&box.top<y&&box.bottom>y||undefined,
              clipped:box.left<0||box.right>innerWidth+1||box.top<0||box.bottom>innerHeight+1||undefined,
              offscreen:on&&(x<0||x>=innerWidth||y<0||y>=innerHeight)||undefined};
            steps.push(item);
            if(step.choose){
              const buttons=[...note.querySelectorAll('.signs button')];
              const correct=buttons.find(b=>b.textContent.replace('−','-')===step.choose);
              buttons.find(b=>b!==correct).click();
              item.retry=note.querySelector('p').innerText;
              if(!item.retry.includes(step.retry))throw Error('retry');
              correct.click();
            }else note.querySelector('.next').click();
            if($('#buio-rescue .show').hidden)return;
          }
          throw Error('did not finish');
        };
        render({});
        await cycle('初次');
        await cycle('再按');
        if(!drill){
          let wrong;
          switch(q.type){
            case 'choice':wrong=q.answer===0?1:0;break;
            case 'multi':wrong=[q.answers[0]];break;
            case 'fill':wrong=core.blanksOf(q).map(b=>b.accept.includes('1')?'2':'1');break;
            case 'order':wrong=q.items.map((_,i)=>i).reverse();break;
            case 'match':wrong=q.pairs.map((_,i)=>(i+1)%q.pairs.length);break;
            case 'sort':wrong=core.sortItems(q).map(x=>(x.group+1)%q.groups.length);break;
            case 'tool':
              if(q.tool==='fraction'){wrong=core.partsToColour(q)===1?[0,1]:[0];break}
              if(q.tool==='chart'&&q.mode==='draw'){wrong=q.bars.map(()=>0);break}
              if(q.tool==='clock'&&q.mode!=='read'){wrong=q.time===60?120:60;break}
              if(q.tool==='line'){wrong=0;break}
            default:wrong=String(q.answer)==='1'?'2':'1';
          }
          if(wrong!=null&&!core.partsRight(q,wrong).every(Boolean)){
            render({fixture:[wrong]});await Promise.resolve();
            if($('.question [data-check]'))await cycle('判錯後');
          }
        }
        return runs;
      },row);
      row.runs=data;
    }catch(e){row.error=e.message.slice(0,240);}
    if(failures.length)row.errors=failures.splice(0);
    if(row.error||row.errors)console.error(row.id,row.error,row.errors);
    if(args.includes('--shots')){
      await page.evaluate(()=>document.querySelector('#buio-rescue .launch').click());
      await page.screenshot({path:path.join(dir,name+'-'+row.id+'.png')});
    }
  }
  await page.close();
}
async function main(){
  const only=args.find(v=>v.startsWith('--id='))?.slice(5).split(',');
  const rows=fixtures().filter(r=>!only||only.includes(r.id));
  const browser=await (webkit?pw.webkit:pw.chromium).launch();
  try{
    await Promise.all([false,true].flatMap(drill=>Array.from({length:drill?1:3},(_,i)=>review(browser,drill,rows.filter((r,k)=>!!r.drill===drill&&(drill||k%3===i))))));
    fs.writeFileSync(path.join(dir,name+(only?'-sample':'')+'.json'),JSON.stringify(rows,null,2));
    const steps=rows.flatMap(r=>r.runs?.flatMap(u=>u.steps)||[]);
    console.log(name,rows.length,steps.length,Object.fromEntries(['clipped','offscreen','covered','fallback','option'].map(k=>[k,steps.filter(t=>t[k]).length])));
    if(rows.some(r=>r.error||r.errors))process.exitCode=1;
  }finally{await browser.close()}
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});

