import {task,check} from './common.js';
export default function columns({relation:{a,b,op,dp=0}}){
  const sum=op==='+',steps=[];
  if(dp>0){
    steps.push({...task('columns','choose','小數直式加減時，要把甚麼對齊？','dot','相同數位要上下對齊。','例如 12.5 + 3.48，小數點要上下對齊。','對齊小數點，個位、十分位才會對齊。',{right:'小數位數不同時，靠右對齊會把不同數位加錯！'}),
      choices:[['dot','小數點上下對齊'],['right','最右邊數字對齊']],alignStep:true});
  }
  const intA=a.replace('.',''), intB=b.replace('.','');
  let carry=0;
  const width=Math.max(intA.length,intB.length);
  const placeName=col=>{
    const rel=col-dp;
    if(rel<0)return ({[-1]:'十分',[-2]:'百分',[-3]:'千分'})[rel]||'小數';
    return ['個','十','百','千','萬','十萬'][rel]||'高';
  };
  for(let col=0;col<width;col++){
    const x=+(intA.at(-1-col)||0),y=+(intB.at(-1-col)||0);
    const raw=sum?x+y+carry:x-y-carry;
    const next=sum?raw>=10:raw<0;
    const place=placeName(col);
    const common={col,carry,place};
    if(sum||col<width-1)steps.push({...task('columns','choose',place+'位要'+(sum?'進位':'借位')+'嗎？',next?'yes':'no',
      sum?'這一位合起來滿十嗎？':carry?'扣去已借的數後，還夠減嗎？':'上面的數夠減嗎？',sum?'例如 7 加 5 滿十，要進位。':'例如 3 減 6 不夠，要借一個十。',
      sum?(next?'滿十，要進一位。':'未滿十，不用進位。'):(next?'不夠減，向左借一個十。':'夠減，不用借位。')), ...common});
    steps.push({...task('columns','digit',place+'位應填哪個數字？',String((raw+10)%10),next&&!sum?'借來的一個十相當於十個一。':carry?'記得上一位的進位或借位。':'只看標示的這一欄。',sum?'例如 8 加 5，個位填 3。':'例如 12 減 5，個位填 7。','試把這一位拆成小步計算。'),...common,next});
    carry=+next;
  }
  if(carry)steps.push({...task('columns','digit','最高位還要填甚麼？','1','看看左邊的進位。','例如 9 加 6，十位填 1。','把進位記下。'),col:width,carry,place:'最高'});
  steps.push(check('columns',sum?'用減法驗算，再輸入答案。':'把差和減數相加，能還原嗎？'));
  return steps;
}
