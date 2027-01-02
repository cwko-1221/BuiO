import {task,check} from './common.js';
const PLACES=['個','十','百','千','萬'];
export function buildMultiplySteps(r,{board='multiply',includeCheck=true,valStr=null}={}){
  const steps=[];
  if(r.mode==='scale10'){
    const bigger=r.dir==='right';
    steps.push(
      {...task(board,'choose',r.op==='×'?'乘以 '+r.b+' 後，數值變大還是變小？':'除以 '+r.b+' 後，數值變大還是變小？',bigger?'right':'left',
        '乘大於 1 或除小於 1 會變大；乘小於 1 或除大於 1 會變小。','例如 3.5 × 10 = 35（變大，小數點右移）。',bigger?'數值變大，小數點向右移。':'數值變小，小數點向左移。',
        {[bigger?'left':'right']:bigger?'這個運算會令原數變大，小數點應向右移。':'這個運算會令原數變小，小數點應向左移。'}),
        key:'dir',choices:[['right','變大（小數點向右移）'],['left','變小（小數點向左移）']]},
      {...task(board,'fill','小數點需要移動多少位？',String(r.places),'數一數 '+r.b+' 有幾個 0 或幾位小數。','例如 ×100 移 2 位；×0.01 也移 2 位。','移位數等於 10 的次方數。'),key:'places'}
    );
    if(includeCheck)steps.push(check(board,'按方向移位，不足位補 0，填寫答案。'));
    else steps.push({...task(board,'fill','按方向移位後的結果是多少？',String(valStr),'把 '+r.a+' 的小數點向'+(bigger?'右':'左')+'移 '+r.places+' 位，不足位補 0。','例如 16.4 ÷ 10 = 1.64。','算出這一步結果，再繼續下一步。'),key:'res'});
    return steps;
  }
  if(r.mode==='array'){
    steps.push(
      {...task(board,'choose',r.a+' × '+r.b+' 表示多少個 '+r.b+' 相加？','a','第一數是排數，第二數是每排個數。','例如 3×4 是 3 個 4 相加。','乘法是同數連加的簡寫。',{b:'看清楚題目問有多少個 '+r.b+'。'}),
        key:'arr',choices:[['a',r.a+' 個 '+r.b],['b',r.b+' 個 '+r.b]]}
    );
    if(includeCheck)steps.push(check(board,'用乘數表或拆數算一算，填寫答案。'));
    else steps.push({...task(board,'fill','算出這一步：'+r.a+' × '+r.b+' ＝ ？',String(valStr),'用乘數表算一算。','例如 7 × 8 = 56。','算出結果放回算式繼續。'),key:'res'});
    return steps;
  }
  if(r.mode==='decimal'){
    const totDp=r.dpA+r.dpB;
    steps.push(
      {...task(board,'fill','兩個乘數合共有多少位小數？',String(totDp),'分別數出兩個數小數點後的位數，再相加。','例如 1.2 × 0.34 合共有 1+2=3 位小數。','積的小數位數等於兩乘數小數位數之和。'),key:'dp'},
      {...task(board,'choose','先不看小數點，應先算哪條整數乘法？','int','把小數點暫時拿走，當作整數相乘。','例如 2.5 × 4，先算 25 × 4。','先算整數積，再從右邊點回小數點。',{keep:'不用對齊小數點，先當整數相乘再數小數位。'}),
        key:'int',choices:[['int',r.intA+' × '+r.intB],['keep','必須先對齊小數點才能乘']]}
    );
    if(includeCheck)steps.push(check(board,'算出整數積，從右邊數 '+totDp+' 位點上小數點。'));
    else steps.push({...task(board,'fill','算出這一步的積是多少？',String(valStr),'先算 '+r.intA+' × '+r.intB+'，再從右邊數 '+totDp+' 位點上小數點。','例如 12 × 3 = 36，點回 1 位小數得 3.6。','算出這一步結果後繼續下一步。'),key:'res'});
    return steps;
  }
  if(r.mode==='vertical'){
    const multiRow=r.rows.length>1;
    r.rows.forEach((row,rIdx)=>{
      const bPlace=PLACES[row.shift]||'高';
      const rowLabel=rIdx===0?'第一行':'第二行';
      if(row.shift>0){
        steps.push({
          ...task(board,'choose','先用'+bPlace+'位 '+row.bDigit+' 乘，個位要先補甚麼？','0',
            '乘數的 '+row.bDigit+' 在'+bPlace+'位，代表 '+row.bDigit*10+'，所以個位先補 0。',
            '乘以十位數時，這一行個位必先補 0 佔位。',
            '先補 0，數位才會對齊！',
            {none:'不補 0 會把十位乘出來的結果寫錯數位！'}),
          key:'pad_'+rIdx,rowIdx:rIdx,bCol:row.bCol,padStep:true,
          choices:[['0','補 0（因為 '+row.bDigit+' 在'+bPlace+'位）'],['none','不用補，直接從個位寫']]
        });
      }
      for(const cell of row.cells){
        const aPlace=PLACES[cell.aCol]||'高';
        const ansCol=cell.aCol+row.shift;
        if(!cell.isTop){
          const ask=multiRow
            ? rowLabel+'：'+aPlace+'位'+cell.aDigit+'×'+bPlace+'位'+row.bDigit+(cell.inCarry?'+進位'+cell.inCarry:'')+'＝？'
            : (cell.aCol===0?'先算':'再算')+aPlace+'位：'+cell.aDigit+'×'+row.bDigit+(cell.inCarry?'+進位'+cell.inCarry:'')+'＝？';
          steps.push({
            ...task(board,'fill',ask,String(cell.raw),
              '直接算出 '+cell.aDigit+' × '+row.bDigit+(cell.inCarry?' 再加進位 '+cell.inCarry:'')+'，系統會自動記好本位和進位。',
              '例如 8 × 7 = 56，直接輸入 56，個位放 6、左上角記進位 5。',
              '寫出完整乘積，留意滿十進位。'),
            key:'d_'+rIdx+'_'+cell.aCol,rowIdx:rIdx,aCol:cell.aCol,bCol:row.bCol,ansCol,inCarry:cell.inCarry
          });
        }else if(multiRow||!includeCheck){
          const ask=multiRow
            ? rowLabel+'：'+aPlace+'位'+cell.aDigit+'×'+bPlace+'位'+row.bDigit+(cell.inCarry?'+進位'+cell.inCarry:'')+'＝？'
            : '再算'+aPlace+'位：'+cell.aDigit+'×'+row.bDigit+(cell.inCarry?'+進位'+cell.inCarry:'')+'＝？';
          steps.push({
            ...task(board,'fill',ask,cell.prefix,
              '先算 '+cell.aDigit+' × '+row.bDigit+(cell.inCarry?'，再加上進位 '+cell.inCarry:'')+'。',
              '例如 5 × 8 = 40，加進位 6 得 46。',
              multiRow?'填出這步結果，完成'+rowLabel+'。':'填出最高位結果，完成這步直式乘法。'),
            key:'top_'+rIdx,rowIdx:rIdx,aCol:cell.aCol,bCol:row.bCol,ansCol,inCarry:cell.inCarry,topStep:true
          });
        }else{
          const ask='再算'+aPlace+'位：'+cell.aDigit+'×'+row.bDigit+(cell.inCarry?'+進位'+cell.inCarry:'')+'，寫答案！';
          steps.push({
            ...check(board,ask),
            rowIdx:rIdx,aCol:cell.aCol,bCol:row.bCol,ansCol,inCarry:cell.inCarry,finalCell:true
          });
        }
      }
    });
    if(multiRow){
      if(includeCheck)steps.push({...check(board,'把兩行直式對齊數位相加，填入答案！'),sumStep:true});
      else steps.push({...task(board,'fill','把兩行直式相加，結果是多少？',String(valStr),'把上面兩行直式對齊個位相加。','例如 160 + 16 = 176。','把兩行部分積相加，完成這一步。'),key:'sum',sumStep:true});
    }
    return steps;
  }
  for(const pt of r.parts){
    steps.push({...task(board,'fill','計算這一格的部分積：'+pt.expr+' ＝ ？',String(pt.val),
      '先把非零數字相乘，再補上後面的 0。','例如 30 × 4 = 120。','把多位數拆開逐段相乘，再把部分積相加。'),key:pt.key});
  }
  if(includeCheck)steps.push(check(board,'把所有部分積加起來，填寫答案。'));
  else steps.push({...task(board,'fill','把所有部分積相加，結果是多少？',String(valStr),'把上方各格的部分積全部加起來。','例如 200 + 40 = 240。','求出這一步的乘積後繼續下一步。'),key:'res'});
  return steps;
}

export default function multiply({relation:r}){
  return buildMultiplySteps(r);
}