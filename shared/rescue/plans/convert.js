import {task,check} from './common.js';
export default function convert({relation:r}){
  const steps=[];
  if(r.mode==='expand'){
    steps.push(
      {...task('convert','fill','分母由 '+r.den+' 變成 '+r.targetDen+'，乘了多少？',String(r.factor),'算 '+r.targetDen+' ÷ '+r.den+'。','例如分母由 5 變 15，乘了 3。','擴分時分母乘幾，分子也要乘幾。'),key:'factor'},
      {...task('convert','choose','分子 '+r.num+' 應怎樣變，分數大小才不變？','mul','分子和分母要做相同倍數的乘法。','2/5 擴成 ?/15，分子 2 也要乘 3。','分子分母同乘一個不為 0 的數，分數值不變。',{add:'加上差額會改變分數大小，要用乘法！',keep:'分母變了分子不變，分數會變小！'}),
        choices:[['mul','同乘 '+r.factor],['add','加上 '+(r.targetDen-r.den)],['keep','維持 '+r.num+' 不變']]},
      check('convert','算出新的分子，填入答案。')
    );
  }else if(r.mode==='reduce'){
    steps.push(
      {...task('convert','fill','分子 '+r.num+' 和分母 '+r.den+' 的最大公因數是多少？',String(r.factor),'找一個最大的數，能同時整除 '+r.num+' 和 '+r.den+'。','例如 6/15 的最大公因數是 3。','分子分母同除以最大公因數即得最簡分數。'),key:'factor'},
      check('convert','分子和分母同除以 '+r.factor+'，寫出最簡分數。')
    );
  }else if(r.mode==='improper-to-mixed'){
    steps.push(
      {...task('convert','choose',r.fromText+' 化帶分數，第一步怎樣做？','div','每 '+r.den+' 份湊成 1 個整體。','例如 7/3：7÷3=2 餘 1，寫成 2 又 1/3。','用分子除以分母，商是整數，餘數是新分子。',{sub:'只減一次不一定夠，用除法找全部整數部分。',mul:'相乘會令數更大，要把分子按分母分組！'}),
        choices:[['div','分子除以分母（'+r.num+' ÷ '+r.den+'）'],['sub','分子減分母'],['mul','分子乘分母']]},
      {...task('convert','fill','商（整數部分）是多少？',String(Math.floor(r.num/r.den)),'算 '+r.num+' ÷ '+r.den+' 最多商多少。','例如 11÷4 最多商 2。','商就是帶分數前面的整數部分。'),key:'whole'},
      check('convert','寫出整數與餘數作分子，再檢查約分。')
    );
  }else if(r.mode==='mixed-to-improper'){
    steps.push(
      {...task('convert','fill','整數 '+r.whole+' 等於多少個 1/'+r.den+'？',String(r.whole*r.den),'每個 1 等於 '+r.den+' 個 1/'+r.den+'，用 '+r.whole+'×'+r.den+'。','例如 2 又 1/3，整數 2 等於 6 個 1/3。','把整數化成同分母份數。'),key:'wholeParts'},
      check('convert','把整數的份數加上原本分子 '+r.num+'，分母維持 '+r.den+'。')
    );
  }else if(r.mode==='frac-to-dec'){
    steps.push(
      {...task('convert','choose',r.fromText+' 化小數，應怎樣計算？','div','分數線代表除法。','例如 3/4 = 3 ÷ 4 = 0.75。','分子除以分母即可化為小數。',{rev:'是分子除以分母，不是分母除以分子！',mul:'分數線是除號，不是乘號！'}),
        choices:[['div','分子除以分母（'+r.num+' ÷ '+r.den+'）'],['rev','分母除以分子'],['mul','分子乘分母']]},
      check('convert','算出除法結果，寫成小數。')
    );
  }else if(r.mode==='dec-to-frac'){
    steps.push(
      {...task('convert','choose',r.fromText+' 有 '+r.dp+' 位小數，分母先寫多少？',String(r.pow),'1 位小數分母 10，2 位 100，3 位 1000。','例如 0.15 有 2 位小數，先寫 15/100。','小數位數決定 10 的次方作分母。',{10:'數一數小數點後面有幾位數字！',100:'數一數小數點後面有幾位數字！',1000:'數一數小數點後面有幾位數字！'}),
        choices:[['10','10'],['100','100'],['1000','1000']]},
      check('convert','寫成分數後，記得約成最簡分數。')
    );
  }else if(r.mode==='pct-to-dec'){
    steps.push(
      {...task('convert','choose','百分數化小數，小數點向哪移？','left','% 代表除以 100，數值變小。','例如 45% = 0.45。','去掉 %，小數點向左移。',{right:'去掉 % 要除以 100，數值應變小！',stay:'去掉 % 必須除以 100，小數點位置會改變！'}),
        choices:[['left','向左移（除以 100）'],['right','向右移（乘以 100）'],['stay','小數點不動']]},
      {...task('convert','fill','除以 100，小數點要移動幾位？','2','100 有兩個 0，所以移 2 位。','例如 35% 左移 2 位變成 0.35。','除以 100 小數點向左移 2 位。'),key:'shift'},
      check('convert','去掉 % 並把小數點左移 2 位，填入答案。')
    );
  }else if(r.mode==='dec-to-pct'){
    steps.push(
      {...task('convert','choose','小數化百分數，小數點向哪移？','right','加上 % 等於除以 100，所以數字要乘 100 補回。','例如 0.15 = 15%。','小數點向右移並加上 %。',{left:'數字乘以 100，小數點要向右移！',stay:'加上 % 前必須先把原數乘以 100！'}),
        choices:[['right','向右移，再加 %'],['left','向左移，再加 %'],['stay','不動，直接加 %']]},
      {...task('convert','fill','乘以 100%，小數點要向右移幾位？','2','100 有兩個 0，所以向右移 2 位。','例如 0.15 右移 2 位變成 15%。','小數化百分數要右移 2 位。'),key:'shift'},
      check('convert','把小數點右移 2 位，寫出百分數。')
    );
  }else if(r.mode==='frac-to-pct'){
    steps.push(
      {...task('convert','choose','分數化百分數，要把分數怎樣運算？','mul100','乘以 100% 即把數化成百分之幾。','例如 3/20 × 100% = 15%。','把分數乘以 100 再加上 %。',{div100:'要乘以 100%，不是除以 100！',add100:'不是加 100，是乘以 100%！'}),
        choices:[['mul100','乘以 100%'],['div100','除以 100'],['add100','加上 100']]},
      check('convert','算一算 '+r.fromText+' × 100，寫出百分數。')
    );
  }else if(r.mode==='pct-to-frac'){
    steps.push(
      {...task('convert','choose','百分數 '+r.fromText+' 化分數，分母先寫多少？','100','百分數就是分母為 100 的分數。','例如 35% = 35/100 = 7/20。','先把 % 寫成分母 100，再約簡。',{10:'「百」分數的分母是 100，不是 10。',1000:'「百」分數的分母是 100，不是 1000。'}),
        choices:[['100','100'],['10','10'],['1000','1000']]},
      check('convert','把分數約成最簡分數後作答。')
    );
  }
  return steps;
}
