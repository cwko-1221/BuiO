import fs from 'node:fs/promises';
import sharp from 'sharp';
// Eight-phase four-beat walk with 75% stance duty: one paw swings at a time.
// This is a pose reference for drawing, never a generated creature sprite.
const line=(pts,color,width)=>`<polyline points="${pts.map(p=>`${p.x},${p.y}`).join(' ')}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
function joint(a,b,forward) {
  const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),along=d/2,h=Math.sqrt(Math.max(0,24**2-along**2));
  const sign=forward?-1:1;
  return {x:a.x+dx*.5-sign*dy/d*h,y:a.y+dy*.5+sign*dx/d*h};
}
const groups=[];
for(let i=0;i<8;i++) {
  const t=i/8,legs=[];
  for(const [name,x,offset,near,front] of [['left-hind',115,.75,false,false],['left-front',192,.5,false,true],['right-hind',115,.25,true,false],['right-front',192,0,true,true]]) {
    const p=(t+offset)%1,stance=p<.75;
    const travel=stance ? 18-48*p : -18+144*(p-.75);
    const lift=stance?0:Math.sin((p-.75)*4*Math.PI)*12;
    const root={x,y:235},paw={x:x+travel,y:277-lift};
    legs.push({name,root,knee:joint(root,paw,!front),paw,near});
  }
  let drawing='';
  for(const l of legs.filter(l=>!l.near))drawing+=line([l.root,l.knee,l.paw],'#a3b0b5',14)+`<ellipse cx="${l.paw.x+4}" cy="${l.paw.y}" rx="12" ry="5" fill="#a3b0b5"/>`;
  drawing+='<ellipse cx="151" cy="219" rx="60" ry="32" fill="#667e86"/><ellipse cx="214" cy="204" rx="37" ry="32" fill="#667e86"/><path d="M238 197L258 211L239 220" fill="#667e86"/>';
  drawing+='<path d="M145 192Q118 172 130 151Q153 127 173 151Q186 171 164 192Z" fill="#83958b"/>';
  for(const l of legs.filter(l=>l.near))drawing+=line([l.root,l.knee,l.paw],'#304c58',15)+`<ellipse cx="${l.paw.x+4}" cy="${l.paw.y}" rx="12" ry="5" fill="#304c58"/>`;
  drawing+=`<text x="160" y="307" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#526c76">${i+1} FOUR-BEAT WALK</text>`;
  groups.push(`<g transform="translate(${i%4*320},${Math.floor(i/4)*320})">${drawing}</g>`);
}
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="640"><rect width="1280" height="640" fill="#f7f6ef"/>${groups.join('')}</svg>`;
const base='pokemon-rpg-app/art-sources/overhaul/quadruped-right-pose-guide-v1';
await fs.writeFile(`${base}.svg`,svg);await sharp(Buffer.from(svg)).png().toFile(`${base}.png`);
console.log(`${base}.png — guide only`);
