'use strict';
// node scripts/math-audit/hints.cjs [--watch] [--refresh] [--extra] [--ids=...] [--round2] [--report]

// Only synthetic audit fixtures belong in this queue. No school database,
// session, LMS write, marks or real student account is used by this harness.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../..');
const doc=path.join(root,'docs/math-audit'),tmp=path.join(root,'tmp/math-audit');
for(const dir of [doc,tmp])fs.mkdirSync(dir,{recursive:true});
require('../../config');
const core=require('../../online-homework-app/public/js/core');
const hints=require('../../ai-chat-app/screen-hints');
const house=require('../../ai-chat-app/rules').PRESET;
const args=new Set(process.argv.slice(2));
const only=[...args].find(x=>x.startsWith('--ids='))?.slice(6).split(',');
const digest=x=>crypto.createHash('sha256').update(x).digest('hex').slice(0,18);
const version=files=>digest(files.map(f=>fs.readFileSync(path.join(root,f),'utf8')).join('\n'));
const cloudVersion=version(['ai-chat-app/screen-hints.js','ai-chat-app/vision-plan.js','ai-chat-app/rules.js'])+'-'+require('../../ai-chat-app/models').forPupils(true)[0];
function clientVersion(){return version(['shared/math-lesson.js','shared/rescue.js','shared/rescue-screen.js','shared/rescue.css','online-homework-app/public/js/tools.js','online-homework-app/public/js/instruments.js','online-homework-app/public/js/player.js','online-homework-app/public/js/core.js']);}
const round2=args.has('--round2'),prefix=round2?'hints-round2':'hints';
const local=(key)=>path.join(tmp,prefix+'-'+key);
const output=suffix=>path.join(doc,prefix+suffix);
const read=file=>JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
const save=(file,x)=>fs.writeFileSync(file,JSON.stringify(x,null,2)+'\n');
const nap=ms=>new Promise(ok=>setTimeout(ok,ms));
const keyOf=r=>digest(JSON.stringify([r.id,r.grade,r.category,r.question]));
// Limit remote calls separately from the number of local Chrome pages.
let activeRemote=0;
const remoteQueue=[];
async function readScreen(body){
  if(activeRemote>=2)await new Promise(resolve=>remoteQueue.push(resolve));
  else activeRemote++;
  try{return await hints({body,house,get:()=>'',headers:{},session:{}},AbortSignal.timeout(77000))}
  finally{
    const next=remoteQueue.shift();
    if(next)next();else activeRemote--;
  }
}
function rows(){
  const files=round2?['repair','fresh']:args.has('--edges')?['hints-edge-fixtures']:args.has('--extra')?['questions-extra']:['questions','questions-extra','hints-edge-fixtures','units','revised'];
  return files.flatMap(f=>{const file=path.join(doc,f+'.json');return fs.existsSync(file)?read(file):[]});
}
async function test(browser,row){
  const q={...row.question,id:'fixture'}, key=keyOf(row);
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block'});
  const record={id:row.id,grade:row.grade,category:row.category,type:q.type,tool:q.tool,chart:q.chartKind,
    prompt:q.prompt,fixture:key,clientVersion:clientVersion(),errors:[],runs:[]};
  let run;
  page.setDefaultTimeout(5500);
  page.on('pageerror',e=>record.errors.push(e.message));
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),p=url.pathname;
    const send=json=>route.fulfill({json}).catch(()=>{});
    if(url.origin!=='http://localhost')return route.abort();
    if(p==='/api/online-homework/meta')return send({success:true,account:'audit',today:'2026-12-29'});
    if(p==='/api/online-homework/mine/demo')return send({success:true,homework:{id:'demo',content:{subject:'math',grade:row.grade,category:row.category,title:'數學測試',questions:[q]}},submission:{answers:{}}});
    if(p==='/api/ai-chat/screen-hints'){
      const body=req.postDataJSON();
      const current=run;
      if(!body.snapshot || Object.keys(body).some(k=>!['snapshot','english','subject'].includes(k))){
        record.errors.push('出現預期以外的讀圖欄位');return send({steps:[]});
      }
      const key=digest(JSON.stringify([body,cloudVersion])), cache=local('cloud-'+key+'.json');
      current.model=cloudVersion;current.snapshot=key;
      try{
        current.cached=fs.existsSync(cache)&&!args.has('--fresh-cloud');
        if(current.cached)current.ai=read(cache);
        else {
          current.ai=await readScreen(body);
          if(current.ai.length)save(cache,current.ai);
        }
        return send({steps:current.ai});
      }catch(e){record.errors.push(e.message);return send({steps:[]})}
    }
    let file=p==='/online-homework'?'online-homework-app/public/index.html':
      p.startsWith('/online-homework/')?'online-homework-app/public/'+p.slice('/online-homework/'.length):
      p.startsWith('/shared/')?p.slice(1):
      p.endsWith('/html2canvas.min.js')?'node_modules/html2canvas/dist/html2canvas.min.js':'';
    if(file && fs.existsSync(path.join(root,file)))return route.fulfill({path:path.join(root,file)});
    return route.fulfill({status:404,body:''});
  });
  const hasAttempt=()=>page.locator('.calc input').count();
  async function cycle(stage){
    run={stage,steps:[]};record.runs.push(run);
    const note=page.locator('#rescue-note');
    await page.locator('#buio-rescue .launch').click();
    await note.waitFor({timeout:85000});
    for(let i=1;i<=20;i++){
      await page.waitForFunction(i=>document.querySelector('#rescue-note strong')?.innerText.includes(i+' / '),i,{timeout:2400});
      await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
      const step=await page.evaluate(()=>{
        const find=s=>document.querySelector(s), el=find('#rescue-note'),board=el.querySelector('canvas');
        const box=el.getBoundingClientRect(),ring=find('#buio-rescue ellipse');
        const x=ring.cx.baseVal.value,y=ring.cy.baseVal.value;
        const marks=find('.question [data-count-scale]:not([display])');
        const trace=find('.question path[pathLength="1"][stroke="#de481d"]');
        const dim=v=>Math.round(v);
        const on=getComputedStyle(ring).visibility==='visible';
        const selected=on&&[...document.querySelectorAll('.question [data-option], .question .tray button')].find(n=>{
          const b=n.getBoundingClientRect();return x>=b.left&&x<=b.right&&y>=b.top&&y<=b.bottom;
        });
        return {
          label:el.querySelector('strong').innerText,caption:el.querySelector('p').innerText,
          formula:board.hidden?'':board.getAttribute('aria-label'),
          trial:el.querySelector('.trial')?.innerText||undefined,
          centre:on?[dim(x),dim(y)]:undefined,
          option:selected?.dataset?.option,bank:selected?.closest?.('.tray')?.contains(selected)?selected.innerText:undefined,
          covered:on&&box.left<x&&box.right>x&&box.top<y&&box.bottom>y||undefined,
          offscreen:on&&(x<0||x>=innerWidth||y<0||y>=innerHeight)||undefined,
          clipped:box.left<0||box.right>innerWidth+1||box.top<0||box.bottom>innerHeight+1||undefined,
          count:marks?{from:marks.dataset.from,gaps:marks.querySelectorAll('[data-gap-number]').length}:undefined,
          trace:trace?.getAttribute('d')||undefined
        };
      });
      const m=step.label.match(/^(.*?)\s*·\s*(\d+)\s*\/\s*(\d+)$/);
      if(!m||Number(m[2])!==i)throw Error('步驟次序不明 '+step.label);
      run.source=m[1].trim();delete step.label;
      run.steps.push(step);
      if(stage==='初次'||stage==='判錯後')await page.screenshot({path:local(key+'-'+stage+'-'+i+'.png'),scale:'css'});
      await note.locator('.next').click();
      if(i===Number(m[3]))break;
    }
    await note.waitFor({state:'hidden'});
    if(await page.locator('.question [data-count-scale]:visible,.question [data-unit-stage]:visible').count())record.errors.push('動畫未擦除');
  }
  try{
    await page.goto('http://localhost/online-homework#demo');
    await page.locator('.question [data-check]').waitFor();
    await cycle('初次');
    const change=core.CONVERSIONS[q.tool+':'+q.unit];
    if(change){
      const reading=(q.tick-(q.start||0))*q.step;
      record.raw=reading;
      await cycle('再按');
      await page.locator('.calc input').fill(String(reading));
      await cycle('未提交');
      await page.locator('[data-check]').click();
      await page.locator('.feedback.try').waitFor();
      await cycle('判錯後');
    }else if(!run.model||args.has('--deep')){
      await cycle('再按');
      if(q.type==='choice'||q.type==='multi'){
        const wrong=q.options.findIndex((s,i)=>q.type==='choice'?i!==q.answer:!q.answers.includes(i));
        if(wrong!==-1){
          await page.locator('[data-option="'+wrong+'"]').click();
          await page.locator('[data-check]').click();
          await page.locator('.feedback.try').waitFor();
          await cycle('判錯後');
        }
      }
      if(round2&&q.tool==='fraction'){
        const count=core.partsToColour(q)===1?2:1;
        for(let i=0;i<count;i++)await page.locator('[data-part="'+i+'"]').press('Enter');
        await page.locator('[data-check]').click();
        await page.locator('.feedback.try').waitFor();
        await cycle('判錯後');
      }
      if(round2&&['order','match','sort'].includes(q.type)){
        const groups=q.type==='sort'?core.sortItems(q):null;
        const size=(groups||q.items||q.pairs).length;
        for(let i=0;i<size;i++){
          if(q.type==='order')await page.locator('[data-next="'+(size-1-i)+'"]').click();
          else if(groups){
            await page.locator('[data-item="'+i+'"]').click();
            await page.locator('[data-drop="'+((groups[i].group+1)%q.groups.length)+'"]').click();
          }else{
            await page.locator('[data-item="'+((i+1)%size)+'"]').click();
            await page.locator('[data-drop="'+i+'"]').click();
          }
        }
        await page.locator('[data-check]').click();
        await page.locator('.feedback.try').waitFor();
        await cycle('判錯後');
      }
      if(round2&&q.type==='fill'){
        const blanks=core.blanksOf(q);
        let wrong=false;
        for(const [i,blank] of blanks.entries()){
          if(q.bank){
            const buttons=page.locator('.tray button[data-word]:enabled');
            const words=await buttons.evaluateAll(nodes=>nodes.map(n=>n.dataset.word));
            const index=words.findIndex(w=>!blank.accept.includes(w));
            wrong ||= index>=0;
            await buttons.nth(Math.max(index,0)).click();
          }else{
            const guess=['1','2','3','4','5','6'].find(w=>!blank.accept.includes(w))||'99';
            await page.locator('input[data-input="'+i+'"]').fill(guess);
            wrong=true;
          }
        }
        if(wrong){
          await page.locator('[data-check]').click();
          await page.locator('.feedback.try').waitFor();
          await cycle('判錯後');
        }
      }
      if(await hasAttempt()){
        const guess=q.tool==='clock'?'3:15':String(q.answer==='1'?'2':'1');
        if(!core.partsRight(q,guess).every(Boolean)){
          await page.locator('.calc input').fill(guess);
          await page.locator('[data-check]').click();
          await page.locator('.feedback.try').waitFor();
          await cycle('判錯後');
        }
      }
    }
  }catch(e){
    record.errors.push(e.message.slice(0,180));await page.screenshot({path:local(key+'-error.png')}).catch(()=>{});
  }finally{await page.close()}
  return record;
}

async function main(){
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const seen=new Set();
 let last=Date.now();
 async function work(){
   while(true){
     let input=[];try{input=rows()}catch(e){if(!args.has('--watch'))throw e}
     const row=input.find(r=>!seen.has(keyOf(r))&&(!only||only.includes(r.id)));
     if(!row){
       if(!args.has('--watch')||fs.existsSync(local('stop'))||Date.now()-last>300000)return;
       await nap(2500);continue;
     }
     const key=keyOf(row);seen.add(key);
     const file=local('record-'+key+'.json');
     if(fs.existsSync(file)&&!args.has('--refresh')&&!args.has('--fresh-cloud')){
       const prev=read(file);
       const tested=!round2||prev.runs.some(u=>u.stage==='判錯後');
       if(tested&&(!args.has('--deep')||!prev.runs[0]?.model||prev.runs.length>1)&&!prev.errors.length&&prev.clientVersion===clientVersion()&&prev.runs.every(r=>!r.model||r.model===cloudVersion))continue;
     }
     const result=await test(browser,row);
     const archive=local('initial-'+key+'.json');
     if(!fs.existsSync(archive))save(archive,fs.existsSync(file)?read(file):result);
     save(file,result);
     console.log(row.id, result.runs[0]?.source,result.runs[0]?.steps.map(s=>s.caption+' '+s.formula).join('/'),...result.errors);
     last=Date.now();
   }
 }
 try{await Promise.all([work(),work(),work(),work()])}finally{await browser.close()}
}
if(!args.has('--report'))main().then(()=>process.exit()).catch(e=>{console.error(e);process.exit(1)});
// Require independently reviewed pedagogy for each observed vision plan.
// Tie judgments to the exact fixture and rendered cue text/quote, not an ID
// alone. If a later model run differs the previous judgment is not reused.
const ledgerFile=output('-review.json');
const reviews=()=>fs.existsSync(ledgerFile)?read(ledgerFile):{};
function signature(r){
 const run=r.runs[0];
 if(round2)return digest(JSON.stringify([r.fixture,r.runs.map(u=>[u.stage,u.source,u.steps.map(s=>[s.caption,s.formula,s.trial,s.trace,s.count]),u.ai?.map(s=>s.quote)])]));
 return digest(JSON.stringify([r.fixture,run?.steps.map(s=>[s.caption,s.formula]),run?.ai?.map(s=>s.quote)]));
}
const cueText=run=>run?.steps.map(s=>[s.caption,s.formula].filter(Boolean).join(' ')).join(' → ')||'';
function assess(row,r,ledger){
 const q=row.question;
 const flags=[],notes=[];
 const first=r?.runs[0], steps=first?.steps||[],text=cueText(first),source=first?.source;
 if(!r||r.errors.length||!source||!steps.length)return {verdict:'未驗完',reason:r?.errors.join('；')||'欠實機紀錄'};
 const after=r.runs.find(run=>run.stage==='判錯後');
 if(r.runs.some(u=>u.steps.some(s=>s.offscreen||s.covered||s.clipped)))flags.push('標記或卡片超出畫面或被遮住');
 if(first.model&&!first.ai?.length)flags.push('未收到可用讀圖計劃，改為本機提示');
 const marked=round2?r.runs.flatMap(run=>run.steps):steps;
 if(q.type==='choice'||q.type==='multi'){
   const selected=q.type==='choice'?[q.answer]:q.answers;
   if(marked.some(s=>s.option!=null&&selected.includes(+s.option)))flags.push('圈中正確選項');
 }
 if(q.type==='fill'){
   const answers=core.blanksOf(q).flatMap(b=>b.accept);
   if(marked.some(s=>s.bank&&answers.includes(s.bank)))flags.push('圈中詞庫正解');
 }
 if(first.model||round2){
   const review=ledger[signature(r)];
   if(!review){
     return {verdict:flags.length?'退修':'待判讀',reason:flags.join('；')||'本次畫面提示有改變，須重新判讀'};
   }
   (review.verdict==='退修'?flags:notes).push(review.reason);
 }
 if(!first.model&&Object.hasOwn(core.DIAGRAMS,q.tool)){
   const raw=(q.tick-(q.start||0))*q.step,unit=core.CONVERSIONS[q.tool+':'+q.unit];
   const by=steps.find(s=>s.count?.gaps);
   if(!by||steps.length<3)flags.push('未完整示範分格與讀數');
   if(!text.includes(String(q.step)))flags.push('欠每格讀數');
   const last=steps.at(-1);
   const sum=last.formula?.split('=')[0];
   if(sum&&/^[0-9.×÷+\-()]+$/.test(sum)){
     const value=core.evaluate(sum);
     if(!value||Number(value.n)/Number(value.d)!==raw)flags.push('讀數式與圖不一致');
   }
   if(q.tool==='ruler'&&last.formula===raw+'-0=?')flags.push('以終點數減零直接送出讀數');
   if(unit){
     if(!after||!r.runs.some(u=>u.stage==='未提交'))flags.push('欠延遲轉換測試');
     const required=raw+(unit.divisor?'÷'+unit.divisor:'×'+unit.multiplier)+'=?';
     if(r.runs.some(u=>u.stage!=='判錯後'&&cueText(u).includes(required)))flags.push('判錯前已揭示換算');
     if(after&&!cueText(after).includes(required))flags.push('判錯後未按原讀數換算');
     notes.push('分格、起點及讀數式已核對。提交原讀數後才提示換算');
   }else notes.push('已核對每格、指示位置與未完成讀數式');
 }else if(first.model||round2){
   // Non-instrument lessons have individual, evidence-bound decisions above.
 }else if(Object.hasOwn(core.UNIT_TASKS,q.tool)){
   const task=core.UNIT_TASKS[q.tool],end=steps.at(-1).formula;
   const expected=task.mixed?(q.major*task.factor)+'+'+q.minor+'=?':q.major+'×'+task.factor+'=?';
   if(end!==expected)flags.push('換算式或混合單位加法不符');
   else notes.push(task.mixed?'先換同一單位，再合併餘量':'列出單位關係，留下乘法讓學生完成');
 }else if(q.tool==='chart'){
   if(q.mode==='draw'){
     if(!/表格|列表/.test(text)||!/拖|拉|畫/.test(text))flags.push('欠從數據表拖動棒高的具體教法');
     else notes.push('先讀表格及刻度，再提示拖動棒高');
   }else{
     const names=Array.from(q.prompt.matchAll(/「([^」]+)」/g),m=>m[1]);
     if(names.some(n=>!text.includes(n)))flags.push('未定位各項目');
     if(/相差/.test(q.prompt)&&!/減/.test(text)||/合共/.test(q.prompt)&&!/加/.test(text)||/平均/.test(q.prompt)&&!/除/.test(text))flags.push('欠圖表計算關係');
     if(['bar','trend'].includes(q.chartKind)&&names.length){
       for(const name of names){
         const step=steps.find(s=>s.caption.startsWith(name));
         const i=q.bars.findIndex(b=>b.name===name);
         const trace=step?.trace?.match(/^M([\d.]+) 224 V([\d.]+)/);
         const x=48+380*(i+0.5)/q.bars.length;
         const y=34+190*(1-(q.bars[i]?.value||0)/core.chartTop(q));
         if(!trace||Math.abs(x-Number(trace[1]))>0.5||Math.abs(y-Number(trace[2]))>0.5)flags.push(name+' 引線沒有連上正確資料點');
       }
     }
     notes.push(/平均/.test(q.prompt)?'由圖例或刻度進入總和及項目數':'對應類別、刻度或圖例，讀數由學生完成');
   }
 }else if(q.tool==='fraction'){
   const den=Number(q.answer.split('/')[1]);
   if(!text.includes('1/'+q.parts)&&den!==q.parts)flags.push('把每格錯當作 1/'+den+'，實際應為 1/'+q.parts);
   else if(den!==q.parts&&!/換|等值|相同|同分母|放大|乘|幾格|分組|一組|幾份|擴分/.test(text))flags.push('尚未提示如何轉換成相等份數');
   else notes.push('單格份量和實際圖形分割相符，保留塗色動作');
 }else if(q.tool==='line'){
   if(q.from!=='0'&&text.includes('從 0 起'))flags.push('數線從 '+q.from+' 起，不能叫學生由零起');
   else if(!/逐格|數格|目標/.test(text))flags.push('只計每格，沒有教由起點數至目標');
   else notes.push('核對起點和間距，再由起點逐格移動');
 }else if(q.tool==='clock'){
   if(q.time%5&&!/小格|細格/.test(text))flags.push('非五分鐘整數，缺逐小格數分鐘');
   if(q.mode==='set'&&!/撥|移|調|拖|按/.test(text))flags.push('撥鐘題只有讀鐘提示，欠操作');
   notes.push('分開處理短針時數及長針分鐘');
 }else if(q.tool==='polygon'){
   if(!/圈住|標記|起點/.test(steps[0]?.caption||''))flags.push('兩步都圈整幅圖，未標起點');
   else notes.push('圈起點，指示沿邊數至返回起點');
 }else if(source.includes('試數')){
   const goal=Number(q.prompt.match(/(\d+)\s*隻腳/)?.[1]);
   const equation=steps.find(s=>/^\d+\+\d+=\d+$/.test(s.formula));
   const total=Number(equation?.formula.split('=')[1]);
   if(!goal||!total||goal===total)flags.push('試數沒有避開正確組合');
   else if((total>goal&&!text.includes('兔換成雞'))||(total<goal&&!text.includes('雞換成兔')))flags.push('換動方向不符');
   else notes.push('選錯開答案的試數，以腳數差異引導替換');
 }else if(source.includes('直式')){
   if(!/對齊個位/.test(text)||!/十位/.test(text))flags.push('直式欠位值提示');
   else notes.push('先對齊位值，處理借位或進位後讓學生接手');
 }else if(source.includes('分步')&&/[x□].*=/i.test(q.prompt)){
   if(!/[÷]/.test(text)||!/兩邊/.test(text))flags.push('移項後未處理係數');
   else notes.push('等式兩邊逆運算，未代填未知數');
 }else if(source.includes('分步')&&/麵粉/.test(q.prompt)&&/200-/.test(text))notes.push('乘、加、從原金額扣除的關係齊全');
 else {
   const review=ledger[signature(r)];
   if(!review)return {verdict:'待判讀',reason:'新本機提示需核對'};
   (review.verdict==='退修'?flags:notes).push(review.reason);
 }
 return {verdict:flags.length?'退修':'通過',reason:[...new Set(flags.length?flags:notes)].join('；')};
}
function report(){
 if(round2&&['repair','fresh'].some(f=>!fs.existsSync(path.join(doc,f+'.json'))))throw Error('第二輪缺題庫');
 const ledger=reviews();
 const all=rows().map(row=>{
   const key=keyOf(row),file=local('record-'+key+'.json'),archive=local('initial-'+key+'.json');
   const r=fs.existsSync(file)?read(file):null;
   if(!r)throw Error('先完成瀏覽器測試 '+row.id);
   const original=fs.existsSync(archive)?read(archive):r;
   const before=assess(row,original,ledger),after=assess(row,r,ledger);
   return {id:row.id,grade:row.grade,category:row.category,type:row.question.type,tool:row.question.tool,
     prompt:row.question.prompt,fixture:key,first:{...before,source:original?.runs[0]?.source,steps:original?.runs[0]?.steps},
     ...after,version:r?.clientVersion,runs:r?.runs||[]};
 });
 const count=(rows,key)=>rows.reduce((o,r)=>{const name=key(r);o[name]=(o[name]||0)+1;return o},{});
 const summary={total:all.length,first:count(all,r=>r.first.verdict),latest:count(all,r=>r.verdict),source:count(all,r=>r.runs[0]?.source||'未驗完'),askedAgain:all.filter(r=>r.runs.some(u=>u.stage==='再按')).length,afterWrong:all.filter(r=>r.runs.some(u=>u.stage==='判錯後')).length};
 if(round2){
   for(const [key,stage] of [['changedOnRepeat','再按'],['changedAfterWrong','判錯後']]){
     summary[key]=all.filter(r=>r.runs.some(u=>u.stage===stage&&cueText(u)!==cueText(r.runs[0]))).length;
   }
   summary.versions=count(all,r=>r.version);
 }
 save(output('.json'),{summary,questions:all});
 const line=(...items)=>'| '+items.map(x=>String(x??'').replace(/\|/g,'／').replace(/\n/g,' ')).join(' | ')+' |';
 const table=(set)=>set.map(r=>line(r.id,r.runs[0]?.source,r.first.verdict,r.verdict,r.reason,cueText(r.runs[0]),cueText(r.runs.find(u=>u.stage==='判錯後'))||'—')).join('\n');
 const failed=all.filter(r=>r.verdict!=='通過');
 const headline=['# 數學「AI 救救我」逐題檢查','','本頁評估按鈕實際顯示的提示。只使用測試題，Chrome 手機尺寸 390 × 844，關閉漸變，依次按「再教一步」並檢查擦除。試題及登入由測試資料提供，讀圖經平台的真實服務函式，未使用學生資料。每次相同圖片及服務版本可重用先前的真實回應。','','判準包括定位是否正確、能否從已知量引導至要求量、是否洩漏結果、刻度與運算是否吻合。畫面檢查不能證明學生學習成效。無法完成測試或提示已改變而尚未判讀的題目分開列出。未測試的作答狀態以「—」表示。','','**本輪共 '+summary.total+' 題**。初審 '+Object.entries(summary.first).map(([k,n])=>k+' '+n).join('、')+'。最新 '+Object.entries(summary.latest).map(([k,n])=>k+' '+n).join('、')+'。再按 '+summary.askedAgain+' 題，判錯後 '+summary.afterWrong+' 題。','','[逐步座標、算式與前後紀錄](hints.json) · [AI 樣本](questions.json) · [本機模板](questions-extra.json) · [補充邊界題](hints-edge-fixtures.json) · [課程補題](units.json) · [六題修訂](revised.json)','','## 初審實例','','[圈中正確選項](hints-before-P3-shapes-14-1.png) · [箭嘴指向填充正解](hints-before-P3-shapes-14-4.png) · [六等份誤作每份一半](hints-before-Edge101.png) · [非零起點數線](hints-before-Edge102.png)'];
 if(round2){
   headline[0]+='（第二輪）';
   const remote=all.filter(r=>r.runs.some(u=>u.model)).length;
   headline[2]='以 Chrome 手機尺寸 390 × 844、減少動態效果模式，依次按「再教一步」並檢查擦除。使用隔離試題及模擬登入，沒有讀取學生資料。本輪有 '+remote+' 題觸發讀圖服務，其餘由本機規則提供提示。';
   headline.splice(8,headline.length,
     '本輪以實際教學步驟是否能提示解法評分。再按時有 '+summary.changedOnRepeat+' 題的提示文字或算式改變，判錯後有 '+summary.changedAfterWrong+' 題改變。原樣重播仍可示範解法，但不代表已識別學生錯因。初審指目前每份題稿第一次實測，改動題幹會另建紀錄。',
     '','[逐步座標、算式與前後紀錄](hints-round2.json) · [修訂樣本](repair.json) · [新題](fresh.json) · [評語](hints-round2-review.json)');
   const tickets=Object.values(ledger).filter(v=>v.verdict==='退修');
   if(tickets.length)headline.push('','## 退修紀錄（含已替換題稿）','',line('題號','當時發現的問題','最新判讀'),line('---','---','---'),
      ...tickets.map(v=>line(v.id,v.reason,all.find(q=>q.id===v.id)?.reason||'已撤題')));
 }
 for(const [name,set] of [['待處理',failed],['通過',all.filter(r=>r.verdict==='通過')]]){
  if(!set.length)continue;
  headline.push('','## '+name,'',line('題號','來源','初審','最新','原因','首次提示','判錯後再按'),line(...Array(7).fill('---')),table(set));
 }
 fs.writeFileSync(output('.md'),headline.join('\n')+'\n');
 console.log(summary);
}
if(args.has('--report'))report();
