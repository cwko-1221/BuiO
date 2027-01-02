import fs from 'node:fs/promises';
import sharp from 'sharp';
const root='pokemon-rpg-app/art-sources/overhaul/lovart/',m=JSON.parse(await fs.readFile(root+'round-28-seeds.json','utf8')),parts=[];
for(let i=0;i<m.jobs.length;i++){
 const j=m.jobs[i],a=j.result.artifacts[0],f=root+j.species+'-painted-seed-v3.'+(a.format==='jpeg'?'jpg':a.format);
 parts.push({input:await sharp(f).resize(320,288,{fit:'contain',background:'#26392c'}).png().toBuffer(),left:i%5*320,top:Math.floor(i/5)*320});
 parts.push({input:Buffer.from('<svg width="320" height="32" xmlns="http://www.w3.org/2000/svg"><rect width="320" height="32" fill="#173943"/><text x="160" y="23" text-anchor="middle" fill="white" font-size="20">'+j.species+'</text></svg>'),left:i%5*320,top:Math.floor(i/5)*320+288});
}
await sharp({create:{width:1600,height:1280,channels:3,background:'#173943'}}).composite(parts).png().toFile(root+'all20-painted-seeds-v3-contact.png');
console.log('Saved twenty-species identity review contact sheet');

