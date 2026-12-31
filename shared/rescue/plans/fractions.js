import {read,task,build,check} from './common.js';
export default function fractions(p){
  const {m,d,n,e,common,op}=p.relation;
  const steps=p.givens.length?read(p):[];
  const model=(action,ask,accept,tip,example,why,options={})=>steps.push({...task('fractions',action,ask,accept,tip,example,why),...options});
  for(const [row,num,den] of [[0,m,d],[1,n,e]])model('paint','在'+(row?'下':'上')+'面一條塗出 '+num+'/'+den+'。',String(num),'分母是總份數，分子是塗色份數。','例如 2/5，五格中塗兩格。','按分子塗色。',{row,max:den});
  model('divide','把兩條再分細，讓每格一樣大。',[common/d,common/e],'比較兩行現在的總格數。','例如二等份和三等份，都可分成六格。','分成共同的份數，每格才一樣大。');
  for(const row of [0,1])model('numerator','數一數'+(row?'下':'上')+'面有顏色的小格。',row?n:m,'只數有顏色的部分。','例如 1/2 分成六格，有三格塗色。','每份再分細，塗色格數也要跟着變。',{row});
  model('choose',p.givens.length?'要從第一條拿走，還是把兩段合起來？':'通分後應怎樣處理兩段？',op,'看原題的數量怎樣變。','例如剪走一段，從第一條劃去。','按題意合併或劃去相應的份數。');
  if(op==='-')model('strike','從上面劃去跟下方一樣多的格。',n,'只劃掉要拿走的份數。','例如拿走兩格，就劃兩格。','劃掉的格數要跟第二條塗色的一樣。',{row:1,max:120});
  steps.push(build('fractions',[],[],'每格大小相同，分母要改嗎？','例如 3/8 減去 1/8，寫 3/8−1/8。',{wrong:'每格代表幾分之一？只改塗色格數。'}),
    check('fractions','算出分子後，還可以約簡嗎？'));
  return steps;
}
