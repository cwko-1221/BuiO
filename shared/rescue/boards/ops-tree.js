import {svg,rect,text,line,esc,renderChoices} from './common.js';
import {columns as columnsBoard} from './columns.js?v=guide23';
import {multiply as multiplyBoard} from './multiply.js?v=guide23';
import {longDiv as longDivBoard} from './long-div.js?v=guide23';

const fmtOp=s=>String(s||'').replace(/-/g,'−');

function stepBanner(op,idx,total){
  const label='第'+(idx+1)+'/'+total+'步：';
  const expr=fmtOp(op.beforeText);
  const sub=fmtOp(op.subExpr);
  const pos=expr.indexOf(sub);
  const fullLen=label.length+expr.length;
  const fs=fullLen>28?11:fullLen>22?12:13;
  let inner='';
  if(pos>=0){
    const pre=expr.slice(0,pos), post=expr.slice(pos+sub.length);
    inner='<tspan fill="#185b63" font-weight="700">'+esc(label)+'</tspan>'+
      (pre?'<tspan fill="#607680" font-weight="600">'+esc(pre)+'</tspan>':'')+
      '<tspan fill="#b2461b" font-weight="800">'+esc(sub)+'</tspan>'+
      (post?'<tspan fill="#607680" font-weight="600">'+esc(post)+'</tspan>':'');
  }else{
    inner='<tspan fill="#185b63" font-weight="700">'+esc(label)+'</tspan><tspan fill="#b2461b" font-weight="800">'+esc(sub)+'</tspan>';
  }
  return '<text class="rg-step-hd" x="170" y="18" text-anchor="middle" style="font-size:'+fs+'px">'+inner+'</text>'+
    '<line x1="16" y1="26" x2="324" y2="26" stroke="#d5e1e4" stroke-width="1.2" stroke-dasharray="4 3"/>';
}

function wrapWithBanner(boardHtml,bannerSvg,bannerH=28){
  const m=boardHtml.match(/^(<svg\b[^>]*viewBox="0 0 340 )(\d+)("[^>]*>)([\s\S]*?)(<\/svg>)([\s\S]*)$/);
  if(!m)return boardHtml;
  const [,open,hStr,closeOpen,inner,closeSvg,rest]=m;
  return open+(Number(hStr)+bannerH)+closeOpen+bannerSvg+'<g transform="translate(0,'+bannerH+')">'+inner+'</g>'+closeSvg+rest;
}

function compactVertical(rel){
  const {a,b,op}=rel;
  if(op==='÷'){
    const aStr=String(a), bStr=String(b);
    const dx=28, bW=bStr.length*11+16;
    const x0=Math.round(170-(aStr.length*dx)/2+bW/2);
    const yQ=26, yA=58;
    const colX=c=>x0+c*dx+12;
    let art=rect(x0-bW-8,yA-19,bW-2,25,'#ffdc97','stroke="#b2461b" stroke-width="1.8"')+
      '<path d="M'+(x0-10)+' '+(yA+6)+' Q'+(x0-4)+' '+(yA-10)+' '+(x0-2)+' '+(yA-22)+' H'+(x0+aStr.length*dx+10)+'" fill="none" stroke="#185b63" stroke-width="2.5"/>'+
      text(x0-bW/2-9,yA,bStr);
    for(let i=0;i<aStr.length;i++)art+=text(colX(i),yA,aStr[i]);
    const qX=colX(aStr.length-1);
    art+=rect(qX-13,yQ-19,26,25,'#fff0bd','stroke="#b2461b" stroke-width="2"')+text(qX,yQ,'？');
    return svg('直式除法',art,84).replace('<svg ','<svg class="rg-digits" ');
  }
  const top=op==='×'&&b.length>a.length?b:a;
  const bot=op==='×'&&b.length>a.length?a:b;
  const width=Math.max(top.length,bot.length)+1;
  const dx=36, x=i=>Math.round(170+(width-1)*dx/2-i*dx);
  const yA=34, yB=68, yLine=80, yAns=110;
  const glyph=op==='-'?'−':op;
  let art='';
  for(let i=0;i<top.length;i++)art+=text(x(i),yA,top.at(-1-i));
  for(let i=0;i<bot.length;i++)art+=text(x(i),yB,bot.at(-1-i));
  art+=text(x(width-1),yB,glyph)+line(x(width-1)-16,yLine,x(0)+18,yLine);
  const boxLeft=x(width-1)+8, boxW=x(0)+16-boxLeft;
  art+=rect(boxLeft,yAns-20,boxW,26,'#fff0bd','stroke="#b2461b" stroke-width="2"')+
    text(boxLeft+boxW/2,yAns,'？');
  return svg('直式計算',art,124).replace('<svg ','<svg class="rg-digits" ');
}

export function opsTree(session){
  const {plan:p,step:s}=session, r=p.relation;
  const stageIdx=s.stageIdx!=null?s.stageIdx:Math.max(0,r.ops.findIndex(op=>op.pickKey===s.key||op.valKey===s.key||op.ruleKey===s.key));
  const curStage=r.ops[stageIdx]||r.ops.at(-1);
  const choices=s.choices?s.choices.map(([v,l])=>[v,fmtOp(l)]):null;
  const controls=s.task==='choose'&&choices?renderChoices(choices,p.text+':'+session.index):'';

  // 1. Order-of-operations choice (brackets / ×÷ before +-): clean horizontal expression card (no tree)
  if(s.mode==='pick'){
    const expr=fmtOp(curStage.beforeText);
    const hasBr=curStage.beforeText.includes('(')||curStage.beforeText.includes('[');
    const rule=hasBr?'括號最先，再乘除，最後加減':'先乘除，後加減';
    const art=text(170,18,'運算次序：'+rule)+
      rect(18,30,304,46,'#eef7ec','stroke="#185b63" stroke-width="2"')+
      text(170,58,expr)+
      text(170,96,'點選下方要先算的部分');
    return svg('運算次序',art,106)+controls;
  }

  // 2. Step-by-step vertical calculation for integer / decimal multi-step arithmetic
  if(!r.isFrac&&curStage?.sub&&s.subKind){
    const banner=stepBanner(curStage,stageIdx,r.ops.length);
    if(s.subKind==='compact'){
      return wrapWithBanner(compactVertical(curStage.sub.relation),banner,28)+controls;
    }
    const prefix='st'+stageIdx+'_';
    const subSession={
      plan:{...p,kind:curStage.sub.kind,relation:curStage.sub.relation},
      step:{...s,key:s.subKey??s.key},
      index:session.index,
      work:session.work,
      filled:k=>session.filled(prefix+k)
    };
    let html='';
    if(s.subKind==='columns')html=columnsBoard(subSession);
    else if(s.subKind==='multiply')html=multiplyBoard(subSession);
    else if(s.subKind==='long-div')html=longDivBoard(subSession);
    if(html)return wrapWithBanner(html,banner,28);
  }

  // 3. Clean step-by-step cards for fraction multi-step expressions (no tree)
  const isCheck=s.stage==='check';
  const expr=fmtOp(curStage?curStage.beforeText:r.finalText);
  const sub=fmtOp(curStage?curStage.subExpr:r.finalText);
  const art=text(170,18,'第 '+(stageIdx+1)+' / '+r.ops.length+' 步')+
    rect(18,28,304,44,'#eef7ec','stroke="#5e8a8d" stroke-width="1.8"')+
    text(170,55,expr)+
    rect(46,82,248,44,'#fff0bd','stroke="#d79c38" stroke-width="2"')+
    text(170,109,isCheck?'最後一步：'+sub+' ＝ ？':'先算：'+sub+' ＝ ？');
  return svg('分步計算',art,134)+controls;
}