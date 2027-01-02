import {task,check,build} from './common.js';
export default function balance({relation:r}){
  const sym=r.sym||'x';
  const steps=[];
  if(r.story){
    if(r.pair){
      const [a,b]=r.pair;
      steps.push({...task('balance','fill',r.story==='spend'?'這次買東西共花多少元？':'借出後原來的書還有多少本？',String(r.offset),r.story==='spend'?'看看每件價錢和件數。':'從原有數量扣除借出的數量。',r.story==='spend'?'例如每件 7 元，買 2 件花 14 元。':'例如 80 本借走 12 本，還有 68 本。','這個數量是下一步要用的已知數。'),key:'storyPart'});
    }
    const f=String(r.factor),o=String(r.offset),group=r.story==='perimeter';
    const base=r.factor===1?['x']:[f+'×x','x×'+f];
    const forms=group?['(x+'+o+')×2','('+o+'+x)×2','2×(x+'+o+')','2×('+o+'+x)']:base.flatMap(b=>!r.offset?[b]:r.op==='+'?[b+'+'+o,o+'+'+b]:[b+'-'+o]);
    const tokens=group?['x',o,'2','(',')','×','+']:['x',...(r.factor!==1?[f,'×']:[]),...(r.offset?[o,'+','-']:[])];
    steps.push({...build('balance',tokens,forms,'用題目中的數量關係，表示右邊的數。','例如每份 x 元，兩份另加 6 元，可寫 2×x+6。'),symbolic:true,ask:'用 x 砌出等號左邊的式子。'});
  }
  if(r.mode==='sub-unknown'){
    steps.push({...task('balance','choose',r.minuend+' 減去 '+sym+' 等於 '+r.right+'，怎樣求 '+sym+'？','sub','被減數分成「減數」和「差」兩部分。','例如 10 − □ = 4，那麼 □ = 10 − 4。','減數 ＝ 被減數 − 差。',{add:'把兩個數相加會比原本的 '+r.minuend+' 更大，減數不能大於被減數！'}),
      choices:[['sub',r.minuend+' − '+r.right],['add',r.minuend+' ＋ '+r.right]]});
    steps.push(check('balance','算一算 '+r.minuend+' − '+r.right+'，再代回原式驗算。'));
    return steps;
  }
  if(r.mode==='div'){
    if(r.offset){
      steps.push(task('balance','balance','怎樣讓左邊只剩 '+sym+' ÷ '+r.divisor+'？',r.undo,'兩邊必須做相同的相反運算。','例如 '+sym+'÷4＋5＝9，兩邊同減 5。','兩邊同時做相反運算，保持平衡。'));
      steps.push({...task('balance','fill','右邊現在是多少？',String(r.afterOffset),'跟著你在右盤做的運算計算。','例如 9 減 5 變成 4。','兩邊已同步運算。'),key:'afterOffset'});
    }
    steps.push({...task('balance','choose','左邊是 '+sym+' 除以 '+r.divisor+'，兩邊要做甚麼？','multiply','乘和除是相反運算，保持天平平衡。','例如 '+sym+'÷3=5，兩邊同乘 3。','兩邊同乘 '+r.divisor+' 可留下 1 個 '+sym+'。',{divide:'除以 '+r.divisor+' 會令 '+sym+' 變更小，應用相反運算！'}),
      choices:[['multiply','兩邊同乘 '+r.divisor],['divide','兩邊同除 '+r.divisor]]});
    steps.push(check('balance','自己求 '+sym+'，再代回原式驗算。'));
    return steps;
  }
  if(r.mode==='combine'){
    steps.push(
      {...task('balance','fill','把 '+sym+' 合起來：'+r.k1+sym+(r.op==='+'?'＋':'−')+r.k2+sym+' 是幾個 '+sym+'？',String(r.factor),'把 '+sym+' 前面的數相加或相減。','例如 2x + 3x = 5x，填 5。','先把相同的 '+sym+' 合起來。'),key:'combined'},
      {...task('balance','choose','要留下 1 個 '+sym+'，兩邊應怎樣做？','divide','看看合起來後有幾個 '+sym+'。','例如 5 個 x 共重 20，分成 5 份。','兩邊同除以 '+r.factor+'。',{multiply:'左邊已是乘法，要用相反運算除法！'}),
        choices:[['divide','同除 '+r.factor],['multiply','同乘 '+r.factor]]},
      check('balance','自己求 '+sym+'，再代回原式驗算。')
    );
    return steps;
  }
  if(r.mode==='grouped'){
    steps.push(
      {...task('balance','choose','左邊有 '+r.outer+' 組括號，第一步怎樣做？','divide','先消去括號外面的乘數，天平更簡單。','例如 2(x+4)=18，兩邊先同除 2。','兩邊同除以 '+r.outer+'。',{offset:'括號外還有 ×'+r.outer+'，先消去外面的倍數較容易。'}),
        choices:[['divide','兩邊先同除 '+r.outer],['offset','直接把右邊加減 '+r.offset]]},
      {...task('balance','fill','右邊 '+r.right+' ÷ '+r.outer+' 變成多少？',String(r.afterDiv),'計算右盤除以 '+r.outer+' 的結果。','例如 18 ÷ 2 = 9。','兩邊同步除後，右盤變成新的數。'),key:'afterDiv'},
      task('balance','balance','怎樣讓左邊只剩 1 個 '+sym+'？',r.undo,'兩邊必須做相同的相反運算。','例如 x＋5＝15，兩邊同減 5。','兩邊同時做相反運算，保持平衡。'),
      check('balance','自己求 '+sym+'，再代回原式驗算。')
    );
    return steps;
  }
  const {factor,offset,undo,right,afterOffset}=r;
  if(offset){
    steps.push(task('balance','balance','怎樣讓左邊只剩未知數那一項？',undo,'兩邊必須做相同的運算。','例如 x＋2＝9，兩邊都減 2。','兩邊同時做相反運算，才保持平衡。'));
    if(factor!==1)steps.push({...task('balance','fill','右邊現在是多少？',String(afterOffset??(Number(right)+(undo==='+'?Number(offset):-Number(offset)))),'跟着你在右盤做的運算計算。','例如右盤 9 加 2 變成 11。','兩邊都已經做了相同運算。'),key:'afterOffset'});
  }
  if(factor!==1)steps.push({...task('balance','choose','要留下 1 個 '+sym+'，兩邊應怎樣做？','divide','看看左邊有幾個相同的 '+sym+'。','例如 3 個相等盒子共重 15 克，分成 3 份。','兩邊同除以未知數的個數。'),
    choices:[['multiply','同乘 '+factor],['divide','同除 '+factor]]});
  steps.push(check('balance','自己求 '+sym+'，再代回原式驗算。'));
  return steps;
}
