// Run after facades.mjs. The lighting lookup lives in model space, so UV seams,
// instancing, rotation and the compact mesh build all share the same bake.
import {io,models,reset,rnd} from './kit.mjs';
import {writeFile} from 'node:fs/promises';
import sharp from 'sharp';

const dir='pet-app/src/coast3d/';
const ids=['cottage-clay-annex','cottage-moss','cottage-teal','cottage-clay','boathouse',
  'market-coral','market-salmon','harbour-house-a','harbour-house-b','harbour-house-c','harbour-hall'];
const N=64,S=N*N,L=S*N,cols=32,volume=Buffer.alloc(ids.length*L*3),bounds={};
const clamp=x=>Math.max(0,Math.min(1,x));
const byte=x=>Math.round(255*clamp(x));
const cell=(x,y,z)=>x+N*y+S*z;

function diffuse(field,steps){
  let tmp=new Float32Array(L);
  for(let k=0;k<steps;k++){
    for(const stride of [1,N,S]){
      for(let i=0;i<L;i++){
        const v=(i/stride|0)%N;
        tmp[i]=field[i]*.4+(v>0?field[i-stride]*.3:0)+(v<N-1?field[i+stride]*.3:0);
      }
      [field,tmp]=[tmp,field];
    }
  }
  return field;
}
// Rays stop at the first intersection. The distance weighting keeps small
// crevices distinct from the broad shade cast by a whole storey.
function skylight(mask,near,broad){
  const count=48;
  const rays=Array.from({length:count},(_,r)=>{
    const y=(r+.5)/count,a=r*2.399963,t=Math.sqrt(1-y*y);
    const dx=Math.cos(a)*t,dz=Math.sin(a)*t;
    return Array.from({length:18},(_,j)=>{
      const d=j+1.4;
      return [Math.round(dx*d),Math.round(y*d),Math.round(dz*d),Math.exp(-j*.4),Math.exp(-j*.054)];
    });
  });
  for(let z=0;z<N;z++)for(let x=0;x<N;x++)for(let y=0;y<N;y++){
    const i=cell(x,y,z);
    let local=0,sky=0;
    for(const steps of rays){
      for(let k=0;k<steps.length;k++){
        const s=steps[k],xx=x+s[0],yy=y+s[1],zz=z+s[2];
        if(xx<0||xx>=N||yy>=N||zz<0||zz>=N)break;
        if(mask[cell(xx,yy,zz)]){local+=s[3];sky+=s[4];break}
      }
    }
    near[i]=local/count;
    broad[i]=sky/count;
  }
}

for(const [index,id] of ids.entries()){
  const scene=(await io.read(models+id+'.glb')).getRoot();
  const parts=scene.listMeshes().flatMap(mesh=>mesh.listPrimitives());
  const lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x);
  for(const part of parts){
    const attr=part.getAttribute('POSITION');
    const min=attr.getMin([]),max=attr.getMax([]);
    for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],min[j]);hi[j]=Math.max(hi[j],max[j])}
  }
  const step=lo.map((v,j)=>(hi[j]-v)/(N-7)),base=lo.map((v,j)=>v-3*step[j]);
  bounds[id]={index,base,step};
  const mask=new Uint8Array(L),emit=new Float32Array(L);
  for(const part of parts){
    const mat=part.getMaterial().getName();
    const radiant=/lanternglow/i.test(mat)?6:/glass/i.test(mat)?1:0;
    const atlas=mat==='HarbourAtlas'?part.getAttribute('TEXCOORD_0'):null;
    const a=part.getAttribute('POSITION'),ix=part.getIndices().getArray();
    const verts=Array.from({length:a.getCount()},(_,i)=>a.getElement(i,[]).map((x,j)=>(x-base[j])/step[j]));
    for(let t=0;t<ix.length;t+=3){
      // Upper second cell of the shared atlas is the original blue glazing.
      const uv=atlas?.getElement(ix[t],[]);
      const power=uv&&uv[0]>.25&&uv[0]<.5&&uv[1]<.5?.75:radiant;
      const p=verts[ix[t]],q=verts[ix[t+1]],r=verts[ix[t+2]];
      const u=q.map((x,i)=>x-p[i]),v=r.map((x,i)=>x-p[i]);
      const n=Math.ceil(1.85*Math.max(Math.hypot(...u),Math.hypot(...v),1));
      for(let j=0;j<=n;j++)for(let k=0;k<=n-j;k++){
        const x=Math.round(p[0]+(j*u[0]+k*v[0])/n),y=Math.round(p[1]+(j*u[1]+k*v[1])/n);
        const z=Math.round(p[2]+(j*u[2]+k*v[2])/n),i=cell(x,y,z);
        mask[i]=1;
        emit[i]=Math.max(emit[i],power);
      }
    }
  }
  const near=new Float32Array(L),broad=new Float32Array(L);
  skylight(mask,near,broad);
  const soft=diffuse(broad,2),tight=diffuse(near,1),lamps=diffuse(emit,10);
  for(let z=0;z<N;z++)for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const i=cell(x,y,z),slice=index*N+z;
    const o=3*((slice%cols)*N+x+((slice/cols|0)*N+y)*cols*N);
    volume[o]=byte(soft[i]);volume[o+1]=byte(lamps[i]*4.2);volume[o+2]=byte(tight[i]);
  }
  console.log('Baked',id);
}
await writeFile(dir+'house-volume.json',JSON.stringify(bounds,null,2)+'\n');
await sharp(volume,{raw:{width:cols*N,height:ids.length*S/cols,channels:3}})
  .webp({quality:96,smartSubsample:true}).toFile(dir+'house-volume.webp');

// A tileable wash, elongated bristle strokes and cut timber rings in separate channels.
reset(97461);
const side=512,paper=Buffer.alloc(side*side*3);
const grid=Float32Array.from({length:side*side},()=>rnd()-.5);
function wash(x,y,w,h=w){
  const xx=x*w,yy=y*h,i=Math.floor(xx),j=Math.floor(yy);
  const ease=v=>v*v*(3-2*v),u=ease(xx-i),v=ease(yy-j);
  const at=(x,y)=>grid[((x%w+w)%w)+side*((y%h+h)%h)];
  return (at(i,j)*(1-u)+at(i+1,j)*u)*(1-v)+(at(i,j+1)*(1-u)+at(i+1,j+1)*u)*v;
}
for(let y=0;y<side;y++)for(let x=0;x<side;x++){
  const u=x/side,v=y/side,o=(x+side*y)*3;
  const bend=wash(u,v,5,12),s=v+.063*bend+.01*wash(u,v,19,13);
  const a=wash(u,s,5)*.6+wash(u,s,12)*.41+wash(u,s,30)*.18+wash(u,s,66)*.09;
  const b=wash(u+v,s,14,54)*.79+wash(u+v,s,34,142)*.33+wash(u+v,s,90,280)*.21;
  const c=Math.sin(6.2831853*(s*24+wash(u,s,4,16)*.26));
  paper[o]=byte(.5+a+.05*b);
  paper[o+1]=byte(.5+b);
  paper[o+2]=byte(.6+.48*wash(u,s,7,68)-.31*Math.pow(Math.max(0,c),5)+.18*wash(u,s,15,190));
}
await sharp(paper,{raw:{width:side,height:side,channels:3}}).webp({lossless:true}).toFile(dir+'house-pigment.webp');
