import fs from 'node:fs/promises';
import sharp from 'sharp';
import {spawnSync} from 'node:child_process';
const src='pokemon-rpg-app/art-sources/overhaul/pokemon-video/meowth-nano-kling-v3.original.mp4';
const base='artifacts/pokemon-rpg-art-overhaul/meowth-frame-analysis';
await fs.mkdir(base,{recursive:true});
const p=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',src,'-vsync','0',base+'/frame-%03d.png']);if(p.status!==0)throw Error(p.stderr.toString());
const files=(await fs.readdir(base)).filter(f=>/^frame-\d+\.png$/.test(f)).sort();
const x0=775,x1=930,w=1284,h=716,n=x1-x0,cost=new Float32Array(n*h);
for(const f of files){const b=await sharp(base+'/'+f).removeAlpha().raw().toBuffer();for(let y=0;y<h;y++)for(let x=x0;x<x1;x++){let i=(y*w+x)*3;let r=b[i],g=b[i+1],bl=b[i+2];const d=Math.abs(r-158)+Math.abs(g-158)+Math.abs(bl-158);if(d>48)cost[y*n+x-x0]+=1;}}
const total=new Float32Array(n*h),prev=new Int16Array(n*h);
for(let x=0;x<n;x++)total[x]=cost[x]+Math.abs(x+x0-865)*.0001;
for(let y=1;y<h;y++)for(let x=0;x<n;x++){let best=Infinity,bestx=x;for(let dx=-2;dx<=2;dx++){const q=x+dx;if(q<0||q>=n)continue;const v=total[(y-1)*n+q]+Math.abs(dx)*.025;if(v<best){best=v;bestx=q;}}total[y*n+x]=best+cost[y*n+x];prev[y*n+x]=bestx;}
let x=0;for(let i=1;i<n;i++)if(total[(h-1)*n+i]<total[(h-1)*n+x])x=i;
const seam=[];let touched=0,max=0;for(let y=h-1;y>=0;y--){seam[y]=x+x0;const c=cost[y*n+x];touched+=c;max=Math.max(max,c);if(y)x=prev[y*n+x];}
await fs.writeFile(base+'/seam.json',JSON.stringify({frames:files.length,touched,max,seam},null,2));
console.log(JSON.stringify({frames:files.length,touched,max,samples:[0,100,200,250,300,350,400,450,500,550,600,650,715].map(y=>[y,seam[y]])}));
