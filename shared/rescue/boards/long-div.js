import {svg,rect,text,line,renderChoices} from './common.js';
function placeArc(x1,x2,y){
  const mid=(x1+x2)/2;
  return '<path d="M'+x1+' '+y+' Q'+mid+' '+(y+16)+' '+x2+' '+y+'" fill="none" stroke="#d75421" stroke-width="2.2"/>'+
    '<path d="M'+(x2-5)+' '+(y+4)+' L'+x2+' '+y+' L'+(x2-5)+' '+(y-4)+'" fill="none" stroke="#d75421" stroke-width="2"/>';
}
export function longDiv(session){
  const {plan:p,step:s}=session, r=p.relation;
  let art='', controls='';

  // Decimal-shift Phase 1 (before shifted is filled): show clean decimal-shift jump arcs
  if(r.mode==='decimal-shift'&&(s.phase==='shift'||!session.filled('shifted'))){
    const chosen=s.task!=='choose';
    const shift=r.shift||1;
    art=text(170,18,'商不變性質：除數與被除數同乘 '+(chosen?r.factor:'？'))+
      rect(20,28,128,44,'#bce6df')+text(84,54,'除數 '+r.b)+
      rect(192,28,128,44,'#ffdc97')+text(256,54,'被除數 '+r.a);
    if(chosen){
      art+=placeArc(82,82+Math.min(28,shift*14),60)+placeArc(252,252+Math.min(28,shift*14),60);
    }
    art+=text(170,98,chosen?'兩個數的小數點同時向右移 '+shift+' 位':'除數是小數，先把除數變成整數');
    if(s.task==='choose'&&s.choices)controls=renderChoices(s.choices,p.text+':'+session.index);
    return svg('小數除法化整',art,112)+controls;
  }

  // Full vertical long-division tableau (integer, decimal-dividend, AND shifted decimal-shift!)
  const aStr=String(r.digits||r.newA||r.a).replace('.','');
  const bStr=String(r.divB||r.newB||r.b);
  const dotAfter=r.dotAfterDigit!=null?r.dotAfterDigit:-1;
  const stages=r.stages||[];
  const dx=aStr.length>=5?24:28;
  const bW=bStr.length*11+16;
  const totalW=bW+aStr.length*dx+24;
  const x0=Math.max(bW+22,Math.round(170-(totalW-bW)/2+16));
  const yQ=26, yA=56;
  const colX=c=>x0+c*dx+12;

  // Divisor highlight when estimating quotient OR multiplying
  const isMulStep=stages.some(st=>s.key===st.mKey);
  const isQStep=stages.some(st=>s.key===st.qKey);
  if(isMulStep||isQStep){
    art+=rect(x0-bW-8,yA-19,bW-2,25,'#ffdc97','stroke="#b2461b" stroke-width="2"');
  }

  // Long-division bracket + divisor + dividend digits
  art+='<path d="M'+(x0-10)+' '+(yA+6)+' Q'+(x0-4)+' '+(yA-10)+' '+(x0-2)+' '+(yA-22)+' H'+(x0+aStr.length*dx+10)+'" fill="none" stroke="#185b63" stroke-width="2.5"/>';
  art+=text(x0-bW/2-9,yA,bStr);
  for(let i=0;i<aStr.length;i++)art+=text(colX(i),yA,aStr[i]);

  // Draw completed quotient highlight BEFORE decimal point so the red dot renders cleanly on top!
  const lastSt=stages.at(-1);
  if(s.stage==='check'&&stages.length){
    const leftQ=colX(stages[0].col)-13, rightQ=colX(lastSt.col)+13;
    art+=rect(leftQ,yQ-18,rightQ-leftQ,24,'#d8f4d8','stroke="#086d70" stroke-width="2"');
  }

  // Decimal point & alignment line (if decimal dividend)
  if(dotAfter>0&&dotAfter<aStr.length){
    const dotX=(colX(dotAfter-1)+colX(dotAfter))/2;
    const aligned=session.filled('aligned')!=null;
    art+='<circle cx="'+dotX+'" cy="'+(yA+2)+'" r="3" fill="#153c4b"/>';
    if(s.key==='aligned'||aligned){
      art+='<line x1="'+dotX+'" y1="'+(yQ+2)+'" x2="'+dotX+'" y2="'+(yA-2)+'" stroke="#d75421" stroke-width="2" stroke-dasharray="3 3"/>'+
        '<circle cx="'+dotX+'" cy="'+(yQ+2)+'" r="'+(aligned?3.5:3)+'" fill="'+(aligned?'#d75421':'#f0b35e')+'"/>';
    }
  }

  // Draw quotient digits above bracket
  for(const st of stages){
    const qv=session.filled(st.qKey);
    const cx=colX(st.col);
    const isMulQ=s.key===st.mKey;
    if(s.key===st.qKey){
      art+=rect(cx-12,yQ-18,24,24,'#fff0bd','stroke="#b2461b" stroke-width="2"')+text(cx,yQ,'？');
    }else if(qv!=null){
      if(isMulQ)art+=rect(cx-12,yQ-18,24,24,'#ffdc97','stroke="#b2461b" stroke-width="2"');
      art+=text(cx,yQ,qv==='zero'?'0':qv);
    }
  }

  // Helper to draw right-aligned numbers in exact place-value columns
  const drawNum=(valStr,endCol,yy,color='#153c4b',prefix='')=>{
    const str=String(valStr);
    let out='';
    for(let k=0;k<str.length;k++){
      const c=endCol-(str.length-1-k);
      out+='<text x="'+colX(c)+'" y="'+yy+'" text-anchor="middle" fill="'+color+'">'+str[k]+'</text>';
    }
    if(prefix){
      const leftC=endCol-str.length;
      out+='<text x="'+colX(leftC)+'" y="'+yy+'" text-anchor="middle" fill="#b2461b">'+prefix+'</text>';
    }
    return out;
  };

  // Draw vertical 商 -> 乘 -> 減 -> 落 rows below dividend ALL THE WAY to final remainder!
  let y=yA+26, curRowY=yA;
  if(s.key==='aligned'){
    art+=text(170,y+16,'先對齊商的小數點，再逐位做長除法');
    if(s.task==='choose'&&s.choices)controls=renderChoices(s.choices,p.text+':'+session.index);
    return svg('小數長除法直式',art,y+32)+controls;
  }

  for(let i=0;i<stages.length;i++){
    const st=stages[i];
    const qDone=session.filled(st.qKey)!=null;
    const mDone=session.filled(st.mKey)!=null;
    const rDone=session.filled(st.rKey)!=null;
    const activeQ=s.key===st.qKey, activeM=s.key===st.mKey, activeR=s.key===st.rKey;
    const isLast=i===stages.length-1;

    if(curRowY===yA&&!qDone&&!activeM&&!activeR){
      const len=String(st.cur).length;
      const sx=colX(st.col-len+1)-12;
      art='<rect x="'+sx+'" y="'+(yA-18)+'" width="'+(len*dx-2)+'" height="25" rx="5" fill="#fff0bd" stroke="#d79c38" stroke-width="1.6"/>'+art;
      break;
    }

    if(qDone&&st.q>0){
      if(activeM){
        const span=String(st.prod).length;
        const leftCol=st.col-span+1;
        art+='<text x="'+colX(leftCol-1)+'" y="'+y+'" text-anchor="middle" fill="#b2461b">−</text>'+
          rect(colX(leftCol)-12,y-18,(span-1)*dx+24,24,'#fff0bd','stroke="#b2461b" stroke-width="2"')+
          text((colX(leftCol)+colX(st.col))/2,y,'？');
        y+=26;
        break;
      }
      if(mDone){
        art+=drawNum(st.prod,st.col,y,'#185b63','−');
        const barLeft=colX(st.col-String(st.cur).length)+10;
        const barRight=colX(st.col)+14;
        art+=line(barLeft,y+7,barRight,y+7);
        y+=25;
        if(activeR){
          const span=String(st.rem).length;
          const leftCol=st.col-span+1;
          art+=rect(colX(leftCol)-13,y-18,(span-1)*dx+26,24,'#fff0bd','stroke="#b2461b" stroke-width="2"')+
            text((colX(leftCol)+colX(st.col))/2,y,'？');
          y+=22;
          break;
        }
        if(rDone){
          curRowY=y;
          art+=drawNum(st.rem,st.col,y,'#086d70');
          if(st.nextDigit!=null){
            const nextSt=stages[i+1];
            if(nextSt&&s.key===nextSt.qKey){
              const len=String(nextSt.cur).length;
              art+='<rect x="'+(colX(nextSt.col-len+1)-12)+'" y="'+(y-18)+'" width="'+(len*dx)+'" height="25" rx="5" fill="#fff0bd" stroke="#d79c38" stroke-width="1.6"/>';
              if(st.rem>0)art+=drawNum(st.rem,st.col,y,'#086d70');
            }
            const nx=colX(st.col+1);
            art+='<path d="M'+nx+' '+(yA+8)+' V'+(y-20)+'" stroke="#d75421" stroke-width="1.8" stroke-dasharray="3 3"/>'+
              '<path d="M'+(nx-4)+' '+(y-24)+' L'+nx+' '+(y-18)+' L'+(nx+4)+' '+(y-24)+'" fill="none" stroke="#d75421" stroke-width="1.8"/>'+
              '<text x="'+nx+'" y="'+y+'" text-anchor="middle" fill="#b2461b" font-weight="700">'+st.nextDigit+'</text>';
          }
          y+=25;
        }
      }
    }else if(qDone&&st.q===0&&!isLast){
      if(curRowY>yA&&st.nextDigit!=null){
        const sameY=curRowY, nx=colX(st.col+1);
        const nextSt=stages[i+1];
        if(nextSt&&s.key===nextSt.qKey){
          const len=String(nextSt.cur).length;
          art+='<rect x="'+(colX(nextSt.col-len+1)-12)+'" y="'+(sameY-18)+'" width="'+(len*dx)+'" height="25" rx="5" fill="#fff0bd" stroke="#d79c38" stroke-width="1.6"/>';
          art+=drawNum(st.cur,st.col,sameY,'#b2461b');
        }
        art+='<path d="M'+nx+' '+(yA+8)+' V'+(sameY-20)+'" stroke="#d75421" stroke-width="1.8" stroke-dasharray="3 3"/>'+
          '<path d="M'+(nx-4)+' '+(sameY-24)+' L'+nx+' '+(sameY-18)+' L'+(nx+4)+' '+(sameY-24)+'" fill="none" stroke="#d75421" stroke-width="1.8"/>'+
          '<text x="'+nx+'" y="'+sameY+'" text-anchor="middle" fill="#b2461b" font-weight="700">'+st.nextDigit+'</text>';
      }
    }
    if(activeQ||activeM||activeR)break;
  }

  const h=Math.max(124,y+20);
  const curStage=stages.find(st=>st.qKey===s.key||st.mKey===s.key||st.rKey===s.key)||lastSt;
  if(curStage){
    const caption=s.stage==='check'
      ? '直式完成！看上方綠框寫出商'+(r.quotientOnly?'（只寫商）':'')
      : s.key===curStage.mKey
        ? '相乘：'+bStr+' × '+curStage.q
        : s.key===curStage.rKey
          ? '相減求餘：'+curStage.cur+' − '+curStage.prod
          : curStage.q===0
            ? curStage.cur+' 不夠 '+bStr+' 除，補 0'
            : '想乘數表：'+bStr+' × ？ 最接近 '+curStage.cur;
    art+=text(170,h-6,caption);
  }
  if(r.quotientOnly)art+=text(294,20,'只寫商');
  if(s.task==='choose'&&s.choices)controls=renderChoices(s.choices,p.text+':'+session.index);
  return svg('長除法直式',art,h)+controls;
}