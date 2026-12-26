import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import sharp from 'sharp';
const id=process.argv[2];if(!['azure','violet','blaze'].includes(id))throw Error('Only remaining trainers');
const selected=JSON.parse(await fs.readFile(`artifacts/pokemon-rpg-art-overhaul/trainer-video-production/${id}/loop-candidates.json`,'utf8')).selected[0];
const {frameCount,startFrame,endFrameExclusive}=selected;
const run=promisify(execFile),qa=`artifacts/pokemon-rpg-art-overhaul/trainer-video-production/${id}/atlas-v1`;
const source=`pokemon-rpg-app/art-sources/overhaul/trainer-video-production/${id}/${id}-walk-three-view-seedance-fast-v1.mp4`;
const output=`pokemon-rpg-app/public/assets/overhaul/trainers/${id}-video-walk-v1.webp`;
await fs.mkdir(qa+'/raw',{recursive:true});await fs.mkdir(qa+'/frames',{recursive:true});
await run('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',source,'-vf',`trim=start_frame=${startFrame}:end_frame=${endFrameExclusive},setpts=PTS-STARTPTS`,qa+'/raw/frame-%03d.png']);
const scale=.38,cell=256,anchor=[128,236],top=64,height=620,width=426;
const directions=['down','up','right'];
const panels=[{left:0,rootX:1280/6,mirror:false},{left:427,rootX:640-427,mirror:false},{left:854,rootX:1280*5/6-854,mirror:true}];
const atlas=[],metrics=[],preview=[];
function matte(data,w,h,{decontaminate=true}={}){
 const n=w*h,background=[0,0,0],samples=[];
 for(let y=0;y<h;y+=20)for(const x of [0,w-1])samples.push((y*w+x)*4);
 for(let c=0;c<3;c++){const vals=samples.map(p=>data[p+c]).sort((a,b)=>a-b);background[c]=vals[Math.floor(vals.length/2)];}
 const mask=new Uint8Array(n),queue=new Int32Array(n);let head=0,tail=0;
 const eligible=p=>{const i=p*4,r=data[i],g=data[i+1],b=data[i+2];return data[i+3]===0||(Math.hypot(r-background[0],g-background[1],b-background[2])<32&&Math.max(r,g,b)-Math.min(r,g,b)<27);};
 const offer=p=>{if(!mask[p]&&eligible(p)){mask[p]=1;queue[tail++]=p;}};
 for(let x=0;x<w;x++){offer(x);offer((h-1)*w+x)}for(let y=0;y<h;y++){offer(y*w);offer(y*w+w-1)}
 while(head<tail){const p=queue[head++],x=p%w,y=Math.floor(p/w);if(x)offer(p-1);if(x<w-1)offer(p+1);if(y)offer(p-w);if(y<h-1)offer(p+w);}
 // Unmix only the two-pixel exterior transition band against its measured
 // backdrop. Fully enclosed gray pants/cloth remain opaque; no body pixels
 // move, and this never changes a frame's crop, scale or pose.
 let decontaminatedEdgePixels=0;
 const original=Buffer.from(data);
 if(decontaminate)for(let p=0;p<n;p++){
  if(mask[p])continue;const x=p%w,y=Math.floor(p/w),i=p*4;
  const range=Math.max(data[i],data[i+1],data[i+2])-Math.min(data[i],data[i+1],data[i+2]);
  const distance=Math.hypot(...background.map((b,c)=>data[i+c]-b));if(distance>=140||range>45)continue;
  let exterior=false;for(let dy=-2;dy<=2&&!exterior;dy++)for(let dx=-2;dx<=2;dx++){const nx=x+dx,ny=y+dy;if(nx>=0&&nx<w&&ny>=0&&ny<h&&mask[ny*w+nx]){exterior=true;break}}
  if(!exterior)continue;
  let best=p,bestD=distance;
  for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){const nx=x+dx,ny=y+dy;if(nx<0||nx>=w||ny<0||ny>=h)continue;const at=ny*w+nx;if(mask[at])continue;const d=Math.hypot(...background.map((b,c)=>original[at*4+c]-b));if(d>bestD){bestD=d;best=at}}
  if(bestD<distance*1.15)continue;
  const foreground=background.map((b,c)=>original[best*4+c]-b),observed=background.map((b,c)=>original[i+c]-b);
  const alpha=Math.max(.08,Math.min(1,observed.reduce((s,v,c)=>s+v*foreground[c],0)/foreground.reduce((s,v)=>s+v*v,0)));
  data[i+3]=Math.round(alpha*255);for(let c=0;c<3;c++)data[i+c]=Math.max(0,Math.min(255,Math.round((original[i+c]-(1-alpha)*background[c])/alpha)));
  decontaminatedEdgePixels++;
 }
 let minX=w,minY=h,maxX=-1,maxY=-1,opaque=0;
 for(let p=0;p<n;p++){const i=p*4;if(mask[p]){data[i+3]=0;continue}const x=p%w,y=Math.floor(p/w);opaque++;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
 return{background,removedExteriorPixels:tail,decontaminatedEdgePixels,opaquePixels:opaque,bounds:[minX,minY,maxX,maxY]};
}
function stripPlatform(data,w,h){
 const globalTop=64,minY=620-globalTop,maxY=650-globalTop;
 const isFg=(x,y)=>data[(y*w+x)*4+3]>80;
 let firstWide=-1;for(let y=minY;y<=maxY;y++){let count=0;for(let x=0;x<w;x++)if(isFg(x,y))count++;if(count>w*.56){firstWide=y;break}}
 if(firstWide<0)return{detected:false,removedPixels:0};
 const cut=firstWide-2,protectedColumns=new Uint8Array(w);
 // Seed shoe protection from footwear already connected to the body ABOVE
 // the long horizontal plate. Expand only alpha protection, never artwork.
 for(let y=cut-5;y<cut;y++)for(let x=0;x<w;x++)if(isFg(x,y))for(let dx=-10;dx<=10;dx++){if(x+dx>=0&&x+dx<w)protectedColumns[x+dx]=1}
 let removedPixels=0,softenedPixels=0;const rowColors=[];
 for(let y=cut;y<h;y++){
  const samples=[[],[],[]];for(let x=0;x<w;x++){const p=(y*w+x)*4;if(!protectedColumns[x]&&data[p+3]>80&&Math.max(data[p],data[p+1],data[p+2])<180)for(let c=0;c<3;c++)samples[c].push(data[p+c])}
  let median=null;if(samples[0].length>=12)median=samples.map(a=>{a.sort((x,y)=>x-y);return a[Math.floor(a.length/2)]});
  rowColors.push({sourceY:y+globalTop,sampleCount:samples[0].length,median});
  for(let x=0;x<w;x++){const p=(y*w+x)*4;if(!data[p+3])continue;
   if(!protectedColumns[x]||y>firstWide+10||!median){data[p+3]=0;removedPixels++;continue}
   const d=Math.hypot(data[p]-median[0],data[p+1]-median[1],data[p+2]-median[2]);
   const alpha=Math.max(0,Math.min(1,(d-18)/22));
   if(alpha===0){data[p+3]=0;removedPixels++}else if(alpha<1){data[p+3]=Math.round(data[p+3]*alpha);softenedPixels++}
  }
 }
 // Retain only the main body-connected component, discarding plate fragments
 // that share a shoe column but are separated from the boot by transparency.
 const seen=new Uint8Array(w*h),labels=new Int32Array(w*h),queue=new Int32Array(w*h),sizes=[0];let label=0;
 for(let at=0;at<w*h;at++){if(seen[at]||data[at*4+3]<20)continue;label++;let head=0,tail=1;queue[0]=at;seen[at]=1;while(head<tail){const p=queue[head++],x=p%w,y=Math.floor(p/w);labels[p]=label;for(const n of[x?p-1:-1,x<w-1?p+1:-1,y?p-w:-1,y<h-1?p+w:-1]){if(n<0||seen[n]||data[n*4+3]<20)continue;seen[n]=1;queue[tail++]=n}}sizes[label]=tail}
 const main=sizes.indexOf(Math.max(...sizes));for(let p=0;p<w*h;p++)if(labels[p]&&labels[p]!==main){data[p*4+3]=0;removedPixels++}
 return{detected:true,firstWideSourceY:firstWide+globalTop,maskStartSourceY:cut+globalTop,removedPixels,softenedPixels,protectedColumns:protectedColumns.reduce((a,b)=>a+b,0),method:'Long plate band + body-connected shoe-column protection + per-row plate-color separation; no pose or crop changes',rowColors};
}
for(let row=0;row<3;row++)for(let f=0;f<frameCount;f++){
 const p=panels[row],file=qa+'/raw/frame-'+String(f+1).padStart(3,'0')+'.png';
 const {data,info}=await sharp(file).extract({left:p.left,top,width,height}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const m=matte(data,info.width,info.height);
 const platform=row===2&&id!=='azure'?stripPlatform(data,info.width,info.height):null;
 const reopenedBackground=platform?.detected?matte(data,info.width,info.height,{decontaminate:false}):null;
 if(platform?.detected){
  // When the two shoes touch, a background triangle may remain enclosed by
  // legs/soles even after the plate opens. Only key the bright blue-gray
  // backdrop below knee height; brown/purple footwear and warm cream soles
  // lie outside this color class. Dark gray leggings remain opaque.
  let removed=0;for(let y=490-top;y<height;y++)for(let x=0;x<width;x++){const p=(y*width+x)*4,r=data[p],g=data[p+1],b=data[p+2];if(data[p+3]&&b-r>=3&&Math.min(r,g,b)>150&&Math.max(r,g,b)-Math.min(r,g,b)<27&&Math.hypot(r-m.background[0],g-m.background[1],b-m.background[2])<45){data[p+3]=0;removed++}}
  platform.enclosedBackdropPixelsRemoved=removed;
 }
 if(m.bounds[0]===0||m.bounds[1]===0||m.bounds[2]===width-1||m.bounds[3]===height-1)throw Error('Character touches common source crop; cannot export');
 const scaled=await sharp(data,{raw:{width,height,channels:4}}).resize({width:Math.round(width*scale)}).png().toBuffer();
 const image=await sharp({create:{width:cell,height:cell,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite([{input:scaled,left:Math.round(anchor[0]-p.rootX*scale),top:Math.round(anchor[1]-(970*2/3-top)*scale)}]).png().toBuffer();
 const normalized=p.mirror?await sharp(image).flop().png().toBuffer():image;
 const filename=qa+'/frames/'+directions[row]+'-'+String(f).padStart(2,'0')+'.png';await fs.writeFile(filename,normalized);
 atlas.push({input:normalized,left:f*cell,top:row*cell});
 metrics.push({direction:directions[row],phase:f,videoFrame:f+startFrame,sourceRect:[p.left,top,width,height],sourceRoot:[p.rootX,970*2/3-top],scale,mirroredSource:p.mirror,...m,platform,reopenedBackground});
 if([0,3,6,9,11,14,17,20,22].includes(f))preview.push({input:normalized,left:[0,3,6,9,11,14,17,20,22].indexOf(f)*cell,top:row*cell});
}
await fs.mkdir(path.dirname(output),{recursive:true});await sharp({create:{width:cell*frameCount,height:cell*3,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite(atlas).webp({lossless:true}).toFile(output);
for(const [name,color]of[['light','#edf0e4'],['dark','#162f3b']])await sharp({create:{width:cell*9,height:cell*3,channels:4,background:color}}).composite(preview).png().toFile(qa+'/contact-sheet-'+name+'.png');
const animation=[];
for(let f=0;f<frameCount;f++){
 const list=[];for(const [i,d]of['down','up','right','left'].entries()){
  let im=sharp(qa+'/frames/'+(d==='left'?'right':d)+'-'+String(f).padStart(2,'0')+'.png');if(d==='left')im=im.flop();
  list.push({input:await im.png().toBuffer(),left:i*cell,top:0});
 }
 animation.push(await sharp({create:{width:cell*4,height:cell,channels:4,background:'#dfe9e5'}}).composite(list).raw().toBuffer());
}
await sharp(Buffer.concat(animation),{raw:{width:cell*4,height:cell*frameCount,channels:4,pageHeight:cell}}).gif({delay:Array.from({length:frameCount},(_,i)=>i%6===5?50:40),loop:0}).toFile(qa+'/four-direction-animation.gif');
const spec={id:`${id}-video-walk-v1`,avatarId:id,src:`/pokemon-rpg/assets/overhaul/trainers/${id}-video-walk-v1.webp`,columns:frameCount,frameCount,directions,cellWidth:256,cellHeight:256,fps:24,strideWorld:frameCount/24*1.8,drawHeight:140,idleFrame:0,mirrorLeft:true,idleSrc:`/pokemon-rpg/assets/overhaul/trainers/${id}-idle-turnaround-v1-candidate.webp`,source,startFrame,endFrameExclusive,anchor,scale,sourceSha256:crypto.createHash('sha256').update(await fs.readFile(source)).digest('hex'),newGenerationCalls:0,method:'Exact chronological video frames; fixed panel crop and one scale/root for all source drawings. Native sourceleft mirrored once to storeright. Border-connected neutralgray flood matte; opaque enclosedgray interiors retained. No per-frame content fitting, synthetic interpolation or pose correction.',matteLimitations:'Hard exterior matte can retain a subpixel gray edge on high contrast ground; inspect at native game size. Alpha is deterministic extraction, not generated redrawing.',userApproval:id==='azure'?'User approved Azure fixed-crop preview and selected A109..132':'Local platform-removal trial requested; user motion/clean-output approval still pending',trialOnly:id!=='azure',frames:metrics};
await fs.writeFile(qa+'/geometry.json',JSON.stringify(spec,null,2));
await fs.writeFile(`pokemon-rpg-app/art-sources/overhaul/trainer-video-production/${id}/${id}-video-walk-v1.layout.json`,JSON.stringify(spec,null,2));
console.log(JSON.stringify({output,qa,dimensions:[cell*frameCount,768],frames:frameCount*3,newGenerationCalls:0}));
