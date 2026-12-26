import fs from 'node:fs/promises';import path from 'node:path';import sharp from 'sharp';import {chromium} from 'playwright';
const root=path.resolve('artifacts/pokemon-rpg-art-overhaul/user-animation-review'),data=JSON.parse(await fs.readFile(path.join(root,'matte-annotations/annotations.json'),'utf8')),out=path.join(root,'matte-annotations/model-comparisons');await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true}),page=await browser.newPage();await page.goto('http://127.0.0.1:3189/pokemon-matte-markup/');
try{for(const r of Object.values(data)){
 if(!r.marks.length)continue;const dir=path.join(root,'pokemon-video',r.id),cal=JSON.parse(await fs.readFile(path.join(dir,'crop-calibration.json'),'utf8')),order=r.speciesId==='meowth'?[0,2,1,1]:[0,1,2,2],layers=[];
 for(const [i,m]of r.marks.entries()){
  const stage=r.speciesId==='gyarados'?'refined-fullframe-v2':'segmented-fullframe-v1',file=`frame-${String(m.frame).padStart(4,'0')}.png`,url=`/pokemon-video/${r.id}/${stage}/${file}`,v=cal.views[order[m.direction]],s=cal.sharedScale;
  const after=await page.evaluate(async({url,v,s,source,mirror})=>{const img=new Image();img.src=url;await img.decode();const c=document.createElement('canvas');c.width=256;c.height=384;const x=c.getContext('2d'),dx=(256-v.crop.width*s)/2,dy=384-source.height*s;x.save();if(mirror){x.translate(256,0);x.scale(-1,1);}x.beginPath();x.rect(dx,0,v.crop.width*s,384);x.clip();x.drawImage(img,dx-v.crop.x*s,dy,source.width*s,source.height*s);x.restore();return c.toDataURL('image/png');},{url,v,s,source:cal.source,mirror:m.direction===3});
  const before=await fs.readFile(path.join(root,'matte-annotations',m.snapshot)),afterBytes=Buffer.from(after.split(',')[1],'base64');
  const p=m.points.map(([x,y])=>[x*256,y*384]);let shape;if(m.tool==='ellipse'){const a=p[0],b=p.at(-1);shape=`<ellipse cx="${(a[0]+b[0])/2}" cy="${(a[1]+b[1])/2}" rx="${Math.max(4,Math.abs(b[0]-a[0])/2)}" ry="${Math.max(4,Math.abs(b[1]-a[1])/2)}"/>`;}else shape=`<polyline points="${p.map(x=>x.join(',')).join(' ')}"/>`;
  const ink=Buffer.from(`<svg width="256" height="384"><g stroke="#ff415c" stroke-width="2.4" fill="none">${shape}</g></svg>`);
  const left=(i%2)*522,top=Math.floor(i/2)*425,label=Buffer.from(`<svg width="512" height="35"><rect width="512" height="35" fill="#101b22"/><text x="5" y="23" fill="white" font-size="14">${i+1}: ${['front','back','left','right'][m.direction]} frame ${m.frame} | marked / candidate</text></svg>`);
  layers.push({input:label,left,top});for(const [j,b]of [before,afterBytes].entries()){const tile=await sharp(b).flatten({background:'#684078'}).png().toBuffer();layers.push({input:tile,left:left+j*256,top:top+35},{input:ink,left:left+j*256,top:top+35});}
 }
 await sharp({create:{width:1044,height:Math.ceil(r.marks.length/2)*425,channels:4,background:'#101b22'}}).composite(layers).png().toFile(path.join(out,r.id+'.png'));console.log(r.id,r.marks.length);
}}finally{await browser.close();}
