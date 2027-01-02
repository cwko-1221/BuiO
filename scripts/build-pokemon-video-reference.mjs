import fs from 'node:fs/promises';
import sharp from 'sharp';
const dir='pokemon-rpg-app/art-sources/overhaul/pokemon-video';
await fs.mkdir(dir,{recursive:true});
const layoutPath='pokemon-rpg-app/art-sources/overhaul/lovart/squirtle-full-walk-v4.layout.json';
const layout=JSON.parse(await fs.readFile(layoutPath,'utf8'));
const scale=.64,width=1920,height=1080,rootY=900,overlays=[],registrations=[];
for(const [index,direction]of ['down','up','right'].entries()){
 const frame=layout.frames.find(f=>f.direction===direction&&f.phase===1);
 const [left,top,w,h]=frame.rect,mirror=direction==='right';
 const originX=mirror?w-(frame.origin[0]-left):frame.origin[0]-left;
 let image=sharp(frame.source).extract({left,top,width:w,height:h});if(mirror)image=image.flop();
 const input=await image.resize(Math.round(w*scale),Math.round(h*scale)).png().toBuffer();
 const destination={left:Math.round((index+.5)*width/3-originX*scale),top:Math.round(rootY-(frame.origin[1]-top)*scale)};
 overlays.push({input,...destination});registrations.push({source:frame.source,sourceRect:frame.rect,sourceOrigin:frame.origin,direction:['front','back','left'][index],sourcePhase:1,mirror,sourceScale:scale,destination});
}
const output=dir+'/squirtle-front-back-left-reference-v1.png';
await sharp({create:{width,height,channels:4,background:'#c6ced0'}}).composite(overlays).flatten({background:'#c6ced0'}).png().toFile(output);
await sharp(output).webp({quality:94}).toFile(output.replace('.png','.webp'));
await fs.writeFile(dir+'/squirtle-three-view-reference-v1.json',JSON.stringify({sourceLayout:layoutPath,width,height,rootY,registrations,generatedNewImages:0,method:'Existing phase1 source crops only; one shared .64source-unit scale and authored ground roots; native right source mirrored once for strict left reference'},null,2));
console.log(output);
