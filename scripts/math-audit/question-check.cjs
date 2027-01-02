'use strict';
// Compare an independent, human-readable solution key to the published marking
// behaviour. A changed question cannot inherit an earlier verdict.
const fs=require('node:fs');
const path=require('node:path');
const core=require('../../online-homework-app/public/js/core');
const dir=path.resolve(__dirname,'../../docs/math-audit');
function read(name,empty=[]){
  const file=path.join(dir,name+'.json');
  return fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):empty;
}
function write(name,content){
  const file=path.join(dir,'question-check'+name);
  fs.writeFileSync(file+'.new',content);
  fs.renameSync(file+'.new',file);
}
function testKey(row,review){
  const q=core.clean(row.question);
  if(!q)return {errors:['無法載入此題型'],checks:0};
  const errors=core.problems(q).filter(p=>p.level==='stop').map(p=>JSON.stringify(p));
  const k=review.expected;
  let checks=0;
  const check=(value,correct)=>{
    checks++;
    const score=core.markOf(q,[value]);
    if(correct? score!==1: score===1 || score===null)errors.push('作答 '+JSON.stringify(value)+' 得 '+String(score)+'，應'+(correct?'滿分':'不滿分'));
  };
  if(k===null)return {checks,errors:[...errors,'未能建立唯一答案']};
  check(k,true);
  switch(q.type){
    case 'choice':
      q.options.forEach((v,i)=>{if(i!==k)check(i,false)});
      break;
    case 'multi':
      for(let m=0;m<2**q.options.length;m++){
        const test=q.options.map((_,i)=>i).filter(i=>(1<<i)&m);
        if(test.length!==k.length||test.some(i=>!k.includes(i)))check(test,false);
      }
      break;
    case 'fill':
      for(const [i,blank] of core.blanksOf(q).entries()){
        for(const v of blank.accept)check(k.with(i,v),true);
        for(const v of q.extras||[])check(k.with(i,v),false);
      }
      break;
    case 'order':case 'match':case 'sort':
      k.forEach((choice,i)=>{
        for(let j=i+1;j<k.length;j++)if(k[j]!==choice)check(k.with(i,k[j]).with(j,choice),false);
      });
      break;
    case 'calc':
      if(q.expression){
        const x=core.evaluate(q.expression);
        if(!x||!core.sameNumber(core.showNumber(x,true),String(k)))errors.push('核對算式與獨立答案不符');
      }
      if(/最簡分數/.test(q.prompt)&&/^\d+\/\d+$/.test(k))check(k.split('/').map(x=>2*x).join('/'),false);
      check(String(Number(String(k).split('/')[0])+1),false);
      break;
    case 'tool':
      if(q.tool==='clock')check(k==='1:00'?'2:00':'1:00',false);
      else if(q.tool==='fraction'){
        for(let m=0;m<2**q.parts;m++){
          const selection=Array.from({length:q.parts},(_,i)=>i).filter(i=>(1<<i)&m);
          if(selection.length)check(selection,selection.length===k.length);
        }
      }
      else if(q.tool==='line')check(k?0:1,false);
      else check(String(Number(k)+1),false);
      break;
    default:errors.push('未覆蓋的題型 '+q.type);
  }
  return {checks,errors};
}
const audit=read('question-check-key');
const result=[];
for(const batch of ['repair','fresh-raw','more-raw','fresh']){
  const group=read(batch);
  for(const row of group){
    const reviewed=audit.find(x=>x.batch===batch && x.id===row.id);
    const item={batch,id:row.id,grade:row.grade,category:row.category,type:row.question.type,tool:row.question.tool};
    if(!reviewed||JSON.stringify(reviewed.sample)!==JSON.stringify(row)){
      result.push({...item,verdict:'待審',reason:'新題或內容變動，須重新核對。',checks:0});
      continue;
    }
    const {checks,errors}=testKey(row,reviewed);
    const {curriculum,expected,reason,verdict}=reviewed;
    result.push({...item,curriculum,expected,checks,errors,verdict:errors.length?'退修':verdict,reason});
  }
}
if(!result.length)throw new Error('未有題庫');
if(new Set(result.map(r=>r.batch+'/'+r.id)).size!==result.length)throw new Error('重複題號');
const titles=['通過','改善','退修','待審'];
const stats=rows=>[rows.length,...titles.map(t=>rows.filter(r=>r.verdict===t).length),rows.reduce((n,r)=>n+r.checks,0)];
const summary=['# 小學數學｜修訂題與新題獨立複驗','',
  '依[香港教育局小學數學科學習內容](https://www.edb.gov.hk/attachment/tc/curriculum-development/kla/ma/curr/pmc2017_tc_20261125.pdf)核對年級與學習單位。綜合是平台的跨範疇標籤。','',
  '日常貨幣情境按[香港金融管理局流通紙幣資料](https://www.hkma.gov.hk/chi/key-functions/money/hong-kong-currency/notes/)核對。圖形按題目資料核算，未包含畫面排版測試。新題原稿與定稿分列，兩者不相加計算獨立題數。','',
  '逐題核對題意、數量關係、單位、圖表、選項和預期作答，再把獨立答案和錯答交給平台判分。單選逐項測試，多選測試所有選項組合。錯答測試只要求不獲滿分。通過代表此樣本符合要求，改善代表建議編修，退修代表不宜原樣派發。','',
  '| 樣本 | 題數 | 通過 | 改善 | 退修 | 待審 | 判分次數 |','|---|---:|---:|---:|---:|---:|---:|'];
const final=result.filter(r=>!r.batch.endsWith('-raw'));
for(const [label,rows] of [['修訂題',result.filter(r=>r.batch==='repair')],['新題原稿',result.filter(r=>r.batch.endsWith('-raw'))],['新題定稿',result.filter(r=>r.batch==='fresh')],['修訂題與新題定稿',final]])summary.push('| '+label+' | '+stats(rows).join(' | ')+' |');
summary.push('','[逐題結果](question-check.json) · [判分對照及原題快照](question-check-key.json)','',
  '題型判分採用平台作答格式。選項與配對均從位置 0 起計，填充按空格順序，統計圖和度量讀數使用數字。','',
  '| 題庫 | 題號 | 單位 | 評審 | 核對與處理 |','|---|---|---|---|---|');
for(const r of result)summary.push('| '+[r.batch,r.id,r.curriculum||'—',r.verdict,[r.reason,...(r.errors||[])].join('。')].map(v=>String(v).replaceAll('|','﹨')).join(' | ')+' |');
write('.md',summary.join('\n')+'\n');
write('.json',JSON.stringify(result,null,2)+'\n');
console.log('定稿、通過、改善、退修、待審、判分次數',stats(final));
for(const r of result.filter(r=>r.errors?.length))console.warn(r.id,r.errors);
if(final.some(r=>['退修','待審'].includes(r.verdict))||result.some(r=>r.verdict==='待審'))process.exitCode=1;
