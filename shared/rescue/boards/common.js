export const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export const button=(label,kind,value='',attrs='')=>'<button type="button" data-act="'+kind+'" data-val="'+esc(value)+'" '+attrs+'>'+esc(label)+'</button>';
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
export const svg=(name,content,height=112)=>'<svg role="img" aria-label="'+esc(name)+'" viewBox="0 0 340 '+height+'">'+content+'</svg>';
export const text=(x,y,t)=>'<text x="'+x+'" y="'+y+'" text-anchor="middle">'+esc(t)+'</text>';
export const rect=(x,y,w,h,c='#bce6df',extra='')=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="3" fill="'+c+'"'+(extra.includes('stroke=')?'':' stroke="#296269"')+(extra?' '+extra:'')+'/>';
export const line=(x,y,u,v)=>'<path d="M'+x+' '+y+'L'+u+' '+v+'" stroke="#285775" stroke-width="2"/>';
export const cards=p=>[...p.givens.map(g=>[g.id,g.value+' '+g.unit]),['goal','？ '+p.unknown.unit]];
export const ticket=(items,w)=>items.map(([id,label])=>button(label,'card',id,'draggable="true" aria-pressed="'+(w.card===id)+'"')).join('');
export const slot=label=>button(label,'drop','','class="rg-drop"');
export const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
