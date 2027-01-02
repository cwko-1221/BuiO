import {svg,rect,text,renderChoices} from './common.js';
function countLeaves(n){return n.type==='num'?1:countLeaves(n.left)+countLeaves(n.right);}
function maxDepth(n){return n.type==='num'?0:1+Math.max(maxDepth(n.left),maxDepth(n.right));}
function nodeExpr(n){return n.type==='num'?n.text:n.left.text+' '+n.op+' '+n.right.text;}

export function opsTree(session){
  const {plan:p,step:s}=session, r=p.relation;
  const curStage=r.ops.find(op=>op.pickKey===s.key||op.valKey===s.key||op.ruleKey===s.key);
  const tree=curStage?.tree||r.ops.at(-1)?.tree;
  const isPick=s.task==='choose'&&curStage&&s.key===curStage.pickKey;
  const isFill=s.task==='fill'&&curStage&&s.key===curStage.valKey;
  const choiceVals=new Set((s.choices||[]).map(([v])=>v));

  let art='';
  let h=148;
  if(tree){
    const leaves=countLeaves(tree), depth=Math.max(1,maxDepth(tree));
    const yStep=Math.min(44,Math.floor(96/depth));
    h=Math.max(132,38+depth*yStep+36);
    const padX=22, spanX=340-padX*2;
    let leafIdx=0;
    const pos=new Map();
    function layout(n,d){
      if(n.type==='num'){
        const x=leaves===1?170:padX+(leafIdx+0.5)*(spanX/leaves);
        leafIdx++;
        pos.set(n,{x,y:28+d*yStep});
        return;
      }
      layout(n.left,d+1);layout(n.right,d+1);
      const L=pos.get(n.left), R=pos.get(n.right);
      pos.set(n,{x:(L.x+R.x)/2,y:28+d*yStep});
    }
    layout(tree,0);

    // Draw edges first
    let edges='', nodes='';
    function render(n){
      const P=pos.get(n);
      const isReady=n.type==='op'&&n.left.type==='num'&&n.right.type==='num';
      const expr=isReady?nodeExpr(n):'';
      const isActive=curStage&&!isPick&&expr===curStage.subExpr;
      const isClickable=isPick&&isReady&&choiceVals.has(expr);
      if(n.type==='op'){
        const L=pos.get(n.left), R=pos.get(n.right);
        const edgeCol=isActive?'#b2461b':'#5e8a8d';
        const edgeW=isActive?'3.2':'2';
        edges+='<line x1="'+P.x+'" y1="'+P.y+'" x2="'+L.x+'" y2="'+L.y+'" stroke="'+edgeCol+'" stroke-width="'+edgeW+'"/>'+
          '<line x1="'+P.x+'" y1="'+P.y+'" x2="'+R.x+'" y2="'+R.y+'" stroke="'+edgeCol+'" stroke-width="'+edgeW+'"/>';
        render(n.left);render(n.right);
        const fill=isActive?'#fff0bd':'#d7f3ed';
        const stroke=isActive?'#b2461b':'#185b63';
        const openG=isClickable?'<g class="rg-tree-node" data-act="answer" data-val="'+expr.replace(/"/g,'&quot;')+'">':'<g>';
        nodes+=openG+'<circle cx="'+P.x+'" cy="'+P.y+'" r="15" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+(isActive?3:2)+'"/>'+
          text(P.x,P.y+5,n.op)+'</g>';
        if(isActive&&isFill){
          // Highlight the entire active sub-branch!
          const bx=Math.min(L.x,R.x)-24, bw=Math.abs(R.x-L.x)+48;
          edges='<rect x="'+Math.max(8,bx)+'" y="'+(P.y-19)+'" width="'+Math.min(324,bw)+'" height="'+(L.y-P.y+36)+'" rx="12" fill="#fff7db" fill-opacity=".85" stroke="#d79c38" stroke-dasharray="5 3" stroke-width="2"/>'+edges;
        }
      }else{
        const isF=n.text.includes('/');
        const w=Math.max(38,Math.min(64,(isF?3:n.text.length)*11+14));
        const bh=isF?34:26;
        nodes+=rect(P.x-w/2,P.y-bh/2,w,bh,'#eef7ec')+text(P.x,P.y+5,n.text);
      }
    }
    render(tree);
    art=edges+nodes+text(170,h-8,isPick?'點選先算的運算圓圈或下方按鈕':isFill?'先算虛線框內：'+curStage.subExpr+' ＝ ？':curStage?'先看這一步的規則：'+curStage.subExpr:'最後一步：'+r.finalText+' ＝ ？');
  }else{
    art=rect(14,26,312,34,'#eef7ec')+text(170,48,r.finalText);
  }
  const controls=s.task==='choose'&&s.choices?renderChoices(s.choices,p.text+':'+session.index):'';
  return svg('四則混合算式樹',art,h)+controls;
}