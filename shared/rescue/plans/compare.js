import {read,task,build,check} from './common.js';
export default function compare(p){
  const {long,expression}=p.relation;
  return [...read(p),
    task('compare','place','哪一個數量較大？放到較長的一條。',long,'兩條從左邊同時開始。','例如 7 枝和 4 枝，7 枝要畫較長。','較大的數要配較長的條。',{wrong:'先看單位，再比較兩個數的大小。'}),
    task('compare','place','把另一張數量卡放到較短的一條。',long==='a'?'b':'a','找較小的數。','例如 9 比 5 大，5 是較短的條。','較小的數放在短條。'),
    task('compare','choose','相差的是圖中哪一段？','gap','把兩條一樣長的部分遮住。','例如兩枝筆對齊，看看哪裏伸出來。','多出來的尾段才是相差。',{all:'整條是全部，我們只要相差的部分。',same:'這一段兩人都有。哪一段只有一人有？'}),
    build('compare',[...p.givens.map(g=>g.value),'+','-'],[expression],'怎樣從長條留下多出的一段？','例如 9 本和 4 本，列式 9−4。',{wrong:'要找多出的一段，不是兩條合計。'}),
    check('compare','用你的答案和較小的數驗算。')];
}
