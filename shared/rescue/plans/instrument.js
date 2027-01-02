import {task,build,check} from './common.js';
export default function instrument({relation:r}){
  const steps=[];
  if(r.tool==='ruler'){
    if(r.endVal!=null&&r.startVal>0){
      steps.push(
        {...task('instrument','fill','看題圖間尺，物件左端對齊哪個刻度？',String(r.startVal),'看題圖虛線指着的左端起點數字。','例如鉛筆左端對齊 3 厘米，填 3。','記下起點刻度，不能當作 0。'),key:'startVal',toolCue:'pointer'},
        {...task('instrument','fill','物件右端（終點）對齊哪個刻度？',String(r.endVal),'看題圖右端虛線指着的刻度數字。','例如筆尖對齊 15 厘米，填 15。','終點刻度減起點刻度就是長度。'),key:'endVal',toolCue:'pointer'},
        build('instrument',s=>[s.filled('endVal'),s.filled('startVal'),'-','+'],s=>{
          const e=s.filled('endVal'), st=s.filled('startVal');
          return [e+'-'+st];
        },'長度是終點和起點之間隔了幾格。','例如起點 4、終點 13，列式 13−4。',{wrong:'要用終點刻度減去起點刻度！'})
      );
    }else if(r.endVal!=null){
      steps.push({...task('instrument','fill','看題圖間尺，物件左端對齊哪個刻度？','0','確認物件左端是不是對齊 0。','左端對齊 0 時，右端刻度就是長度。','先檢查起點是否對齊 0。'),key:'startVal',toolCue:'first'});
      if(r.spaces&&r.step){
        steps.push({...task('instrument','fill','0 到 '+r.majorVal+' 之間分 '+r.spaces+' 格，每格幾厘米？',String(r.step),'用 '+r.majorVal+' 除以 '+r.spaces+'。','0 到 1 分 2 格，每格 0.5 厘米。','先確認每小格代表多少。'),key:'div',toolCue:'first'});
      }
    }else{
      steps.push({...task('instrument','choose','物件左端沒有對齊 0 時，怎樣求長度？','sub','長度是終點與起點之間隔了多少格。','例如由 3 到 15，長度是 15−3。','用終點刻度減去起點刻度。',{end:'起點不是 0 時，直接讀終點會多算了前面那段！',add:'長度是兩端相差的格數，不是相加！'}),
        choices:[['sub','終點刻度 − 起點刻度'],['end','直接讀右端終點刻度'],['add','終點刻度 ＋ 起點刻度']],toolCue:'first'});
    }
    if(r.conversion){
      steps.push({...task('instrument','choose','算出厘米後，怎樣換算成 '+r.unit+'？','conv',r.conversionTip,'1 厘米 = 10 毫米；100 厘米 = 1 米。',r.conversionTip,{wrong:'大單位換小單位用乘，小單位換大單位用除！'}),
        choices:[['conv',r.conversionOp],['wrong',r.conversionWrong]]});
    }
    steps.push({...check('instrument','算出物件長度，並核對單位（'+r.unit+'）。'),toolCue:r.startVal>0||r.conversion?'pointer':'first'});
    return steps;
  }

  if(['scale','jug','thermometer','angle'].includes(r.tool)){
    if(r.step&&r.majorVal&&r.spaces){
      steps.push(
        {...task('instrument','fill','看題圖黃標：0 到 '+r.majorVal+' 分成幾小格？',String(r.spaces),'數一數題圖中編號 1、2… 一共有幾格。','由 0 到第一條長線之間數格數（不是線數）。','先數清一大格裏有多少小格。'),key:'spaces',toolCue:'first'},
        {...task('instrument','fill','每 1 小格代表多少'+r.rawUnit+'？',String(r.step),'用 '+r.majorVal+' 除以剛才數出的 '+r.spaces+' 小格。','例如 0 到 100 分 4 格，每格 25。','每小格 ＝ 大格數值 ÷ 小格數。'),key:'div',toolCue:'first'}
      );
      if(r.baseVal!=null&&r.extraSpaces!=null){
        steps.push({...task('instrument','fill','看題圖標記，指示位置前的大刻度是多少？',String(r.baseVal),'看題圖上用黃圈圈出的起點大刻度。','例如指針在 70 與 80 之間，由 70 開始數。','先讀出最近的大刻度，再數餘下小格。'),key:'baseVal',toolCue:'pointer'});
        if(r.extraSpaces>0&&r.baseVal>0){
          steps.push({...task('instrument','fill','由 '+r.baseVal+' 開始，還要再數幾小格？',String(r.extraSpaces),'數題圖上由 '+r.baseVal+' 到指示位置的格數。','例如越過兩條小格線，就多走 2 格。','數出多出的小格數，再乘每小格數值。'),key:'extra',toolCue:'pointer'});
        }
      }
    }else{
      steps.push({...task('instrument','choose','讀刻度前，第一步要先確認甚麼？','div','先數大格之間有幾小格，算出每小格多少。','確認單位和每小格數值後再讀指針。','每小格 ＝ 大格數值 ÷ 小格數。',{always1:'每小格不一定代表 1！',nearest:'只看大刻度會漏算中間的小格！'}),
        choices:[['div','單位和每 1 小格代表多少'],['always1','當作每 1 小格固定是 1'],['nearest','只讀最接近的大刻度數']],toolCue:'first'});
    }
    if(r.conversion){
      steps.push({...task('instrument','choose','讀出 '+r.rawUnit+' 後，怎樣換算成 '+r.unit+'？','conv',r.conversionTip,'1000 克 = 1 公斤；1000 毫升 = 1 公升。',r.conversionTip,{wrong:'1000 小單位等於 1 大單位，要用除法！'}),
        choices:[['conv',r.conversionOp],['wrong',r.conversionWrong]],toolCue:'pointer'});
    }
    steps.push({...check('instrument','按每小格 '+ (r.step||'') +' 算出讀數'+(r.conversion?'並換算單位':'')+'，填入答案。'),toolCue:'pointer'});
    return steps;
  }

  if(r.tool==='clock'){
    if(r.mode==='read'&&r.hour!=null&&r.minute!=null){
      const big=Math.floor(r.minute/5), rem=r.minute%5;
      steps.push(
        {...task('instrument','fill','看題圖閃動的短針，指着或剛過哪個數字？',String(r.hour),'順時針看短針正指着或剛走過的數字。','例如短針在 3 和 4 之間，就是 3 時多。','短針決定幾時。'),key:'hour',toolCue:'hour'},
        {...task('instrument','fill','看題圖長針，由 12 起走過幾個大格？',String(big),'由 12 順時針數到長針剛走過的數字。','例如長針指着 5，就是走了 5 大格。','每大格是 5 分鐘。'),key:'bigMin',toolCue:'minute'}
      );
      if(big>0){
        const forms=rem?[big+'×5+'+rem,'5×'+big+'+'+rem,rem+'+'+big+'×5']:[big+'×5','5×'+big];
        steps.push({...build('instrument',[String(big),'5',...(rem?[String(rem)]:[]),'×','+'],forms,'每大格 5 分鐘'+(rem?'，再加多出的 '+rem+' 小格':'')+'。','例如 4 大格就是 4×5 分鐘。',{[big+'+5']:'每大格是 5 分鐘，要用乘法！'}),toolCue:'minute'});
      }
      steps.push(check('instrument','合起小時和分鐘，在答案欄寫出時間。'));
    }else{
      steps.push(
        {...task('instrument','choose','撥時鐘時，先調哪一支針較準確？','hour','先調短針定好小時，再調長針定分鐘。','例如撥 3:25，先調小時到 3，再調 25 分。','先定小時，再逐格調分鐘。',{minute:'先調小時再調分鐘，最後檢查短針位置。'}),
          choices:[['hour','先調短針（小時），再調長針'],['minute','先調長針到整點再估短針']],toolCue:'hour'},
        {...task('instrument','choose','長針每走 1 大格代表多少分鐘？','5','鐘面有 12 大格，一小時 60 分鐘。','例如長針指着 4，代表 4×5=20 分鐘。','每大格 5 分鐘，未滿大格每小格 1 分。',{1:'每小格才是 1 分鐘，每大格是 5 分鐘！',10:'每大格是 5 分鐘，不是 10 分鐘！'}),
          choices:[['5','5 分鐘（每小格 1 分鐘）'],['1','1 分鐘'],['10','10 分鐘']],toolCue:'minute'},
        check('instrument','在題圖時鐘調好短針和長針，再核對。')
      );
    }
    return steps;
  }

  if(r.tool==='polygon'){
    steps.push(
      {...task('instrument','choose','看題圖紅點起點，怎樣數邊才不會錯？','mark','由紅點頂點起，沿邊順時針逐條數。','回到紅點立即停，不重數第一條邊。','做記號順序數一圈最準確。',{both:'兩邊同時往中間數容易重數或漏數！'}),
        choices:[['mark','由紅點起沿邊順序數一圈，回到紅點停'],['both','從左右兩邊同時往中間數']],toolCue:'vertex'},
      {...check('instrument','由題圖紅點沿邊數一圈，把總邊數填入答案。'),toolCue:'vertex'}
    );
    return steps;
  }

  if(r.tool==='fraction'&&r.missing)return [{...task('instrument','fill','整個圖形平均分成幾份？',String(r.parts),'逐格數。','例如對摺分為兩份。','總份數是分母。'),key:'parts'},check('instrument','先向老師確認要塗的分數。')];
  if(r.tool==='fraction'){
    steps.push({...task('instrument','fill','數一數題圖一共平均分成幾份？',String(r.parts),'逐格數出整個圖形的總等份數。','例如圓形分成 8 塊，總份數是 8。','總等份數就是圖形的分母。'),key:'parts'});
    if(r.den&&r.parts&&r.den!==r.parts&&r.parts%r.den===0){
      const k=r.parts/r.den;
      steps.push({...task('instrument','fill','分母由 '+r.den+' 變成 '+r.parts+'，乘了幾倍？',String(k),'用圖形總份數 '+r.parts+' 除以原分母 '+r.den+'。','例如 2/5 換成 ?/20，分母乘了 4。','每一大份都再平分成 '+k+' 小份。'),key:'scale'});
      steps.push({...task('instrument','choose','要保持分數不變，分子 '+r.num+' 要怎樣算？','mul','分數擴分時，分子和分母必須同乘相同的數。','例如 2/3 分母乘 3 變 9，分子 2 也要乘 3。','分子和分母同時乘 '+k+'，數值才相等。',{
        add:'擴分要用乘法，不能分子分母同加同一個數！',
        same:'每大份已切細成 '+k+' 小份，只塗 '+r.num+' 小份會太小！'
      }),key:'eqOp',choices:[['mul','也乘以 '+k],['add','加上 '+(r.parts-r.den)],['same','不變，只塗 '+r.num+' 份']]});
      steps.push(check('instrument','算出新分子後，在題圖點選相應份數塗色。'));
    }else{
      steps.push({...task('instrument','choose','分數 '+r.targetFrac+' 中，分子代表甚麼？','shade','分母是總份數，分子是要塗色的份數。','例如 3/8，在 8 份中塗 3 份。','按分子的份數在題圖點選塗色。',{total:'分母才是總份數，分子是要塗色的份數！',unshaded:'分子是要塗色的份數，不是留白的份數！'}),
        choices:[['shade','要塗上顏色的份數'],['total','整個圖形的總份數'],['unshaded','剩下不塗色的份數']]});
      steps.push(check('instrument','直接在題圖上點選相應份數塗色並核對。'));
    }
    return steps;
  }

  if(r.tool==='line'){
    if(r.parts){
      steps.push({...task('instrument','fill','看題圖數線，起點到終點共有幾個間隔？',String(r.parts),'數兩端刻度之間的間隔（不是刻度線數）。','例如 0 到 1 之間有 4 段，就是 4 格。','間隔數是除數。'),key:'parts'});
    }
    if(r.spanStr){
      steps.push({...task('instrument','fill','起點 '+r.minLabel+' 到終點 '+r.maxLabel+' 全長是多少？',r.spanStr,'用終點減去起點（'+r.maxLabel+' − '+r.minLabel+'）。','例如 2 到 4 的全長是 4−2 = 2。','先求全長，再除以間隔數。'),key:'span'});
      steps.push(build('instrument',s=>[s.filled('span'),s.filled('parts'),'÷','×','-'],s=>[s.filled('span')+'÷'+s.filled('parts')],'把全長平均分成 '+r.parts+' 格。','全長 2 分 4 格，寫 2÷4。',{wrong:'用全長除以總間隔數，得出每小格！'}));
    }else{
      steps.push({...task('instrument','choose','要求數線上每 1 小格代表多少，怎樣算？','span','先求起點到終點的全長，再除以總間隔數。','例如 2 到 4 分 4 格，每格是 (4−2)÷4。','每格 ＝ (終點 − 起點) ÷ 間隔數。',{endOnly:'起點不是 0 時，不能只用終點除以格數！',ticks:'要除以間隔格數，不是刻度線支數！'}),
        choices:[['span','(終點 − 起點) ÷ 間隔格數'],['endOnly','直接用終點 ÷ 間隔格數'],['ticks','終點 ÷ 刻度線支數']]});
    }
    steps.push(check('instrument','由起點逐小格加上每格數值，在題圖標出位置。'));
    return steps;
  }

  // Statistical charts — synced with REAL bars & axis!
  if(r.chartKind==='draw'){
    steps.push(
      {...task('instrument','choose','畫棒形圖時，怎樣決定每條棒要拖幾格高？','match','先看表格數值，再除以縱軸每格代表多少。','例如每格 10 人，30 人要畫 3 格高。','按表格數值對準縱軸刻度。',{raw:'如果縱軸每格不是 1，直接照數值畫格數會超出刻度！'}),
        choices:[['match','按表格數值對齊縱軸刻度'],['raw','不管縱軸刻度，數值幾多就拖幾格']],toolCue:'axis'},
      check('instrument','逐項拖拉棒條到對應刻度並檢查。')
    );
    return steps;
  }
  if(r.chartKind==='pie'){
    steps.push({...task('instrument','choose','整個圓形圖合起來代表百分之幾？','100','各部分百分比加起來等於 100%。','全圓是 100%。','先確認全圓為 100%。',{360:'整個圓是 360°，但百分比總和是 100%！',50:'半圓才是 50%，整個圓是 100%！'}),
      choices:[['100','100%'],['360','360%'],['50','50%']]});
  }else if(r.chartStep){
    steps.push({...task('instrument','fill',r.chartKind==='icons'?'看題圖底部圖例，1 個符號代表多少？':'看題圖縱軸，由 0 往上 1 小格代表多少？',String(r.chartStep),r.chartKind==='icons'?'找圖底符號旁的數字。':'兩個已標數字相差多少？中間分了幾格？',r.chartKind==='icons'?'若一個符號代表 2 人，三個就代表 6 人。':'例如 0 至 60 分 3 小格，每格代表 20。','確認每小格代表多少，讀數才準確。'),key:'chartStep',toolCue:'axis'});
  }
  const readExample=({icons:'例如每個符號代表 2 本，4 個就是 8 本。',pie:'例如全圓是 100%，已知合共 62%，其餘佔 38%。',trend:'例如圓點在 20 和 30 正中間，讀作 25。'})[r.chartKind]||'例如棒頂對齊 60 和 80 的中間，讀作 70。';
  const readTip=b=>({
    icons:'找到該行，逐個點算符號，再對照圖例。',
    trend:'找到該項的圓點，水平向左讀縱軸。',
    pie:b===r.bars.at(-1)?'用全圓的百分比減去已知百分比的總和。':'按扇形顏色找到圖例，讀出旁邊的百分比。'
  }[r.chartKind]||'從該棒頂端向左對齊縱軸讀數。');
  if(r.chartKind==='pie'&&r.namedBars?.includes(r.bars.at(-1))){
    steps.push({...task('instrument','fill','圖例中已知的百分比合共是多少？',String(r.bars.slice(0,-1).reduce((a,b)=>a+b.value,0)),'只加上已標數字的項目。','例如已知 20% 和 45%，合共 65%。','用全圓減去已知部分，就找到問號。'),key:'knownPct'});
  }
  if(r.chartOp==='read'&&r.namedBars?.length===1){
    const b=r.namedBars[0];
    steps.push({...task('instrument','choose','怎樣找到題目指定的數量？','read',readTip(b),'先確定類別，再看圖例或刻度。','讀數前先找準項目。',{guess:'只看位置無法知道代表的數量。'}),choices:[['read',readTip(b)],['guess','用這項排第幾作讀數']],toolCue:'bar:'+b.name});
  }
  if(r.chartOp==='mean'&&r.bars?.length){
    const totalSum=r.bars.reduce((a,b)=>a+b.value,0);
    steps.push(
      {...task('instrument','fill','數一數題圖一共有多少個項目？',String(r.bars.length),'點算有多少個不同的類別或組別。','例如有 4 班，項目數就是 4。','求平均數時要除以項目個數。'),key:'barCount'},
      {...task('instrument','fill','圖中各項讀數的總和是多少？',String(totalSum),readTip(r.bars[0])+'再把數值相加。','例如 3+5+7 = 15。','先把全部數值相加求總和。'),key:'barSum',toolCue:'axis'},
      build('instrument',s=>[s.filled('barSum'),s.filled('barCount'),'÷','×','+'],s=>[s.filled('barSum')+'÷'+s.filled('barCount')],'平均數等於總和除以項目數。','總和 15 分 3 班，寫 15÷3。',{wrong:'平均數要用總和除以項目個數！'})
    );
  }else if(r.namedBars?.length===2&&(r.chartOp==='sum'||r.chartOp==='diff')){
    const [b0,b1]=r.namedBars;
    steps.push(
      {...task('instrument','fill','看題圖標記，「'+b0.name+'」的讀數是多少？',String(b0.value),readTip(b0),readExample,'先準確讀出第一項。'),key:'bar0',toolCue:'bar:'+b0.name},
      {...task('instrument','fill','看題圖標記，「'+b1.name+'」的讀數是多少？',String(b1.value),readTip(b1),readExample,'再準確讀出第二項。'),key:'bar1',toolCue:'bar:'+b1.name},
      build('instrument',s=>[s.filled('bar0'),s.filled('bar1'),'+','-'],s=>{
        const x=s.filled('bar0'), y=s.filled('bar1');
        if(r.chartOp==='sum')return [x+'+'+y,y+'+'+x];
        return +x>=+y?[x+'-'+y]:[y+'-'+x];
      },r.chartOp==='sum'?'「合共」把兩數相加。':'「相差」用較大數減較小數。','看清題目問合共還是相差。',{wrong:r.chartOp==='sum'?'合共要把兩個讀數相加！':'相差要用較大的讀數減去較小的讀數！'})
    );
  }else if(r.chartOp==='sum'||r.chartOp==='diff'||r.chartOp==='mean'){
    steps.push({...task('instrument','choose',r.chartOp==='sum'?'「合共」要把兩項讀數怎樣算？':r.chartOp==='diff'?'「相差」要把兩項讀數怎樣算？':'求「平均數」要怎樣算？',
      r.chartOp==='sum'?'add':r.chartOp==='diff'?'sub':'mean','對照題目要求選擇運算。','合共用加，相差用大減小，平均數用總和除項目數。','確定運算後再讀題圖計算。'),
      choices:r.chartOp==='mean'?[['mean','總和 ÷ 項目數'],['sum','只把全部相加']]:[['add','兩個讀數相加'],['sub','較大讀數 − 較小讀數']]});
  }
  steps.push(check('instrument','按剛才步驟完成計算，核對單位後填答。'));
  return steps;
}
