import fs from 'node:fs/promises';
import sharp from 'sharp';
const root='pokemon-rpg-app/art-sources/overhaul/lovart/';
const phase=(f)=>{const t=(f+8)%8;return {t,travel:t<5?16-8*t:-16+8*(t-4),lift:t<5?0:t===5?5:t===6?6:3};};
const records=[];
for(const [direction,index]of [['down',1],['up',9],['right',17]]){
 const input='artifacts/pokemon-rpg-art-overhaul/pikachu-full-walk-v2/frame-'+String(index).padStart(2,'0')+'.png';
 const {data,info}=await sharp(input).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 for(let y=215;y<256;y++)for(let x=0;x<256;x++)data[(y*256+x)*4+3]=0;
 const torso=await sharp(data,{raw:{width:256,height:256,channels:4}}).png().toBuffer();
 const layers=[],poses=[];
 for(let f=0;f<8;f++){
 const left=16+f%4*288,top=32+Math.floor(f/4)*320;
 const a=phase(f),b=phase(f+4);
 const pose=(p,near)=>{
 let x,y,hx,hy;
 if(direction==='right'){x=128+p.travel;y=229-p.lift;hx=near?133:121;hy=210;}
 else {x=near?(direction==='down'?113:121):154;y=229+(direction==='down'?1:-1)*p.travel*48/58-p.lift;hx=x;hy=210;}
 return {x,y,hx,hy,state:p.t<4?'stance':p.t===4?'toe-off':'low swing'};
 };
 const near=pose(a,true),far=pose(b,false);
 const leg=(p,color)=>'<svg width="256" height="256" xmlns="http://www.w3.org/2000/svg"><path d="M '+p.hx+' '+p.hy+' Q '+((p.hx+p.x)/2)+' '+((p.hy+p.y)/2)+' '+p.x+' '+(p.y-4)+'" fill="none" stroke="'+color+'" stroke-width="9" stroke-linecap="round"/><ellipse cx="'+p.x+'" cy="'+(p.y-4)+'" rx="11" ry="4" fill="'+color+'"/></svg>';
 layers.push({input:Buffer.from(leg(far,'#00b4cf')),left,top});
 layers.push({input:torso,left,top});
 layers.push({input:Buffer.from(leg(near,'#d94b9d')),left,top});
 poses.push({phase:f,near,far});
 }
 const output=root+'pikachu-'+direction+'-species-guide-v1.webp';
 await sharp({create:{width:1152,height:640,channels:4,background:'#808080'}}).composite(layers).webp({quality:95}).toFile(output);
 records.push({direction,input,output,poses,guideCell:[288,320],bodyImageOffset:[16,32],bodyGroundProjection:[128,229],stanceTravelAtlasPixels:32,sideStrideWorld:2*32*(78*.88/256)/58,frontBackRollbackPerPhase:8*48/58,notes:'Reference only. Actual v2 direction/body pixels retained above y215; old paws removed and species-short colored paw paths overlaid. Stance moves opposite world displacement; sole screenY varies under common worldY0 plane. Final source must be newly drawn by Lovart, no template shipped.'});
}
await fs.writeFile(root+'pikachu-species-guides-v1.json',JSON.stringify(records,null,2));
console.log(JSON.stringify(records.map(({direction,sideStrideWorld,stanceTravelAtlasPixels})=>({direction,sideStrideWorld,stanceTravelAtlasPixels}))));

