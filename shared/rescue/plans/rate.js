import {read,task,build,check} from './common.js';
export default function rate(p){
  const r=p.relation, get=id=>p.givens.find(g=>g.id===id);
  const steps=read(p);
  if(r.mode==='unitary'){
    const d=get(r.dist), t1=get(r.t1), t2=get(r.t2);
    steps.push(
      task('rate','place','已行的路程有多長？把卡放上去。',r.dist,'找單位是距離（公里／米）的卡。','例如行了 180 公里，放 180 公里。','先分清路程和時間。',{[r.t1]:'這是時間，不是路程。',[r.t2]:'這是時間，不是路程。'}),
      {...task('rate','count','每段代表 1 '+t1.unit+'，已行的路要分幾段？',t1.value,'看看已行的路用了多少時間。','例如行了 3 小時，分成 3 段。','時間有幾小時就分成幾段。'),start:1,max:12},
      {...task('rate','fill','先算 1 '+t1.unit+'行多少'+d.unit+'？',String(+d.value/+t1.value),'把 '+d.value+' 平均分成 '+t1.value+' 段。','例如 3 小時行 180 公里，1 小時行 60 公里。','先求單位時間的路程（速率）。'),key:'one',stage:'model'},
      {...task('rate','count','照這速率行 '+t2.value+' '+t2.unit+'，要有多少段？',t2.value,'目標時間是多少'+t2.unit+'就畫多少段。','例如行 5 小時，畫 5 段。','每段路程一樣長。'),start:+t1.value,max:20},
      build('rate',s=>[s.filled('one'),t2.value,d.value,t1.value,'×','÷','+'],s=>{
        const one=s.filled('one');
        return [one+'×'+t2.value,t2.value+'×'+one,d.value+'÷'+t1.value+'×'+t2.value,'('+d.value+'÷'+t1.value+')×'+t2.value];
      },'每段一樣長，圖上有多少段？','例如每小時 60 公里，行 5 小時，寫 60×5。',{[d.value+'×'+t2.value]:d.value+' 是 '+t1.value+' '+t1.unit+'的路程，不是 1 '+t1.unit+'！'}),
      check('rate','時間多了，路程合理嗎？核對單位。')
    );
    return steps;
  }
  if(r.mode==='two-segment'){
    const v1=get(r.v1), h1=get(r.h1), v2=get(r.v2), h2=get(r.h2);
    const p1=[v1.value+'×'+h1.value,h1.value+'×'+v1.value];
    const p2=[v2.value+'×'+h2.value,h2.value+'×'+v2.value];
    const forms=p1.flatMap(a=>p2.flatMap(b=>[a+'+'+b,b+'+'+a]));
    steps.push(
      {...task('rate','count','第一段每'+h1.unit+' '+v1.value+' '+r.distUnit+'，要畫幾段？',h1.value,'看看第一段行了多少'+h1.unit+'。','例如首 2 小時，畫 2 段。','每小時一段。'),seg:1,start:0,max:12},
      {...task('rate','count','第二段每'+h2.unit+' '+v2.value+' '+r.distUnit+'，再接幾段？',h2.value,'看看第二段行了多少'+h2.unit+'。','例如後 1 小時，接 1 段。','把兩段路程接起來。'),seg:2,start:0,max:12},
      build('rate',[v1.value,h1.value,v2.value,h2.value,'×','+'],forms,'先分別算兩段路程，再相加。','例如 80×2+60×1。',{[v1.value+'+'+v2.value]:'每段行了不只 1 小時，要乘時間！'}),
      check('rate','分別算兩段路程，再合起來檢查。')
    );
    return steps;
  }
  if(r.mode==='find-speed'){
    const d=get(r.dist), t=get(r.time);
    steps.push(
      task('rate','place','總路程是多少？放上圖的上方。',r.dist,'找距離（公里／米）的卡。','例如行了 12 公里，放 12 公里。','總路程要平均分給每個單位時間。',{[r.time]:'這是時間，不是路程。'}),
      {...task('rate','count','每段代表 1 '+t.unit+'，總路程分幾段？',t.value,'看看一共用了多少時間。','行了 3 小時，分成 3 段。','除以時間可得每小時路程。'),start:1,max:12},
      build('rate',[d.value,t.value,'÷','×','+'],[d.value+'÷'+t.value],'總路程平均分成 '+t.value+' 段。','例如 3 小時行 12 公里，寫 12÷3。',{[d.value+'×'+t.value]:'求每小時行多少，要把總路程分開。',[t.value+'÷'+d.value]:'總路程先寫，再除以時間。'}),
      check('rate','用速率乘時間，看能否還原總路程。')
    );
  }else if(r.mode==='find-distance'){
    const v=get(r.speed), t=get(r.time);
    steps.push(
      task('rate','place','每 1 '+t.unit+'行多少？放進一格。',r.speed,'找「每小時／每秒」的速率。','每小時 60 公里，一格放 60。','每格代表單位時間的路程。',{[r.time]:'這是時間，先放速率。'}),
      {...task('rate','count','一共行了多少'+t.unit+'？畫出對應格數。',t.value,'時間有多少'+t.unit+'就畫幾格。','行 3 小時畫 3 格。','總路程等於速率乘時間。'),start:1,max:12},
      build('rate',[v.value,t.value,'×','÷','+'],[v.value+'×'+t.value,t.value+'×'+v.value],'每格一樣長，乘上總時間。','例如每小時 60 公里行 3 小時，寫 60×3。',{[v.value+'+'+t.value]:'速率和時間不能直接相加。'}),
      check('rate','自己算一算，並核對距離單位。')
    );
  }else{
    // find-time
    const d=get(r.dist), v=get(r.speed);
    steps.push(
      task('rate','place','總路程是多少？放上上方。',r.dist,'找全程距離的卡。','例如全程 150 公里。','先確定全程有多長。',{[r.speed]:'這是速率，先放全程距離。'}),
      task('rate','place','每 1 '+r.timeUnit+'行多少？放進左格。',r.speed,'找速率的卡。','每小時 50 公里。','看總路程裏有多少個 1 小時的路程。',{[r.dist]:'這是總路程。'}),
      build('rate',[d.value,v.value,'÷','×','-'],[d.value+'÷'+v.value],'總路程除以每'+r.timeUnit+'路程。','例如 150 公里每小時 50 公里，寫 150÷50。',{[v.value+'÷'+d.value]:'總路程先寫，再除以速率。',[d.value+'×'+v.value]:'求需要多少時間，要把總路程分段。'}),
      check('rate','用時間乘速率，看是否等於總路程。')
    );
  }
  return steps;
}
