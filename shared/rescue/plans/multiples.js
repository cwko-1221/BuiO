import {read,task,build,check} from './common.js';
export default function multiples(p){
  const r=p.relation, get=id=>p.givens.find(g=>g.id===id);
  const base=get(r.base), mult=get(r.mult), off=r.offset?get(r.offset):null;
  const a=base.value, k=mult.value, m=off?.value;
  const steps=read(p);
  steps.push(
    task('multiples','place','哪個數量代表 1 份？放到 1 份的位置。',r.base,'看看「的幾倍」前面是誰的數量。','例如哥哥是小美的 3 倍，小美是 1 份。','先找對 1 份，才能按倍數複製。',{[r.mult]:'這是倍數（有多少份），不是 1 份的數量。',...(r.offset?{[r.offset]:'這是最後才加減的尾數，先找 1 份。'}:{})}),
    {...task('multiples','count','先不理尾數。目標有多少份？',k,'「幾倍」就是複製多少個一樣長的份。','例如 3 倍就畫 3 份。','倍數表示有多少個相同的 1 份。'),start:0,max:20}
  );
  if(r.joint){
    const other=String(+a*+k),sum=String(+other + +a);
    steps[3].ask='另一人有多少個相同的份？';
    steps.push(
      {...task('multiples','fill','另一人原來有多少'+base.unit+'？',other,'每份一樣多，數一數共有幾份。','例如每份 2 枝，3 份就是 6 枝。','倍表示有多少個相同的份。',{[+a + +k]:'倍數是份數，不能當成物件數相加。'}),key:'other'},
      {...task('multiples','fill','兩人原來合共有多少'+base.unit+'？',sum,'上面和下面兩行都要計。','例如甲有 2 枝，乙有 6 枝，共有 8 枝。','合併兩人原有的數量。',{[other]:'你只計了另一人，還有最初的一份。'}),key:'together'},
      {...task('multiples','choose','一起用掉的數量要怎樣處理？','once','「一起」表示兩人合計用掉這些。','例如合計用去 2 枝，只扣一次。','用掉後數量會減少。',{twice:'題目有說每人各用這麼多嗎？',add:'用掉後應比原來多還是少？'}),key:'used',choices:[['once','從合計數扣一次'],['twice','每人各扣一次'],['add','加上用掉的數量']]},
      build('multiples',[sum,m,a,k,other,'-','+','×','(',')','1'],[sum+'-'+m,other+'+'+a+'-'+m,a+'+'+other+'-'+m,a+'+'+a+'×'+k+'-'+m,a+'×'+k+'+'+a+'-'+m,'('+k+'+1)×'+a+'-'+m,a+'×('+k+'+1)-'+m],'用合計數和用去的數列式。','例如兩人共有 8 枝，用去 2 枝，寫 8−2。'),
      check('multiples','算出餘下的數量，再檢查是否比原來少。')
    );
    return steps;
  }
  if(off){
    const plus=r.sign==='+';
    steps.push({...task('multiples','choose','「'+(plus?'多':'少')+' '+m+' '+off.unit+'」應該怎樣畫？','tail','只'+(plus?'多':'少')+'一次，還是每份都變？','例如 3 倍多 4，先畫 3 份再接 1 段 4。','尾數只在最後加減一次。',{each:'如果每份都'+(plus?'加':'減')+'，一共會變很多次！',opposite:plus?'「多」應該變長還是變短？':'「少」應該變短還是變長？'}),
      key:'offStep',choices:[['each','每份都'+(plus?'多 ':'少 ')+m],['tail',plus?'最後接一小段 '+m:'從最後扣去 '+m],['opposite',plus?'從最後扣去 '+m:'最後接一小段 '+m]]});
  }
  if(r.askTotal){
    steps.push({...task('multiples','choose','題目問「合共」，要包括圖中哪幾行？','both','兩人合起來，上下兩行都要算進去。','上面 1 份加上下面 '+k+' 份。','合共等於兩人的數量相加。',{onlyTarget:'只算下面一行只有一人的數量，別忘了上面 1 份！'}),
      choices:[['both','上面 1 份 ＋ 下面全部'],['onlyTarget','只算下面那一行']]});
  }
  const prod=[a+'×'+k,k+'×'+a];
  let forms=prod.slice();
  if(off){
    forms=r.sign==='+'?prod.flatMap(x=>[x+'+'+m,m+'+'+x]):prod.map(x=>x+'-'+m);
    if(r.askTotal){
      forms=r.sign==='+'?[...forms.map(x=>x+'+'+a),...forms.map(x=>a+'+'+x),a+'×('+k+'+1)+'+m]:[...forms.map(x=>x+'+'+a),...forms.map(x=>a+'+'+x)];
    }
  }else if(r.askTotal){
    forms=[...prod.map(x=>x+'+'+a),...prod.map(x=>a+'+'+x),a+'×'+(+k+1),(+k+1)+'×'+a];
  }
  const mistakes={};
  if(off){
    mistakes[a+'+'+k+'+'+m]=k+' 是倍數（份數），不是直接相加的數量！';
    mistakes['('+a+'+'+m+')×'+k]='尾數只計一次，不是每份都加！';
    mistakes[k+'×('+a+'+'+m+')']='尾數只計一次，不是每份都加！';
    mistakes[a+'×'+k]='算好了幾倍，還有尾數未算！';
    mistakes[k+'×'+a]='算好了幾倍，還有尾數未算！';
  }else{
    mistakes[a+'+'+k]=k+' 是倍數（份數），不是直接相加！';
  }
  steps.push(build('multiples',[a,k,...(m?[m]:[]),'+','-','×'],forms,'先寫幾份的乘法，再處理尾數。','例如 1 份 8 張，3 倍多 4 張，寫 8×3+4。',mistakes,off&&!r.askTotal?{forms:prod,tail:m,sign:r.sign,left:true}:null));
  steps.push(check('multiples','先乘後加減，核對答案和單位。'));
  return steps;
}
