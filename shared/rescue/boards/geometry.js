import {button,svg,rect,text,line,renderChoices,ticket,cards,slot,repeat} from './common.js';
export function geometry(session){
  const {plan:p,step:s,state:w}=session, r=p.relation;
  const get=id=>p.givens.find(g=>g.id===id);
  const L=get(r.length), W=get(r.width||r.length);
  const isPerim=p.kind==='perimeter';
  if(r.shape==='triangle'||r.shape==='parallelogram'){
    const b=+L.value, h=+W.value;
    const bw=200, bh=Math.max(58,Math.min(102,bw*h/Math.max(b,1)));
    const x0=70, y0=20;
    let art='';
    if(r.shape==='triangle'){
      const px=x0+bw*0.35;
      if(s.task!=='choose'||w.level>=2)art+=rect(x0,y0,bw,bh,'#f4f7f5').replace('stroke="#296269"','stroke="#8fa9a4" stroke-dasharray="5 4"');
      art+='<polygon points="'+x0+','+(y0+bh)+' '+(x0+bw)+','+(y0+bh)+' '+px+','+y0+'" fill="#bce6df" stroke="#185b63" stroke-width="2.5"/>';
      art+='<path d="M'+px+' '+y0+'V'+(y0+bh)+'" stroke="#c14424" stroke-width="2" stroke-dasharray="4 3"/>';
      art+=text(x0+bw/2,y0+bh+18,'底 '+L.value+L.unit)+text(px+26,y0+bh/2,'高 '+W.value+W.unit);
    }else{
      const off=34;
      art+='<polygon points="'+(x0+off)+','+y0+' '+(x0+bw+off)+','+y0+' '+(x0+bw)+','+(y0+bh)+' '+x0+','+(y0+bh)+'" fill="#bce6df" stroke="#185b63" stroke-width="2.5"/>';
      art+='<path d="M'+(x0+off)+' '+y0+'V'+(y0+bh)+'" stroke="#c14424" stroke-width="2" stroke-dasharray="4 3"/>';
      if(session.lab?.slice){
        art=rect(x0+off,y0,bw,bh,'#bce6df');
      }
      if(session.lab?.slice)art+='<polygon points="'+(x0+bw)+','+y0+' '+(x0+bw+off)+','+y0+' '+(x0+bw)+','+(y0+bh)+'" fill="#ffdc97" fill-opacity=".6" stroke="#c14424" stroke-dasharray="4 3"/>';
      art+=text(x0+bw/2,y0+bh+18,'底 '+L.value+L.unit)+text(x0+off+24,y0+bh/2,'高 '+W.value+W.unit);
    }
    const controls=s.task==='choose'&&s.choices?renderChoices(s.choices,p.text+':'+session.index):'';
    return svg(r.shape==='triangle'?'三角形底與高':'平行四邊形底與高',art,y0+bh+28)+(r.shape==='parallelogram'?button(session.lab?.slice?'放回左邊':'沿高剪開，移到右邊','lab','slice:move'):'')+controls;
  }
  const a=+L.value, b=+W.value;
  const maxW=196, maxH=86;
  const scale=Math.min(maxW/Math.max(a,1),maxH/Math.max(b,1));
  const rw=Math.max(66,a*scale), rh=Math.max(46,b*scale);
  const X=Math.round((340-rw)/2), Y=24;
  let art='';
  if(s.task==='choose'&&s.region){
    const edgeZone='<g data-act="answer" data-val="edge"><rect x="'+X+'" y="'+Y+'" width="'+rw+'" height="'+rh+'" fill="none" stroke="#fff" stroke-opacity=".01" stroke-width="20"/><rect x="'+X+'" y="'+Y+'" width="'+rw+'" height="'+rh+'" fill="none" stroke="#296269" stroke-width="4" stroke-dasharray="8 4"/></g>';
    const inZone='<g data-act="answer" data-val="in">'+rect(X+10,Y+10,rw-20,rh-20,'#dff0d2')+text(X+rw/2,Y+rh/2+5,'裏面')+'</g>';
    art=rect(X,Y,rw,rh,'#eef7ec')+inZone+edgeZone+text(X+rw/2,Y-8,L.value+L.unit)+(r.shape==='square'?'':text(X-28,Y+rh/2+5,W.value+W.unit));
  }else if(isPerim){
    art=rect(X,Y,rw,rh,'#dff0d2')+'<rect x="'+X+'" y="'+Y+'" width="'+rw+'" height="'+rh+'" fill="none" stroke="#b2461b" stroke-width="4.5"/>';
    art+=text(X+rw/2,Y-8,L.value+L.unit);
    if(r.shape==='square'){
      const done=s.task!=='choose';
      art+=text(X+rw/2,Y+rh+18,done?L.value+L.unit:'？')+text(X-26,Y+rh/2+5,done?L.value+L.unit:'？')+text(X+rw+26,Y+rh/2+5,done?L.value+L.unit:'？');
    }else{
      const bottomDone=s.task!=='place'||s.side==='right';
      const rightDone=s.task!=='place';
      art+=text(X-28,Y+rh/2+5,W.value+W.unit);
      art+=bottomDone?text(X+rw/2,Y+rh+18,L.value+L.unit):'<rect '+(s.side==='bottom'?'data-act="drop" ':'')+'x="'+(X+rw/2-28)+'" y="'+(Y+rh+4)+'" width="56" height="22" rx="4" fill="#f1fcfa" stroke="#087773" stroke-dasharray="4 3"/>'+text(X+rw/2,Y+rh+20,'？');
      art+=rightDone?text(X+rw+28,Y+rh/2+5,W.value+W.unit):'<rect '+(s.side==='right'?'data-act="drop" ':'')+'x="'+(X+rw+5)+'" y="'+(Y+rh/2-12)+'" width="52" height="24" rx="4" fill="#f1fcfa" stroke="#087773" stroke-dasharray="4 3"/>'+text(X+rw+31,Y+rh/2+5,'？');
    }
  }else{
    // Area grid!
    art=rect(X,Y,rw,rh,'#ffffff');
    if(r.grid){
      const cols=s.task==='count'&&s.axis==='cols'?(w.count??0):a;
      const rows=s.task==='count'&&s.axis==='cols'?(cols?1:0):s.task==='count'&&s.axis==='rows'?(w.count??1):b;
      const cw=rw/a, ch=rh/b;
      for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
        art+='<rect x="'+(X+i*cw)+'" y="'+(Y+j*ch)+'" width="'+cw+'" height="'+ch+'" fill="'+(i<a&&j<b?'#bce6df':'#f8c6b4')+'" stroke="#296269" stroke-width="1"/>';
      }
    }else{
      const cols=Math.min(a,8), rows=Math.min(b,5), cw=rw/cols, ch=rh/rows;
      if(s.task!=='place')for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
        art+='<rect x="'+(X+i*cw)+'" y="'+(Y+j*ch)+'" width="'+cw+'" height="'+ch+'" fill="#bce6df" stroke="#296269" stroke-opacity=".4"/>';
      }
    }
    art+=text(X+rw/2,Y-8,L.value+L.unit)+text(X-28,Y+rh/2+5,W.value+W.unit);
    if(r.price){
      const price=get(r.price);
      art+=rect(280,Y+4,24,24,'#ffdc97')+text(292,Y+46,'每格')+text(292,Y+62,price.value+price.unit);
    }
  }
  let controls='';
  if(s.task==='choose'&&s.choices)controls=renderChoices(s.choices,p.text+':'+session.index);
  if(s.task==='place')controls=ticket(cards(p).slice(0,-1),w)+slot(s.side==='right'?'放到右邊':'放到對邊');
  return svg(isPerim?'圖形周界':'圖形面積',art,Y+rh+30)+controls;
}
