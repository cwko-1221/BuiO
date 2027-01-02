import fs from 'node:fs/promises';
import sharp from 'sharp';
const dir='pokemon-rpg-app/art-sources/overhaul/video-pilot';
await fs.mkdir(dir,{recursive:true});
const layout=JSON.parse(await fs.readFile('pokemon-rpg-app/art-sources/overhaul/emerald-idle-turnaround-v1.layout.json','utf8'));
// Existing standing front/back/left, in that order. One source-unit scale for
// every view; align the existing ground roots, never fit silhouettes separately.
const scale=1.05,width=1920,height=1080,rootY=970,overlays=[];
for(let view=0;view<3;view++){
 const {rect,origin}=layout.frames[view];const [left,top,w,h]=rect;
 const input=await sharp(layout.source).extract({left,top,width:w,height:h}).resize(Math.round(w*scale),Math.round(h*scale)).png().toBuffer();
 overlays.push({input,left:Math.round((view+.5)*width/3-(origin[0]-left)*scale),top:Math.round(rootY-(origin[1]-top)*scale)});
}
const output=dir+'/emerald-front-back-left-reference-v1.png';
await sharp({create:{width,height,channels:4,background:'#c6ced0'}}).composite(overlays).flatten({background:'#c6ced0'}).png().toFile(output);
await fs.writeFile(dir+'/emerald-three-view-reference-v1.json',JSON.stringify({source:layout.source,layout:'emerald-idle-turnaround-v1.layout.json',output,directions:['front','back','left'],width,height,sourceScale:scale,rootY,panels:[0,640,1280],generatedNewImages:0,method:'Crop and composite existing standing views with one scale and their existing ground roots'},null,2));
console.log(output);
