export const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const FRAC_RE=/(?:(\d+)\s+)?(\d+|？|\?)\s*\/\s*(\d+|？|\?)/g;
export function fmtHtml(x){
  return esc(x).replace(FRAC_RE,(_,w,n,d)=>{
    const f='<span class="rg-frac"><span class="rg-fn">'+n+'</span><span class="rg-fd">'+d+'</span></span>';
    return w?'<span class="rg-mixed"><span>'+w+'</span>'+f+'</span>':f;
  });
}
export const button=(label,kind,value='',attrs='')=>'<button type="button" data-act="'+kind+'" data-val="'+esc(value)+'" '+attrs+'>'+fmtHtml(label)+'</button>';
export const choice=(label,value)=>button(label,'answer',value);
export function renderChoices(choices,seed=''){
  if(!Array.isArray(choices)||!choices.length)return '';
  if(choices.length===1)return '<div class="rg-choices">'+choice(choices[0][1],choices[0][0])+'</div>';
  // Deterministic seeded Fisher-Yates shuffle so correct option is not biased to index 0
  let h=2166136261;
  for(let i=0;i<seed.length;i++){h^=seed.charCodeAt(i);h=Math.imul(h,16777619);}
  const arr=choices.slice();
  for(let i=arr.length-1;i>0;i--){
    h=Math.imul(h^i,16777619)>>>0;
    const j=h%(i+1);
    [arr[i],arr[j]]=[arr[j],arr[i]];
  }
  return '<div class="rg-choices">'+arr.map(([v,l])=>choice(l,v)).join('')+'</div>';
}
export const svg=(name,content,height=112)=>'<svg role="img" aria-label="'+esc(name)+'" viewBox="0 0 340 '+(height+6)+'">'+content+'</svg>';
function charWidth(str,size=15){
  let w=0;
  for(const ch of String(str)){
    if(/[\u2e80-\u9fff\uff00-\uffef]/.test(ch))w+=size*0.98;
    else if(/[ .·,，()（）:：]/.test(ch))w+=size*0.42;
    else w+=size*0.62;
  }
  return w;
}
export function text(x,y,t){
  const s=String(t??'');
  if(!/(\d+|？|\?)\s*\/\s*(\d+|？|\?)/.test(s))return '<text x="'+x+'" y="'+y+'" text-anchor="middle">'+esc(s)+'</text>';
  const segs=[];
  let last=0;
  for(const m of s.matchAll(/(\d+|？|\?)\s*\/\s*(\d+|？|\?)/g)){
    if(m.index>last)segs.push({kind:'t',text:s.slice(last,m.index)});
    segs.push({kind:'f',num:m[1],den:m[2]});
    last=m.index+m[0].length;
  }
  if(last<s.length)segs.push({kind:'t',text:s.slice(last)});
  for(const g of segs){
    if(g.kind==='t')g.w=charWidth(g.text,15);
    else g.w=Math.max(charWidth(g.num,12),charWidth(g.den,12),14)+6;
  }
  const rawW=segs.reduce((a,g)=>a+g.w,0);
  const sc=rawW>324?324/rawW:1;
  const cy=y<18?18:y;
  const totalW=rawW*sc;
  let cur=x-totalW/2, out='';
  for(const g of segs){
    const gw=g.w*sc, cx=cur+gw/2;
    if(g.kind==='t'){
      if(g.text.trim())out+='<text x="'+cx.toFixed(1)+'" y="'+cy+'" text-anchor="middle"'+(sc<0.98?' font-size="'+(15*sc).toFixed(1)+'"':'')+'>'+esc(g.text)+'</text>';
    }else{
      const by=cy-5, bw=Math.max(12,(g.w-4)*sc), fs=(11.5*sc).toFixed(1);
      out+='<text class="rg-svg-f" x="'+cx.toFixed(1)+'" y="'+(by-2.8).toFixed(1)+'" text-anchor="middle" font-size="'+fs+'">'+esc(g.num)+'</text>'+
        '<line x1="'+(cx-bw/2).toFixed(1)+'" y1="'+by.toFixed(1)+'" x2="'+(cx+bw/2).toFixed(1)+'" y2="'+by.toFixed(1)+'" stroke="#153c4b" stroke-width="1.6"/>'+
        '<text class="rg-svg-f" x="'+cx.toFixed(1)+'" y="'+(by+11.2*sc).toFixed(1)+'" text-anchor="middle" font-size="'+fs+'">'+esc(g.den)+'</text>';
    }
    cur+=gw;
  }
  return out;
}
export const rect=(x,y,w,h,c='#bce6df',extra='')=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="3" fill="'+c+'"'+(extra.includes('stroke=')?'':' stroke="#296269"')+(extra?' '+extra:'')+'/>';
export const line=(x,y,u,v)=>'<path d="M'+x+' '+y+'L'+u+' '+v+'" stroke="#285775" stroke-width="2"/>';
export const cards=p=>[...p.givens.map(g=>[g.id,g.value+' '+g.unit]),['goal','？ '+p.unknown.unit]];
export const ticket=(items,w)=>items.map(([id,label])=>button(label,'card',id,'draggable="true" aria-pressed="'+(w.card===id)+'"')).join('');
export const slot=label=>button(label,'drop','','class="rg-drop"');
export const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
