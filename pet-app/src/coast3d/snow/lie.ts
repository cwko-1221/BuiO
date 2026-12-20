import * as T from 'three';
import { SNOW_ISLE, type Point } from '../island';
import land from './land.json';

/**
 * The lie of the Snow Kingdom: its heights, its shore and its ski runs, all made by
 * artifacts/moonbay-3d/asset-production/snow/land.py. Everything here is in the town's metres.
 */
const [CX,CZ]=SNOW_ISLE,[HX,HZ]=[-land.low[0],-land.low[1]],[NX,NZ]=land.size,CELL=land.cell;
export const SNOW_HALF=land.half as [number,number];
/** The middle of the land's maps: the isle reaches further east of its village than west. */
export const SNOW_MIDDLE=[CX+land.middle[0],CZ+land.middle[1]] as const;
/** Metres in from the isle's shore; below nothing out at sea. */
export function snowEdge(x:number,z:number) {
  const {r,waves,squash,east,north,south}=land.coast,e=Math.max(0,x-CX),side=z<CZ?north:south,dx=x-CX-east[0]*e*e/(e+east[1]),dz=(z-CZ)/squash/(1+side[0]*e/(e+side[1])),a=Math.atan2(dz,dx);
  let reach=r;for(const [k,amp,phase] of waves)reach+=amp*Math.sin(k*a+phase);
  return reach-Math.hypot(dx,dz);
}
/** Anywhere over the isle, its bridge or the water close by: here the floors are the isle's own, however high. */
export const overSnow=(x:number,z:number,margin=40)=>x>268&&snowEdge(x,z)>-margin;

/** How high one may fly there: well over the peak. */
export const SNOW_SKY=236;
export type RunPoint={x:number;y:number;z:number;s:number};
export type Run={id:'dragon'|'rabbit';width:number;long:number;path:RunPoint[]};
const runOf=(id:Run['id']):Run=>{
  const {width,path}=land.runs[id];let s=0;
  const points=path.map(([x,y,z],i)=>{if(i)s+=Math.hypot(x-path[i-1][0],z-path[i-1][2]);return {x:x+CX,y,z:z+CZ,s};});
  return {id,width,long:s,path:points};
};
export const RUNS=[runOf('dragon'),runOf('rabbit')] as const;
/** Level places: middle x, z, how far they reach, and their height. */
export const FLATS=Object.fromEntries(Object.entries(land.flats).map(([k,[x,z,r,y]])=>[k,{x:x+CX,z:z+CZ,r,y}])) as Record<keyof typeof land.flats,{x:number;z:number;r:number;y:number}>;

/** Where on a run somebody is: metres down it and how far to its side, and which way it goes there; nothing when well off it. */
export function onRun(run:Run,x:number,z:number) {
  let best=Infinity,s=0,side=0,yaw=0;
  for(let i=1;i<run.path.length;i++){
    const a=run.path[i-1],b=run.path[i],dx=b.x-a.x,dz=b.z-a.z,long=dx*dx+dz*dz||1,t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/long));
    const ox=x-a.x-dx*t,oz=z-a.z-dz*t,d=Math.hypot(ox,oz);
    if(d<best){best=d;s=a.s+(b.s-a.s)*t;side=Math.sign(dz*ox-dx*oz)*d;yaw=Math.atan2(dx,dz);}
  }
  return best<run.width*1.2?{s,side,yaw}:undefined;
}

export class SnowLand {
  private constructor(private readonly heights:Float32Array) {}
  /** The heights travel inside the program (hundredths of a metre, two bytes each): no separate download to lose. */
  static open() {
    const bytes=atob(land.heights),heights=new Float32Array(NX*NZ);
    if(bytes.length!==NX*NZ*2)throw Error('Snow Kingdom heights: wrong length');
    for(let i=0;i<heights.length;i++){const n=bytes.charCodeAt(i*2)|bytes.charCodeAt(i*2+1)<<8;heights[i]=(n>32767?n-65536:n)/100;}
    return new SnowLand(heights);
  }
  /** The height of the snow, as its triangles lie; far below where the isle is not. */
  readonly ground=(x:number,z:number)=>{
    const u=(x-CX+HX)/CELL,v=(z-CZ+HZ)/CELL;
    if(u<0||v<0||u>=NX-1||v>=NZ-1)return -200;
    const i=Math.floor(u),j=Math.floor(v),fx=u-i,fz=v-j,at=j*NX+i,h=this.heights;
    const a=h[at],b=h[at+1],c=h[at+NX],d=h[at+NX+1];
    const y=fx+fz<=1?a+(b-a)*fx+(c-a)*fz:d+(c-d)*(1-fx)+(b-d)*(1-fz);
    return y<-2.4?-200:y;
  };
  /** Uphill, and how steeply, felt over about a stride. */
  slope(x:number,z:number,reach=.9):Point {
    const g=(px:number,pz:number)=>Math.max(-2.4,this.ground(px,pz));
    return [(g(x+reach,z)-g(x-reach,z))/(2*reach),(g(x,z+reach)-g(x,z-reach))/(2*reach)];
  }
  /** The ground in tiles, `stride` grid steps to a triangle's side; `surface` also wants it in one piece to walk on. */
  tiles(stride=1,across=24) {
    const made:T.BufferGeometry[]=[],h=this.heights,size=across*stride;
    for(let j0=0;j0<NZ-1;j0+=size)for(let i0=0;i0<NX-1;i0+=size){
      const columns:number[]=[],rows:number[]=[];
      for(let i=i0;i<Math.min(NX-1,i0+size);i+=stride)columns.push(i);columns.push(Math.min(NX-1,i0+size));
      for(let j=j0;j<Math.min(NZ-1,j0+size);j+=stride)rows.push(j);rows.push(Math.min(NZ-1,j0+size));
      const w=columns.length,at=new Float32Array(w*rows.length*3),n=new Float32Array(w*rows.length*3);
      let high=-Infinity;
      rows.forEach((j,r)=>columns.forEach((i,c)=>{
        const k=(r*w+c)*3,y=h[j*NX+i];high=Math.max(high,y);
        at[k]=i*CELL-HX+CX;at[k+1]=y;at[k+2]=j*CELL-HZ+CZ;
        const dx=(h[j*NX+Math.min(NX-1,i+1)]-h[j*NX+Math.max(0,i-1)])/(2*CELL),dz=(h[Math.min(NZ-1,j+1)*NX+i]-h[Math.max(0,j-1)*NX+i])/(2*CELL),l=Math.hypot(dx,1,dz);
        n[k]=-dx/l;n[k+1]=1/l;n[k+2]=-dz/l;
      }));
      if(high<-2)continue;
      const index:number[]=[];
      for(let r=0;r<rows.length-1;r++)for(let c=0;c<w-1;c++){
        const a=r*w+c,b=a+1,d=a+w,e=d+1;
        if(Math.max(at[a*3+1],at[b*3+1],at[d*3+1],at[e*3+1])<-2.2)continue;
        index.push(a,d,b,b,d,e);
      }
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.BufferAttribute(at,3));geometry.setAttribute('normal',new T.BufferAttribute(n,3));
      geometry.setIndex(index);geometry.computeBoundingSphere();made.push(geometry);
    }
    return made;
  }
}
