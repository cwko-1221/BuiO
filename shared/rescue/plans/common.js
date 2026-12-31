export const task=(board,action,ask,accept,tip,example,why,mistakes={})=>({
  stage:'model',board,task:action,ask,accept,help:[ask,tip,example,why],mistakes
});
export function read(p){
  return [
    {...task('cards','tap','題目要我們找甚麼？點出那一句。','goal','找出問數量的句子。','例如「還有幾枝筆？」問的是餘下的筆。','這一句指出我們要求的數量。',{wrong:'這是資料。找找題目問哪個數量。'}),stage:'read'},
    {...task('cards','collect','點出有用的資料，連單位一起找。',p.givens.map(g=>g.id),'留意數字旁邊的單位。','例如「每盒 2 枝」，每份是 2 枝。','把數量和它代表的東西放在一起。',{wrong:'這部分說的是數量嗎？'}),stage:'read'}
  ];
}
export function build(board,tokens,forms,tip,example,mistakes={},partial){
  return {...task(board,'build','對照你的圖，砌出算式。',forms,tip,example,'每一段都要在算式中出現。',mistakes),tokens:typeof tokens==='function'?tokens:[...new Set(tokens)],partial,stage:'equation'};
}
export function check(board,ask){
  return {...task(board,'answer',ask,null,'在答案欄填寫，記得檢查單位。','例如 9 減 2，答案比 9 小。','請自行計算，再用圖核對。'),stage:'check'};
}
