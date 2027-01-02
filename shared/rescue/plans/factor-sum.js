import {task,check,build} from './common.js';

export default function factorSum({relation:{n,factors}}){
  const steps=[];
  for(let d=1;d*d<=n;d++){
    const remainder=n%d;
    if(d>1)steps.push({...task('factorSum','fill',n+' 除以 '+d+'，餘數是多少？',String(remainder),
      '把總數按每組 '+d+' 個分，看看剩下多少。','例如 17 個每組 5 個，分到 3 組，剩 2 個。',
      '餘數比每組數量小。餘數為零才可配對。',{wrong:'用總數減去已分組的數目，試算餘下多少。'}),key:'rem'+d,d});
    if(!remainder)steps.push({...task('factorSum','fill',d+' 乘多少等於 '+n+'？',String(n/d),
      '總數固定，試用除法找另一個因數。','例如 2 × 7 ＝ 14，2 和 7 就配成一對。','整除時，除數和商都是因數。',
      {wrong:'把你填的數乘回去，是否等於原數？'}),d,key:'pair'+d});
  }
  steps.push({...task('factorSum','choose','再試下去，遇到重複的因數怎麼辦？','once',
    '每個不同的因數只算一次。','例如 25 的 5 × 5，兩個 5 是同一個因數。','把因數由小到大排好，可避免重複。',
    {twice:'把一對因數左右調轉，數字有改變嗎？'}),choices:[['once','同一個數只記一次'],['twice','每次遇到都記下']]});
  if(n>1)steps.push({...build('factorSum',[...factors.map(String),'+','×'],[factors.join('+')],
    '總和要把每個不同的因數加一次。','例如 10 的因數為 1、2、5、10，寫成 1+2+5+10。',
    {wrong:'逐一對照已找到的因數，檢查是否漏了、重複了或用錯符號。'}),allFactors:true});
  steps.push(check('factorSum','自己算出總和，檢查每個因數只用一次。'));
  return steps;
}
