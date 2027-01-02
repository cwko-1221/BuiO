import sharp from 'sharp';
const dir='pokemon-rpg-app/art-sources/overhaul/lovart';
const components=[];
for (const [direction,center] of [['down',320],['up',960],['right',1600]]) {
  let pipeline=sharp(`${dir}/eevee-${direction}-walk-alpha-v1.png`).extract({left:0,top:0,width:688,height:740});
  if (direction==='right') pipeline=pipeline.flop();
  const {data,info}=await pipeline.trim().resize({width:420,height:420,fit:'inside'}).png().toBuffer({resolveWithObject:true});
  components.push({input:data,left:Math.round(center-info.width/2),top:885-info.height});
}
await sharp({create:{width:1920,height:1080,channels:3,background:'#c3cbcd'}}).composite(components).png().toFile('pokemon-rpg-app/art-sources/overhaul/pokemon-video/eevee-front-back-left-reference-v1.png');
