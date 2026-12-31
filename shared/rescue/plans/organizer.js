import {task,check} from './common.js';
export default function organizer({relation:r}){
  const steps=[];
  if(r.chips?.length){
    steps.push({...task('organizer','organize','先選一張數字卡，試放到長條的整條或部分。','done','把題目中的數量分成「全部」和「各部分」。','例如總數放整條，已知部分放左段，要求的標「？」。','整理清楚各數量位置，容易看出加減乘除。'),stage:'model'});
  }
  steps.push({...task('organizer','choose','看看你整理的關係，題目要求整體還是部分？','ok','合起來求全部多用加或乘；從整體找部分或比較多用減或除。','先把各數的單位對齊，再決定運算。','確定關係後即可自己列式計算。'),
    choices:[['ok','求全部（合併／重複）'],['part','求其中一部分或相差']]});
  steps.push(check('organizer','按你整理的長條在計算紙列式計算，再檢查單位。'));
  return steps;
}
