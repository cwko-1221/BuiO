import sharp from 'sharp';import fs from 'node:fs/promises';
const dir='pokemon-rpg-app/public/assets/overhaul/trainers/',out='artifacts/pokemon-rpg-art-overhaul/trainer-all-frame-audit/';await fs.mkdir(out,{recursive:true});
for(const [name,frames] of [['emerald',[8,20]],['azure',[12]],['violet',[10,16]]]){
 let pieces=[];for(const [j,col] of frames.entries())for(let version=0;version<2;version++){
 const file=dir+name+`-video-walk-v1-${version?'fringe-v2':'bg-cleaned'}.webp`;
 const img=await sharp(file).extract({left:col*256,top:512,width:256,height:256}).resize(512,512,{kernel:'nearest'}).png().toBuffer();
 pieces.push({input:img,left:version*512,top:j*512});}
 await sharp({create:{width:1024,height:frames.length*512,channels:4,background:'#1c3028'}}).composite(pieces).png().toFile(`${out}${name}-target.png`);
}
