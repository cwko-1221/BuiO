import sharp from 'sharp';import fs from 'node:fs/promises';
const dir='artifacts/pokemon-rpg-art-overhaul/pokemon-video/venusaur-nano-kling-batch/frames',files=(await fs.readdir(dir)).filter(f=>f.endsWith('.png')).sort();let counts={442:0,850:0};
for(const file of files){const {data,info}=await sharp(`${dir}/${file}`).removeAlpha().raw().toBuffer({resolveWithObject:true});for(let y=0;y<info.height;y++)for(const x of [442,850]){const i=(y*info.width+x)*info.channels,r=data[i],g=data[i+1],b=data[i+2],max=Math.max(r,g,b),min=Math.min(r,g,b);if(max-min>28||max<75||min>210)counts[x]++;}}
console.log(JSON.stringify({frames:files.length,counts}));
