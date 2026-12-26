import fs from 'node:fs/promises';
const dir='artifacts/pokemon-rpg-art-overhaul/emerald-video-pilot-v1/loop-review';
const raw=await fs.readFile(dir+'/lower-body.rgb');
const width=384,height=108,channels=3,stride=width*height*channels;
const count=raw.length/stride;if(!Number.isInteger(count))throw Error('Incomplete decoded frames');
// User observed backward-looking rear gait before 3 seconds and approved the
// rear direction in 4–6 seconds. Every shared-direction cut must stay there.
const permittedStartFrame=96,permittedEndFrameExclusive=144;
// Appearance/velocity similarity proposes edits for human playback. It cannot
// prove contact mechanics, a full gait period, or visual acceptance.
function distance(a,b,view=-1){let sum=0,n=0;const x0=view<0?0:view*128,x1=view<0?384:(view+1)*128;
 for(let y=0;y<height;y+=2)for(let x=x0;x<x1;x+=2){const p=(y*width+x)*3;for(let c=0;c<3;c++){const d=raw[a*stride+p+c]-raw[b*stride+p+c];sum+=d*d;n++;}}return sum/n;}
const periodScores=[];
for(let period=18;period<=38;period++){
 const views=[];for(let v=0;v<3;v++){let sum=0,n=0;for(let f=permittedStartFrame;f+period<permittedEndFrameExclusive;f+=2){sum+=distance(f,f+period,v);n++;}views.push(sum/n);}
 periodScores.push({period,duration:period/24,views,mean:views.reduce((a,b)=>a+b,0)/3});
}
periodScores.sort((a,b)=>a.mean-b.mean);
const candidates=[];
for(const p of periodScores.slice(0,5))for(let start=permittedStartFrame;start+p.period<=permittedEndFrameExclusive;start++){
 const end=start+p.period;let score=0,samples=0;for(let d=-2;d<=2;d++){if(start+d<permittedStartFrame||end+d>=permittedEndFrameExclusive)continue;score+=distance(start+d,end+d);samples++;}score/=samples;
 const seam=distance(end-1,start),adjacent=[];for(let f=start;f<end-1;f++)adjacent.push(distance(f,f+1));
 const typical=adjacent.reduce((a,b)=>a+b,0)/adjacent.length;
 candidates.push({startFrame:start,endFrameExclusive:end,frameCount:p.period,startSeconds:start/24,endSeconds:end/24,duration:p.period/24,appearanceScore:score,seamDistance:seam,typicalAdjacentDistance:typical,seamRatio:seam/typical,perViewSeam:[0,1,2].map(v=>distance(end-1,start,v))});
}
candidates.sort((a,b)=>a.appearanceScore-b.appearanceScore);
const selected=[];for(const c of candidates){if(selected.every(p=>Math.abs(p.startFrame-c.startFrame)>8||Math.abs(p.frameCount-c.frameCount)>3))selected.push(c);if(selected.length===3)break;}
const result={source:'pokemon-rpg-app/art-sources/overhaul/video-pilot/emerald-walk-three-view-seedance-fast-v1.mp4',fps:24,frameCount:count,permittedStartFrame,permittedEndFrameExclusive,userFeedback:{approach:'步姿已接近要求',backDirection:{excludedSeconds:[0,3],usableSeconds:[4,6]},scope:'User confirms direction and usable source interval; final cropped loop and atlas are not yet accepted'},analysis:'Shared fixed lower-half pixel comparison inside user-selected 4–6s only; no per-frame translation, resizing, optical flow or synthetic interpolation. Scores suggest candidate cuts only, not gait or loop approval.',periodScores,selected,userAccepted:false};
await fs.writeFile(dir+'/loop-candidates.json',JSON.stringify(result,null,2));console.log(JSON.stringify({frameCount:count,periods:periodScores.slice(0,5),selected},null,2));
