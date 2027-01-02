import fs from 'node:fs/promises';import path from 'node:path';import sharp from 'sharp';
const root=path.resolve('artifacts/pokemon-rpg-art-overhaul/user-animation-review/matte-annotations'),data=JSON.parse(await fs.readFile(path.join(root,'annotations.json'),'utf8')),out=path.join(root,'review-sheets');await fs.mkdir(out,{recursive:true});
for(const r of Object.values(data)){
 if(!r.marks.length)continue;const tiles=[];
 for(const [i,m]of r.marks.entries()){
  if(!m.snapshot)throw Error(`Missing snapshot: ${r.id} ${m.id}`);
  const img=await sharp(path.join(root,m.snapshot)).flatten({background:'#684078'}).png().toBuffer(),p=m.points.map(([x,y])=>[x*256,y*384]);let shape;
  if(m.tool==='ellipse'){let [a,b]=[p[0],p[p.length-1]];shape=`<ellipse cx="${(a[0]+b[0])/2}" cy="${(a[1]+b[1])/2}" rx="${Math.max(4,Math.abs(b[0]-a[0])/2)}" ry="${Math.max(4,Math.abs(b[1]-a[1])/2)}"/>`;}
  else shape=`<polyline points="${p.map(a=>a.join(',')).join(' ')}"/>`;
  const ink=Buffer.from(`<svg width="256" height="384"><g stroke="#ff415c" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round">${shape}</g></svg>`);
  const label=Buffer.from(`<svg width="256" height="35"><rect width="100%" height="100%" fill="#101b22"/><text x="5" y="23" fill="white" font-size="14">${i+1} ${['front','back','left','right'][m.direction]} frame ${m.frame}</text></svg>`);
  const x=(i%4)*266,y=Math.floor(i/4)*429;tiles.push({input:label,left:x,top:y},{input:img,left:x,top:y+35},{input:ink,left:x,top:y+35});
 }
 await sharp({create:{width:1064,height:Math.ceil(r.marks.length/4)*429,channels:4,background:'#101b22'}}).composite(tiles).png().toFile(path.join(out,r.id+'.png'));console.log(r.id,r.marks.length);
}
