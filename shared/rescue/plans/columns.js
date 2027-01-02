import {task,check} from './common.js';
export function analyzeColumns(a,b,op){
  const intA=a.replace('.',''), intB=b.replace('.','');
  const width=Math.max(intA.length,intB.length);
  const origA=Array.from({length:width},(_,c)=>+(intA.at(-1-c)||0));
  const origB=Array.from({length:width},(_,c)=>+(intB.at(-1-c)||0));
  if(op==='+'){
    let carry=0;
    const cols=[];
    for(let col=0;col<width;col++){
      const raw=origA[col]+origB[col]+carry;
      const next=raw>=10;
      cols.push({col,x:origA[col],y:origB[col],inCarry:carry,next,digit:raw%10});
      carry=next?1:0;
    }
    return {width,intA,intB,cols,finalCarry:carry,hasTwoLevels:false};
  }
  const work=origA.slice();
  const cols=[];
  const depth=Array(width).fill(0);
  for(let col=0;col<width;col++){
    const topBefore=work[col], y=origB[col];
    const needBorrow=topBefore<y;
    const mutations=[];
    if(needBorrow){
      let src=col+1;
      while(src<width&&work[src]===0)src++;
      if(src<width){
        work[src]-=1;
        depth[src]+=1;
        mutations.push({col:src,kind:'lend',val:work[src]});
        for(let k=src-1;k>col;k--){
          work[k]=9;
          depth[k]+=2;
          mutations.push({col:k,kind:'zero',mid:10,val:9});
        }
        work[col]+=10;
        depth[col]+=1;
        mutations.push({col,kind:'gain',val:work[col]});
      }
    }
    const digit=work[col]-y;
    cols.push({col,x:origA[col],topBefore,topAfter:work[col],y,needBorrow,digit,mutations});
  }
  return {width,intA,intB,cols,finalCarry:0,hasTwoLevels:depth.some(d=>d>=2)};
}

export function buildColumnSteps({a,b,op,dp=0},{board='columns',includeAlign=true,includeCheck=true}={}){
  const sum=op==='+', steps=[];
  if(dp>0&&includeAlign){
    steps.push({...task(board,'choose','小數直式加減時，要把甚麼對齊？','dot','相同數位要上下對齊。','例如 12.5 + 3.48，小數點要上下對齊。','對齊小數點，個位、十分位才會對齊。',{right:'小數位數不同時，靠右對齊會把不同數位加錯！'}),
      key:'align',choices:[['dot','小數點上下對齊'],['right','最右邊數字對齊']],alignStep:true});
  }
  const meta=analyzeColumns(a,b,op);
  const placeName=col=>{
    const rel=col-dp;
    if(rel<0)return ({[-1]:'十分',[-2]:'百分',[-3]:'千分'})[rel]||'小數';
    return ['個','十','百','千','萬','十萬'][rel]||'高';
  };
  for(const c of meta.cols){
    const {col}=c, place=placeName(col);
    if(!sum&&col===meta.width-1&&col>dp&&c.topBefore===0&&c.y===0)continue;
    if(sum){
      const common={col,carry:c.inCarry,place};
      steps.push({...task(board,'choose',place+'位要進位嗎？',c.next?'yes':'no',
        c.inCarry?'連同線上的小進位 1，合起來滿十嗎？':'這一位合起來滿十嗎？',
        '例如 7 加 5 滿十，要進位，在線上寫小 1。',
        c.next?'滿十，向前一位進 1（在線上寫小 1）。':'未滿十，不用進位。'),key:'c_'+col,...common,next:c.next});
      steps.push({...task(board,'digit',place+'位應填哪個數字？',String(c.digit),
        c.inCarry?'記得加上線上的小進位 1。':c.next?'滿十進 1 後，這一位寫個位數字。':'只看標示的這一欄。',
        '例如 4 加 9 得 13，線上進 1，這一位填 3。','算準這一位的數字。'),key:'d_'+col,...common,next:c.next});
    }else{
      const common={col,carry:c.topBefore!==c.x?1:0,place};
      if(col<meta.width-1){
        steps.push({...task(board,'choose',place+'位要借位嗎？',c.needBorrow?'yes':'no',
          c.topBefore!==c.x?'看刪去後上方的新數字，夠減嗎？':'上面的數夠減嗎？',
          '例如 7 減 8 不夠，刪去 7 上方寫 17，前一位少 1。',
          c.needBorrow?'不夠減，向左借 1 個十。':'夠減，不用借位。'),key:'c_'+col,...common,next:c.needBorrow});
      }
      steps.push({...task(board,'digit',place+'位應填哪個數字？',String(c.digit),
        c.needBorrow?'用上方的新數字 '+c.topAfter+' 減去 '+c.y+'。':c.topBefore!==c.x?'用刪去後上方的 '+c.topBefore+' 減去 '+c.y+'。':'只看標示的這一欄。',
        '例如 17 減 8，這一位填 9。','對照上方刪改後的數字相減。'),key:'d_'+col,...common,next:c.needBorrow});
    }
  }
  if(meta.finalCarry){
    steps.push({...task(board,'digit','最高位還要填甚麼？','1','看看線上左邊的小進位 1。','例如 9 加 6 得 15，十位填 1。','把線上的進位寫下來。'),
      key:'d_'+meta.width,col:meta.width,carry:1,place:'最高'});
  }
  if(includeCheck)steps.push(check(board,sum?'用減法驗算，再輸入答案。':'把差和減數相加，能還原嗎？'));
  return steps;
}

export default function columns({relation}){
  return buildColumnSteps(relation);
}
