import fs from 'node:fs/promises';
import sharp from 'sharp';
const base='artifacts/pokemon-rpg-art-overhaul/elemental-effects-trial-v2/';
const out=base+'independent-review/';await fs.mkdir(out,{recursive:true});
for(const skill of['flame_wheel','thunderbolt'])for(const [w,h,box]of[
  [960,600,{left:170,top:75,width:600,height:250}],
  [390,844,{left:0,top:135,width:390,height:410}],
  [844,390,{left:165,top:30,width:530,height:210}],
]){
  const columns=2,rows=4,pad=22,composites=[];
  for(let i=0;i<8;i++){
    const input=await sharp(base+`${skill}-${w}x${h}-phase${i}.png`).extract(box).png().toBuffer();
    const left=i%columns*box.width,top=Math.floor(i/columns)*(box.height+pad);
    composites.push({input,left,top:top+pad});
    composites.push({input:Buffer.from(`<svg width="${box.width}" height="${pad}"><rect width="100%" height="100%" fill="#173943"/><text x="8" y="16" fill="#fff" font-size="13" font-family="sans-serif">${skill} ${w}x${h} phase${i} — native pixels</text></svg>`),left,top});
  }
  await sharp({create:{width:columns*box.width,height:rows*(box.height+pad),channels:4,background:'#173943'}}).composite(composites).png().toFile(out+`${skill}-${w}x${h}-native-chronology.png`);
}
console.log('Six unscaled native effect chronologies assembled for independent visual inspection.');
