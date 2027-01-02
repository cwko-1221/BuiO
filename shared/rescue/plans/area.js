import {read,task,build,check} from './common.js';
export default function area(p){
  const r=p.relation, get=id=>p.givens.find(g=>g.id===id);
  const L=get(r.length), W=get(r.width||r.length), P=r.price?get(r.price):null;
  const a=L.value, b=W.value, steps=read(p);
  if(r.shape==='triangle'){
    steps.push({...task('geometry','choose','三角形是同底同高長方形的多少？','half','兩個一樣的三角形可拼成一個長方形。','底 6 高 4 的長方形切一半就是三角形。','三角形面積是底乘高再除以 2。',{same:'三角形只佔長方形的一半。'}),
      choices:[['half','一半（除以 2）'],['same','一樣大']]});
    if(P){
      const ar=String(+a*+b/2);
      steps.push({...task('geometry','fill','先算面積：底乘高除以 2 是多少？',ar,'先算 '+a+'×'+b+'，再除以 2。','例如底 6 高 4，面積是 12。','算出面積後再乘每平方單位的數量。'),key:'area',stage:'model'});
      steps.push(build('geometry',s=>[s.filled('area'),P.value,a,b,'2','×','÷','+'],s=>{
        const v=s.filled('area');
        return [v+'×'+P.value,P.value+'×'+v,a+'×'+b+'÷2×'+P.value,b+'×'+a+'÷2×'+P.value];
      },'每平方米都要計算，面積乘上單量。','例如面積 16，每平方米 5 株，寫 16×5。',{[a+'×'+b+'÷2']:'這只是面積，還要乘每平方米的數量！'}));
    }else{
      steps.push(build('geometry',[a,b,'2','×','÷','+'],[a+'×'+b+'÷2',b+'×'+a+'÷2','('+a+'×'+b+')÷2','('+b+'×'+a+')÷2'],'先算底乘高，再除以 2。','例如底 6 高 4，寫 6×4÷2。',{[a+'×'+b]:'這是長方形面積，三角形要除以 2！',[b+'×'+a]:'這是長方形面積，三角形要除以 2！'}));
    }
    steps.push(check('geometry','自己算一算，並檢查單位。'));
    return steps;
  }
  if(r.shape==='parallelogram'){
    steps.push({...task('geometry','choose','把剪下的三角形移到右邊，拼成甚麼？','rect','沿高剪開再平移，兩邊變成直角。','剪拼後長等於底、闊等於高。','平行四邊形面積等於底乘高。',{tri:'拼合後四個角都是直角，是長方形。'}),
      choices:[['rect','同底同高的長方形'],['tri','三角形']]});
    if(P){
      const ar=String(+a*+b);
      steps.push({...task('geometry','fill','先算面積：底乘高是多少？',ar,'每行 '+a+' 格，共 '+b+' 行。','例如底 8 高 5，面積是 40。','算出面積後再乘每平方單位的價錢或數量。'),key:'area',stage:'model'});
      steps.push(build('geometry',s=>[s.filled('area'),P.value,a,b,'×','+'],s=>{
        const v=s.filled('area');
        return [v+'×'+P.value,P.value+'×'+v,a+'×'+b+'×'+P.value,b+'×'+a+'×'+P.value,P.value+'×'+a+'×'+b];
      },'每平方米都要計算，面積乘上單價。','例如面積 20，每平方米 10 元，寫 20×10。',{[a+'×'+b]:'這只是面積，還要乘單價！'}));
    }else{
      steps.push(build('geometry',[a,b,'×','+'],[a+'×'+b,b+'×'+a],'長方形面積等於底乘高。','例如底 8 高 5，寫 8×5。',{[a+'+'+b]:'面積不是底加高，要把每行合起來。'}));
    }
    steps.push(check('geometry','自己算一算，並檢查單位。'));
    return steps;
  }
  // Rectangle / square
  steps.push({...task('geometry','choose','地磚或面積是指圖形的哪裏？','in','想像要鋪滿整個地面或卡紙。','鋪地磚要覆蓋裏面每一處。','面積是圖形裏面的大小。',{edge:'那是四周的邊（周界）。題目要找的是裏面！'}),
    region:true,choices:[['in','圖形的裏面'],['edge','四周的邊線']]});
  if(r.grid){
    steps.push(
      {...task('geometry','count','每格長 1 單位，第一行可以放多少格？',a,'看看圖形的長是多少。','長 6 米，一行可以放 6 格。','長決定每一行有多少格。'),axis:'cols',start:0,max:15},
      {...task('geometry','count','要鋪多少行，才能鋪滿整個裏面？',b,'看看圖形的闊是多少。','闊 4 米，要鋪 4 行。','闊決定有多少行。'),axis:'rows',start:1,max:12}
    );
  }else{
    steps.push({...task('geometry','choose','每行有 '+a+' 格，共有 '+b+' 行，怎樣求總格數？','mul','每行一樣多，用甚麼運算？','5 行每行 8 格，用乘法 8×5。','每行同樣多，面積等於長乘闊。',{add:'相加只算了兩條邊，沒有鋪滿裏面。'}),
      choices:[['mul','每行格數乘以行數'],['add','長加闊']]});
  }
  if(P){
    const ar=String(+a*+b);
    steps.push({...task('geometry','fill','一共有多少平方單位（格）？',ar,'每行 '+a+' 格，有 '+b+' 行。','例如 6 格乘 4 行，一共 24 格。','先求出面積，再計算總費用。'),key:'area',stage:'model'});
    steps.push(build('geometry',s=>[s.filled('area'),P.value,a,b,'+','×'],s=>{
      const v=s.filled('area');
      return [v+'×'+P.value,P.value+'×'+v,a+'×'+b+'×'+P.value,b+'×'+a+'×'+P.value,P.value+'×'+a+'×'+b,P.value+'×'+b+'×'+a];
    },'每格都要付 '+P.value+' '+P.unit+'，總共有多少格？','例如 24 格每格 30 元，寫 24×30。',{
      [a+'×'+b]:'這只是面積（格數），題目問的是總價！',
      [b+'×'+a]:'這只是面積（格數），題目問的是總價！',
      [a+'+'+b]:'面積不是長加闊。'
    }));
  }else{
    const forms=r.shape==='square'?[a+'×'+a]:[a+'×'+b,b+'×'+a];
    steps.push(build('geometry',r.shape==='square'?[a,'+','×']:[a,b,'+','×'],forms,'每行一樣多，用乘法計算全部格數。','例如長 6 闊 4，寫 6×4。',{
      [a+'+'+b]:'只算了長加闊，沒有鋪滿裏面。',
      [b+'+'+a]:'只算了長加闊，沒有鋪滿裏面。',
      ['('+a+'+'+b+')×2']:'這是周界，面積要算裏面有多少格！'
    }));
  }
  steps.push(check('geometry','自己算一算，並核對答案的單位。'));
  return steps;
}
