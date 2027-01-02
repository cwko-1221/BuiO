import type { RealmId } from './realm';

/** Stop speculative work on the far side of the coast and when travelling parallel
 * to it. A passenger actually boarding a balloon always takes priority. */
export function predictLayer(
  x:number,z:number,y:number, speed:number,heading:number, floating:boolean,climbing:boolean,
  balloon:boolean, stand:readonly [number,number], edge:(x:number,z:number)=>number,
  snow:boolean, memory:number,
):RealmId|undefined {
  const distance=edge(x,z);
  if(floating)return 'sea';
  if(!snow&&(balloon||y>9||climbing&&y>5))return 'sky';
  const cautious=memory>=3;
  const reach=Math.min(cautious?15:30,Math.max(0,speed)*(cautious?3:5));
  const dx=Math.sin(heading)*reach,dz=Math.cos(heading)*reach;
  if(!snow){
    const a=stand[0]-x,b=stand[1]-z;
    if(a*a+b*b<=(cautious?36:100)||
      reach>2&&a*dx+b*dz>0&&Math.hypot(a-dx,b-dz)<9)return 'sky';
  }
  if(distance<7||Math.abs(x-146)<(cautious?4:7)&&z>=(cautious?265:258)&&z<282)return 'sea';
  if(reach>2&&distance<=reach+7&&edge(x+dx,z+dz)<Math.min(7,distance-1))return 'sea';
}

/** Allow at least one operation even when the town itself misses its target.
 * An individual driver call cannot be preempted. */
export function streamBudget(workMs:number, gapMs:number, capped:boolean, memory:number, waiting=false) {
  const frame=capped?1000/30:1000/60;
  const floor=waiting?2:.8;
  if(gapMs>frame*1.35)return floor;
  return Math.max(floor,Math.min(memory>=3?2:3.5,frame-workMs-5));
}

export type YieldWork=(force?:boolean)=>Promise<void>;

/** A pending load must stop when leaving town, even in a suspended tab.
 * A single request per slice, with no timeout that can fire during the same frame. */
export function frameSlices(signal:AbortSignal, budget:()=>number):YieldWork {
  let stop=0;
  return async(force=false)=>{
    if(signal.aborted)throw signal.reason;
    if(!force&&!document.hidden&&performance.now()<stop)return;
    await new Promise<void>((resolve,reject)=>{
      let frame=0;
      const cancel=()=>{cancelAnimationFrame(frame);reject(signal.reason);};
      const resume=()=>{
        if(document.hidden){frame=requestAnimationFrame(resume);return;}
        signal.removeEventListener('abort',cancel);
        resolve();
      };
      signal.addEventListener('abort',cancel,{once:true});
      frame=requestAnimationFrame(resume);
    });
    stop=performance.now()+budget();
  };
}

/** Rapier constructs a triangle tree synchronously. Cut the row-major seabed
 * into narrow strips without changing any vertices, winding or triangle edges.
 * Bound the temporary vertex span as well as the number of triangles. */
export function* floorStrips(vertices:Float32Array, indices:Uint16Array|Uint32Array) {
  const batch=3*2400;
  for(let first=0;first<indices.length;first+=batch){
    const end=Math.min(indices.length,first+batch);
    let lo=Infinity,hi=0;
    for(let i=first;i<end;i++){lo=Math.min(lo,indices[i]);hi=Math.max(hi,indices[i]);}
    const local=new Uint32Array(end-first);
    for(let i=first;i<end;i++)local[i-first]=indices[i]-lo;
    yield {vertices:vertices.subarray(lo*3,(hi+1)*3),indices:local};
  }
}
