import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import assert from 'node:assert/strict';
const layouts=process.argv.slice(2);
for(const filename of layouts){
 const spec=JSON.parse(await fs.readFile(filename,'utf8'));
 const folder=path.resolve(spec.reviewDirectory);
 for(const direction of ['down','up','right','left']){
  const frames=spec.frames.map((f,i)=>({...f,index:i})).filter(f=>f.direction===(direction==='left'?'right':direction)).sort((a,b)=>a.phase-b.phase);
  assert(frames.length===8);
  for(const size of [64,128]){
   const parts=[];
   for(const f of frames){
    let input=sharp(path.join(folder,'frame-'+String(f.index).padStart(2,'0')+'.png')).ensureAlpha();
    if(direction==='left')input=input.flop();
    parts.push(await input.resize(size,size).raw().toBuffer());
   }
   const out=path.join(folder,direction+'-'+size+'.webp');
   await sharp(Buffer.concat(parts),{raw:{width:size,height:size*8,channels:4,pageHeight:size}}).webp({loop:0,delay:Math.round(1000/spec.fps),lossless:true}).toFile(out);
   const metadata=await sharp(out,{animated:true}).metadata();
   assert(metadata.pages===8&&metadata.pageHeight===size,'Animation encoding failed');
  }
 }
 const cards=['down','up','right','left'].map(d=>'<figure><figcaption>'+d+'</figcaption><img width="128" height="128" src="'+d+'-128.webp"><br><img width="64" height="64" src="'+d+'-64.webp"></figure>').join('');
 await fs.writeFile(path.join(folder,'four-direction-review.html'),'<!doctype html><meta charset="utf-8"><title>'+spec.id+' motion review</title><style>body{font:16px system-ui;background:#173943;color:#f4e8c9}main{display:flex;flex-wrap:wrap}figure{margin:12px;padding:16px;background:#28544b}img{object-fit:contain}h1{font-size:24px}</style><h1>'+spec.id+' — draft, not accepted</h1><p>Four directions, eight frames each. Left mirrors right. 128px inspection and 64px game-size check.</p><main>'+cards+'</main>');
 console.log(JSON.stringify({id:spec.id,directions:4,framesEach:8,review:path.join(folder,'four-direction-review.html')}));
}

