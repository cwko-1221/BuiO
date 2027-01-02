import {read,task,build,check} from './common.js';
export default function remainder(p){
  const r=p.relation, get=id=>p.givens.find(g=>g.id===id);
  const total=get(r.all), cap=get(r.each);
  const a=total.value, b=cap.value, gu=r.groupUnit, iu=total.unit;
  const steps=read(p);
  steps.push(
    task('remainder','place','每'+gu+'可以裝或坐多少？把小卡放進去。',r.each,'找「每'+gu+'」後面的數量。','例如每盒裝 6 個，每盒放 6 個。','每'+gu+'的容量是分組標準。',{[r.all]:'這是全部數量。每'+gu+'裝得下這麼多嗎？'}),
    build('remainder',[a,b,'÷','×','-'],[a+'÷'+b],'把全部按每'+gu+'數量分組。','例如 25 人每車坐 12 人，寫 25÷12。',{[b+'÷'+a]:'要分組的是全部，哪個數先寫？',[a+'×'+b]:'全部已經知道，我們要分組。',[a+'-'+b]:'減一次只分了一'+gu+'。'})
  );
  steps.push(
    {...task('remainder','fill','最多可以裝滿或坐滿多少'+gu+'？（商）',String(r.q),'想想 '+b+' 乘多少最接近但不超過 '+a+'。','例如 19÷5，最多滿 3 組。','商代表滿組的數量。',{wrong:'用「商 × '+b+'」檢查，不能超過 '+a+'。'}),key:'quotient',stage:'model'},
    {...task('remainder','fill','分完滿組後，還餘下多少'+iu+'？（餘數）',String(r.rem),'全部減去滿組的總數。','例如 19 減去 3×5，餘下 4。','餘數必須比每組數量 '+b+' 小。',{wrong:'餘數要小於 '+b+'，用全部減去滿組總數。'}),key:'rem',stage:'model'}
  );
  if(r.askMode==='ceil'){
    if(r.rem>0){
      steps.push({...task('remainder','choose','餘下的 '+iu+' 怎麼辦？','add1','全部都要安排好，不能遺漏。','餘下 1 人也要再多 1 輛車。','餘下不足一組，仍需多加 1 '+gu+'。',{ignore:'題目要全部安排好，餘下的怎麼辦？',addr:'餘下的數是'+iu+'，不是'+gu+'數！'}),
        choices:[['ignore','不用理會'],['add1','再加 1 '+gu],['addr','按餘下數加那麼多'+gu]]});
    }else{
      steps.push({...task('remainder','choose','剛好分完，還需要多加 1 '+gu+'嗎？','no','看看圖中還有沒有餘下。','餘下 0 個就不用再加。','沒有餘下，不需多加。',{add1:'已經全部安排好，沒有餘下。'}),
        choices:[['no','不用，剛好滿'],['add1','要再加 1 '+gu]]});
    }
    steps.push(check('remainder','看着圖，一共最少需要多少'+gu+'？'));
  }else if(r.askMode==='floor'){
    steps.push({...task('remainder','choose','餘下的夠再湊滿 1 '+gu+'嗎？','no','比較餘下數量和每'+gu+'所需數量。','餘下 3 個但每盒要 8 個，不夠一盒。','餘數小於每組數量，不能湊滿一組。',{add1:'餘下數量少於 '+b+'，湊不滿一'+gu+'。'}),
      choices:[['no','不夠，不算滿'+gu],['add1','算多 1 '+gu]]});
    steps.push(check('remainder','看着圖，最多可以滿多少'+gu+'？'));
  }else{
    steps.push(check('remainder','題目問剩下多少'+iu+'，核對餘數。'));
  }
  return steps;
}
