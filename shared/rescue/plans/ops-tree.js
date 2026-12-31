import {task,check} from './common.js';
export default function opsTree({relation:r}){
  const steps=[];
  for(let i=0;i<r.ops.length;i++){
    const op=r.ops[i], last=i===r.ops.length-1;
    if(op.choices.length>1){
      steps.push({...task('opsTree','choose','這條算式要先算哪一個部分？',op.correctChoice,op.reason,'括號最先，再乘除，最後加減；同級由左至右。',op.reason,op.mistakes),
        key:op.pickKey,choices:op.choices});
    }
    if(op.fracRule){
      const fr=op.fracRule;
      steps.push({...task('opsTree','choose',fr.ask,fr.accept,fr.tip,fr.example,fr.why,fr.mistakes),
        key:op.ruleKey,choices:fr.choices});
    }
    if(!last){
      steps.push({...task('opsTree','fill','先算這一步：'+op.subExpr+' ＝ ？',op.val,'算好這部分後，結果會放回算式繼續算。','例如先算 (13+15)=28，再算外面。','把複雜算式一步步化簡。'),key:op.valKey});
    }
  }
  steps.push(check('opsTree','按最後一步算出答案'+(r.isFrac?'（約成最簡分數）':'')+'並檢查。'));
  return steps;
}
