import fs from 'node:fs/promises';
import sharp from 'sharp';
import assert from 'node:assert/strict';
const root='pokemon-rpg-app/art-sources/overhaul/lovart/',frames=[],landmarks=[];
for(const direction of ['down','up','right']){
 const source=root+'magikarp-'+direction+'-walk-alpha-v1.png';
 const {data,info}=await sharp(source).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 assert(info.width===2752&&info.height===1536);
 for(let phase=0;phase<8;phase++){
  const left=phase%4*688,top=Math.floor(phase/4)*768;
  let sx=0,sy=0,count=0;
  // Species-specific central orange body mass excludes cream whiskers, white
  // fins and yellow crown. This registers the floating torso, never a foot,
  // tail-inclusive box or the lowest silhouette pixel. Scale remains shared.
  for(let y=top;y<top+768;y++)for(let x=left;x<left+688;x++){
   const p=(y*info.width+x)*4,r=data[p],g=data[p+1],b=data[p+2];
   if(data[p+3]>128&&r>140&&g>45&&g/r<.8&&r>g*1.15&&g>b*1.2&&b<170){sx+=x;sy+=y;count++;}
  }
  assert(count>8000,'Missing stable orange torso landmark');
  const origin=[sx/count,sy/count];
  frames.push({source,direction,phase,rect:[left,top,688,768],origin});
  landmarks.push({direction,phase,method:'central-orange-torso-pigment-centroid',pixelCount:count,origin,local:[origin[0]-left,origin[1]-top]});
 }
}
const spec={id:'magikarp-full-swim-v1',source:frames[0].source,output:'pokemon-rpg-app/public/assets/overhaul/pokemon/magikarp-full-swim-v1-diagnostic.webp',reviewDirectory:'artifacts/pokemon-rpg-art-overhaul/magikarp-full-swim-v1',columns:8,cellSize:256,scale:.28,anchor:[128,128],fps:8,rejectSourceEdge:true,frames,notes:'Candidate only; three complete whole8 native-generated swim sheets with real fin/tail articulation, true front/back and right, left runtime mirror. Genuine native foregrounds restored with opaqueRGBerror0 at exact original source coordinates. One shared isotropic scale .28 for all24; no per-frame fit/scale/warp. Floating root uses species central orange torso pigment centroid; exclude fins, whiskers, crown. Translation registers torso only, it does not constitute the animation. No planted-foot premise for this legless fish. Body proportions/loop/native movement await review; acceptedfalse.'};
await fs.writeFile(root+'magikarp-full-swim-v1.layout.json',JSON.stringify(spec,null,2));
await fs.writeFile(root+'magikarp-full-swim-v1.landmarks.json',JSON.stringify(landmarks,null,2));
console.log(JSON.stringify({frames:frames.length,scale:spec.scale,origins:landmarks.map(({direction,phase,local})=>({direction,phase,local:local.map(n=>Math.round(n*10)/10)}))}));

