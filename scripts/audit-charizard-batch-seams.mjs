import sharp from 'sharp';
import fs from 'node:fs/promises';
const dir='artifacts/pokemon-rpg-art-overhaul/pokemon-video/charizard-nano-kling-batch/frames';
const names=(await fs.readdir(dir)).filter(x=>x.endsWith('.png')).sort();
const x1=464;let counts={first:0,second:0},worst=[];
for(const n of names){const {data,info}=await sharp(`${dir}/${n}`).removeAlpha().raw().toBuffer({resolveWithObject:true});let a=0,b=0;
 for(let y=0;y<info.height;y++)for(const [which,x] of [['first',x1],['second',y<=260?858:y>=330?900:Math.round(858+(y-260)*42/70)]])for(let dx=-2;dx<=2;dx++){
  const i=(y*info.width+x+dx)*info.channels,r=data[i],g=data[i+1],bb=data[i+2],max=Math.max(r,g,bb),min=Math.min(r,g,bb);
  if(max-min>30||max<80||min>210){if(which==='first')a++;else b++;}
 }
 counts.first+=a;counts.second+=b;if(a+b)worst.push({n,a,b});
}
console.log(JSON.stringify({frames:names.length,counts,worst:worst.slice(0,5)}));
