import fs from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import sharp from 'sharp';

// Fixed crop, scale and foot anchor for the whole sequence in each direction.
// Rows are down, up, right (the original side is left, mirrored once).
const specs={
 growlithe:{name:'growlithe-nano-kling-v4',bounds:[0,440,795,1284],roots:[245,620,1035],foot:650,top:0,height:716,scale:.29},
 riolu:{name:'riolu-nano-kling-v2',bounds:[0,476,886,1284],roots:[230,665,1080],foot:665,top:0,height:716,scale:.29},
 gengar:{name:'gengar-kling-flash-4s-v1',bounds:[0,448,886,1284],roots:[225,665,1080],foot:585,top:60,height:590,scale:.36},
};
const selected=process.argv.slice(2);if(!selected.length)selected.push(...Object.keys(specs));
for(const id of selected){
 const s=specs[id];if(!s)throw Error(`unknown species ${id}`);
 const qa=`artifacts/pokemon-rpg-art-overhaul/${id}-accepted-video-atlas`,source=`pokemon-rpg-app/art-sources/overhaul/pokemon-video/${s.name}.original.mp4`,out=`pokemon-rpg-app/public/assets/overhaul/pokemon/${s.name}-accepted.webp`;
 await fs.mkdir(`${qa}/raw`,{recursive:true});await fs.mkdir(`${qa}/frames`,{recursive:true});
 const cmd=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-ss','1','-i',source,'-frames:v','24',`${qa}/raw/frame-%03d.png`],{encoding:'utf8'});if(cmd.status!==0)throw Error(cmd.stderr);
 const images=[],sheet=[];const measurements=[];
 for(let row=0;row<3;row++)for(let f=0;f<24;f++){
  const left=s.bounds[row],width=s.bounds[row+1]-left;
  let {data,info}=await sharp(`${qa}/raw/frame-${String(f+1).padStart(3,'0')}.png`).extract({left,top:s.top,width,height:s.height}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  let n=info.width*info.height,samples=[];for(let y=0;y<info.height;y+=10)for(const x of [0,info.width-1]){const i=(y*info.width+x)*4;samples.push([data[i],data[i+1],data[i+2]])};
  const bg=[0,1,2].map(c=>samples.map(v=>v[c]).sort((a,b)=>a-b)[Math.floor(samples.length/2)]);
  const dist=i=>Math.hypot(data[i]-bg[0],data[i+1]-bg[1],data[i+2]-bg[2]);
  const mask=new Uint8Array(n),queue=new Int32Array(n);let h=0,t=0;
  const offer=p=>{const i=p*4;if(!mask[p]&&dist(i)<32){mask[p]=1;queue[t++]=p}};
  for(let x=0;x<info.width;x++){offer(x);offer((info.height-1)*info.width+x)}for(let y=0;y<info.height;y++){offer(y*info.width);offer(y*info.width+info.width-1)}
  while(h<t){const p=queue[h++],x=p%info.width,y=Math.floor(p/info.width);if(x)offer(p-1);if(x<info.width-1)offer(p+1);if(y)offer(p-info.width);if(y<info.height-1)offer(p+info.width)}
  let minx=info.width,miny=info.height,maxx=0,maxy=0,removed=0;
  for(let p=0;p<n;p++){const i=p*4,d=dist(i),range=Math.max(data[i],data[i+1],data[i+2])-Math.min(data[i],data[i+1],data[i+2]);if(mask[p]||(d<12&&range<15)){data[i+3]=0;removed++;continue}const x=p%info.width,y=Math.floor(p/info.width);minx=Math.min(minx,x);miny=Math.min(miny,y);maxx=Math.max(maxx,x);maxy=Math.max(maxy,y)}
  // Preserve the entire panel at one shared source scale; no per-frame fitting.
  const scaled=await sharp(data,{raw:{width:info.width,height:info.height,channels:4}}).resize({width:Math.round(info.width*s.scale)}).png().toBuffer();
  const ox=Math.round(128-(s.roots[row]-left)*s.scale),oy=Math.round(232-(s.foot-s.top)*s.scale);
  if(ox<0||oy<0||ox+Math.round(info.width*s.scale)>256||oy+Math.round(info.height*s.scale)>256)throw Error(`Bad geometry ${id} ${row} ${ox},${oy}`);
  let tile=await sharp({create:{width:256,height:256,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite([{input:scaled,left:ox,top:oy}]).png().toBuffer();if(row===2)tile=await sharp(tile).flop().png().toBuffer();
  await fs.writeFile(`${qa}/frames/${row}-${String(f).padStart(2,'0')}.png`,tile);images.push({input:tile,left:f*256,top:row*256});sheet.push({input:tile,left:(f%8)*256,top:(row*3+Math.floor(f/8))*256});
  measurements.push({row,frame:f,bg,bounds:[minx,miny,maxx,maxy],removed});
 }
 await sharp({create:{width:24*256,height:3*256,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite(images).webp({lossless:true}).toFile(out);
 for(const [color,hex] of [['dark','#213c34'],['light','#f1eee3']])await sharp({create:{width:8*256,height:9*256,channels:4,background:hex}}).composite(sheet).png().toFile(`${qa}/all-${color}.png`);
 await fs.writeFile(`${qa}/geometry.json`,JSON.stringify({id,source,startFrame:24,frames:24,spec:s,measurements},null,2));console.log(JSON.stringify({id,out,frames:24}));
}
