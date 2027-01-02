// Progress belongs to one exercise. No DOM, timers, answer key or network.
export class Session{
  constructor(plan,core,wrong=null){
    this.plan=plan;this.core=core;this.index=0;this.work=[];this.errors={};
    if(wrong!=null)this.diagnose(String(wrong));
  }
  get step(){return this.plan.steps[this.index]}
  get state(){return this.work[this.index]??={level:1,selected:[],tokens:[],message:''}}
  get factors(){return this.work[this.plan.steps.findIndex(s=>s.task==='divide')]?.result||[1,1]}
  filled(key){
    const idx=this.plan.steps.findIndex(s=>s.key===key);
    return idx>=0?this.work[idx]?.result:undefined;
  }
  get fractionValues(){
    const r=this.plan.relation,[i,j]=this.factors;
    return [r.m*i+'/'+(r.d*i),r.n*j+'/'+(r.e*j)];
  }
  get acceptable(){
    const s=this.step,r=this.plan.relation;
    if(typeof s.accept==='function')return s.accept(this);
    if(['strike','numerator'].includes(s.task)&&r.common)return String(s.accept*this.factors[s.row]);
    if(s.task==='build'&&r.common){
      const [a,b]=this.fractionValues;return r.op==='+'?[a+'+'+b,b+'+'+a]:[a+'-'+b];
    }
    if(s.task==='build'&&this.state.subtotal){
      const {sign,tail,left}=s.partial,v=this.state.subtotal;
      return sign==='+'?[v+'+'+tail,tail+'+'+v]:[left?v+'-'+tail:tail+'-'+v];
    }
    return s.accept;
  }
  get finished(){return this.step.stage==='check'}
  get last(){return this.work[this.index-1]?.result}
  get equation(){return this.work.find((w,i)=>this.plan.steps[i].task==='build'&&!this.plan.steps[i].symbolic&&w?.result)?.result}
  back(){if(this.index){this.index--;this.retry()}}
  retry(){this.work.length=this.index}
  complete(value){
    this.state.result=value;
    if(!this.finished)this.index++;
    return true;
  }
  help(){
    const w=this.state,s=this.step;
    if(this.finished){w.message=s.help[1];return}
    w.level=Math.min(4,w.level+1);
    w.message=s.help[w.level-1];
    if(w.level===4){w.assisted=true;w.gate=false;w.identify=false}
  }
  wrong(message){
    const w=this.state;
    this.errors[this.index]=(this.errors[this.index]||0)+1;
    this.help();
    if(w.level===2)w.message=message||this.step.mistakes.wrong||'對照圖中的位置，再試一次。';
    if(w.level===2&&!message&&!this.step.mistakes.wrong)w.message=this.step.help[1];
    if(!w.assisted&&['jump','choose'].includes(this.step.task))w.gate=true;
    return false;
  }
  attempt(input){
    const s=this.step,w=this.state;
    if(w.gate||this.finished)return false;
    if(s.task==='divide'){
      if(!input.every(i=>Number.isInteger(i)&&i>0))return this.wrong();
      const [i,j]=input,r=this.plan.relation;
      if(i*r.d!==j*r.e)return this.wrong('上面有 '+i*r.d+' 格，下面有 '+j*r.e+' 格。格數一樣嗎？');
      return this.complete(input);
    }
    if(s.task==='balance'){
      if(input[0]!==input[1])return this.wrong('天平斜了。左右要做相同的運算。');
      if(input[0]!==s.accept)return this.wrong('天平平衡了，但左邊多出的數消去了嗎？');
      return this.complete(s.accept);
    }
    if(s.task==='collect'){
      if(!s.accept.includes(input))return this.wrong();
      if(!w.selected.includes(input))w.selected.push(input);
      if(w.selected.length===s.accept.length)return this.complete(w.selected.slice());
      w.message='還有 '+(s.accept.length-w.selected.length)+' 項。';return false;
    }
    if(s.task==='build'){
      const exp=w.tokens.join('');
      if(w.needSubtotal){
        const v=this.core.evaluate(w.prefix);
        if(!v||!this.core.sameNumber(String(input),this.core.showNumber(v,true)))return this.wrong('先算剛才砌的第一步。');
        w.subtotal=String(input);w.needSubtotal=false;w.message='用你算出的數完成第二步。';w.level=1;return true;
      }
      if(s.allFactors){
        const terms=exp.split('+');
        if(terms.length===this.plan.relation.factors.length&&terms.sort((a,b)=>Number(a)-Number(b)).join('+')===this.acceptable[0])return this.complete(exp);
      }
      if(this.acceptable.includes(exp)&&(s.symbolic||this.core.evaluate(exp)))return this.complete(w.prefix?w.prefix+'；'+exp:exp);
      if(s.partial?.forms.includes(exp)&&!w.prefix){
        w.prefix=exp;w.tokens=[];w.needSubtotal=true;w.message='先算這一步，再砌第二步。';return true;
      }
      return this.wrong(s.mistakes[exp]||s.mistakes.wrong);
    }
    if(this.plan.kind==='organizer'&&input===s.accept){this.complete(input);if(this.finished)this.state.message='先試列式，對照題意再驗算。';return true}
    if(['paint','strike','count'].includes(s.task)&&input!==this.acceptable)return this.wrong((+input<+this.acceptable?'還少了。':'多了。')+s.help[1]);
    if(input===this.acceptable||(s.task==='fill'&&this.core.sameNumber(input,this.acceptable)))return this.complete(input);
    return this.wrong(s.mistakes[input]);
  }
  assist(){
    if(!this.state.assisted||this.finished)return;
    const s=this.step;
    if(['digit','fill'].includes(s.task)||this.state.needSubtotal)return;
    this.complete(s.task==='build'?this.acceptable[0]:this.acceptable);
  }
  diagnose(wrong){
    const {steps,relation:r,givens:g,kind}=this.plan;
    const equals=exp=>{const v=this.core.evaluate(exp);return v&&this.core.sameNumber(this.core.showNumber(v,true),wrong)};
    const sameVal=val=>this.core.sameNumber(String(val),wrong);
    const seedFill=(key,val)=>{const idx=steps.findIndex(s=>s.key===key);if(idx>=0&&idx<this.index)this.work[idx]={level:1,selected:[],tokens:[],message:'',result:String(val)};};
    const model=Math.max(0,steps.findIndex(s=>s.stage==='model'));
    const buildIdx=steps.findIndex(s=>s.task==='build');
    if(kind==='instrument'&&r.conversion){this.index=steps.findIndex(t=>t.accept==='conv');if(this.index<0)this.index=0;this.state.message='先核對刻度單位和作答單位。';return}
    if(kind==='remainder'){
      const chooseIdx=steps.findIndex(s=>s.task==='choose');
      if(chooseIdx>=0&&r.askMode==='ceil'&&r.rem>0&&sameVal(r.q)){this.index=chooseIdx;seedFill('quotient',r.q);seedFill('rem',r.rem);this.state.message='你算到坐滿的數量，還有餘下的未處理！';return}
      if(r.rem>1&&sameVal(r.q+r.rem)){this.index=chooseIdx>=0?chooseIdx:model;seedFill('quotient',r.q);seedFill('rem',r.rem);this.state.message='餘下的是個數或人數，不是組數！';return}
      if(chooseIdx>=0&&(r.askMode==='floor'||r.rem===0)&&sameVal(r.q+1)){this.index=chooseIdx;seedFill('quotient',r.q);seedFill('rem',r.rem);this.state.message='看看圖中餘下的數量，真的要再加一組嗎？';return}
      const a=g.find(x=>x.id===r.all).value, b=g.find(x=>x.id===r.each).value;
      if(equals(a+'-'+b)||equals(a+'×'+b)){this.index=model;this.state.message='先分清全部和每組容量。';return}
    }
    if(kind==='perimeter'){
      const a=+g.find(x=>x.id===r.length).value, b=+g.find(x=>x.id===(r.width||r.length)).value;
      if(sameVal(a*b)){this.index=model;this.state.message='你好像求了裏面的面積。圍欄或周界在哪裏？';return}
      if(r.shape!=='square'&&(sameVal(a+b)||sameVal(2*a+b)||sameVal(a+2*b))){this.index=model+1;this.state.message='你沒有把四條邊全部算進去！再標出對邊。';return}
    }
    if(kind==='area'){
      const a=+g.find(x=>x.id===r.length).value, b=+g.find(x=>x.id===(r.width||r.length)).value;
      const pVal=r.price?+g.find(x=>x.id===r.price).value:null;
      const areaVal=r.shape==='triangle'?a*b/2:a*b;
      if((r.shape==='rectangle'||r.shape==='square')&&(sameVal(2*(a+b))||(pVal&&sameVal(2*(a+b)*pVal)))){this.index=model;this.state.message='你好像算了四周的周界。面積是指哪裏？';return}
      if(r.shape==='triangle'&&sameVal(a*b)){this.index=model;this.state.message='三角形面積是長方形的一半，別忘了除以 2！';return}
      if(pVal&&sameVal(areaVal)){this.index=buildIdx;seedFill('area',areaVal);this.state.message='你算好了面積，還要乘每平方單位的價錢或數量！';return}
      if(pVal&&sameVal(areaVal+pVal)){this.index=buildIdx;seedFill('area',areaVal);this.state.message='每一平方米都要計算，不是只加一次！';return}
    }
    if(kind==='multiples'){
      const a=+g.find(x=>x.id===r.base).value, k=+g.find(x=>x.id===r.mult).value, m=r.offset?+g.find(x=>x.id===r.offset).value:0;
      const offIdx=steps.findIndex(s=>s.task==='choose');
      if(r.joint){
        if(sameVal(a*(k+1))){this.index=steps.findIndex(x=>x.key==='used');seedFill('other',a*k);seedFill('together',a*(k+1));this.state.message='合計之後，還發生了甚麼？';return}
        if(sameVal(a*k-m)||sameVal(a*k)){this.index=steps.findIndex(x=>x.key==='together');seedFill('other',a*k);this.state.message='留意兩個人各自原來的數量。';return}
        this.index=model;this.state.message='先找一份的數量，再看倍數。';return;
      }
      if(m&&sameVal(a*k)){this.index=offIdx;this.state.message='你算好了幾倍，還有多出或缺少的一段！';return}
      if(m&&(sameVal((a+m)*k)||sameVal((a-m)*k))){this.index=offIdx;this.state.message='尾數只在最後加減一次，不是每份都變！';return}
      if(m&&sameVal(r.sign==='+'?a*k-m:a*k+m)){this.index=offIdx;this.state.message='留意題目是「多」還是「少」！';return}
      if(sameVal(a+k+m)||sameVal(a+k)){this.index=model+1;this.state.message=k+' 是倍數（份數），不是直接相加的數量！';return}
    }
    if(kind==='percent'){
      const n=+g.find(x=>x.id===r.whole).value, pv=+g.find(x=>x.id===r.pct).value;
      if(sameVal(n-pv)||sameVal(n+pv)){this.index=model+1;this.state.message=pv+'% 是一部分的數量，不是直接加減 '+pv+'！';return}
      if((r.mode==='inc'||r.mode==='dec')&&sameVal(r.delta)){this.index=buildIdx;seedFill('delta',r.delta);this.state.message='這是變化的數量，題目問的是現在有多少！';return}
      if((r.mode==='inc'&&sameVal(n-r.delta))||(r.mode==='dec'&&sameVal(n+r.delta))){this.index=buildIdx;seedFill('delta',r.delta);this.state.message='再看題目是增加還是減少！';return}
    }
    if(kind==='rate'){
      if(r.mode==='unitary'){
        const d=+g.find(x=>x.id===r.dist).value, t1=+g.find(x=>x.id===r.t1).value, t2=+g.find(x=>x.id===r.t2).value;
        if(sameVal(d/t1)){this.index=buildIdx;seedFill('one',d/t1);this.state.message='這是 1 小時的路程，題目問行 '+t2+' 小時！';return}
        if(sameVal(d*t2)){this.index=model+1;this.state.message=d+' 是 '+t1+' 小時的路程，先求 1 小時行多少！';return}
      }
      if(r.mode==='two-segment'){
        const v1=+g.find(x=>x.id===r.v1).value, h1=+g.find(x=>x.id===r.h1).value, v2=+g.find(x=>x.id===r.v2).value, h2=+g.find(x=>x.id===r.h2).value;
        if(sameVal(v1*h1)||sameVal(v2*h2)){this.index=buildIdx;this.state.message='還有另一段路程未加上去！';return}
        if(sameVal(v1+v2)){this.index=model;this.state.message='每段行了不只 1 小時，先看看各有幾段！';return}
      }
    }
    const jump=steps.findIndex(s=>s.task==='jump');
    if(jump>=0){
      let prefix=g[0].value;
      for(let i=0;i<r.signs.length;i++){
        if(i&&equals(prefix)){this.index=jump+i*2;this.state.message='還有一次變化，從這裏繼續。';return}
        prefix+=r.signs[i]+g[i+1].value;
      }
    }
    if(r.mode==='change'){
      const [total,each]=r.expression.split(/[-×]/);
      if(equals(total+'-'+each)){this.index=model+1;this.state.message='買了幾件？再畫一次。';return}
    }
    if(r.mode==='equal'&&r.extra&&equals(r.expression.split('+')[0])){
      this.index=model+2;this.state.message='還有一項沒有算進去。';return;
    }
    if(r.mode==='share'&&['-','×'].some(op=>equals(r.expression.replace('÷',op)))){
      this.index=model;this.state.message='再分清全部和份數。';return;
    }
    if(r.common&&this.core.sameNumber(wrong,(r.m+(r.op==='+'?r.n:-r.n))+'/'+(r.d+(r.op==='+'?r.e:-r.e)))){
      this.index=model+2;this.state.message='兩條的每份大小相同嗎？';return;
    }
    if(jump>=0){
      for(let i=0;i<r.signs.length;i++){
        const changed=g[0].value+r.signs.map((op,j)=>(i===j?(op==='+'?'-':'+'):op)+g[j+1].value).join('');
        if(equals(changed)){this.index=jump+i*2;this.state.message='再判斷這一步的方向。';return}
      }
    }
    if(kind==='long-div'&&r.mode==='integer'&&r.stages?.length>1){
      const qStr=r.stages.map(st=>st.q).join('');
      const droppedZero=qStr.replace(/0/g,'');
      const zeroIdx=r.stages.findIndex(st=>st.q===0);
      if(zeroIdx>=0&&droppedZero!==qStr&&sameVal(droppedZero)){
        const targetStep=steps.findIndex(s=>s.key===r.stages[zeroIdx].qKey);
        if(targetStep>=0){this.index=targetStep;this.state.message='中間不夠除的那一位要補 0 佔位，不能跳過！';return}
      }
    }
    if(kind==='ops-tree'&&r.ops?.length>1){
      // Detect naive left-to-right ignoring brackets / multiplication precedence
      const flat=this.plan.text.replace(/[−–—－]/g,'-').replace(/[×*]/g,'×').replace(/[()[\]]/g,'').trim();
      const parts=flat.match(/\d+(?:\.\d+)?|[+-×÷]/g);
      if(parts&&parts.length>=5){
        let acc=parts[0];
        for(let i=1;i+1<parts.length;i+=2)acc='('+acc+parts[i]+parts[i+1]+')';
        if(equals(acc)&&!equals(r.expression)){
          this.index=0;this.state.message='留意運算次序：括號最先，再乘除，後加減！';return;
        }
      }
    }
    if(kind==='balance'&&!r.story){
      if(r.offset&&r.op){
        const wrongOp=r.op==='+'?'+':'-';
        const wrongExp=r.mode==='grouped'?'('+r.right+')÷('+r.outer+')'+wrongOp+'('+r.offset+')':
          r.mode==='div'?'(('+r.right+')'+wrongOp+'('+r.offset+'))×'+r.divisor:
          '(('+r.right+')'+wrongOp+'('+r.offset+'))÷('+r.factor+')';
        if(equals(wrongExp)){
          const balIdx=steps.findIndex(s=>s.task==='balance');
          if(balIdx>=0){this.index=balIdx;this.state.message='兩邊要做相反的運算，看看加號還是減號！';return}
        }
      }
    }
    if(kind==='unit-convert'){
      if(r.minor&&sameVal(String(r.major)+String(r.minor))){this.index=1;this.state.message='不能直接把兩個數拼在一起，要先乘進率換算！';return}
      for(const f of [10,100,1000]){
        if(f!==r.factor&&equals(r.major+'×'+f+(r.minor?'+'+r.minor:''))){this.index=0;this.state.message='再檢查 1 '+r.largeZh+' 等於多少 '+r.smallZh+'（進率）！';return}
      }
    }
    if(kind==='chicken-rabbit'){
      const diff=r.legs-r.heads*2;
      if(sameVal(diff)){this.index=Math.max(0,steps.findIndex(s=>s.task==='choose'));this.state.message='這是多出來的總腳數，每換 1 隻兔多 2 隻腳，別忘了除以 2！';return}
      if((r.ask==='rabbit'&&sameVal(r.hens))||(r.ask==='hen'&&sameVal(r.rabbits))){
        this.index=Math.max(0,steps.length-2);this.state.message='看清楚題目問的是雞還是兔的隻數！';return;
      }
    }
    if(r.expression){
      const inverse=r.expression.replace(/[+×÷-]/g,c=>({'+':'-','-':'+','×':'÷','÷':'×'})[c]);
      if(equals(inverse)){this.index=Math.max(0,steps.findIndex(s=>s.stage==='model'));this.state.message='再看看圖中數量的變化。';return}
      if(kind==='columns'||(!r.common&&!r.factor&&!['multiply','long-div','convert','unit-convert','ops-tree'].includes(kind)))for(const [unit,place] of [[1,'個'],[10,'十'],[100,'百']]){
        if(equals('('+r.expression+')+'+unit)||equals('('+r.expression+')-'+unit)){
          if(kind==='columns'){
            this.index=Math.max(0,steps.findIndex(s=>s.place===place));
            this.state.message='由'+place+'位開始，檢查進位或借位。';return;
          }
          this.index=steps.length-1;this.state.message='從'+place+'位檢查計算，留意進位或借位。';return;
        }
      }
    }
    this.state.message='我們一起再看一次。';
  }
}
