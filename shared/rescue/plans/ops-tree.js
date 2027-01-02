import {task,check} from './common.js';
import {buildColumnSteps} from './columns.js?v=guide23';
import {buildMultiplySteps} from './multiply.js?v=guide23';
import {buildLongDivSteps} from './long-div.js?v=guide23';

export default function opsTree({relation:r}){
  const steps=[];
  let seenDecAlign=false;
  let endedWithCheck=false;

  for(let i=0;i<r.ops.length;i++){
    const op=r.ops[i], last=i===r.ops.length-1, prefix='st'+i+'_';
    if(op.choices.length>1){
      steps.push({...task('opsTree','choose','這條算式要先算哪一個部分？',op.correctChoice,op.reason,'括號最先，再乘除，最後加減；同級由左至右。',op.reason,op.mistakes),
        key:op.pickKey,stageIdx:i,mode:'pick',choices:op.choices});
    }
    if(op.fracRule){
      const fr=op.fracRule;
      steps.push({...task('opsTree','choose',fr.ask,fr.accept,fr.tip,fr.example,fr.why,fr.mistakes),
        key:op.ruleKey,stageIdx:i,mode:'frac',choices:fr.choices});
    }
    if(!r.isFrac&&op.sub){
      const {kind,relation}=op.sub;
      if(kind==='compact'){
        const glyph=relation.op==='-'?'−':relation.op;
        const expr=relation.a+' '+glyph+' '+relation.b;
        if(!last){
          const rawAsk='第'+(i+1)+'步：'+expr+' ＝ ？';
          const ask=rawAsk.length<=25?rawAsk:'算出第'+(i+1)+'步的結果是多少？';
          const tip=relation.op==='×'?'用乘數表算一算。':relation.op==='÷'?'想乘數表，'+relation.b+' 乘甚麼等於 '+relation.a+'？':'算準這一步，再繼續下一步。';
          const ex=relation.op==='×'?'例如 7 × 8 = 56。':relation.op==='÷'?'例如 48 ÷ 6 = 8。':'例如 6 + 7 = 13。';
          steps.push({...task('opsTree','fill',ask,op.val,tip,ex,'算好這一步後，把結果放回算式繼續。'),
            key:prefix+'val',stageIdx:i,subKind:'compact'});
        }else{
          const rawAsk='最後一步：算 '+expr+'，填答案！';
          const ask=rawAsk.length<=25?rawAsk:'完成最後一步直式，填寫答案！';
          steps.push({...check('opsTree',ask),stageIdx:i,subKind:'compact'});
          endedWithCheck=true;
        }
      }else if(kind==='columns'){
        const includeAlign=relation.dp>0&&!seenDecAlign;
        if(relation.dp>0)seenDecAlign=true;
        const subSteps=buildColumnSteps(relation,{board:'opsTree',includeAlign,includeCheck:last});
        for(const st of subSteps){
          steps.push({...st,subKey:st.key,key:st.key?prefix+st.key:undefined,stageIdx:i,subKind:'columns'});
        }
        if(last)endedWithCheck=true;
      }else if(kind==='multiply'){
        const subSteps=buildMultiplySteps(relation,{board:'opsTree',includeCheck:last,valStr:op.val});
        for(const st of subSteps){
          steps.push({...st,subKey:st.key,key:st.key?prefix+st.key:undefined,stageIdx:i,subKind:'multiply'});
        }
        if(last)endedWithCheck=true;
      }else if(kind==='long-div'){
        const subSteps=buildLongDivSteps(relation,{board:'opsTree',includeCheck:last,valStr:op.val});
        for(const st of subSteps){
          steps.push({...st,subKey:st.key,key:st.key?prefix+st.key:undefined,stageIdx:i,subKind:'long-div'});
        }
        if(last)endedWithCheck=true;
      }
      continue;
    }
    if(!last){
      const rawAsk='先算這一步：'+op.subExpr+' ＝ ？';
      const ask=rawAsk.length<=25?rawAsk:'先算這一步的結果是多少？';
      steps.push({...task('opsTree','fill',ask,op.val,'算好這部分後，結果會放回算式繼續算。','例如先算 (13+15)=28，再算外面。','把複雜算式一步步化簡。'),
        key:op.valKey,stageIdx:i,mode:'frac'});
    }
  }

  if(!endedWithCheck){
    steps.push({...check('opsTree','按最後一步算出答案'+(r.isFrac?'（約成最簡分數）':'')+'並檢查。'),
      stageIdx:r.ops.length-1,mode:'frac'});
  }
  return steps;
}
