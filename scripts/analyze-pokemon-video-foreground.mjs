import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import sharp from 'sharp';

const video = path.resolve(process.argv[2]);
if (!process.argv[2]) throw new Error('Pass an mp4 path');
const out = path.resolve(process.argv[3] ?? 'artifacts/pokemon-rpg-art-overhaul/pokemon-video/foreground-analysis');
await fs.mkdir(out, { recursive: true });
const run = (args) => {
  const p = spawnSync('ffmpeg', args, { encoding: null, maxBuffer: 32 * 1024 * 1024 });
  if (p.status !== 0) throw new Error(String(p.stderr));
  return p.stdout;
};
const probe = JSON.parse(spawnSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','json',video],{encoding:'utf8'}).stdout);
const videoWidth=probe.streams[0].width,videoHeight=probe.streams[0].height;
const contact = run(['-hide_banner','-loglevel','error','-i',video,'-vf','fps=6,scale=320:180:flags=area,tile=4x6:padding=0:margin=0','-frames:v','1','-f','image2pipe','-vcodec','png','-']);
const { data, info } = await sharp(contact).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const cellW=320, cellH=180, gridCols=4, frames=24, mask=new Uint8Array(cellW*cellH), col=new Uint32Array(cellW);
for(let f=0;f<frames;f++){
  const ox=(f%gridCols)*cellW, oy=Math.floor(f/gridCols)*cellH;
  const corner=(x,y)=>{const i=((oy+y)*info.width+ox+x)*3;return [data[i],data[i+1],data[i+2]]};
  const corners=[corner(1,1),corner(cellW-2,1),corner(1,cellH-2),corner(cellW-2,cellH-2)];
  const bg=[0,1,2].map(k=>corners.reduce((s,c)=>s+c[k],0)/corners.length);
  for(let y=1;y<cellH-1;y++)for(let x=1;x<cellW-1;x++){
    const i=((oy+y)*info.width+ox+x)*3,dr=data[i]-bg[0],dg=data[i+1]-bg[1],db=data[i+2]-bg[2];
    if(dr*dr+dg*dg+db*db>32*32){mask[y*cellW+x]=1;}
  }
}
let minX=cellW,minY=cellH,maxX=-1,maxY=-1;
for(let y=0;y<cellH;y++)for(let x=0;x<cellW;x++)if(mask[y*cellW+x]){col[x]++;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y)}
const seen=new Uint8Array(cellW*cellH),queue=new Int32Array(cellW*cellH),components=[];
for(let i=0;i<mask.length;i++)if(mask[i]&&!seen[i]){
  let head=0,tail=0,area=0,x1=cellW,y1=cellH,x2=-1,y2=-1;queue[tail++]=i;seen[i]=1;
  while(head<tail){const p=queue[head++],x=p%cellW,y=(p/cellW)|0;area++;x1=Math.min(x1,x);x2=Math.max(x2,x);y1=Math.min(y1,y);y2=Math.max(y2,y);
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=cellW||ny>=cellH)continue;const ni=ny*cellW+nx;if(mask[ni]&&!seen[ni]){seen[ni]=1;queue[tail++]=ni;}}
  }
  if(area>10)components.push({x:x1,y:y1,width:x2-x1+1,height:y2-y1+1,area});
}
// A 3-center weighted 1D k-means finds the actual sprite columns even when a
// character's tail or mane crosses an equal-third boundary.
let centers=[cellW/6,cellW/2,cellW*5/6];
for(let i=0;i<40;i++){
  const sums=[0,0,0],weights=[0,0,0];
  for(let x=0;x<cellW;x++)if(col[x]>2){let k=0;for(let j=1;j<3;j++)if(Math.abs(x-centers[j])<Math.abs(x-centers[k]))k=j;sums[k]+=x*col[x];weights[k]+=col[x];}
  centers=centers.map((c,k)=>weights[k]?sums[k]/weights[k]:c).sort((a,b)=>a-b);
}
const boxes=centers.map((center,k)=>{
  const group=components.filter(c=>c.area>=18).filter(c=>{
    const cx=c.x+c.width/2;let nearest=0;for(let j=1;j<3;j++)if(Math.abs(cx-centers[j])<Math.abs(cx-centers[nearest]))nearest=j;return nearest===k;
  });
  const x1=Math.min(...group.map(c=>c.x)),y1=Math.min(...group.map(c=>c.y)),x2=Math.max(...group.map(c=>c.x+c.width-1)),y2=Math.max(...group.map(c=>c.y+c.height-1));
  return{center:+center.toFixed(2),x:x1,y:y1,width:x2-x1+1,height:y2-y1+1,area:group.reduce((a,c)=>a+c.area,0),components:group.length};
});
const scaleX=videoWidth/cellW,scaleY=videoHeight/cellH;
const detectionThreshold=cellW*0.12;
const detectedPanelCount=centers.slice(1).reduce((n,c,i)=>n+(c-centers[i]>=detectionThreshold?1:0),1);
const result={video,videoWidth,videoHeight,analysisCell:[cellW,cellH],sampleGrid:[gridCols,frames/gridCols],sampleRateFps:6,backgroundApprox:'sampled corners per frame; RGB distance threshold 32',detectedPanelCount,centers:centers.map(x=>+x.toFixed(2)),unionBounds:{x:minX,y:minY,width:maxX-minX+1,height:maxY-minY+1},components:components.sort((a,b)=>b.area-a.area).slice(0,20),boxes:boxes.map(b=>({...b,source:{x:Math.round(b.x*scaleX),y:Math.round(b.y*scaleY),width:Math.round(b.width*scaleX),height:Math.round(b.height*scaleY)}}))};
const previewMask=Uint8Array.from(mask,v=>v*255);
await fs.writeFile(path.join(out,'foreground-mask-contact.png'), await sharp(Buffer.from(previewMask),{raw:{width:cellW,height:cellH,channels:1}}).png().toBuffer());
await fs.writeFile(path.join(out,'foreground-analysis.json'),JSON.stringify(result,null,2));
console.log(JSON.stringify(result,null,2));
