import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import sharp from 'sharp';

const [videoArg, outArg = ''] = process.argv.slice(2);
if (!videoArg) throw new Error('Usage: node scripts/calibrate-pokemon-review-crops.mjs <video.mp4> [output-directory]');
const video = path.resolve(videoArg);
const outDir = path.resolve(outArg || path.dirname(video));
await fs.mkdir(outDir, { recursive: true });
const run = (cmd, args) => {
  const p = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (p.status !== 0) throw new Error(`${cmd} failed: ${p.stderr}`);
  return p.stdout;
};
const probe = JSON.parse(run('ffprobe', ['-v','error','-select_streams','v:0','-show_entries','stream=width,height,avg_frame_rate,nb_frames:format=duration','-of','json',video]));
const sourceW = probe.streams[0].width;
const sourceH = probe.streams[0].height;
const duration = Number(probe.format.duration);
const [fpsNumerator, fpsDenominator] = String(probe.streams[0].avg_frame_rate || '24/1').split('/').map(Number);
const sourceFps = fpsNumerator / (fpsDenominator || 1) || 24;
const expectedFrames = Number(probe.streams[0].nb_frames) || Math.max(1, Math.ceil(duration * sourceFps - 0.01));
const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'pokemon-crop-'));
try {
  run('ffmpeg', ['-hide_banner','-loglevel','error','-i',video,'-vf','scale=320:180:flags=area','-frames:v',String(expectedFrames),'-fps_mode','passthrough',path.join(tmp,'%03d.png')]);
  const frameFiles = (await fs.readdir(tmp)).filter(x => x.endsWith('.png')).sort();
  if (!frameFiles.length) throw new Error(`No frames extracted from ${video}`);
  const W = 320, H = 180, n = W * H;
  const frames = [];
  const col = new Float64Array(W);
  const occupancy = new Uint16Array(n);
  const compsByFrame = [];
  const distThreshold = 32;

  for (const file of frameFiles) {
    const { data } = await sharp(path.join(tmp, file)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const rgb = (x,y) => { const i=(y*W+x)*3; return [data[i],data[i+1],data[i+2]]; };
    const corners = [rgb(2,2),rgb(W-3,2),rgb(2,H-3),rgb(W-3,H-3)];
    const bg = [0,1,2].map(k => corners.reduce((a,c)=>a+c[k],0)/corners.length);
    const mask = new Uint8Array(n);
    for (let y=1; y<H-1; y++) for (let x=1; x<W-1; x++) {
      const i=(y*W+x)*3,dr=data[i]-bg[0],dg=data[i+1]-bg[1],db=data[i+2]-bg[2];
      if (dr*dr+dg*dg+db*db > distThreshold*distThreshold) { mask[y*W+x]=1; col[x]++; occupancy[y*W+x]++; }
    }
    const seen = new Uint8Array(n), q = new Int32Array(n), comps=[];
    for (let i=0;i<n;i++) if (mask[i]&&!seen[i]) {
      let head=0,tail=0,area=0,x1=W,y1=H,x2=-1,y2=-1;
      q[tail++]=i; seen[i]=1;
      while(head<tail){const p=q[head++],x=p%W,y=(p/W)|0;area++;x1=Math.min(x1,x);x2=Math.max(x2,x);y1=Math.min(y1,y);y2=Math.max(y2,y);
        for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=W||ny>=H)continue;const ni=ny*W+nx;if(mask[ni]&&!seen[ni]){seen[ni]=1;q[tail++]=ni;}}
      }
      if(area>=80 && x2-x1>=8 && y2-y1>=8) comps.push({x:x1,y:y1,width:x2-x1+1,height:y2-y1+1,area,cx:(x1+x2)/2});
    }
    frames.push({ file, data, bg, mask });
    compsByFrame.push(comps);
  }

  let centers=[W/6,W/2,W*5/6];
  for(let it=0;it<50;it++){
    const sums=[0,0,0],weights=[0,0,0];
    for(let x=0;x<W;x++) if(col[x]>2){let k=0;for(let j=1;j<3;j++)if(Math.abs(x-centers[j])<Math.abs(x-centers[k]))k=j;sums[k]+=x*col[x];weights[k]+=col[x];}
    centers=centers.map((c,k)=>weights[k]?sums[k]/weights[k]:c).sort((a,b)=>a-b);
  }
  const bounds = centers.slice(0,2).map((c,i)=>(c+centers[i+1])/2);
  function traceSeam(boundary,leftCenter,rightCenter) {
    const gap=rightCenter-leftCenter,radius=Math.max(12,Math.round(Math.min(gap*.30,36)));
    const minX=Math.max(2,Math.floor(boundary-radius)),maxX=Math.min(W-3,Math.ceil(boundary+radius)),cols=maxX-minX+1;
    const back=new Int8Array(H*cols),previous=new Float64Array(cols),current=new Float64Array(cols);
    const foreground=(y,x)=>occupancy[y*W+x]/frames.length;
    const pointCost=(y,x)=>foreground(y,x)*2+(foreground(y,x-1)+foreground(y,x+1))*.35+Math.abs(x-boundary)*.002;
    for(let i=0;i<cols;i++)previous[i]=pointCost(0,minX+i)+Math.abs(minX+i-boundary)*.01;
    for(let y=1;y<H;y++){
      for(let i=0;i<cols;i++){
        let best=Infinity,bestDelta=0;
        for(let delta=-2;delta<=2;delta++){
          const prior=i+delta;if(prior<0||prior>=cols)continue;
          const score=previous[prior]+Math.abs(delta)*.07+delta*delta*.02;
          if(score<best){best=score;bestDelta=delta;}
        }
        current[i]=best+pointCost(y,minX+i);back[y*cols+i]=bestDelta;
      }
      previous.set(current);
    }
    let index=0;for(let i=1;i<cols;i++)if(previous[i]<previous[index])index=i;
    const path=new Array(H);for(let y=H-1;y>=0;y--){path[y]=minX+index;if(y)index+=back[y*cols+index];}
    const samples=path.map((x,y)=>foreground(y,x));
    return {path,sourceX:path.map(x=>Math.max(0,Math.min(sourceW-1,Math.round(x*sourceW/W)))),search:[minX,maxX],foregroundRows:samples.filter(x=>x>0).length,meanForeground:+(samples.reduce((a,b)=>a+b,0)/samples.length).toFixed(4)};
  }
  const seams=bounds.map((boundary,i)=>traceSeam(boundary,centers[i],centers[i+1]));
  const boxes=centers.map((center,k)=>{
    let x1=W,y1=H,x2=-1,y2=-1,area=0,componentCount=0,frameCount=0;
    for(let fi=0;fi<frames.length;fi++){const frame=frames[fi];let seenAny=false;
      for(let y=1;y<H-1;y++){
        const left=k>0?seams[k-1].path[y]:1,right=k<2?seams[k].path[y]:W-2;
        for(let x=Math.max(1,left);x<Math.min(W-1,right);x++)if(frame.mask[y*W+x]){x1=Math.min(x1,x);x2=Math.max(x2,x);y1=Math.min(y1,y);y2=Math.max(y2,y);area++;seenAny=true;}
      }
      if(seenAny){frameCount++;componentCount++;}
    }
    if(x2<0)return {center:+center.toFixed(2),valid:false,reason:'No stable foreground detected after separating adjacent views',componentCount:0,area:0,observedFrames:0};
    const sx=sourceW/W,sy=sourceH/H,pad=8;
    const x=Math.max(0,Math.floor(x1*sx)-pad),right=Math.min(sourceW,Math.ceil((x2+1)*sx)+pad);
    return {center:+center.toFixed(2),valid:true,content:{x:Math.round(x1*sx),y:Math.round(y1*sy),width:Math.round((x2-x1+1)*sx),height:Math.round((y2-y1+1)*sy)},crop:{x,width:right-x},sourceY:0,sourceHeight:sourceH,observedFrames:frameCount,componentCount,area};
  });
  const maxCropWidth=Math.max(...boxes.filter(b=>b.valid).map(b=>b.crop.width));
  const scale=Math.min(384/sourceH,256/maxCropWidth);
  const reasons=[];
  const centersGap=centers.slice(1).map((c,i)=>c-centers[i]);
  if(centersGap.some(g=>g<45)) reasons.push('Three stable view centers were not detected.');
  if(boxes.some(b=>!b.valid)) reasons.push('One or more views could not be isolated from the source video.');
  if(boxes.filter(b=>b.valid).some(b=>b.observedFrames<Math.ceil(frameFiles.length*0.6))) reasons.push('One or more crops are visible in too few sampled frames.');
  if(seams.some(s=>s.foregroundRows>H*.2&&s.meanForeground>.08)) reasons.push('One or more fixed view seams cross foreground in many rows.');
  const config={video,source:{width:sourceW,height:sourceH,duration,fps:sourceFps,expectedFrames},sample:{count:frameFiles.length,rateFps:sourceFps,allFrames:frameFiles.length===expectedFrames,scaledSize:[W,H],backgroundDistanceThreshold:distThreshold},centers:centers.map(x=>+x.toFixed(2)),boundaries:bounds.map(x=>+x.toFixed(2)),seams:seams.map(({path:_,...seam})=>seam),seamPaths:seams.map(s=>s.sourceX),sharedScale:+scale.toFixed(5),views:boxes,valid:reasons.length===0,reasons};
  await fs.writeFile(path.join(outDir,'crop-calibration.json'),JSON.stringify(config,null,2));

  // A single QA sheet draws each detected fixed crop over the source and renders its four views.
  const first=frames[0];
  const bgIndex=(1*W+1)*3,bg=Array.from(first.data.slice(bgIndex,bgIndex+3));
  const qaBg='#'+bg.map(v=>v.toString(16).padStart(2,'0')).join('');
  const sourceThumb=await sharp(first.data,{raw:{width:W,height:H,channels:3}}).resize(960,540).png().toBuffer();
  const svg=[0,1,2].map(k=>{const b=boxes[k];if(!b.valid)return '';const x=b.content.x*960/sourceW,y=b.content.y*540/sourceH,w=b.content.width*960/sourceW,h=b.content.height*540/sourceH;const color=['#ff5656','#43d17c','#57a2ff'][k];return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${color}" stroke-width="3"/><text x="${x+4}" y="${Math.max(20,y-5)}" fill="${color}" font-size="18" font-family="sans-serif">${['Front','Back','Side'][k]}</text>`}).join('');
  const overlay=Buffer.from(`<svg width="960" height="540" xmlns="http://www.w3.org/2000/svg">${svg}</svg>`);
  const previewTiles=[];
  for(let k=0;k<3;k++){
    const b=boxes[k];
    if(!b.valid){previewTiles.push(await sharp({create:{width:256,height:384,channels:3,background:qaBg}}).png().toBuffer());continue;}
    const left=Math.max(0,Math.floor(b.crop.x*W/sourceW)), width=Math.max(1,Math.min(W-left,Math.ceil(b.crop.width*W/sourceW)));
    const tile=await sharp(first.data,{raw:{width:W,height:H,channels:3}}).extract({left,top:0,width,height:H}).resize({width:Math.max(1,Math.round(b.crop.width*scale)),height:Math.max(1,Math.round(sourceH*scale)),fit:'fill'}).png().toBuffer();
    previewTiles.push(await sharp({create:{width:256,height:384,channels:3,background:qaBg}}).composite([{input:tile,left:Math.max(0,Math.round((256-b.crop.width*scale)/2)),top:384-Math.round(sourceH*scale)}]).png().toBuffer());
  }
  const labelSvg=Buffer.from(`<svg width="1024" height="36" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#193039"/><g fill="#eef5f5" font-size="18" font-family="sans-serif"><text x="112" y="25">Front</text><text x="368" y="25">Back</text><text x="624" y="25">Side</text><text x="880" y="25">Mirror</text></g></svg>`);
  const mirror=await sharp(previewTiles[2]).flop().png().toBuffer();
  await sharp({create:{width:1024,height:36+384+12+540,channels:3,background:'#101b22'}}).composite([
    {input:labelSvg,left:0,top:0},{input:previewTiles[0],left:0,top:36},{input:previewTiles[1],left:256,top:36},{input:previewTiles[2],left:512,top:36},{input:mirror,left:768,top:36},{input:sourceThumb,left:32,top:36+384+12},{input:overlay,left:32,top:36+384+12}
  ]).png().toFile(path.join(outDir,'crop-calibration-qa.png'));
  console.log(JSON.stringify({out:path.join(outDir,'crop-calibration.json'),qa:path.join(outDir,'crop-calibration-qa.png'),valid:config.valid,reasons,centers:config.centers,scale:config.sharedScale,views:boxes.map(b=>({content:b.content,crop:b.crop,observedFrames:b.observedFrames}))},null,2));
} finally { await fs.rm(tmp,{recursive:true,force:true}); }
