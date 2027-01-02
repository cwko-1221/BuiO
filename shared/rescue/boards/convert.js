import {svg,rect,text,renderChoices,repeat} from './common.js';
function hundredGrid(x0,y0,size,shaded){
  const cell=size/10;
  let out='';
  const clamped=Math.max(0,Math.min(100,shaded));
  const full=Math.floor(clamped), frac=clamped-full;
  for(let r=0;r<10;r++){
    for(let c=0;c<10;c++){
      const idx=r*10+c, x=x0+c*cell, y=y0+r*cell;
      out+='<rect x="'+x+'" y="'+y+'" width="'+cell+'" height="'+cell+'" fill="'+(idx<full?'#4eb0a5':'#fff')+'" stroke="#7ea6a8" stroke-width="0.6"/>';
      if(idx===full&&frac>0.01){
        out+='<rect x="'+x+'" y="'+y+'" width="'+(cell*frac)+'" height="'+cell+'" fill="#4eb0a5"/>';
      }
    }
  }
  return out+'<rect x="'+x0+'" y="'+y0+'" width="'+size+'" height="'+size+'" fill="none" stroke="#185b63" stroke-width="1.8"/>';
}

export function convert(session){
  const {plan:p,step:s}=session, r=p.relation;
  let art='', h=124;

  if(r.mode==='reduce'||r.mode==='expand'){
    const fDone=session.filled('factor');
    const barX=30, barW=280;
    if(r.mode==='reduce'){
      const den=Math.min(r.den,20), num=Math.min(r.num,den), dx=barW/den;
      art=text(170,16,'分數約分：把小份合併成較大的等份（'+r.num+'/'+r.den+'）');
      // Top bar: original parts
      art+=repeat(den,i=>rect(barX+i*dx,26,dx,28,i<num?'#57b8ad':'#f5f8f7'));
      // Bottom bar: merged preview once factor is filled!
      if(fDone&&Number(fDone)>1&&r.den%Number(fDone)===0){
        const k=Number(fDone), groups=Math.min(r.den/k,20), gW=barW/groups;
        art+=text(170,68,'每 '+k+' 格合成 1 大格（分子分母同 ÷ '+k+'）')+
          repeat(groups,i=>rect(barX+i*gW,76,gW,28,i<r.num/k?'#ffdc97':'#fff','stroke="#b2461b" stroke-width="2"'));
      }else{
        art+=rect(barX,72,barW,28,'#fff','stroke-dasharray="5 3"')+
          text(170,91,'找出能同時整除 '+r.num+' 和 '+r.den+' 的最大公因數');
      }
      art+=text(170,118,'總塗色長度不變，分數大小不變');
    }else{
      const den=Math.min(r.den,12), num=Math.min(r.num,den), dx=barW/den;
      art=text(170,16,'分數擴分：把每 1 份再細分（'+r.num+'/'+r.den+' → ?/'+r.targetDen+'）')+
        repeat(den,i=>rect(barX+i*dx,26,dx,28,i<num?'#57b8ad':'#f5f8f7'));
      const tDen=Math.min(r.targetDen,24), tDx=barW/tDen;
      art+=repeat(tDen,i=>rect(barX+i*tDx,70,tDx,28,s.stage==='check'&&i<r.num*(tDen/den)?'#ffdc97':'#fff'));
      art+=text(170,116,s.stage==='check'?'每 1 格細分成 '+fDone+' 小格，分子同乘 '+fDone:fDone?'每 1 格細分成 '+fDone+' 小格，想想分子怎樣變':'看看下條共有幾小格，分母乘了幾倍？');
    }
  }else if(r.mode==='improper-to-mixed'){
    const wDone=session.filled('whole');
    const den=Math.min(r.den,10), wholes=Math.min(Math.floor(r.num/r.den),5), rem=r.num%r.den;
    art=text(170,16,'假分數化帶分數：每 '+r.den+' 份湊滿 1 整條（'+r.fromText+'）');
    if(wDone!=null){
      // Draw visual stacked full bars (wholes) + 1 partial bar (WITHOUT printing rem number!)
      const stripW=180, dx=stripW/den;
      for(let row=0;row<Math.min(wholes,3);row++){
        art+=repeat(den,i=>rect(40+i*dx,26+row*22,dx,16,'#57b8ad'))+text(248,39+row*22,'第 '+(row+1)+' 條');
      }
      if(wholes>3)art+=text(248,92,'共 '+wholes+' 整條');
      art+=rect(40,94,stripW,16,'#fff','stroke-dasharray="4 3"')+text(266,107,'還剩 ?/'+r.den);
    }else{
      const dx=260/den;
      art+=repeat(den,i=>rect(40+i*dx,36,dx,30,'#bce6df'))+
        text(170,86,'1 整條 ＝ '+r.den+'/'+r.den+'，看看 '+r.num+' 份可湊成幾整條？');
    }
  }else if(r.mode==='mixed-to-improper'){
    const wp=session.filled('wholeParts');
    const den=Math.min(r.den,10), stripW=220, dx=stripW/den;
    art=text(170,16,'帶分數化假分數：把整數 '+r.whole+' 也切成 1/'+r.den)+
      repeat(den,i=>rect(34+i*dx,30,dx,24,'#57b8ad'))+text(290,47,'× '+r.whole+' 條')+
      repeat(den,i=>rect(34+i*dx,64,dx,24,i<r.num?'#ffdc97':'#fff'))+text(290,81,'+ '+r.num+'/'+r.den)+
      text(170,112,wp!=null?'整數是 '+wp+' 個 1/'+r.den+'，再加上 '+r.num+' 個':'先算 '+r.whole+' 整條共有多少個 1/'+r.den);
  }else if(['pct-to-dec','dec-to-pct','pct-to-frac','frac-to-pct'].includes(r.mode)){
    // Real 10×10 hundred-grid visual!
    const pctNum=r.pv!=null?Number(r.pv):r.dec!=null?Number(r.dec)*100:r.num&&r.den?(r.num/r.den)*100:0;
    art=text(170,16,r.title+'（百格圖：整張 ＝ 100%）')+
      hundredGrid(28,26,84,pctNum)+
      rect(134,36,184,36,'#ffdc97')+text(226,59,r.fromText+'  →  '+r.toTemplate)+
      text(226,96,session.index>0?'每小格是 1% ＝ 0.01':'先確認移位方向或乘除 100');
  }else{
    art=text(170,18,r.title)+
      rect(24,34,120,46,'#bce6df')+text(84,62,r.fromText)+
      '<path d="M152 57H188m-7-6l7 6-7 6" fill="none" stroke="#b2461b" stroke-width="2.5"/>'+
      rect(196,34,120,46,'#ffdc97')+text(256,62,r.toTemplate)+
      text(170,104,'按步驟完成換算並檢查最簡形式');
  }

  const controls=s.task==='choose'&&s.choices?renderChoices(s.choices,p.text+':'+session.index):'';
  return svg('數值互化圖',art,h)+controls;
}