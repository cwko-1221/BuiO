import {read,task,build,check} from './common.js';
export default function percent(p){
  const r=p.relation, get=id=>p.givens.find(g=>g.id===id);
  const whole=get(r.whole), pct=get(r.pct);
  const n=whole.value, pv=pct.value, u=whole.unit;
  const steps=read(p);
  steps.push(task('percent','place','哪個數量是 100%（原本的全部）？放上整條。',r.whole,'百分率是跟原本的總量比較的。','例如去年 200 人，200 人是 100%。','先找對 100% 對應的數量。',{[r.pct]:pv+'% 只是百分率，不是原本全部數量。'}));
  if(r.gridCount){
    steps.push({...task('percent','count','整條 100%，每格 '+r.stepPct+'%，要分成幾格？',String(r.gridCount),'用 100 除以 '+r.stepPct+'。','每格 10%，10 個 10% 是 100%。','分成等大格子，容易看出每格代表多少。'),start:1,max:20});
    if(r.mode==='dec'){
      steps.push({...task('percent','strike','減少了 '+pv+'%，點圖劃去對應的格數。',String(r.partGrids),'每格是 '+r.stepPct+'%，'+pv+'% 是幾格？','例如每格 10%，20% 是 2 格。','劃去減少的部分，剩下就是新的量。'),start:0,max:r.gridCount});
    }else{
      steps.push({...task('percent','paint',pv+'% 佔多少格？點圖標出對應格數。',String(r.partGrids),'每格是 '+r.stepPct+'%，'+pv+'% 是幾格？','例如每格 10%，30% 是 3 格。',r.mode==='inc'?'標出增加的百分率部分。':'標出題目所佔的百分率部分。'),start:0,max:r.gridCount});
    }
  }else{
    steps.push({...task('percent','choose',pv+'% 代表甚麼意思？','p_over_100','百分數是把整體分成 100 等份。','10% 是 100 份中的 10 份，不是 10 個。','先求出整體的 '+pv+'/100。',{p_items:pv+'% 是百分率，不是直接等於 '+pv+' '+u+'！'}),
      choices:[['p_over_100','整體分成 100 份中的 '+pv+' 份'],['p_items','直接等於 '+pv+' '+u]]});
  }
  if(r.mode==='inc'||r.mode==='dec'){
    const oneVal=r.gridCount&&r.partGrids>1&&(+n%r.gridCount===0)?String(+n/r.gridCount):null;
    if(oneVal){
      steps.push({...task('percent','fill','先算 1 格（'+r.stepPct+'%）是多少'+u+'？',oneVal,'把 '+n+' 平均分成 '+r.gridCount+' 格。','例如 200 分成 10 格，1 格是 20。','先求 1 格的量。'),key:'one',stage:'model'});
    }
    if(Number.isInteger(r.delta)){
      steps.push({...task('percent','fill',(r.mode==='inc'?'增加':'減少')+'的 '+pv+'% 是多少'+u+'？',String(r.delta),oneVal?'1 格的數量乘以 '+r.partGrids+' 格。':'用整體乘 '+pv+' 再除以 100。','例如 200 的 10% 是 20。','先算出變化的數量。'),key:'delta',stage:'model'});
    }
    const op=r.mode==='inc'?'+':'-';
    steps.push(build('percent',s=>[n,...(s.filled('delta')?[s.filled('delta')]:[]),pv,'100','+','-','×','÷'],s=>{
      const d=s.filled('delta');
      const forms=[n+op+n+'×'+pv+'÷100',n+op+pv+'×'+n+'÷100',n+'×'+(r.mode==='inc'?100+ +pv:100- +pv)+'÷100'];
      if(d)forms.unshift(n+op+d,...(op==='+'?[d+'+'+n]:[]));
      return forms;
    },r.mode==='inc'?'原本的數量加上增加的數量。':'原本的數量減去減少的數量。','例如原有 200，減少 20，寫 200−20。',{
      [n+'-'+pv]:pv+'% 是一部分的'+u+'，不是直接減 '+pv+'！',
      [n+'+'+pv]:pv+'% 是一部分的'+u+'，不是直接加 '+pv+'！'
    }));
  }else{
    // part or discount
    const forms=[n+'×'+pv+'÷100',pv+'×'+n+'÷100',n+'÷100×'+pv];
    if(r.gridCount&&+n%r.gridCount===0)forms.push(n+'÷'+r.gridCount+'×'+r.partGrids,r.partGrids+'×'+n+'÷'+r.gridCount);
    steps.push(build('percent',[n,pv,'100',...(r.gridCount?[String(r.gridCount),String(r.partGrids)]:[]),'×','÷','+','-'],forms,'求整體的 '+pv+'%，先分份再取份數。','例如 200 的 25%，寫 200×25÷100。',{
      [n+'-'+pv]:pv+'% 不是直接相減的數！',
      [n+'+'+pv]:pv+'% 不是直接相加的數！',
      [n+'×'+pv]:'別忘了「%」代表除以 100！'
    }));
  }
  steps.push(check('percent',r.mode==='inc'?'答案應該比 '+n+' 大還是小？':'答案應該比 '+n+' 小，檢查一下。'));
  return steps;
}
