import fs from 'node:fs/promises';
import sharp from 'sharp';
import assert from 'node:assert/strict';
const species=process.argv[2];
assert(['haunter','lapras'].includes(species));
const version=Number(process.argv[3]||1);
assert(version===1||(species==='lapras'&&version===2));
const root='pokemon-rpg-app/art-sources/overhaul/lovart/',frames=[],landmarks=[];
function mainComponent(raw,w,h){
 const labels=new Int32Array(w*h),queue=new Int32Array(w*h),sizes=[0];let label=0;
 for(let p=0;p<w*h;p++){
  if(labels[p]||raw[p*4+3]<128)continue;
  label++;let head=0,tail=1;queue[0]=p;labels[p]=label;
  while(head<tail){const p=queue[head++],x=p%w,y=Math.floor(p/w);for(const n of [x>0?p-1:-1,x<w-1?p+1:-1,y>0?p-w:-1,y<h-1?p+w:-1])if(n>=0&&!labels[n]&&raw[n*4+3]>=128){labels[n]=label;queue[tail++]=n;}}
  sizes[label]=tail;
 }
 return {labels,main:sizes.indexOf(Math.max(...sizes))};
}
for(const direction of ['down','up','right']){
 const sourceVersion=version===2&&direction!=='down'?2:1;
 const source=root+species+'-'+direction+'-walk-alpha-v'+sourceVersion+'.png';
 const placements=JSON.parse(await fs.readFile(root+species+'-'+direction+'-native-placements-v'+sourceVersion+'.json','utf8')).placements;
 for(let phase=0;phase<8;phase++){
  const left=phase%4*688,top=Math.floor(phase/4)*768;
  const {data,info}=await sharp(source).extract({left,top,width:688,height:768}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  let sx=0,sy=0,count=0,method;
  if(species==='lapras'){
   const useHead=direction==='down'||(version===2&&direction==='right');
   method=direction==='down'?'blue-head-pigment-centroid-plus-fixed-250px-torso-offset-excludes-moving-flippers':useHead?'blue-head-pigment-centroid-plus-fixed-minus200x-plus240y-torso-offset-excludes-flipper-occlusion':'rigid-gray-shell-pigment-centroid-excludes-blue-flippers-neck-tail';
   for(let p=0;p<688*768;p++){
    const r=data[p*4],g=data[p*4+1],b=data[p*4+2];
    const x=p%688,y=Math.floor(p/688);
    const selected=useHead?((direction==='down'?x>214&&x<474:x>207)&&y<300&&b>r*1.1&&g>r*1.12):(r>45&&g>40&&b>45&&Math.abs(r-g)<30&&b/r>.85&&b/r<1.4&&g/r>.72&&g/r<1.1);
    if(data[p*4+3]>=128&&selected){sx+=x;sy+=y;count++;}
   }
  }else{
   method='upper-60-percent-primary-body-component-mass-excludes-detached-hands-and-low-tail';
   const {labels,main}=mainComponent(data,info.width,info.height);let minY=768,maxY=0;
   for(let p=0;p<labels.length;p++)if(labels[p]===main){const y=Math.floor(p/688);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
   const cutoff=minY+(maxY-minY)*.6;
   for(let p=0;p<labels.length;p++)if(labels[p]===main&&Math.floor(p/688)<=cutoff){sx+=p%688;sy+=Math.floor(p/688);count++;}
  }
  assert(count>2500,'Missing species body landmark');
  const local=[sx/count-(species==='lapras'&&version===2&&direction==='right'?200:0),sy/count+(species==='lapras'&&direction==='down'?250:species==='lapras'&&version===2&&direction==='right'?240:0)],origin=[left+local[0],top+local[1]];
  // Crop bounds preserve all native detached elements even when a generated
  // fingertip crosses the ideal grid gutter. They do not set origin or scale.
  const elements=placements.filter(p=>p.cell===phase);
  const x0=Math.max(0,Math.min(...elements.map(p=>p.x))-6),y0=Math.max(0,Math.min(...elements.map(p=>p.y))-6);
  const x1=Math.min(2752,Math.max(...elements.map(p=>p.x+p.width))+6),y1=Math.min(1536,Math.max(...elements.map(p=>p.y+p.height))+6);
  frames.push({source,direction,phase,rect:[x0,y0,x1-x0,y1-y0],origin});
  landmarks.push({direction,phase,method,pixelCount:count,local,origin});
 }
}
const id=species+'-full-'+(species==='haunter'?'hover':'swim')+'-v'+version;
const spec={id,accepted:false,source:frames[0].source,output:'pokemon-rpg-app/public/assets/overhaul/pokemon/'+id+'-diagnostic.webp',reviewDirectory:'artifacts/pokemon-rpg-art-overhaul/'+id,columns:8,cellSize:256,scale:.28,anchor:[128,128],fps:8,rejectSourceEdge:true,frames,notes:'Author diagnostic only, not accepted. Three whole8 Lovart native generated sheets, 24 real drawings. True front/back/right; left mirrors right. Native cropped foregrounds restored at original RGB pixel coordinates, no resampling. One shared isotropic scale .28 across every direction and phase, no per-frame scaling or warping. Translation registers a species body landmark to a floating body root, never lowest silhouette or fin/hand bounding-box bottom. Detached hands and all fin/tail shapes retain authored animation. No planted feet claim. Dynamic loop/native readability and canonical anatomy remain review gates.'};
await fs.writeFile(root+id+'.layout.json',JSON.stringify(spec,null,2));
await fs.writeFile(root+id+'.landmarks.json',JSON.stringify(landmarks,null,2));
console.log(JSON.stringify({id,frames:frames.length,scale:spec.scale,root:spec.anchor,landmarks:landmarks.map(({direction,phase,local,pixelCount})=>({direction,phase,local:local.map(n=>Math.round(n*10)/10),pixelCount}))}));
