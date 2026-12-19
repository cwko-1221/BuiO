import type { createMovement } from '../movement';
import type { Point } from '../island';
import type { IslandCollider } from '../world';
import { WORLD } from '../realms/realm';
import { CAR_SIZE, type Car, type Robot } from './vehicles';

type Walk=ReturnType<typeof createMovement>;
export type Country={
  /** The floor here, whether earth, platform or sea bed. */
  ground(x:number,z:number):number;
  /** Metres from the shore: above nothing on land, below out at sea. */
  shore(x:number,z:number):number;
  /** Whether this is a floor built over the water. */
  built(x:number,z:number):boolean;
  boxes:readonly IslandCollider[];
  solid:readonly (readonly [number,number,number])[];
};
const ROBOT={walk:5.6,run:9.6,turn:1.25,gather:5,brake:9,girth:3.1,arms:5.2,step:7.5};
const CAR={cruise:9.5,fast:15.5,back:4.2,gather:9,brake:20,climb:.62,dry:.22};
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a)), clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));

/** Boxes found by where they are, eight metres to a square. */
class Blocks {
  private readonly squares=new Map<string,IslandCollider[]>();
  constructor(boxes:readonly IslandCollider[]) {
    for(const b of boxes){
      const r=Math.hypot(b.w,b.d)/2;
      for(let i=Math.floor((b.x-r)/8);i<=Math.floor((b.x+r)/8);i++)for(let j=Math.floor((b.z-r)/8);j<=Math.floor((b.z+r)/8);j++){
        const key=i+','+j;this.squares.get(key)?.push(b)??this.squares.set(key,[b]);
      }
    }
  }
  /** How far a disc at x, z reaches into the nearest box, and which way is out; null when clear. */
  hit(x:number,z:number,r:number,low:number,high:number):Point|null {
    let best:Point|null=null,deep=0;const seen=new Set<IslandCollider>();
    for(let i=Math.floor((x-r)/8);i<=Math.floor((x+r)/8);i++)for(let j=Math.floor((z-r)/8);j<=Math.floor((z+r)/8);j++)for(const b of this.squares.get(i+','+j)??[]){
      if(seen.has(b))continue;seen.add(b);
      if(b.y-b.h/2>high||b.y+b.h/2<low)continue;
      const dx=x-b.x,dz=z-b.z;
      if(b.shape==='round'&&Math.abs(b.w-b.d)<.02){
        const d=Math.hypot(dx,dz)||.001,into=b.w/2+r-d;
        if(into>deep){deep=into;best=[dx/d*into,dz/d*into];}
        continue;
      }
      const c=Math.cos(b.yaw),s=Math.sin(b.yaw),u=dx*c-dz*s,v=dx*s+dz*c,hw=b.w/2,hd=b.d/2,qu=clamp(u,-hw,hw),qv=clamp(v,-hd,hd);
      let ou=u-qu,ov=v-qv,d=Math.hypot(ou,ov),into=r-d;
      if(d<1e-4){
        // Inside: out by the nearest side.
        const su=hw-Math.abs(u),sv=hd-Math.abs(v);into=r+Math.min(su,sv);
        if(su<sv){ou=Math.sign(u)||1;ov=0;}else{ou=0;ov=Math.sign(v)||1;}d=1;
      }
      if(into>deep){deep=into;const pu=ou/d*into,pv=ov/d*into;best=[pu*c+pv*s,-pu*s+pv*c];}
    }
    return best;
  }
}

/**
 * Steers a robot or a car. It answers the same questions as a pet's own movement (movement.ts), so the view need not
 * know which of the two is carrying the pet; the pet's body is simply taken along.
 */
export class Driver {
  private x:number;private y:number;private z:number;
  private yaw:number;
  private speed=0;
  private running=false;
  private readonly blocks:Blocks;
  private readonly robot:boolean;
  constructor(private readonly walk:Walk,private readonly ride:Robot|Car,private readonly country:Country) {
    [this.x,this.z]=ride.at;this.y=ride.rest;this.yaw=ride.yaw;this.robot=ride.kind==='robot';
    // A robot steps over carts and fences; only houses and halls stop it. A car minds everything it cannot roll over.
    this.blocks=new Blocks(country.boxes.filter(b=>!b.dynamic&&!b.walkable&&(this.robot?b.h>=2.6&&Math.max(b.w,b.d)>=2.4&&b.y+b.h/2>3:true)));
  }
  position(){return {x:this.x,y:this.y,z:this.z};}
  sample(){return this.position();}
  motion(){return {speed:Math.abs(this.speed),heading:this.yaw,running:this.running,grounded:true,verticalSpeed:0,flying:false,flapping:false,floating:false,balloon:false};}
  support(_p:unknown){return {y:this.y,normal:{x:0,y:1,z:0}};}
  groundUnder(p:{y:number}){return p.y;}
  visibility:Walk['visibility']=(subject,eye)=>Math.max(this.robot?.5:.3,this.walk.visibility(subject,eye));
  moveDynamic:Walk['moveDynamic']=(...args)=>this.walk.moveDynamic(...args);
  private clear(x:number,z:number):boolean {
    const {country}=this;
    if(x<WORLD[0]+10||x>WORLD[2]-10||z<WORLD[1]+10||z>WORLD[3]-10)return false;
    if(!this.robot)return country.ground(x,z)>=CAR.dry;
    // It wades as far as its knees are dry: along the shores and round the city, not out to the open sea.
    if(!country.built(x,z)&&country.shore(x,z)<-58)return false;
    return country.ground(x,z)-this.y<ROBOT.step;
  }
  step(dt:number,direction:Point,options?:{run?:boolean}) {
    const size=Math.min(1,Math.hypot(...direction)),fromX=this.x,fromZ=this.z;
    let left=Math.min(dt,.1);this.running=!!options?.run;
    const want=size>.01?Math.atan2(direction[0],direction[1]):this.yaw;
    while(left>1e-5){
      const step=Math.min(left,1/60);left-=step;
      this.robot?this.stride(step,want,size):this.roll(step,want,size);
    }
    const ride=this.ride;
    if(ride.kind==='car')this.lean(ride as Car);
    this.walk.place(this.x,Math.max(this.y,-.2),this.z,{});
    return Math.hypot(this.x-fromX,this.z-fromZ);
  }
  private stride(dt:number,want:number,size:number) {
    const off=wrap(want-this.yaw), top=(this.running?ROBOT.run:ROBOT.walk)*size*Math.max(0,Math.cos(Math.min(Math.abs(off),Math.PI/2)*.94));
    if(size>.01)this.yaw=wrap(this.yaw+clamp(off*2.4,-ROBOT.turn,ROBOT.turn)*dt);
    this.speed+=clamp(top-this.speed,-ROBOT.brake*dt,ROBOT.gather*dt);
    this.go(Math.sin(this.yaw)*this.speed*dt,Math.cos(this.yaw)*this.speed*dt);
    const floor=this.country.ground(this.x,this.z);
    this.y+=(floor-this.y)*(1-Math.exp(-dt*(floor<this.y?3.6:4.4)));
  }
  private roll(dt:number,want:number,size:number) {
    const off=wrap(want-this.yaw), behind=size>.01&&Math.abs(off)>2.25&&this.speed<2.5, car=this.ride as Car;
    const top=size<.01?0:behind?-CAR.back*size:(this.running?CAR.fast:CAR.cruise)*size*(1-.45*Math.min(1,Math.abs(off)/1.6));
    const slowing=Math.abs(top)<Math.abs(this.speed)||Math.sign(top)!==Math.sign(this.speed);
    this.speed+=clamp(top-this.speed,-(slowing?CAR.brake:CAR.gather)*dt,(slowing?CAR.brake:CAR.gather)*dt);
    const aim=size<.01?0:behind?wrap(want+Math.PI-this.yaw):off, steer=clamp(aim*1.5,-.56,.56);
    car.steer=behind?-steer:steer;car.backwards=this.speed<0;
    // A car only turns as it rolls, and less sharply the faster it goes.
    const rate=clamp(steer*Math.abs(this.speed)/2.6,-1.05-.9*Math.max(0,1-Math.abs(this.speed)/12),1.05+.9*Math.max(0,1-Math.abs(this.speed)/12));
    this.yaw=wrap(this.yaw+rate*dt);
    this.go(Math.sin(this.yaw)*this.speed*dt,Math.cos(this.yaw)*this.speed*dt);
    const floor=this.country.ground(this.x,this.z);
    this.y+=(floor-this.y)*(1-Math.exp(-dt*22));
  }
  /** Take the step, or as much of it as what stands about allows. */
  private go(dx:number,dz:number) {
    let x=this.x+dx,z=this.z+dz;
    if(this.robot){
      for(const [sx,sz,r] of this.country.solid){
        const near=r+(r>3?ROBOT.arms:ROBOT.girth),ox=x-sx,oz=z-sz,d=Math.hypot(ox,oz);
        if(d<near&&d>.01){x=sx+ox/d*near;z=sz+oz/d*near;}
      }
      const out=this.blocks.hit(x,z,ROBOT.girth,this.y+2.2,this.y+18);
      if(out){x+=out[0];z+=out[1];}
    } else {
      // Three discs, nose to tail.
      for(let pass=0;pass<2;pass++)for(const along of [1.62,0,-1.62]){
        const cx=x+Math.sin(this.yaw)*along,cz=z+Math.cos(this.yaw)*along,out=this.blocks.hit(cx,cz,CAR_SIZE.half,this.y+.3,this.y+1.3);
        if(!out)continue;
        x+=out[0];z+=out[1];
        const along2=(out[0]*Math.sin(this.yaw)+out[1]*Math.cos(this.yaw))/(Math.hypot(...out)||1);
        if(along2*Math.sign(this.speed)<-.5)this.speed*=.6;
      }
      // Off the edge of the quay, into the water or up a wall there is no going.
      const nose=Math.sign(this.speed)*(CAR_SIZE.length*.46), here=this.country.ground(this.x+Math.sin(this.yaw)*nose,this.z+Math.cos(this.yaw)*nose);
      for(const side of [-.8,.8]){
        const nx=x+Math.sin(this.yaw)*nose+Math.cos(this.yaw)*side,nz=z+Math.cos(this.yaw)*nose-Math.sin(this.yaw)*side,floor=this.country.ground(nx,nz);
        const far=this.country.ground(nx+Math.sin(this.yaw)*Math.sign(this.speed)*.5,nz+Math.cos(this.yaw)*Math.sign(this.speed)*.5);
        if(floor<CAR.dry||floor-this.y>1.9||Math.abs(floor-here)>1.1||Math.abs(far-floor)>CAR.climb){this.speed*=.2;x=this.x;z=this.z;break;}
      }
    }
    if(this.clear(x,z)){this.x=x;this.z=z;}
    else if(this.clear(x,this.z)&&this.robot)this.x=x;
    else if(this.clear(this.x,z)&&this.robot)this.z=z;
    else this.speed*=.5;
  }
  private lean(car:Car) {
    const {ground}=this.country,s=Math.sin(this.yaw),c=Math.cos(this.yaw),l=1.5,w=.85;
    const front=ground(this.x+s*l,this.z+c*l),back=ground(this.x-s*l,this.z-c*l),right=ground(this.x+c*w,this.z-s*w),left=ground(this.x-c*w,this.z+s*w);
    car.pitch=clamp(-Math.atan2(front-back,l*2),-.4,.4);car.roll=clamp(Math.atan2(right-left,w*2),-.35,.35);
  }
  /** Somewhere dry beside it to step down to: the driver's door first, for a robot between its feet and the way it faces. */
  stepOff():Point|undefined {
    const {ground}=this.country,r=this.robot?[6.2,7.5,9]:[2.1,2.6,3.4];
    for(const reach of r)for(const a of this.robot?[0,.5,-.5,1,-1,1.6,-1.6,2.4,-2.4,Math.PI]:[Math.PI/2,-Math.PI/2,2.2,-2.2,Math.PI,.4,-.4]){
      const x=this.x+Math.sin(this.yaw+a)*reach,z=this.z+Math.cos(this.yaw+a)*reach,y=ground(x,z);
      if(y>=CAR.dry&&Math.abs(y-this.y)<(this.robot?2.5:.9)&&!this.blocks.hit(x,z,.5,y+.3,y+1.5)&&!this.country.solid.some(([sx,sz,sr])=>Math.hypot(x-sx,z-sz)<sr+.6))return [x,z];
    }
    return undefined;
  }
}
