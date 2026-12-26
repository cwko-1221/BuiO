import fs from 'node:fs/promises';
import sharp from 'sharp';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
const dir='pokemon-rpg-app/art-sources/overhaul/lovart/';
const first=dir+'lapras-right-neutral-f2-primary-v5.png',maskFile=dir+'lapras-right-neutral-f2-edit-mask-v5.png';
const a=await sharp(first).ensureAlpha().raw().toBuffer({resolveWithObject:true}),m=await sharp(maskFile).ensureAlpha().raw().toBuffer({resolveWithObject:true});
assert(a.info.width===m.info.width&&a.info.height===m.info.height);
assert(a.info.width===1024&&a.info.height===1024);
const stat=await fs.stat(maskFile);assert(stat.size<4*1024*1024);
let protectedCount=0,editableCount=0;
for(let p=0;p<1024*1024;p++){assert([0,255].includes(m.data[p*4+3]));if(m.data[p*4+3]===255)protectedCount++;else editableCount++;}
const record={first,mask:maskFile,dimensions:[1024,1024],maskBytes:stat.size,protectedCount,editableCount,maskSemantics:'alpha0 edit /alpha255 protect, documented by Lovart describe_model(openai/gpt-image-2-5-sunburst)',firstSha256:crypto.createHash('sha256').update(await fs.readFile(first)).digest('hex'),maskSha256:crypto.createHash('sha256').update(await fs.readFile(maskFile)).digest('hex'),accepted:false};
if(process.argv[2]){
 const resultFile=process.argv[2],b=await sharp(resultFile).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 assert(b.info.width===a.info.width&&b.info.height===a.info.height,'Canvas changed');
 let sum=0,max=0,changed=0;
 for(let p=0;p<1024*1024;p++)if(m.data[p*4+3]===255){let e=0;for(let c=0;c<3;c++)e+=Math.abs(a.data[p*4+c]-b.data[p*4+c]);sum+=e;max=Math.max(max,e);if(e)changed++;}
 record.result={file:resultFile,sha256:crypto.createHash('sha256').update(await fs.readFile(resultFile)).digest('hex'),meanProtectedRgbError:sum/(protectedCount*3),maxProtectedRgbSumError:max,changedProtectedPixels:changed,exactProtectedRgb:changed===0};
 await sharp(resultFile).resize(512,512).png().toFile(dir+'lapras-right-neutral-f2-v5-qa512.png');
}
await fs.writeFile(dir+'round-43-mask-pixel-qa.json',JSON.stringify(record,null,2));console.log(JSON.stringify(record));
