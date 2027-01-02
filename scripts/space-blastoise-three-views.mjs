import sharp from 'sharp';
const src='pokemon-rpg-app/art-sources/overhaul/pokemon-video/blastoise-batch2-reference.jpg';
const dst='pokemon-rpg-app/art-sources/overhaul/pokemon-video/blastoise-batch2-spaced.webp';
const parts=[[0,990,456],[990,910,1376],[1900,852,2296]],overlays=[];
for(const [left,width,center] of parts){const w=Math.round(width*.8),h=Math.round(1536*.8);const input=await sharp(src).extract({left,top:0,width,height:1536}).resize(w,h).webp({lossless:true}).toBuffer();overlays.push({input,left:Math.round(center-w/2),top:Math.round((1536-h)/2)});}
await sharp({create:{width:2752,height:1536,channels:3,background:'#a2a2a2'}}).composite(overlays).webp({lossless:true}).toFile(dst);
console.log(dst);
