import fs from 'node:fs/promises';import path from 'node:path';import sharp from 'sharp';
const root=path.resolve('artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video');
const text=await fs.readFile('scripts/publish-pokemon-review-crop-fixes.mjs','utf8');
const slugs=[...text.matchAll(/^\s*\['([^']+)'\s*,/gm)].map(m=>m[1]);const layers=[];
for(let i=0;i<slugs.length;i++){
const slug=slugs[i],left=(i%3)*900,top=Math.floor(i/3)*530;
const image=await sharp(path.join(root,slug,'segmented-fullframe-v1/frame-0000.png')).flatten({background:'#684078'}).resize({width:900,height:500,fit:'contain',background:'#684078'}).png().toBuffer();
layers.push({input:Buffer.from(`<svg width="900" height="30"><rect width="900" height="30" fill="#101b22"/><text x="5" y="20" fill="white" font-size="17">${slug}</text></svg>`),left,top},{input:image,left,top:top+30});
}
await sharp({create:{width:2700,height:Math.ceil(slugs.length/3)*530,channels:4,background:'#101b22'}}).composite(layers).png().toFile(path.join(root,'browser-qa/segmentation-all-firstframes.png'));
