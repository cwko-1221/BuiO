import sharp from 'sharp';import fs from 'node:fs/promises';
const base='pokemon-rpg-app/public/assets/overhaul/trainers/',out='artifacts/pokemon-rpg-art-overhaul/trainer-all-frame-audit/';await fs.mkdir(out,{recursive:true});
for(const [name,cols] of [['emerald',25],['azure',23],['violet',26]]){
 const file=`${base}${name}-video-walk-v1-bg-cleaned.webp`, png=[];
 for(let row=0;row<3;row++)for(let col=0;col<cols;col++){
 const frame=await sharp(file).extract({left:col*256,top:row*256,width:256,height:256}).resize(128,128).png().toBuffer();png.push({input:frame,left:(col%9)*128,top:(row*Math.ceil(cols/9)+Math.floor(col/9))*128});
 }
 await sharp({create:{width:1152,height:3*Math.ceil(cols/9)*128,channels:4,background:'#233534'}}).composite(png).png().toFile(`${out}${name}-all.png`);
}
