import {task,check} from './common.js';
export function buildLongDivSteps(r,{board='longDiv',includeCheck=true,valStr=null}={}){
  const steps=[];
  const divB=r.divB||r.newB||r.b;
  const stages=r.stages||[];
  const hasDot=r.dotAfterDigit>=0;

  if(r.mode==='decimal-shift'){
    steps.push(
      {...task(board,'choose','除數是小數，兩邊要同時乘以多少？','factor','把除數變成整數，商不變。','例如 ÷0.4，兩邊同乘 10 變成 ÷4。','被除數和除數同乘 '+r.factor+'，商不變。',{wrong:'只改除數不改被除數會令商變錯，兩邊要同乘！'}),
        key:'factor',choices:[['factor','兩邊同乘 '+r.factor],['wrong','只把除數乘 '+r.factor]],phase:'shift'},
      {...task(board,'fill','同乘 '+r.factor+' 後，新的被除數是？',String(r.newA),'把 '+r.a+' 的小數點向右移 '+r.shift+' 位。','例如 1.25 同乘 10 變成 12.5。','被除數也要同步移位。'),key:'shifted',phase:'shift'}
    );
  }

  if(r.mode==='decimal-dividend'||(r.mode==='decimal-shift'&&hasDot)){
    steps.push({
      ...task(board,'choose','商的小數點應放在哪裏？','align','商的小數點與被除數的小數點上下對齊。','例如 12.6 ÷ 3，商的小數點對齊 12.6 的小數點。','對齊小數點，逐位按整數長除法計算。',{end:'不能放到最尾，要跟被除數的小數點對齊！'}),
      key:'aligned',choices:[['align','與被除數的小數點上下對齊'],['end','全部除完後放到最尾']]
    });
  }

  if(!stages.length){
    const target=r.mode==='decimal-shift'?r.newA+' ÷ '+r.newB:r.a+' ÷ '+r.b;
    if(includeCheck)steps.push(check(board,'算 '+target+'，用乘法驗算後填答。'));
    else steps.push({...task(board,'fill','算出這一步的商是多少？',String(valStr),'計算 '+target+'。','用乘法驗算：商 × 除數 = 被除數。','求出這一步結果後繼續下一步。'),key:'res'});
    return steps;
  }

  for(let i=0;i<stages.length;i++){
    const st=stages[i], last=i===stages.length-1;
    if(st.q===0&&!last){
      steps.push({...task(board,'fill',st.cur+' 除以 '+divB+' 不夠除，商寫甚麼？','0','不夠除時一定要補 0 佔位。','例如 856÷8，十位 5 不夠除 8，商寫 0。','不夠除要寫 0，不能跳過這一位！'),key:st.qKey,stageIdx:i});
    }else if(st.q===0&&last){
      steps.push({...task(board,'choose','最後一位不夠除，商的這一位應怎樣？','zero','不夠除必須補 0 佔位，否則位值會錯。','例如 420 ÷ 6，十位商 7 後個位要補 0。','這一位要補 0 佔位。',{skip:'如果不寫 0，前面的數位就會錯位！'}),
        key:st.qKey,choices:[['zero','補 0 佔位'],['skip','不用寫，空着即可']],stageIdx:i});
    }else{
      steps.push(
        {...task(board,'fill',divB+' 乘甚麼最接近 '+st.cur+'（不超過）？',String(st.q),
          '背一背 '+divB+' 的乘數表，找乘積最接近 '+st.cur+' 但不大於 '+st.cur+' 的數。',
          '例如 4 乘甚麼最接近 21？4×5=20 最接近，4×6=24 超過了，所以商 5。',
          '找到最接近但不超過 '+st.cur+' 的倍數就是這一位的商。'),key:st.qKey,stageIdx:i},
        {...task(board,'fill','相乘：'+divB+' × '+st.q+' ＝ ？',String(st.prod),
          '用除數 '+divB+' 乘以剛才填的商 '+st.q+'。',
          '例如 4 × 5 = 20，寫在 21 下面準備相減。',
          '算出乘積寫在下方，用來求餘數。'),key:st.mKey,stageIdx:i},
        {...task(board,'fill','相減：'+st.cur+' − '+st.prod+' 餘下多少？',String(st.rem),
          '用 '+st.cur+' 減去 '+st.prod+'，餘數一定比除數 '+divB+' 小。',
          '例如 21 − 20 = 1（1 < 4）。',
          last?'算出最後餘數並檢查是否小於除數。':'算出餘數後把下一位數字落下來。'),key:st.rKey,stageIdx:i}
      );
    }
  }

  if(includeCheck){
    const lastSt=stages.at(-1);
    const finalPrompt=r.quotientOnly
      ? '直式完成（餘 '+lastSt.rem+'），只把商填入答案！'
      : hasDot
        ? '直式完成，看商和小數點位置填答案！'
        : '直式完成（餘數 '+lastSt.rem+'），把商填入答案！';
    steps.push({...check(board,finalPrompt),stageIdx:stages.length-1});
  }
  return steps;
}

export default function longDiv({relation:r}){
  return buildLongDivSteps(r);
}