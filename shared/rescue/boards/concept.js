import {svg,rect,text,line,renderChoices,button,repeat} from './common.js';
function labBtn(label,val,active){
  return button(label,'lab',val,active?'class="on" aria-pressed="true"':'aria-pressed="false"');
}
export function concept(session){
  const {plan:p,step:s}=session, r=p.relation, lab=session.lab||{};
  const done0=session.index>0, done1=session.index>1;
  let art='', labBar='', h=124;

  if(r.visual==='quad'){
    const mode=lab.quad||'';
    if(r.perp){
      art=line(170,18,170,104)+line(80,61,260,61)+
        text(170,14,'兩條互相垂直的直線');
      if(mode==='angle'){
        art+=rect(170,47,14,14,'#ffd8a8')+rect(156,47,14,14,'#ffd8a8')+
          rect(170,61,14,14,'#ffd8a8')+rect(156,61,14,14,'#ffd8a8')+
          text(192,43,'1')+text(148,43,'2')+text(148,84,'3')+text(192,84,'4');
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
      text(104,106,sliced?'橫切面與底面同形！':faces?'2 個圓平面':'圓柱體')+
      text(244,106,faces?'1 個平面 + 1 尖頂':'圓錐體');
    labBar='<div class="rg-lab">'+
      labBtn('平行底面切開看截面','solid:slice',sliced)+
      labBtn('標示平底面','solid:faces',faces)+'</div>';
  }else if(r.visual==='place'){
    const places=['萬','千','百','十','個'];
    const showOrder=lab.place==='order'||done0;
    art=text(170,18,r.num?'題目數字：'+r.num+'（自己從最右邊對齊）':'數位表（由最右邊開始數）')+
      repeat(5,i=>rect(35+i*54,28,54,26,i===4&&showOrder?'#ffdc97':'#eef7ec')+text(62+i*54,46,showOrder?places[i]:'？')+
        rect(35+i*54,54,54,32,'#fff')+text(62+i*54,76,'？'));
    if(showOrder){
      art+='<path d="M292 98H56m9-6l-9 6 9 6" fill="none" stroke="#b2461b" stroke-width="2.5"/>'+
        text(170,116,'由最右邊個位 ← 往左逐位對應');
    }else{
      art+=text(170,112,'按下方按鈕看數位排列方向');
    }
    labBar='<div class="rg-lab">'+labBtn('顯示由右往左方向','place:order',lab.place==='order')+'</div>';
  }else if(r.visual==='factor'){
    const d=Number(r.div)||5;
    const mode=lab.fac||'';
    art=text(170,16,'點陣分組實驗：每行放 '+d+' 粒，看看能否剛好排滿');
    if(mode){
      const sampleN=mode==='ok'?d*3:(d*2+(d>2?2:1));
      const rows=Math.floor(sampleN/d), rem=sampleN%d;
      const dx=Math.min(26,180/d), x0=74;
      art+=rect(24,24,292,72,rem===0?'#eef7ec':'#fff3e6');
      for(let row=0;row<rows;row++){
        for(let col=0;col<d;col++){
          art+='<circle cx="'+(x0+col*dx)+'" cy="'+(38+row*18)+'" r="6" fill="#086d70"/>';
        }
      }
      for(let k=0;k<rem;k++){
        art+='<circle cx="'+(x0+k*dx)+'" cy="'+(38+rows*18)+'" r="6" fill="#c14424"/>';
      }
      art+=text(248,54,sampleN+' 粒')+text(248,74,rem===0?'剛好 '+rows+' 行':'多出 '+rem+' 粒')+
        text(170,114,done0?(rem===0?sampleN+' 能被 '+d+' 整除，是 '+d+' 的倍數':sampleN+' 除以 '+d+' 有餘數，不是倍數'):(rem===0?'剛好排完，沒有剩餘':'有 '+rem+' 粒多出來，不能剛好分完'));
    }else{
      art+=rect(24,28,292,64,'#eef7ec')+text(170,65,'按下方按鈕試分點陣，觀察有沒有剩餘！')+
        text(170,112,'想想怎樣檢驗一個數是不是 '+d+' 的倍數');
    }
    labBar='<div class="rg-lab">'+
      labBtn('試分 '+(d*3)+' 粒','fac:ok',mode==='ok')+
      labBtn('試分 '+(d*2+(d>2?2:1))+' 粒','fac:rem',mode==='rem')+'</div>';
  }else if(r.visual==='compass'){
    const rot=(lab.comp||0)*90;
    const dirs=['北','東','南','西'];
    art='<circle cx="170" cy="58" r="36" fill="#eef7ec" stroke="#185b63" stroke-width="2"/>'+
      line(170,26,170,90)+line(138,58,202,58)+
      text(170,16,'北')+text(218,62,done0||rot===90?'東':'？')+text(170,110,done0||rot===180?'南':'？')+text(122,62,done0||rot===270?'西':'？')+
      '<g transform="rotate('+rot+' 170 58)"><path d="M170 28L178 58H162Z" fill="#d75421"/><circle cx="170" cy="58" r="5" fill="#185b63"/></g>';
    labBar='<div class="rg-lab">'+
      labBtn('↻ 向右轉 90°（目前面向：'+dirs[lab.comp||0]+'）','comp:cw',false)+
      labBtn('↺ 重設向北','comp:reset',false)+'</div>';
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
      text(170,108,same?'通分後每格一樣大，直接比格數！':'按下方按鈕把兩條切成相同格數比較');
    labBar='<div class="rg-lab">'+labBtn(same?'看原本分法':'切成同分母（15 格）對照','fc:same',same)+'</div>';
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
      rect(16,26,96,72,'#eef7ec')+rect(30,64,14,24,'#147974')+rect(54,48,14,40,'#147974')+rect(78,56,14,32,'#147974')+text(64,112,done0?'棒形圖：比數量':'棒形圖')+
      rect(122,26,96,72,'#fff0bd')+'<polyline points="134,82 158,64 182,70 206,40" fill="none" stroke="#c14424" stroke-width="3"/>'+text(170,112,done0?'折線圖：看趨勢':'折線圖')+
      rect(228,26,96,72,'#eef7ec')+'<circle cx="276" cy="62" r="24" fill="#bce6df" stroke="#185b63" stroke-width="2"/><path d="M276 62V38A24 24 0 0 1 298 72Z" fill="#e08a2e"/>'+text(276,112,done0?'圓形圖：看比例':'圓形圖');
  }else{
    art=text(170,22,r.banner||'分析題目條件')+
      rect(24,38,292,42,'#eef7ec')+text(170,64,done0?(r.diagramNote||'對照題目條件逐項核對'):'先想清楚這類題的判斷方法')+
      text(170,104,'核對題目條件後，選出正確方法');
  }

  const controls=s.task==='choose'&&s.choices?renderChoices(s.choices,p.text+':'+session.index):'';
  return svg('互動概念實驗板',art,h)+labBar+controls;
}