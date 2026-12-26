import fs from 'node:fs/promises';
import sharp from 'sharp';
const id=process.argv[2];
if(!['azure','violet','blaze'].includes(id))throw Error('Only remaining trainers');
const dir=`pokemon-rpg-app/art-sources/overhaul/trainer-video-production/${id}`;
await fs.mkdir(dir,{recursive:true});
const layoutPath=`pokemon-rpg-app/art-sources/overhaul/${id}-idle-turnaround-v1.layout.json`;
const layout=JSON.parse(await fs.readFile(layoutPath,'utf8'));
const scale=1.05,width=1920,height=1080,rootY=970,overlays=[];
for(let view=0;view<3;view++) {
  const {rect,origin}=layout.frames[view], [left,top,w,h]=rect;
  const input=await sharp(layout.source).extract({left,top,width:w,height:h}).resize(Math.round(w*scale),Math.round(h*scale)).png().toBuffer();
  overlays.push({input,left:Math.round((view+.5)*width/3-(origin[0]-left)*scale),top:Math.round(rootY-(origin[1]-top)*scale)});
}
const output=`${dir}/${id}-front-back-left-reference-v1.png`;
await sharp({create:{width,height,channels:4,background:'#c6ced0'}}).composite(overlays).flatten({background:'#c6ced0'}).png().toFile(output);
await sharp(output).webp({quality:85}).toFile(output.replace('.png','.webp'));
await fs.writeFile(`${dir}/${id}-three-view-reference-v1.json`,JSON.stringify({source:layout.source,layout:layoutPath,output,directions:['front','back','left'],width,height,sourceScale:scale,rootY,panels:[0,640,1280],generatedNewImages:0,method:'Existing standing turnarounds, one shared source-unit scale and existing ground roots; no new still generation or silhouette fitting'},null,2));
console.log(output);
