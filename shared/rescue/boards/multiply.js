import {svg,rect,text,line,renderChoices,repeat} from './common.js';
export function multiply(session){
  const {plan:p,step:s}=session, r=p.relation;
  let art='', controls='', h=124;

  if(r.mode==='scale10'){
    const dirDone=session.filled('dir')!=null||session.index>0&&s.key!=='dir';
    const plDone=session.filled('places');
    const dir=dirDone?(r.dir==='right'?'→':'←'):'？';
    const places=['千','百','十','個','十分','百分'];
    art=text(170,16,'數位軌：'+r.a+' '+r.op+' '+r.b)+
      repeat(6,i=>rect(20+i*50,26,50,24,i===3?'#ffdc97':'#eef7ec')+text(45+i*50,43,places[i])+rect(20+i*50,50,50,30,'#fff'));
    const [intP,decP='']=String(r.a).split('.');
    for(let i=0;i<intP.length;i++){
      const col=3-(intP.length-1-i);
      if(col>=0&&col<=3)art+=text(45+col*50,71,intP[i]);
    }
    for(let i=0;i<decP.length;i++){
      const col=4+i;
      if(col<=5)art+=text(45+col*50,71,decP[i]);
    }
    art+='<circle cx="220" cy="76" r="4" fill="#c14424"/>';
    if(dirDone){
      const steps=plDone?Math.min(2,Number(plDone)):1;
      const sign=r.dir==='right'?1:-1;
      for(let k=0;k<steps;k++){
        const x1=220+sign*k*50, x2=220+sign*(k+1)*50;
        art+='<path d="M'+x1+' 82 Q'+((x1+x2)/2)+' 99 '+x2+' 82" fill="none" stroke="#d75421" stroke-width="2.5"/>'+
          '<path d="M'+(x2-sign*5)+' 87 L'+x2+' 82 L'+(x2-sign*6)+' 78" fill="none" stroke="#d75421" stroke-width="2"/>';
      }
    }
    art+=text(170,112,'小數點向 '+dir+' 移 '+(plDone??'？')+' 位');
  }else if(r.mode==='array'){
    const rows=Math.min(+r.a,9), cols=Math.min(+r.b,10);
    const dx=Math.min(24,260/cols), dy=Math.min(14,76/rows);
    const x0=170-(cols*dx)/2, y0=24;
    art=text(170,16,r.a+' 排，每排 '+r.b+' 個');
    for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
      art+='<circle cx="'+(x0+(j+.5)*dx)+'" cy="'+(y0+(i+.5)*dy)+'" r="4" fill="'+(i<Math.floor(rows/2)?'#086d70':'#e08a2e')+'"/>';
    }
  }else if(r.mode==='decimal'){
    const dpDone=session.filled('dp');
    const intDone=s.stage==='check'||s.key==='res';
    const [ia,da='']=String(r.a).split('.'), [ib,db='']=String(r.b).split('.');
    art=text(170,18,'小數乘法：先數小數位，再當整數相乘')+
      rect(22,30,136,46,'#bce6df')+text(90,52,r.a)+text(90,69,dpDone!=null?da.length+' 位小數':'數小數點後')+
      text(170,56,'×')+
      rect(182,30,136,46,'#ffdc97')+text(250,52,r.b)+text(250,69,dpDone!=null?db.length+' 位小數':'數小數點後')+
      text(170,104,intDone?'算 '+r.intA+' × '+r.intB+'，從右數 '+dpDone+' 位點小數點':dpDone!=null?'合共 '+dpDone+' 位小數':'數出兩個數合共有幾位小數');
  }else if(r.mode==='vertical'){
    // HK Vertical Column Multiplication:
    // - Direct product entry (e.g. 56 -> auto places 6 in column + small carry 5 straddling horizontal line at top-left between tens & ones!)
    // - 2-digit × 2-digit: Row 1 pads 0 then tens-multiplier (個位×十位, 十位×十位), Row 2 ones-multiplier (個位×個位, 十位×個位), then add!
    const multiRow=r.rows.length>1;
    const maxCols=Math.max(String(Number(r.a)*Number(r.b)).length,r.a.length+1)+1;
    const dx=Math.min(36,Math.floor(240/maxCols));
    const rightX=170+((maxCols-1)*dx)/2;
    const colX=c=>rightX-c*dx;
    const yA=36, yB=68, yLine1=82, yRow0=112;

    // Single continuous rounded highlight bar wrapping the two active digits (vertical or diagonal!)
    if(s.aCol!=null&&s.bCol!=null){
      const ax=colX(s.aCol), ay=yA-6, bx=colX(s.bCol), by=yB-6;
      art+='<line x1="'+ax+'" y1="'+ay+'" x2="'+bx+'" y2="'+by+'" stroke="#d79c38" stroke-width="28" stroke-linecap="round"/>'+
        '<line x1="'+ax+'" y1="'+ay+'" x2="'+bx+'" y2="'+by+'" stroke="#fff0bd" stroke-width="24" stroke-linecap="round"/>';
    }else if(s.bCol!=null){
      art+=rect(colX(s.bCol)-14,yB-19,28,26,'#fff0bd','stroke="#d79c38" stroke-width="2"');
    }

    // Multiplicand digits (a) and multiplier digits (b)
    for(let c=0;c<r.a.length;c++)art+=text(colX(c),yA,r.a[r.a.length-1-c]);
    for(let c=0;c<r.b.length;c++)art+=text(colX(c),yB,r.b[r.b.length-1-c]);
    const opCol=Math.max(r.a.length,r.b.length);
    art+=text(colX(opCol),yB,'×');
    art+=line(colX(maxCols-1)-14,yLine1,colX(0)+16,yLine1);

    // Draw each product row & collect small line-straddling carry marks (drawn AFTER line so they overlap cleanly!)
    let carries='', lastY=yRow0;
    r.rows.forEach((row,rIdx)=>{
      const y=yRow0+rIdx*32;
      lastY=y;
      const isActiveRow=s.rowIdx===rIdx;
      const padDone=row.shift===0||session.filled('pad_'+rIdx)!=null;
      const rowDone=multiRow&&session.filled('top_'+rIdx)!=null;
      // Padded 0(s) in Row 1 (tens multiplier row)
      if(row.shift>0){
        if(s.padStep&&isActiveRow){
          art+=rect(colX(0)-13,y-19,26,25,'#fff0bd','stroke="#b2461b" stroke-width="2"')+text(colX(0),y,'？');
          art+='<path d="M'+colX(row.bCol)+' '+(yB+7)+' Q'+(colX(0)+10)+' '+(y-20)+' '+colX(0)+' '+(y-19)+'" fill="none" stroke="#d75421" stroke-width="2" stroke-dasharray="4 3"/>';
        }else if(padDone){
          for(let z=0;z<row.shift;z++){
            art+=rect(colX(z)-12,y-18,24,23,'#fff0bd','stroke="#d79c38" stroke-width="1.5"')+
              '<text x="'+colX(z)+'" y="'+y+'" text-anchor="middle" fill="#b2461b" font-weight="700">0</text>';
          }
        }
      }
      // Completed digits, small carry at top-left between columns overlapping the rule, & active ? cell
      for(const cell of row.cells){
        const ansCol=cell.aCol+row.shift;
        if(!cell.isTop){
          const filledRaw=session.filled('d_'+rIdx+'_'+cell.aCol);
          if(s.key==='d_'+rIdx+'_'+cell.aCol){
            art+=rect(colX(ansCol)-13,y-19,26,25,'#fff0bd','stroke="#b2461b" stroke-width="2"')+text(colX(ansCol),y,'？');
          }else if(filledRaw!=null){
            // System automatically places ones digit in column & small carry at top-left overlapping the horizontal line!
            art+=text(colX(ansCol),y,String(cell.digit));
            if(cell.outCarry>0&&!rowDone){
              const cx=(colX(ansCol)+colX(ansCol+1))/2;
              const cy=rIdx===0?yLine1:(y-16);
              carries+='<text class="rg-carry" x="'+cx+'" y="'+cy+'" dy=".35em" text-anchor="middle">'+cell.outCarry+'</text>';
            }
          }
        }else if(multiRow||s.key==='top_'+rIdx||session.filled('top_'+rIdx)!=null){
          const topVal=session.filled('top_'+rIdx);
          if(s.key==='top_'+rIdx){
            const span=cell.prefix.length;
            const leftCol=ansCol+span-1;
            art+=rect(colX(leftCol)-13,y-19,(span-1)*dx+26,25,'#fff0bd','stroke="#b2461b" stroke-width="2"')+
              text((colX(leftCol)+colX(ansCol))/2,y,'？');
          }else if(topVal!=null){
            for(let k=0;k<topVal.length;k++){
              const c=ansCol+(topVal.length-1-k);
              art+=text(colX(c),y,topVal[k]);
            }
          }
        }else if(s.finalCell){
          // Single-row check stage (e.g. 98 × 7): show ？ beside 6 while small carry 5 straddles the line!
          const span=cell.prefix.length;
          const leftCol=ansCol+span-1;
          art+=rect(colX(leftCol)-13,y-19,(span-1)*dx+26,25,'#fff0bd','stroke="#b2461b" stroke-width="2"')+
            text((colX(leftCol)+colX(ansCol))/2,y,'？');
        }
      }
    });

    art+=carries;

    if(multiRow&&s.sumStep){
      const yLine2=lastY+12, ySum=lastY+38;
      art+=text(colX(maxCols-1),lastY,'+')+
        line(colX(maxCols-1)-14,yLine2,colX(0)+16,yLine2)+
        rect(colX(maxCols-2)-14,ySum-19,(maxCols-2)*dx+28,25,'#eef7ec','stroke="#086d70" stroke-dasharray="5 3" stroke-width="2"')+
        text((colX(maxCols-2)+colX(0))/2,ySum,'？');
      h=ySum+18;
    }else{
      h=Math.max(134,lastY+22);
    }
    if(s.task==='choose'&&s.choices)controls=renderChoices(s.choices,p.text+':'+session.index);
    return svg('直式乘法',art,h).replace('<svg ','<svg class="rg-digits" ')+controls;
  }else{
    // Fallback proportional area model for 3+ × 3+
    const parts=r.parts;
    const weights=parts.map(pt=>{
      const m=String(pt.head).match(/\d+/);
      return m?Math.max(18,Math.min(120,Math.sqrt(Number(m[0]))*10)):40;
    });
    const totW=weights.reduce((a,b)=>a+b,0);
    const totalPx=268, x0=50, y0=46, boxH=44;
    art+=text(24,y0+27,r.rowLabel)+text(184,14,r.topLabel);
    let cx=x0;
    parts.forEach((pt,i)=>{
      const w=Math.max(54,(weights[i]/totW)*totalPx);
      const drawW=i===parts.length-1?Math.max(50,x0+totalPx-cx):Math.min(w,x0+totalPx-cx-(parts.length-1-i)*50);
      const filled=session.filled(pt.key);
      const active=s.key===pt.key;
      const fill=active?'#fff0bd':filled!=null?'#bce6df':'#f4f7f5';
      const extra=active?'stroke="#b2461b" stroke-width="2.5"':'';
      art+=rect(cx,y0,drawW,boxH,fill,extra)+
        text(cx+drawW/2,y0-8,pt.head)+
        text(cx+drawW/2,y0+27,filled!=null?filled:'？');
      cx+=drawW;
    });
    const sumLabel=parts.map(pt=>session.filled(pt.key)??'？').join(' ＋ ');
    art+=text(170,114,'面積相加：'+sumLabel);
  }
  if(s.task==='choose'&&s.choices)controls=renderChoices(s.choices,p.text+':'+session.index);
  return svg('乘法模型',art,h)+controls;
}