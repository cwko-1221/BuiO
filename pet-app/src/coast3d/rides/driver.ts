import type { createMovement } from '../movement';
import type { Point } from '../island';
import type { IslandCollider } from '../world';
import { SKY_ORIGIN, WORLD } from '../realms/realm';
import { overSnow, SNOW_SKY } from '../snow/lie';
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
  /** x, z, radius and how high it stands. */
  solid:readonly (readonly [number,number,number,number?])[];
  /** A raised line round the Future City: its middle, radius, height, and whether it runs at this bearing. */
  rail?:{x:number;z:number;r:number;y:number;runs(bearing:number):boolean};
  /** The Sky City, once it is there: its floors, what stands on them, and what hides them from the camera. */
  readonly sky?:{ground(x:number,z:number):number;boxes:readonly IslandCollider[];walk:Pick<Walk,'visibility'>};
  /** What else stands about that nobody should land on: x, z, radius. */
  others():(readonly [number,number,number])[];
};
const ROBOT={walk:5.6,run:9.6,turn:1.25,gather:5,brake:9,girth:3.1,arms:5.2,step:7.5};
/** In the air: how fast along and up and down, how near the ground it hovers, and how high its feet may go: as high as a winged pet. */
const SKY={cruise:13.5,fast:23,gather:7.5,brake:9.5,turn:1.45,rise:7.5,boost:11,sink:8,quicken:8.5,low:2.6,start:7,top:SKY_ORIGIN.y+42,search:48,
  /** Up to here it passes beneath the islands; from here to their tops they bar the way. Less than `step` below a top, it climbs over by itself. */
  beneath:34,step:14};
/** The Sky City's islands: x, z, radius, how low their rock hangs in the middle, and their highest floor. */
const ISLES:readonly (readonly [number,number,number,number,number])[]=[[121,47,31,32,73.5],[68,43,17,48,71.7],[175,54,16,47,69.8],[121,105,11,53,68.4],[160,5,13,53,75],[83,1,14,49,74.3],[122,-10,9,55,75.5],
  // The landing stage that juts out of the third.
  [173,73,5,60,69.8]];
const RIM=58, TALL=22.5;
/** The underside of an island's rock, this far from its middle. */
const rock=(r:number,low:number,d:number)=>low+(RIM-low)*Math.max(0,Math.min(1,(d-r*.35)/(r*.65)));
const CAR={cruise:9.5,fast:15.5,back:4.2,gather:9,brake:20,climb:.62,dry:.22};
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a)), clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));

/** Boxes found by where they are, eight metres to a square. */
export class Blocks {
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
  private heavens?:Blocks;
  private readonly robot:boolean;
  /** Off the ground, on its jets. */
  aloft=false;
  private vy=0;
  /** Still climbing away from where it took off. */
  private starting=false;
  private spot?:Point;
  private stuck=0;
  /** Seconds left of rising over whatever it was caught on. */
  private over=0;
  /** The same for a moment, over something low it has flown up against. */
  private hop=0;
  constructor(private readonly walk:Walk,private readonly ride:Robot|Car,private readonly country:Country) {
    [this.x,this.z]=ride.at;this.y=ride.rest;this.yaw=ride.yaw;this.robot=ride.kind==='robot';
    // A robot steps over carts and fences; only houses and halls stop it. A car minds everything it cannot roll over.
    this.blocks=new Blocks(country.boxes.filter(b=>!b.dynamic&&!b.walkable&&(!this.robot||Driver.bars(b)&&b.y+b.h/2>3)));
  }
  private static bars(b:IslandCollider){return b.h>=2.6&&Math.max(b.w,b.d)>=2.4;}
  position(){return {x:this.x,y:this.y,z:this.z};}
  sample(){return this.position();}
  motion(){return {speed:Math.abs(this.speed),heading:this.yaw,running:this.running,grounded:!this.aloft,verticalSpeed:this.vy,flying:false,flapping:false,floating:false,balloon:false};}
  support(_p:unknown){return {y:this.y,normal:{x:0,y:1,z:0}};}
  groundUnder(p:{y:number}){return p.y;}
  visibility:Walk['visibility']=(subject,eye)=>{
    let free=1;
    // So far behind a robot the eye would often be inside a tower: it comes in to the near side of it.
    if(this.robot){
      const dx=eye.x-subject.x,dz=eye.z-subject.z,a=dx*dx+dz*dz||1;
      for(const [x,z,r,high=1e3] of this.country.solid){
        if(r<=6||subject.y>high+3)continue;
        const ox=subject.x-x,oz=subject.z-z,b=ox*dx+oz*dz,c=ox*ox+oz*oz-(r+1.6)**2,q=b*b-a*c;
        if(q<=0||c<=0)continue;
        const t=(-b-Math.sqrt(q))/a;if(t>0&&t<free)free=t;
      }
      // Nor inside the rock of an island.
      if(this.aloft&&eye.y>30)for(const [x,z,r,low,top] of ISLES)for(let t=.2;t<free;t+=.06){
        const d=Math.hypot(subject.x+dx*t-x,subject.z+dz*t-z),y=subject.y+(eye.y-subject.y)*t;
        if(d<r+1&&y<top&&y>rock(r,low,d)-1.5){free=t-.06;break;}
      }
      if(this.aloft&&subject.y>60&&this.country.sky)free=Math.min(free,this.country.sky.walk.visibility(subject,eye));
      free=Math.max(.34,free);
    }
    return Math.min(free,Math.max(this.robot?.5:.3,this.walk.visibility(subject,eye)));
  };
  moveDynamic:Walk['moveDynamic']=(...args)=>this.walk.moveDynamic(...args);
  private clear(x:number,z:number):boolean {
    const {country}=this;
    if(x<WORLD[0]+10||x>WORLD[2]-10||z<WORLD[1]+10||z>WORLD[3]-10)return false;
    if(this.aloft)return true;
    if(!this.robot)return country.ground(x,z)>=CAR.dry;
    // It wades as far as its knees are dry: along the shores and round the city, not out to the open sea.
    if(!country.built(x,z)&&country.shore(x,z)<-58)return false;
    return country.ground(x,z)-this.y<ROBOT.step;
  }
  step(dt:number,direction:Point,options?:{run?:boolean;flyHold?:boolean}) {
    const size=Math.min(1,Math.hypot(...direction)),fromX=this.x,fromZ=this.z;
    let left=Math.min(dt,.1);this.running=!!options?.run;
    const want=size>.01?Math.atan2(direction[0],direction[1]):this.yaw;
    while(left>1e-5){
      const step=Math.min(left,1/60);left-=step;
      this.aloft?this.soar(step,want,size,!!options?.flyHold):this.robot?this.stride(step,want,size):this.roll(step,want,size);
    }
    const ride=this.ride;
    if(ride.kind==='car')this.lean(ride as Car);
    else{const robot=ride as Robot,[floor,wet]=this.beneath(this.x,this.z);robot.aloft=this.aloft;robot.drop=this.aloft?Math.max(0,this.y-floor):0;robot.wet=wet;}
    this.walk.place(this.x,Math.max(this.y,-.2),this.z,{});
    return Math.hypot(this.x-fromX,this.z-fromZ);
  }
  // ---- flying
  get landing(){return !!this.spot;}
  /** Off it goes; a robot that is already up just goes on up. */
  launch() {
    if(!this.robot)return;
    this.spot=undefined;
    if(this.aloft)return;
    this.aloft=this.starting=true;this.vy=0;
  }
  /** Come down by itself at the nearest place with room for its feet; false when there is none about. */
  land():boolean {
    if(!this.aloft)return true;
    this.spot=this.clearing();this.stuck=this.over=0;this.starting=false;
    return !!this.spot;
  }
  /** The floor beneath, or the water over it, and which of the two. */
  private beneath(x:number,z:number,reach=1):[number,boolean] {
    // Over an island of the Sky City, or nearly level with it, that is the floor.
    if(this.y>RIM){const isle=this.country.sky?.ground(x,z)??-200;if(isle>0&&this.y>isle-reach)return [isle,false];}
    const floor=this.country.ground(x,z);return floor<0?[0,true]:[floor,false];
  }
  private clearing():Point|undefined {
    const {country}=this, others=country.others();
    // Where it would come to a stand if it braked now, then further and further out from there.
    const ahead=this.speed*.45, cx=this.x+Math.sin(this.yaw)*ahead, cz=this.z+Math.cos(this.yaw)*ahead;
    const high=this.y>SKY.beneath;
    for(let r=0;r<=(high?SKY.search+27:SKY.search);r+=3)for(let i=0,n=r?Math.ceil(r*1.6)+4:1;i<n;i++){
      const a=this.yaw+i/n*Math.PI*2,x=cx+Math.sin(a)*r,z=cz+Math.cos(a)*r;
      if(x<WORLD[0]+12||x>WORLD[2]-12||z<WORLD[1]+12||z>WORLD[3]-12||!country.built(x,z)&&country.shore(x,z)<-52)continue;
      const y=country.ground(x,z);
      if([[3.4,0],[-3.4,0],[0,3.4],[0,-3.4]].some(([dx,dz])=>Math.abs(country.ground(x+dx,z+dz)-y)>2.2))continue;
      if(country.solid.some(([sx,sz,sr])=>Math.hypot(x-sx,z-sz)<sr+(sr>3?ROBOT.arms:ROBOT.girth)+.4)||others.some(([ox,oz,or])=>Math.hypot(x-ox,z-oz)<or+ROBOT.girth+1))continue;
      if(this.alongRail(x,z,y)||this.blocks.hit(x,z,ROBOT.girth+.4,y+2.2,y+18))continue;
      if(high&&ISLES.some(([ix,iz,ir])=>Math.hypot(x-ix,z-iz)<ir+ROBOT.arms+1)||this.walledOff(x,z))continue;
      return [x,z];
    }
    return undefined;
  }
  /** Whether a tower or the raised line stands between here and there. */
  private walledOff(x:number,z:number):boolean {
    const dx=x-this.x,dz=z-this.z,a=dx*dx+dz*dz,{rail}=this.country;
    if(rail&&(Math.hypot(x-rail.x,z-rail.z)>rail.r)!==(Math.hypot(this.x-rail.x,this.z-rail.z)>rail.r)&&rail.runs(Math.atan2(x-rail.x,z-rail.z)))return true;
    if(this.y>SKY.beneath&&ISLES.some(isle=>this.y<isle[4]-1.5&&this.crosses(isle,x,z)))return true;
    return a>1&&this.country.solid.some(([sx,sz,r,high=1e3])=>{
      if(r<=6||this.y>high+1)return false;
      const t=clamp(((sx-this.x)*dx+(sz-this.z)*dz)/a,0,1);
      return t>.02&&Math.hypot(this.x+dx*t-sx,this.z+dz*t-sz)<r+ROBOT.arms-.1;
    });
  }
  /** Whether the way there leads over, or through, this island. */
  private crosses([ix,iz,r]:readonly number[],x:number,z:number):boolean {
    const dx=x-this.x,dz=z-this.z,t=clamp(((ix-this.x)*dx+(iz-this.z)*dz)/(dx*dx+dz*dz||1),0,1);
    return Math.hypot(this.x+dx*t-ix,this.z+dz*t-iz)<r+ROBOT.arms;
  }
  /** Which way and how far out of the raised line, for a robot whose feet are at y; nothing when clear of it. */
  private alongRail(x:number,z:number,y:number):Point|undefined {
    const rail=this.country.rail;
    if(!rail||y>rail.y+2.4||y+TALL<rail.y)return undefined;
    const dx=x-rail.x,dz=z-rail.z,d=Math.hypot(dx,dz)||1,off=d-rail.r,room=ROBOT.girth+1.6;
    if(Math.abs(off)>=room||!rail.runs(Math.atan2(dx,dz)))return undefined;
    const out=(off<0?-room:room)-off;return [dx/d*out,dz/d*out];
  }
  /**
   * The bridges between the islands: thin, so they are felt for all round rather than kept in a list. How high the feet
   * may go beneath one, and which way is out for a robot that has one across its body.
   */
  private bridges(x:number,z:number):{cap:number;out:[number,number]} {
    const found={cap:SKY.top as number,out:[0,0] as [number,number]},{sky}=this.country;
    if(!sky||this.y<RIM-TALL-6||this.y>78)return found;
    for(let i=0;i<13;i++){
      const reach=i<1?0:i<5?2.4:ROBOT.arms,a=i*.7854+(i<5?.39:0),dx=Math.sin(a)*reach,dz=Math.cos(a)*reach,floor=sky.ground(x+dx,z+dz);
      if(floor<0||this.y>floor-1.2)continue;
      if(this.y+TALL<floor-1)found.cap=Math.min(found.cap,floor-2-TALL);
      else{found.out[0]-=dx*(6-reach)*.25;found.out[1]-=dz*(6-reach)*.25;}
    }
    return found;
  }
  /** How high the feet may be here: lower beneath the islands of the Sky City. */
  private ceiling(x:number,z:number):number {
    // Over the Snow Kingdom there is a mountain to fly round, and over.
    let top=x>268&&overSnow(x,z,24)?SNOW_SKY:SKY.top;
    if(this.y<=SKY.beneath+2)for(const [ix,iz,r,low] of ISLES){
      const d=Math.hypot(x-ix,z-iz);
      if(d<r+ROBOT.arms)top=Math.min(top,rock(r,low,d-ROBOT.arms)-TALL-.5);
    }
    return top;
  }
  private soar(dt:number,want:number,size:number,hold:boolean) {
    if(hold)this.spot=undefined;
    const spot=this.spot,[floor]=this.beneath(this.x,this.z);
    let way=want,push=size,fastest=this.running?SKY.fast:SKY.cruise,far=0;
    if(spot){
      const dx=spot[0]-this.x,dz=spot[1]-this.z;far=Math.hypot(dx,dz);
      way=far>1.2?Math.atan2(dx,dz):this.yaw;push=1;fastest=Math.min(SKY.cruise,far*1.1);
    }
    const off=wrap(way-this.yaw),sin=Math.sin(this.yaw),cos=Math.cos(this.yaw);
    if(push>.01)this.yaw=wrap(this.yaw+clamp(off*2.6,-SKY.turn,SKY.turn)*dt);
    // Close over the spot it drifts the last of the way whichever way it faces.
    const near=!!spot&&far<5;
    const top=near?0:fastest*push*Math.max(0,Math.cos(Math.min(Math.abs(off),Math.PI/2)*.94));
    this.speed+=clamp(top-this.speed,-SKY.brake*dt,SKY.gather*dt);
    const fromX=this.x,fromZ=this.z;
    let dx=sin*this.speed*dt,dz=cos*this.speed*dt;
    if(near&&far>.02){const drift=Math.min(far,(.5+far*.9)*dt);dx=dx*.4+(spot![0]-this.x)/far*drift;dz=dz*.4+(spot![1]-this.z)/far*drift;}
    this.glide(dx,dz,dt);
    // Up, down, or holding its height: never into a hillside, nor into the islands overhead.
    let lowest=floor;
    for(const reach of [5,11,18])lowest=Math.max(lowest,this.beneath(this.x+sin*reach*Math.min(1,this.speed/6),this.z+cos*reach*Math.min(1,this.speed/6),SKY.step)[0]);
    // It starts down in time to pass beneath an island.
    let roof=this.bridges(this.x,this.z).cap;
    for(const t of [0,.5,1,1.6,2.3,3])roof=Math.min(roof,this.ceiling(this.x+sin*this.speed*t,this.z+cos*this.speed*t)+9*t);
    let climb=0;
    if(this.starting){climb=SKY.rise*.8;if(this.y>floor+SKY.start)this.starting=false;}
    if(this.hop>0){this.hop-=dt;if(!spot)climb=SKY.rise;}
    if(hold)climb=this.running?SKY.boost:SKY.rise;
    const standing=this.country.ground(this.x,this.z);
    if(spot&&this.over>0){this.over-=dt;climb=SKY.rise;}
    else if(spot&&far<Math.max(1.4,(this.y-standing)*.8)&&(far<1.4||this.y>lowest+1.2)&&(this.y<=SKY.beneath||!ISLES.some(isle=>this.crosses(isle,...spot)))){
      const h=this.y-standing;climb=-clamp(Math.min(h*.85,Math.sqrt(12*Math.max(0,h))),1.1,h>25?15:SKY.sink);
    }
    else if(this.y<lowest+SKY.low&&!this.starting)climb=Math.max(climb,Math.min(13,(lowest+SKY.low-this.y)*2.4));
    // No faster up than it can stop before the top.
    climb=Math.min(climb,this.y>roof?clamp((roof-this.y)*1.6,-13,0):Math.sqrt(2*SKY.quicken*.6*(roof-this.y)));
    this.vy+=clamp(climb-this.vy,-SKY.quicken*(climb<-9?2:1)*dt,SKY.quicken*dt);
    if(!spot&&Math.abs(climb)<.01&&Math.abs(this.vy)<.02)this.vy=0;
    this.y+=this.vy*dt;
    // A bank that came up faster than it could climb carries it.
    const bottom=spot?standing:floor;if(this.y<bottom)this.y+=(bottom-this.y)*(1-Math.exp(-dt*30));
    if(!spot)return;
    // Held up by something on the way: rise over it.
    this.stuck=far>.6&&Math.hypot(this.x-fromX,this.z-fromZ)<.45*dt&&Math.abs(off)<.6?this.stuck+dt:0;
    if(this.stuck>.7){this.stuck=0;this.over=1.7;}
    if(far<1.4&&this.y<=standing+.12){
      this.y=standing;this.vy=0;this.speed=0;this.aloft=false;this.spot=undefined;(this.ride as Robot).landed=true;
    }
  }
  /** Along through the air, pushed clear of towers, houses and the raised line no faster than it could fly. */
  private glide(dx:number,dz:number,dt:number) {
    let x=this.x+dx,z=this.z+dz,ox=0,oz=0,low=true;
    for(const [sx,sz,r,high=1e3] of this.country.solid){
      if(this.y>high+1)continue;
      const near=r+(r>3?ROBOT.arms:ROBOT.girth),ex=x-sx,ez=z-sz,d=Math.hypot(ex,ez);
      if(d<near&&d>.01){ox+=ex/d*(near-d);oz+=ez/d*(near-d);if(high>this.y+SKY.step)low=false;}
    }
    for(const [ix,iz,r,under,top] of ISLES){
      const ex=x-ix,ez=z-iz,d=Math.hypot(ex,ez),near=r+ROBOT.arms;
      if(d>=near||d<.01||this.y>top-1.5||this.y+TALL-2<rock(r,under,d-ROBOT.arms))continue;
      ox+=ex/d*(near-d);oz+=ez/d*(near-d);if(top>this.y+SKY.step)low=false;
    }
    const [bx,bz]=this.bridges(x,z).out;if(bx||bz){ox+=bx;oz+=bz;}
    const sky=this.y>RIM?this.country.sky:undefined;
    if(sky)this.heavens??=new Blocks(sky.boxes.filter(b=>!b.dynamic&&!b.walkable&&Driver.bars(b)));
    for(const out of [this.blocks.hit(x+ox,z+oz,ROBOT.girth,Math.max(this.y+1.2,this.country.ground(x,z)+2.2),this.y+18),sky?this.heavens!.hit(x+ox,z+oz,ROBOT.girth,this.y+1.2,this.y+18):null,this.alongRail(x+ox,z+oz,this.y)])if(out){ox+=out[0];oz+=out[1];}
    const deep=Math.hypot(ox,oz);
    if(deep>0){
      const most=Math.hypot(dx,dz)+9*dt,k=Math.min(1,most/deep);x+=ox*k;z+=oz*k;
      // Head on, it loses its way; along a wall it slides.
      const against=-(ox*Math.sin(this.yaw)+oz*Math.cos(this.yaw))/deep;
      if(against>.3)this.speed*=Math.exp(-dt*(low?2:5)*against);
      // A gate, a roof, the raised line: over it goes. A tower has to be flown round.
      if(low&&against>.3)this.hop=.45;
    }
    if(this.clear(x,z)){this.x=x;this.z=z;}
    else if(this.clear(x,this.z))this.x=x;
    else if(this.clear(this.x,z))this.z=z;
    else this.speed*=.9;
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
    if(this.aloft)return undefined;
    const {ground}=this.country,r=this.robot?[6.2,7.5,9]:[2.1,2.6,3.4];
    for(const reach of r)for(const a of this.robot?[0,.5,-.5,1,-1,1.6,-1.6,2.4,-2.4,Math.PI]:[Math.PI/2,-Math.PI/2,2.2,-2.2,Math.PI,.4,-.4]){
      const x=this.x+Math.sin(this.yaw+a)*reach,z=this.z+Math.cos(this.yaw+a)*reach,y=ground(x,z);
      if(y>=CAR.dry&&Math.abs(y-this.y)<(this.robot?2.5:.9)&&!this.blocks.hit(x,z,.5,y+.3,y+1.5)&&!this.country.solid.some(([sx,sz,sr])=>Math.hypot(x-sx,z-sz)<sr+.6))return [x,z];
    }
    return undefined;
  }
}
