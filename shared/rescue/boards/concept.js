import {experiment} from './experiment.js?v=guide24';
import {svg,rect,text,line,renderChoices,button,repeat} from './common.js';
function labBtn(label,val,active){
  return button(label,'lab',val,active?'class="on" aria-pressed="true"':'aria-pressed="false"');
}
export function concept(session){
  const {plan:p,step:s}=session, r=p.relation, lab=session.lab||{};
  const done0=session.index>0, done1=session.index>1;
  let art='', labBar='', h=124;

  const special=experiment(p,lab);
  if(r.visual==='sides'){
    const n=r.sides||4, done=Number(lab.edge)||0;
    function draw(cx,skew){
      const pts=Array.from({length:n},(_,i)=>{
        const a=(2*i-1)*Math.PI/n;
        return [cx+46*Math.sin(a)+skew*Math.cos(a),53-46*Math.cos(a)];
      });
      pts.forEach(([x,y],i)=>{
        const [u,v]=pts[(i+1)%n];
        art+='<line x1="'+x+'" y1="'+y+'" x2="'+u+'" y2="'+v+'" stroke="'+(i<done?'#c44b18':'#175961')+'" stroke-width="'+(i<done?5:3)+'"/>';
      });
      art+='<circle cx="'+pts[0][0]+'" cy="'+pts[0][1]+'" r="5" fill="#d75421"/>';
    }
    if(r.sides)draw(170,0);else{draw(90,0);draw(250,22)}
    art+=text(170,119,done===n?'回到起點，停下來':done?'每走一條邊，數一次':'從橙點開始，順時針走');
    labBar='<div class="rg-lab">'+button(done===n?'重新數邊':'沿下一條邊走','lab','edge:'+((done+1)%(n+1)))+'</div>';
  }else if(r.visual==='interval'){
    const {lo,hi,d,count,first,last}=r;
    art=text(170,18,'範圍 '+lo+' 至 '+hi+'　每次加 '+(session.index?d:'？'));
    const showFirst=session.filled('first')!=null,showLast=session.filled('last')!=null;
    const visible=count<=8?count:5, gap=visible>5?40:64;
    for(let i=0;i<visible;i++){
      const x=170+(i-(visible-1)/2)*gap, end=i===visible-1;
      const w=gap-10;
      if(i)art+=line(x-gap+w/2,59,x-w/2,59);
      const label=count>8&&i===3?'…':i===0&&showFirst?first:end&&showLast?last:session.filled('item'+i)??'？';
      art+=rect(x-w/2,40,w,38,i&& !end?'#eef7ec':'#ffdc97')+text(x,64,label).replace('<text ', '<text style="font-size:'+Math.min(15,Math.floor((w-3)*1.55/String(label).length))+'px" ');
    }
    art+=text(170,108,showLast&&s.task!=='answer'?'檢查相鄰的倍數是否相隔一樣多':showLast?(r.diff?'比較第一個和最後一個':count<=2?'把範圍內的倍數相加':'核對中間各項，再全部相加'):showFirst?'一直加到下一步會超出上限':'從不小於下限的第一個倍數開始');
  }else if(special){({art,labBar}=special)}else if(r.visual==='centre'){
    const x=lab.point==='b'?194:170;
    art='<circle cx="170" cy="60" r="48" fill="#eef7ec" stroke="#185b63" stroke-width="2"/>';
    if(lab.point)for(const [tx,ty] of [[122,60],[218,60],[170,12],[170,108]])art+=line(x,60,tx,ty);
    for(const [cx,label] of [[170,'甲'],[194,'乙']])art+='<circle cx="'+cx+'" cy="60" r="4" fill="#bc4520"/>'+text(cx,48,label);
    labBar='<div class="rg-lab">'+labBtn('從甲連線','point:a',lab.point==='a')+labBtn('從乙連線','point:b',lab.point==='b')+'</div>';
  }else if(r.visual==='triangleSides'){
    const [a,b,c]=r.sides,k=100/c,x=(b*b+c*c-a*a)/(2*c),y=Math.sqrt(Math.max(0,b*b-x*x));
    if(lab.side)art=r.sides.map((n,i)=>rect(40,12+i*39,n*230/c,14,'#bce6df')+text(300,25+i*39,n)).join('');
    else art='<polygon points="120,104 220,104 '+(120+x*k)+','+(104-y*k)+'" fill="#bce6df" stroke="#185b63" stroke-width="2"/>'+text(170,120,c)+text(105+x*k/2,100-y*k/2,b)+text(235-(c-x)*k/2,100-y*k/2,a);
    labBar='<div class="rg-lab">'+labBtn('拆開三邊對齊左端','side:align',lab.side)+'</div>';
  }else if(r.visual==='quad'){
    const mode=lab.quad||'';
    if(r.perp){
      art=line(170,18,170,104)+line(80,61,260,61)+
        text(170,14,'兩條互相垂直的直線');
      if(mode==='angle'){
        art+=rect(170,47,14,14,'#ffd8a8')+rect(156,47,14,14,'#ffd8a8')+
          rect(170,61,14,14,'#ffd8a8')+rect(156,61,14,14,'#ffd8a8')+
          text(170,120,'從一個角開始，順着同一方向數');
      }
      labBar='<div class="rg-lab">'+labBtn('放紙角量交點四周','quad:angle',mode==='angle')+'</div>';
    }else{
      art=rect(24,22,56,56,'#bce6df')+text(52,100,'正方形')+
        rect(108,28,96,44,'#ffdc97')+text(156,100,'長方形')+
        '<polygon points="274,18 316,50 274,82 232,50" fill="#d8f4d8" stroke="#185b63" stroke-width="2"/>'+text(274,100,'菱形');
      if(mode==='angle'){
        // Paper right-angle corner test on all 3 shapes — visual corners speak without text spoiler before done0!
        const sq=(x,y)=>rect(x,y,10,10,'#ffd8a8','stroke="#b2461b" stroke-width="1.5"');
        art+=sq(24,22)+sq(70,22)+sq(24,68)+sq(70,68)+
          sq(108,28)+sq(194,28)+sq(108,62)+sq(194,62)+
          '<path d="M266 50H278V38" fill="none" stroke="#c14424" stroke-width="2" stroke-dasharray="3 2"/>'+
          text(52,116,done0?'四角 90° ✓':'數方角')+text(156,116,done0?'四角 90° ✓':'數方角')+text(274,116,done0?'非直角 ✗':'角對不上');
      }else if(mode==='side'){
        // Side-length tick marks!
        art+='<path d="M52 18v8M52 74v8M20 50h8M76 50h8" stroke="#b2461b" stroke-width="2.2"/>'+
          '<path d="M153 24v8M159 24v8M153 68v8M159 68v8M104 50h8M200 50h8" stroke="#b2461b" stroke-width="2.2"/>'+
          '<path d="M250 32l6 6M298 32l-6 6M250 68l6-6M298 68l-6-6" stroke="#b2461b" stroke-width="2.2"/>'+
          text(52,116,'四邊等長')+text(156,116,'對邊等長')+text(274,116,'四邊等長');
      }else{
        art+=text(170,116,'按下方工具，親手量一量它們的角和邊！');
      }
      labBar='<div class="rg-lab">'+
        labBtn('放紙角量直角','quad:angle',mode==='angle')+
        labBtn('量度各邊長度','quad:side',mode==='side')+'</div>';
    }
  }else if(r.visual==='tri'){
    const mode=lab.tri||'';
    art='<polygon points="62,20 26,82 98,82" fill="#bce6df" stroke="#185b63" stroke-width="2"/>'+text(62,100,done0?'等邊':'甲')+
      '<polygon points="170,16 142,82 198,82" fill="#ffdc97" stroke="#185b63" stroke-width="2"/>'+text(170,100,done0?'等腰':'乙')+
      '<polygon points="246,22 246,82 312,82" fill="#d8f4d8" stroke="#185b63" stroke-width="2"/>'+text(278,100,done1?'直角':'丙');
    if(mode==='side'){
      art+='<path d="M40 50l8 4M84 50l-8 4M62 78v8" stroke="#b2461b" stroke-width="2.5"/>'+
        '<path d="M152 48l8 4M188 48l-8 4" stroke="#b2461b" stroke-width="2.5"/>'+
        text(62,116,'3 邊等長')+text(170,116,'2 邊等長')+text(278,116,'邊長不同');
    }else if(mode==='angle'){
      art+=rect(246,68,14,14,'#ffd8a8','stroke="#b2461b" stroke-width="2"')+
        text(278,116,'有 90° 直角 ✓');
    }else{
      art+=text(170,116,'按下方工具比較三種三角形的邊和角');
    }
    labBar='<div class="rg-lab">'+
      labBtn('比較三條邊長','tri:side',mode==='side')+
      labBtn('放紙角量直角','tri:angle',mode==='angle')+'</div>';
  }else if(r.visual==='symmetry'){
    const fold=lab.sym||'';
    art=rect(36,22,62,62,'#bce6df')+text(67,100,'正方形')+
      rect(144,30,96,46,'#ffdc97')+text(192,100,'長方形');
    if(fold==='vert'){
      art+='<path d="M67 14V92M192 22V84" stroke="#c14424" stroke-width="2" stroke-dasharray="4 3"/>'+
        rect(67,22,31,62,'#086d70','fill-opacity=".28"')+
        rect(192,30,48,46,'#b2461b','fill-opacity=".22"')+
        text(67,116,'完全重合 ✓')+text(192,116,'完全重合 ✓');
    }else if(fold==='horiz'){
      art+='<path d="M28 53H106M136 53H248" stroke="#c14424" stroke-width="2" stroke-dasharray="4 3"/>'+
        rect(36,53,62,31,'#086d70','fill-opacity=".28"')+
        rect(144,53,96,23,'#b2461b','fill-opacity=".22"')+
        text(67,116,'完全重合 ✓')+text(192,116,'完全重合 ✓');
    }else if(fold==='diag'){
      // On square: exact overlap! On rectangle: folded corner visibly sticks out!
      art+='<path d="M32 18L102 88M140 28L244 78" stroke="#c14424" stroke-width="2" stroke-dasharray="4 3"/>'+
        '<polygon points="36,22 98,84 36,84" fill="#086d70" fill-opacity=".28"/>'+
        '<polygon points="144,30 240,76 180,98" fill="#c14424" fill-opacity=".26" stroke="#c14424" stroke-width="1.5" stroke-dasharray="3 2"/>'+
        text(67,116,'完全重合 ✓')+text(192,116,'角凸出來 ✗ 不重合');
    }else if(done1){
      art+='<path d="M67 16V90M30 53H104M36 22L98 84M98 22L36 84" stroke="#c14424" stroke-width="1.4" stroke-dasharray="4 3"/>'+
        '<path d="M192 22V84M136 53H248" stroke="#c14424" stroke-width="1.4" stroke-dasharray="4 3"/>'+
        text(67,116,'共 4 條')+text(192,116,'共 2 條');
    }else{
      art+=text(170,116,'試按下方按鈕，模擬沿不同線對摺！');
    }
    labBar='<div class="rg-lab">'+
      labBtn('沿直中線對摺','sym:vert',fold==='vert')+
      labBtn('沿橫中線對摺','sym:horiz',fold==='horiz')+
      labBtn('沿對角線對摺','sym:diag',fold==='diag')+'</div>';
  }else if(r.visual==='circle'){
    const r2=lab.circle==='r2';
    art='<circle cx="170" cy="54" r="38" fill="#eef7ec" stroke="#185b63" stroke-width="2.5"/>'+
      '<path d="M170 54H208" stroke="#c14424" stroke-width="3.5"/>'+text(189,45,'r')+
      (r2?'<path d="M132 54H170" stroke="#e08a2e" stroke-width="3.5"/>'+text(151,45,'r')+
        '<path d="M132 66H208" stroke="#086d70" stroke-width="2" stroke-dasharray="4 3"/>'+text(170,79,'直徑 ＝ 2 條半徑'):'')+
      '<circle cx="170" cy="54" r="4" fill="#185b63"/>'+text(170,40,'O')+
      text(170,112,r2&&done0?'兩條半徑經圓心 O 連成一條直徑':done1?'圓心 O 到圓周各點都是半徑 r':'觀察圓心 O 與紅線長度');
    labBar='<div class="rg-lab">'+labBtn(r2?'收起第 2 條半徑':'拉出第 2 條半徑比比看','circle:r2',r2)+'</div>';
  }else if(r.visual==='solid'){
    const sliced=lab.solid==='slice', faces=lab.solid==='faces';
    const lift=sliced?14:0;
    art='<ellipse cx="104" cy="'+(30-lift)+'" rx="36" ry="11" fill="'+(faces?'#ffdc97':'#bce6df')+'" stroke="#185b63" stroke-width="2"/>'+
      '<path d="M68 '+(30-lift)+'V'+(54-lift)+'A36 11 0 0 0 140 '+(54-lift)+'V'+(30-lift)+'" fill="#bce6df" fill-opacity=".55" stroke="#185b63" stroke-width="2"/>'+
      (sliced?'<ellipse cx="104" cy="56" rx="36" ry="11" fill="#ffdc97" stroke="#c14424" stroke-width="2.5"/>':'')+
      '<path d="M68 56V84A36 11 0 0 0 140 84V56" fill="#bce6df" fill-opacity=".65" stroke="#185b63" stroke-width="2"/>'+
      (faces?'<ellipse cx="104" cy="84" rx="36" ry="11" fill="#ffdc97" stroke="#b2461b" stroke-width="2"/>':'')+
      '<polygon points="244,24 208,84 280,84" fill="#d8f4d8" stroke="#185b63" stroke-width="2"/>'+
      '<ellipse cx="244" cy="84" rx="36" ry="9" fill="'+(faces?'#ffdc97':'#d8f4d8')+'" stroke="#185b63" stroke-width="2"/>'+
      text(104,106,sliced?'橫切面與底面同形！':faces?'觀察平面':'圓柱體')+
      text(244,106,faces?'觀察尖頂':'圓錐體');
    labBar='<div class="rg-lab">'+
      labBtn('平行底面切開看截面','solid:slice',sliced)+
      labBtn('標示平底面','solid:faces',faces)+'</div>';
  }else if(r.visual==='factor'){
    const d=Number(r.div)||5;
    const mode=lab.fac||'';
    art=text(170,16,'點陣分組實驗：每行放 '+d+' 粒，看看能否剛好排滿');
    if(mode){
      const sampleN=mode==='ok'?d*6:(d*6+1);
      const rows=Math.floor(sampleN/d), rem=sampleN%d;
      const dx=Math.min(26,160/d), x0=42;
      art+=rect(24,24,292,72,rem===0?'#eef7ec':'#fff3e6');
      for(let row=0;row<rows;row++){
        for(let col=0;col<Math.min(d,200);col++){
          art+='<circle cx="'+(x0+col*dx)+'" cy="'+(30+row*10)+'" r="'+Math.min(4,dx*.4)+'" fill="#086d70"/>';
        }
      }
      for(let k=0;k<rem;k++){
        art+='<circle cx="'+(x0+k*dx)+'" cy="'+(30+rows*10)+'" r="6" fill="#c14424"/>';
      }
      art+=text(248,54,sampleN+' 粒')+text(248,74,rem===0?'剛好 '+rows+' 行':'多出 '+rem+' 粒')+
        text(170,114,done0?(rem===0?sampleN+' 能被 '+d+' 整除，是 '+d+' 的倍數':sampleN+' 除以 '+d+' 有餘數，不是倍數'):(rem===0?'剛好排完，沒有剩餘':'有 '+rem+' 粒多出來，不能剛好分完'));
    }else{
      art+=rect(24,28,292,64,'#eef7ec')+text(170,65,'按下方按鈕試分點陣，觀察有沒有剩餘！')+
        text(170,112,'想想怎樣檢驗一個數是不是 '+d+' 的倍數');
    }
    labBar='<div class="rg-lab">'+
      labBtn('試分 '+(d*6)+' 粒','fac:ok',mode==='ok')+
      labBtn('試分 '+(d*6+1)+' 粒','fac:rem',mode==='rem')+'</div>';
  }else if(r.visual==='compass'){
    const rot=(lab.comp||0)*90;
    const dirs=['北','東','南','西'];
    art='<circle cx="170" cy="58" r="36" fill="#eef7ec" stroke="#185b63" stroke-width="2"/>'+
      line(170,26,170,90)+line(138,58,202,58)+
      (r.eight?'<line x1="146" y1="34" x2="194" y2="82" stroke="#9ebbc0" stroke-width="1.5" stroke-dasharray="3 2"/><line x1="194" y1="34" x2="146" y2="82" stroke="#9ebbc0" stroke-width="1.5" stroke-dasharray="3 2"/>'+
        text(218,32,'東北')+text(218,90,'東南')+text(122,90,'西南')+text(122,32,'西北'):'')+
      text(170,16,'北')+text(220,62,done0||r.eight||rot===90?'東':'？')+text(170,112,done0||r.eight||rot===180?'南':'？')+text(120,62,done0||r.eight||rot===270?'西':'？')+
      '<g transform="rotate('+rot+' 170 58)"><path d="M170 28L178 58H162Z" fill="#d75421"/><circle cx="170" cy="58" r="5" fill="#185b63"/></g>';
    labBar='<div class="rg-lab">'+
      labBtn('↻ 向右轉 90°（目前面向：'+dirs[lab.comp||0]+'）','comp:cw',false)+
      labBtn('↺ 重設向北','comp:reset',false)+'</div>';
  }else if(r.visual==='angle-type'){
    const test=lab.ang==='test';
    art=text(170,16,'按下方按鈕，用 90° 紙角量度三種角！')+
      // Acute (<90°)
      '<path d="M24 84H88M24 84L70 40" stroke="#185b63" stroke-width="3" stroke-linecap="round"/>'+
      '<path d="M44 84A20 20 0 0 0 38 70" fill="none" stroke="#086d70" stroke-width="2.5"/>'+
      // Right (=90°)
      '<path d="M138 84H202M138 84V30" stroke="#185b63" stroke-width="3" stroke-linecap="round"/>'+
      rect(138,72,12,12,'#ffd8a8','stroke="#b2461b" stroke-width="1.8"')+
      // Obtuse (>90°)
      '<path d="M266 84H324M266 84L236 38" stroke="#185b63" stroke-width="3" stroke-linecap="round"/>'+
      '<path d="M286 84A20 20 0 0 0 255 67" fill="none" stroke="#d75421" stroke-width="2.5"/>';
    if(test){
      art+='<path d="M24 84V34M24 72H36V84" fill="none" stroke="#c14424" stroke-width="2" stroke-dasharray="4 3"/>'+
        '<path d="M266 84V34M266 72H278V84" fill="none" stroke="#c14424" stroke-width="2" stroke-dasharray="4 3"/>'+
        text(56,104,'小於 90°')+text(170,104,'等於 90°')+text(286,104,'大於 90°');
    }else{
      art+=text(56,104,done0?'銳角 (<90°)':'角甲')+text(170,104,done0?'直角 (=90°)':'角乙')+text(286,104,done0?'鈍角 (>90°)':'角丙');
    }
    labBar='<div class="rg-lab">'+labBtn(test?'收起直角紙角':'放上 90° 直角紙角比較','ang:test',test)+'</div>';
  }else if(r.visual==='choose-unit'){
    const dim=r.dim||'length';
    const items=dim==='weight'?[['回形針','約 1 克(g)','#bce6df'],['一個蘋果','約 200 克(g)','#ffdc97'],['一袋米','約 5 公斤(kg)','#d8f4d8']]:
      dim==='capacity'?[['滴管一滴','約 1 毫升(mL)','#bce6df'],['盒裝飲品','約 250 毫升','#ffdc97'],['大支水','約 1 公升(L)','#d8f4d8']]:
      [['硬幣厚','2 毫米(mm)','#bce6df'],['手指闊','1 厘米(cm)','#ffdc97'],['課室門高','2 米(m)','#d8f4d8'],['兩站距離','1 公里(km)','#f9d5c5']];
    const w=Math.floor(308/items.length)-6;
    art=text(170,18,'香港生活實物尺標（由小到大）')+
      items.map((it,i)=>rect(16+i*(w+8),30,w,56,it[2])+text(16+i*(w+8)+w/2,52,it[0])+text(16+i*(w+8)+w/2,74,it[1])).join('')+
      text(170,108,'想想題目物體跟哪個實物最接近');
  }else if(r.visual==='pattern'){
    const seq=r.seq||[3,7,11,15];
    const showJump=lab.pat==='jump'||done0;
    const n=Math.min(seq.length,4), bw=54, gap=14, totalW=(n+1)*bw+n*gap, x0=Math.round((340-totalW)/2);
    art=text(170,16,'觀察相鄰兩數的變化規律');
    for(let i=0;i<=n;i++){
      const x=x0+i*(bw+gap);
      const isQ=i===n;
      art+=rect(x,52,bw,36,isQ?'#ffdc97':'#bce6df',isQ?'stroke="#b2461b" stroke-dasharray="4 3" stroke-width="2"':'')+
        text(x+bw/2,76,isQ?'？':String(seq[i]));
      if(i<n){
        const mx=x+bw+gap/2;
        art+='<path d="M'+(x+bw/2)+' 50 Q'+mx+' 24 '+(x+bw+gap+bw/2)+' 50" fill="none" stroke="#c14424" stroke-width="2"/>';
        const diffVal=i<n-1?(r.kind==='geom'?'×'+(seq[i+1]/seq[i]):(seq[i+1]-seq[i]>0?'+':'')+(seq[i+1]-seq[i])):'?';
        art+=text(mx,34,showJump&&i<n-1?diffVal:'？');
      }
    }
    art+=text(170,110,showJump?'找出每步箭嘴上的規律，推算最後一格「？」':'先按下方按鈕觀察相鄰兩數的變化');
    labBar='<div class="rg-lab">'+labBtn(showJump?'隱藏箭嘴差值':'顯示前兩步箭嘴變化','pat:jump',lab.pat==='jump')+'</div>';
  }else if(r.visual==='prime'){
    const demo=lab.pr||'';
    if(r.parity){
      art=text(170,16,'偶數（雙數）與奇數（單數）成對實驗')+
        rect(20,28,142,68,'#eef7ec')+text(91,48,'偶數：兩粒一對')+[0,1,2].map(c=>'<circle cx="'+(60+c*26)+'" cy="66" r="6" fill="#086d70"/><circle cx="'+(60+c*26)+'" cy="82" r="6" fill="#086d70"/>').join('')+
        rect(178,28,142,68,'#fff3e6')+text(249,48,'奇數：多出 1 粒')+[0,1,2].map(c=>'<circle cx="'+(212+c*26)+'" cy="66" r="6" fill="#086d70"/>'+(c<2?'<circle cx="'+(212+c*26)+'" cy="82" r="6" fill="#086d70"/>':'<circle cx="'+(212+c*26)+'" cy="82" r="6" fill="#c14424"/>')).join('')+
        text(170,114,'個位 0,2,4,6,8 是偶數；1,3,5,7,9 是奇數');
    }else{
      const n=demo==='7'?7:6;
      art=text(170,16,'點陣排長方形實驗：能排成多於一行嗎？');
      if(demo==='7'){
        art+=rect(24,28,292,62,'#eef7ec')+[0,1,2,3,4,5,6].map(i=>'<circle cx="'+(62+i*36)+'" cy="59" r="8" fill="#086d70"/>').join('')+
          text(170,110,'7 粒只能排 1×7（只有 1 和 7 兩個因數 → 質數）');
      }else if(demo==='6'){
        art+=rect(24,28,292,62,'#fff0bd')+[0,1,2].map(c=>'<circle cx="'+(134+c*36)+'" cy="46" r="8" fill="#d75421"/><circle cx="'+(134+c*36)+'" cy="72" r="8" fill="#d75421"/>').join('')+
          text(170,110,'6 粒可排成 2×3（因數有 1,2,3,6 → 合成數）');
      }else{
        art+=rect(24,28,292,62,'#eef7ec')+text(170,64,'按下方按鈕試排 6 粒與 7 粒！')+
          text(170,110,'注意：1 只有 1 個因數，既非質數也非合成數');
      }
      labBar='<div class="rg-lab">'+
        labBtn('試排 6 粒（2×3）','pr:6',demo==='6')+
        labBtn('試排 7 粒（只能 1×7）','pr:7',demo==='7')+'</div>';
    }
  }else if(r.visual==='hcf-lcm'){
    const demo=lab.hl==='demo', isHcf=r.mode==='hcf';
    art=text(170,16,isHcf?'最大公因數（HCF）列表法':'最小公倍數（LCM）列表法');
    if(demo){
      art+=rect(20,26,300,32,'#bce6df')+text(170,47,isHcf?'例 4 的因數：1, [2], 4':'例 4 的倍數：4, 8, [12], 16…')+
        rect(20,64,300,32,'#ffdc97')+text(170,85,isHcf?'例 6 的因數：1, [2], 3, 6 → HCF=2':'例 6 的倍數：6, [12], 18… → LCM=12')+
        text(170,114,'照這個方法列出 '+r.a+' 和 '+r.b+' 的'+(isHcf?'因數':'倍數')+'！');
    }else{
      art+=rect(20,26,300,32,'#bce6df')+text(170,47,r.a+' 的'+(isHcf?'因數：1, …, '+r.a:'倍數：'+r.a+', '+(r.a*2)+', …'))+
        rect(20,64,300,32,'#ffdc97')+text(170,85,r.b+' 的'+(isHcf?'因數：1, …, '+r.b:'倍數：'+r.b+', '+(r.b*2)+', …'))+
        text(170,114,'分別列齊兩行，再圈出共同的'+(isHcf?'最大數':'最小數'));
    }
    labBar='<div class="rg-lab">'+labBtn(demo?'返回題目兩數':'看小例子示範（4 和 6）','hl:demo',demo)+'</div>';
  }else if(r.visual==='rounding'){
    const showRule=lab.rnd==='rule'||done0;
    art=text(170,16,'四捨五入取至'+(r.target||'指定數位')+(r.num?'（題目：'+r.num+'）':''))+
      rect(20,30,145,42,'#bce6df')+text(92,56,'0、1、2、3、4 → 捨去')+
      rect(175,30,145,42,'#ffd8a8')+text(247,56,'5、6、7、8、9 → 進 1')+
      text(170,96,showRule?'關鍵：看「'+(r.target||'指定數位')+'」右邊緊鄰的那一位數字！':'先按下方按鈕記住看哪一位');
    labBar='<div class="rg-lab">'+labBtn(showRule?'收起提示':'標出要看的決定位','rnd:rule',lab.rnd==='rule')+'</div>';
  }else if(r.visual==='time-calc'){
    if(r.mode==='24h'){
      const pm=lab.tm==='pm'||done0;
      art=text(170,16,'12 小時制 ↔ 24 小時報時制對照')+
        rect(20,30,300,30,'#eef7ec')+text(170,50,'上午 1:00–11:59 → 01:00–11:59（小時不變）')+
        rect(20,66,300,30,pm?'#ffdc97':'#fff')+text(170,86,'下午 1:00–11:59 → 小時 ＋12（例 3:45 → 15:45）')+
        text(170,114,'注意：分鐘數字完全不用改！');
      labBar='<div class="rg-lab">'+labBtn('對照下午換算規則','tm:pm',lab.tm==='pm')+'</div>';
    }else if(r.mode==='elapsed'){
      art=text(170,16,'時間線分段跳躍法（1 小時 ＝ 60 分鐘）')+
        line(32,62,308,62)+
        '<circle cx="48" cy="62" r="6" fill="#086d70"/><circle cx="170" cy="62" r="6" fill="#e08a2e"/><circle cx="292" cy="62" r="6" fill="#c14424"/>'+
        '<path d="M48 54 Q109 24 170 54" fill="none" stroke="#086d70" stroke-width="2.5"/>'+
        '<path d="M170 54 Q231 24 292 54" fill="none" stroke="#d75421" stroke-width="2.5"/>'+
        text(48,84,'起點')+text(170,84,'下一個整點')+text(292,84,'終點')+
        text(109,34,'先湊滿 60 分')+text(231,34,'再加餘下時間')+
        text(170,110,'分段相加，避免 60 進制算錯！');
    }else if(r.mode==='calendar'){
      art=text(170,16,'年、月、日與閏年檢查表')+
        rect(20,28,145,58,'#bce6df')+text(92,50,'大月 31 日')+text(92,72,'1,3,5,7,8,10,12 月')+
        rect(175,28,145,58,'#ffdc97')+text(247,50,'小月 30 日')+text(247,72,'4,6,9,11 月')+
        text(170,108,'二月：平年 28 日，閏年（能被 4 整除）29 日');
    }else{
      art=text(170,16,'看鐘面兩步曲')+
        rect(24,30,140,54,'#bce6df')+text(94,52,'短針（時針）')+text(94,74,'看剛走過的數字')+
        rect(176,30,140,54,'#ffdc97')+text(246,52,'長針（分針）')+text(246,74,done0?'大格數 × 5 分鐘':'一大格有幾分鐘？')+
        text(170,108,'先讀小時，再讀分鐘');
    }
  }else if(r.visual==='frac-complement'){
    const den=r.den||5, num=r.num||2, compFrac=session.filled('compFrac'), mulDone=session.filled('mulOp');
    const dx=300/den, splitX=20+num*dx;
    art=text(170,16,'整體 '+r.tot+' '+(r.unit||'')+' ＝ '+r.wholeFrac)+
      repeat(den,i=>rect(20+i*dx,26,dx,34,i<num?'#ffdc97':(compFrac?'#57b8ad':'#eef7ec')))+
      text((20+splitX)/2,80,r.givenLabel+' '+num+'/'+den)+
      text((splitX+320)/2,80,r.targetLabel+' '+(compFrac||('？/'+den)))+
      text(170,108,mulDone?r.tot+' × '+r.compStr+' ＝ ？':compFrac?'已知'+r.targetLabel+'佔 '+r.compStr+'，由整體 '+r.tot+' 求數量':done0?'用 '+r.wholeFrac+' − '+num+'/'+den+' 算出'+r.targetLabel+'佔幾分之幾':'整體由'+r.givenLabel+'和'+r.targetLabel+'合起來，共 '+r.wholeFrac);
  }else if(r.visual==='frac-of-whole'){
    const den=r.den||4, num=r.num||1, num2=r.num2||0, tot=r.tot||20, per=session.filled('unitShare')||(done0?String(tot/den):'？');
    const dx=300/den;
    art=text(170,18,'總數 '+tot+' '+(r.unit||'')+' 平均分成 '+den+' 份')+
      repeat(den,i=>{
        const fill=i<num?(r.isRem?'#ffd8a8':'#57b8ad'):(i<num+num2?(r.isRem?'#f4b084':'#ffdc97'):'#fff');
        return rect(20+i*dx,30,dx,42,fill)+text(20+i*dx+dx/2,57,per);
      })+
      text(170,96,num2?(r.isRem?'彩色是已賣出／去掉的 '+num+' 份和 '+num2+' 份，白色是剩下的':r.isDiff?'綠格 '+num+' 份與黃格 '+num2+' 份相差多少份？':'綠格 '+num+' 份（'+num+'/'+den+'）＋ 黃格 '+num2+' 份（'+num2+'/'+den+'）'):
        (r.isRem?'橙色是去掉的 '+num+' 份，白色是餘下的 '+(den-num)+' 份':'塗色取走其中的 '+num+' 份（共 '+num+'/'+den+'）'));
  }else if(r.visual==='frac-two-parts'){
    const p1=session.filled('part1'), p2=session.filled('part2');
    art=text(170,18,'總數 '+r.tot+' '+(r.unit||'')+'：先分別算出兩部分')+
      rect(20,30,142,42,'#bce6df')+text(91,56,r.n1+'/'+r.d1+' → '+(p1!=null?p1+' '+(r.unit||''):'？'))+
      rect(178,30,142,42,'#ffdc97')+text(249,56,r.n2+'/'+r.d2+' → '+(p2!=null?p2+' '+(r.unit||''):'？'))+
      text(170,96,p1!=null&&p2!=null?(r.isRem?'從總數 '+r.tot+' 減去這兩部分':r.isDiff?'比較兩部分相差多少':'把這兩部分合起來'):'先用除法找 1 份，再乘分子');
  }else if(r.visual==='position'){
    const aligned=lab.pos==='align';
    if(r.compareRibbon){
      const x1=aligned?56:92, x2=56;
      art=text(170,16,'比較兩條絲帶長短：先對齊左端！')+
        line(56,28,56,92)+
        rect(x1,34,150,20,'#bce6df')+text(x1+75,49,'甲')+
        rect(x2,64,176,20,'#ffdc97')+text(x2+88,79,'乙')+
        text(170,112,aligned?'左端對齊紅線後，右端伸得更遠的一條較長！':'未對齊左端容易看錯，按按鈕試對齊');
      labBar='<div class="rg-lab">'+labBtn(aligned?'恢復原本位置':'把左端對齊比較','pos:align',aligned)+'</div>';
    }else{
      art=text(170,18,'位置順序示範（由左至右）')+
        rect(24,34,88,44,'#bce6df')+text(68,61,'第 1（最左）')+
        rect(126,34,88,44,'#ffdc97')+text(170,61,'第 2（之間）')+
        rect(228,34,88,44,'#d8f4d8')+text(272,61,'第 3（最右）')+
        text(170,104,'按題目順序逐一排好，再找指定位置');
    }
  }else if(r.visual==='parallel'){
    const meas=lab.par==='meas';
    art=text(170,16,'觀察兩條直線的距離變化')+
      '<line x1="28" y1="36" x2="158" y2="36" stroke="#185b63" stroke-width="3"/>'+
      '<line x1="28" y1="74" x2="158" y2="74" stroke="#185b63" stroke-width="3"/>'+
      '<line x1="188" y1="34" x2="312" y2="52" stroke="#185b63" stroke-width="3"/>'+
      '<line x1="188" y1="76" x2="312" y2="58" stroke="#185b63" stroke-width="3"/>';
    if(meas){
      art+='<path d="M56 36V74M130 36V74" stroke="#d75421" stroke-width="2" stroke-dasharray="3 2"/>'+
        text(93,59,'距離相同')+
        '<path d="M210 38V73M290 49V61" stroke="#c14424" stroke-width="2" stroke-dasharray="3 2"/>'+
        text(250,92,'愈近終會相交');
    }
    art+=text(93,108,done0?'處處等距：互相平行':'左組')+text(250,108,'右組');
    labBar='<div class="rg-lab">'+labBtn(meas?'收起量度線':'量度兩線間的距離','par:meas',meas)+'</div>';
  }else if(r.visual==='distributive'){
    const split=lab.dist==='split';
    art=text(170,16,'分配性質面積圖：把 99 看成 100 減去 1')+
      rect(34,30,224,48,'#bce6df')+text(146,59,'× 100')+
      rect(258,30,48,48,split?'#ffd8a8':'#bce6df',split?'stroke="#c14424" stroke-dasharray="4 3" stroke-width="2"':'')+
      text(282,59,split?'− ×1':'× 1')+
      text(170,104,split?'大長方形（×100）減去右邊細條（×1）':'按下方按鈕試把右邊 1 條剪去');
    labBar='<div class="rg-lab">'+labBtn(split?'合回整塊':'切開看：100 條減去 1 條','dist:split',split)+'</div>';
  }else if(r.visual==='frac-compare'){
    const same=lab.fc==='same';
    art=text(170,16,'比較分數大小示範（例：2/3 與 3/5）');
    const n1=same?15:3, s1=same?10:2, n2=same?15:5, s2=same?9:3;
    art+=repeat(n1,i=>rect(34+i*(252/n1),30,252/n1,22,i<s1?'#57b8ad':'#fff'))+text(308,46,same?'10/15':'2/3')+
      repeat(n2,i=>rect(34+i*(252/n2),62,252/n2,22,i<s2?'#ffdc97':'#fff'))+text(308,78,same?'9/15':'3/5')+
      text(170,117,same?'通分後每格一樣大，直接比格數！':'按下方按鈕把兩條切成相同格數比較');
    labBar='<div class="rg-lab">'+labBtn(same?'看原本分法':'切成同分母（15 格）對照','fc:same',same)+'</div>';
  }else if(r.visual==='order-compare'){
    const asc=r.asc!==false, mode=r.mode||'decimal', demo=lab.ord==='demo';
    const dirLine=asc?'由小至大：最小 → 較小 → 較大 → 最大':'由大至小：最大 → 較大 → 較小 → 最小';
    if(mode==='fraction'){
      art=text(170,16,dirLine)+
        rect(24,28,292,26,'#eef7ec')+text(170,46,demo?'例：比 1/2 和 2/3 → 通分成 3/6 和 4/6':'先通分成同分母，或與 1/2、1 比較')+
        rect(24,60,292,32,demo?'#fff0bd':'#fff')+text(170,81,demo?'3/6 ＜ 4/6，所以 1/2 較小、2/3 較大':(r.diagramNote||'確認方向後，逐對比較分子大小'))+
        text(170,114,done0?'方向對齊後，由左至右檢查一次':'先定排列方向，再比較分數大小');
      labBar='<div class="rg-lab">'+labBtn(demo?'收起例子':'看通分例子：1/2 與 2/3','ord:demo',demo)+'</div>';
    }else if(mode==='integer'){
      art=text(170,16,dirLine)+
        rect(24,28,292,26,'#eef7ec')+text(170,46,'位數越多數越大；位數相同由最高位比起')+
        rect(24,60,292,32,demo?'#fff0bd':'#fff')+text(170,81,demo?'例：308 和 380 → 百位同是 3，十位 8＞0':'對齊數位：千位 → 百位 → 十位 → 個位')+
        text(170,114,done0?(r.diagramNote||'由左至右順序檢查'):'先想清楚排列方向，再逐位比較');
      labBar='<div class="rg-lab">'+labBtn(demo?'收起例子':'看數位例子：308 與 380','ord:demo',demo)+'</div>';
    }else if(mode==='percent'){
      art=text(170,16,dirLine)+
        rect(24,28,292,26,'#eef7ec')+text(170,46,'先全部化成相同形式（小數或百分數）再比較')+
        rect(24,60,292,32,demo?'#fff0bd':'#fff')+text(170,81,demo?'例：0.35 ＝ 35%，1/4 ＝ 25% → 25% ＜ 35%':(r.diagramNote||'統一形式後，再按方向排列'))+
        text(170,114,done0?'排好後，由左至右讀一次核對':'先轉換成相同形式，避免直接比數字');
      labBar='<div class="rg-lab">'+labBtn(demo?'收起例子':'看換算例子：0.35 與 1/4','ord:demo',demo)+'</div>';
    }else{
      art=text(170,16,dirLine)+
        rect(34,26,272,24,'#eef7ec')+text(84,43,'個位')+text(170,43,'十分位')+text(256,43,'百分位')+
        rect(34,50,272,24,demo?'#fff0bd':'#fff')+text(84,67,demo?'0':'？')+text(170,67,demo?'. 4':'？')+text(256,67,demo?'8':'？')+
        rect(34,74,272,24,demo?'#bce6df':'#fff')+text(84,91,demo?'0':'？')+text(170,91,demo?'. 5':'？')+text(256,91,demo?'0':'？')+
        text(170,116,demo?'例：0.48 和 0.50 → 十分位 5＞4，所以 0.5 較大':done0?(r.diagramNote||'對齊小數點，從最高位逐位比'):'先確定排列方向，再對齊小數點比較');
      labBar='<div class="rg-lab">'+labBtn(demo?'收起例子':'對齊看例子：0.48 與 0.5','ord:demo',demo)+'</div>';
    }
  }else if(r.visual==='match-equiv'){
    const demo=lab.meq==='demo';
    const leftTitle=r.leftTitle||'左邊項目', rightTitle=r.rightTitle||'右邊等值';
    const exLeft=r.exLeft||'3/5', exMid=r.exMid||'3 ÷ 5 ＝ 6/10', exRight=r.exRight||'0.6';
    art=text(170,16,r.banner||'把左右相等的項目配對')+
      rect(18,32,94,46,'#bce6df')+text(65,60,demo?exLeft:leftTitle)+
      '<path d="M116 55H222M214 48L224 55L214 62" fill="none" stroke="#c14424" stroke-width="2.5"/>'+
      text(170,46,demo?exMid:(r.bridgeLabel||'換算／計算'))+
      rect(228,32,94,46,'#ffdc97')+text(275,60,demo?exRight:rightTitle)+
      text(170,104,demo?'小例子示範：先換算左邊，再在右邊找出等值答案':(r.diagramNote||'逐題把左邊算出或換算，再找右邊配對'));
    labBar='<div class="rg-lab">'+labBtn(demo?'返回方法圖':'看小例子示範（'+exLeft+' ↔ '+exRight+'）','meq:demo',demo)+'</div>';
  }else if(r.visual==='sort-calc'){
    const bins=Array.isArray(r.bins)&&r.bins.length>=2?r.bins:['甲組','乙組'];
    const demo=lab.sc==='demo';
    const bw=Math.floor(296/Math.min(3,bins.length))-8;
    art=text(170,16,r.banner||'先看分類條件，再逐張核對')+
      bins.slice(0,3).map((b,i)=>rect(22+i*(bw+10),30,bw,44,i%2?'#ffdc97':'#bce6df')+text(22+i*(bw+10)+bw/2,57,String(b).slice(0,12))).join('')+
      text(170,96,demo?(r.exText||'先估算或算出結果，再決定放進哪一格'):(r.diagramNote||'讀清楚每組條件，把每張卡逐一檢驗'));
    if(r.exText)labBar='<div class="rg-lab">'+labBtn(demo?'收起例子':'看判斷小例子','sc:demo',demo)+'</div>';
  }else if(r.visual==='frac-benchmark'){
    const demo=lab.fb==='demo', target=r.target||'1/2';
    art=text(170,16,'用基準數 '+target+' 比較分數大小')+
      line(32,56,308,56)+
      line(32,46,32,66)+text(32,82,'0')+
      line(170,42,170,70)+text(170,84,'1/2')+
      line(308,46,308,66)+text(308,82,'1')+
      '<circle cx="170" cy="56" r="6" fill="#d75421"/>'+
      (demo?'<circle cx="118" cy="56" r="6" fill="#086d70"/>'+text(118,38,'2/5 (<1/2)')+
        '<circle cx="222" cy="56" r="6" fill="#16855b"/>'+text(222,38,'4/6 (>1/2)'):'')+
      text(170,112,demo?'2×2=4＜5 → 小於 1/2；4×2=8＞6 → 大於 1/2':'把「分子 × 2」跟「分母」比較，馬上看出大於或小於 1/2！');
    labBar='<div class="rg-lab">'+labBtn(demo?'收起示範':'看例子：2/5 和 4/6 跟 1/2 比','fb:demo',demo)+'</div>';
  }else if(r.sub==='order'){
    const demo=lab.ord==='demo';
    art=text(170,16,done1?'先對齊數位，再由最高位逐位比較':'數位對齊比較表')+
      rect(34,26,272,24,'#eef7ec')+text(84,43,'個位')+text(170,43,'十分位')+text(256,43,'百分位')+
      rect(34,50,272,24,demo?'#fff0bd':'#fff')+text(84,67,demo?'0':'？')+text(170,67,demo?'. 4':'？')+text(256,67,demo?'8':'？')+
      rect(34,74,272,24,demo?'#bce6df':'#fff')+text(84,91,demo?'0':'？')+text(170,91,demo?'. 5':'？')+text(256,91,demo?'0':'？')+
      text(170,116,demo?'例：對齊看看 0.48 和 0.50 的每一格':done0?(r.diagramNote||'先定方向再逐位比較'):'先想清楚排列方向，再按示範比大小');
    labBar='<div class="rg-lab">'+labBtn(demo?'收起示範':'對齊看例子：0.48 與 0.5','ord:demo',demo)+'</div>';
  }else if(r.sub==='charts'){
    art=text(170,16,'觀察三種常見統計圖的外觀')+
      rect(16,26,96,72,'#eef7ec')+rect(30,64,14,24,'#147974')+rect(54,48,14,40,'#147974')+rect(78,56,14,32,'#147974')+text(64,112,'棒形圖')+
      rect(122,26,96,72,'#fff0bd')+'<polyline points="134,82 158,64 182,70 206,40" fill="none" stroke="#c14424" stroke-width="3"/>'+text(170,112,'折線圖')+
      rect(228,26,96,72,'#eef7ec')+'<circle cx="276" cy="62" r="24" fill="#bce6df" stroke="#185b63" stroke-width="2"/><path d="M276 62V38A24 24 0 0 1 298 72Z" fill="#e08a2e"/>'+text(276,112,'圓形圖');
  }else{
    art=text(170,22,r.banner||'分析題目條件')+
      rect(24,38,292,42,'#eef7ec')+text(170,64,done0?(r.diagramNote||'對照題目條件逐項核對'):'先想清楚這類題的判斷方法')+
      text(170,104,done0?'回到原題，按剛才的方法作答':'核對題目條件後，選出正確方法');
  }

  const controls=s.task==='choose'&&s.choices?renderChoices(s.choices,p.text+':'+session.index):'';
  return svg('互動概念實驗板',art,h)+labBar+controls;
}
