import fs from 'node:fs/promises';
import sharp from 'sharp';
const dir='pokemon-rpg-app/art-sources/overhaul/mosswood-v3-detail';
await fs.mkdir(dir,{recursive:true});
const source='pokemon-rpg-app/art-sources/overhaul/mosswood-authored-floor-v2.png';
const tiles=[];
for(let row=0;row<3;row++)for(let col=0;col<3;col++){
  const left=Math.max(0,col*418-72),top=Math.max(0,row*418-72);
  const right=Math.min(1254,(col+1)*418+72),bottom=Math.min(1254,(row+1)*418+72);
  const tile={id:`r${row}c${col}`,left,top,width:right-left,height:bottom-top};
  await sharp(source).extract({left,top,width:tile.width,height:tile.height}).png().toFile(`${dir}/${tile.id}-input.png`);tiles.push(tile);
}
await fs.writeFile(`${dir}/tiles.json`,JSON.stringify({source,sourceWidth:1254,sourceHeight:1254,padding:72,tiles},null,2));
console.log(dir);
