import type { createMovement } from '../movement';
import type { Point } from '../island';
import { CHAIR_SPEED, type SnowCountry } from './country';

type Walk=ReturnType<typeof createMovement>;
/** The snow as whoever slides over it needs to know it. */
export type SnowWorld={
  ground(x:number,z:number):number;
  slope(x:number,z:number):Point;
  /** How far a disc reaches into the nearest house, tree or snowman, and which way is out. */
  hit(x:number,z:number,r:number,low:number,high:number):Point|null;
};
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a)),clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));

/** What carries the pet instead of its own legs: it answers the same questions as a pet's movement (movement.ts). */
abstract class Carrier {
  protected x:number;protected y:number;protected z:number;
  yaw:number;
  protected running=false;
  constructor(protected readonly walk:Walk,start:{x:number;y:number;z:number;yaw:number}) {this.x=start.x;this.y=start.y;this.z=start.z;this.yaw=start.yaw;}
  position(){return {x:this.x,y:this.y,z:this.z};}
  sample(){return this.position();}
  visibility:Walk['visibility']=(subject,eye)=>Math.max(.3,this.walk.visibility(subject,eye));
  moveDynamic:Walk['moveDynamic']=(...args)=>this.walk.moveDynamic(...args);
  abstract step(dt:number,direction:Point,options?:{run?:boolean;flyHold?:boolean}):number;
  abstract motion():ReturnType<Walk['motion']>;
  abstract support(p:unknown):{y:number;normal:{x:number;y:number;z:number}};
  abstract groundUnder(p:{x:number;y:number;z:number}):number;
}

type Style={
  /** Metres a second it reaches on the flat by its own push, and with Run held; how hard it pushes and brakes. */
  top:number;fast:number;push:number;brake:number;
  /** Share of the hill's pull it feels, what the snow and the air take from it, and with Run held (a tuck). */
  pull:number;rub:number;drag:number;tuck:number;
  /** How fast it turns standing and at speed, and how quickly a sideways slide is caught. */
  turn:number;turnFast:number;grip:number;
  half:number;long:number;back:number;
};
export const SKIS:Style={top:3.6,fast:4.4,push:6,brake:9,pull:.86,rub:.30,drag:.0125,tuck:.0086,turn:2.7,turnFast:1.25,grip:5.2,half:.42,long:0,back:0};
export const SLED:Style={top:11.5,fast:17,push:9,brake:15,pull:.45,rub:.9,drag:.004,tuck:.004,turn:2.1,turnFast:1.15,grip:4.2,half:.62,long:.95,back:3.2};
const FALL=12.5;
const RACE_TOP=13.5;

/** Skis or a snowmobile: the hill pulls, the snow holds sideways, and a lip in the ground throws it into the air. */
export class Glider extends Carrier {
  private vx=0;private vz=0;private vy=0;
  airborne=false;
  /** How far it leans into its turn, how hard it carves, and whether it goes backwards. */
  lean=0;carve=0;backwards=false;
  /** Set for one frame by whoever wants to show or sound it: how hard it came down, or ran into something. */
  landed=0;bumped=0;
  private quiet=0;
  private slopeNow:Point=[0,0];
  readonly aloft=false;readonly landing=false;
  /** Held still in a starting seat; racing, when it is let go faster; and seconds left of the push a clean pass gives. */
  held=false;racing=false;boost=0;
  /** In a race: where the edge of the run is, which holds it in like a bank of snow. `side` is metres beyond that edge. */
  bank?:(x:number,z:number)=>{side:number;yaw:number}|undefined;
  private edge?:{side:number;yaw:number};
  /** Seconds it slows down by itself, home at last. */
  calm=0;
  /** Seconds it still rolls forward by itself, out of its bay. */
  leaving=0;
  constructor(walk:Walk,start:{x:number;y:number;z:number;yaw:number;speed?:number},private readonly world:SnowWorld,private readonly style:Style,private readonly limit:(x:number,z:number)=>boolean) {
    super(walk,start);this.vx=Math.sin(start.yaw)*(start.speed??0);this.vz=Math.cos(start.yaw)*(start.speed??0);
  }
  get speed(){return Math.hypot(this.vx,this.vz);}
  motion(){return {speed:this.speed,heading:this.yaw,running:this.running,grounded:!this.airborne,verticalSpeed:this.vy,flying:false,flapping:false,floating:false,balloon:false};}
  support(_p?:unknown){const [gx,gz]=this.slopeNow,l=Math.hypot(gx,1,gz);return {y:this.y,normal:{x:-gx/l,y:1/l,z:-gz/l}};}
  groundUnder(p:{x:number;z:number}){return this.world.ground(p.x,p.z);}
  /** Stood somewhere by something other than its own driving. */
  stand(x:number,y:number,z:number,yaw:number){this.x=x;this.y=y;this.z=z;this.yaw=wrap(yaw);this.vx=this.vz=this.vy=0;this.airborne=false;}
  launch(){if(this.airborne||this.held)return;this.airborne=true;this.vy=Math.max(0,this.vy)+4.6;}
  land(){return true;}
  step(dt:number,direction:Point,options?:{run?:boolean}) {
    if(this.leaving>0&&!this.held){this.leaving-=dt;direction=[Math.sin(this.yaw)*.8,Math.cos(this.yaw)*.8];options={};}
    if(this.calm>0){this.calm-=dt;direction=[0,0];const slower=Math.exp(-dt*1.5);this.vx*=slower;this.vz*=slower;}
    this.edge=this.racing?this.bank?.(this.x,this.z):undefined;
    const size=Math.min(1,Math.hypot(...direction)),want=size>.01?Math.atan2(direction[0],direction[1]):this.yaw,fromX=this.x,fromZ=this.z;
    this.running=!!options?.run;let left=Math.min(dt,.1);
    if(this.held){this.vx=this.vz=this.vy=0;this.airborne=false;this.lean*=Math.exp(-dt*7);this.carve=0;left=0;}
    this.boost=Math.max(0,this.boost-dt);
    while(left>1e-5){const part=Math.min(left,1/90);left-=part;this.slide(part,want,size);}
    this.walk.place(this.x,Math.max(this.y,-.2),this.z,{});
    return Math.hypot(this.x-fromX,this.z-fromZ);
  }
  private slide(dt:number,want:number,size:number) {
    const {style:s,world}=this,sled=s.back>0;
    const sin=Math.sin(this.yaw),cos=Math.cos(this.yaw);
    let along=this.vx*sin+this.vz*cos,aside=this.vx*cos-this.vz*sin;
    const slope=this.slopeNow=world.slope(this.x,this.z),off=wrap(want-this.yaw),pace=Math.abs(along);
    // Pulled right back: brake, and a snowmobile then backs up.
    const against=size>.01&&Math.abs(off)>2.2;
    let turning=0;
    if(!this.airborne){
      const grade=slope[0]*sin+slope[1]*cos,hill=-9.8*grade/(1+grade*grade)*s.pull;
      let push=0;
      const top=(this.running?s.fast:s.top)+(this.boost>0?2.5:0);
      if(against)push=along>.3?-s.brake:sled?-Math.max(0,s.back+along)*4:0;
      else if(size>.01)push=along<top*size?s.push*(this.boost>0?1.9:1)*Math.min(1,(top*size-along)/1.5):sled?-Math.min(s.brake*.4,(along-top)*.8):0;
      else if(sled)push=-Math.sign(along)*Math.min(pace/dt,5.5);
      // However steep the hill, a race stays at a pace one can steer at.
      if(this.racing&&along>RACE_TOP+(this.boost>0?2.5:0))push-=(along-RACE_TOP)*2.4;
      // Standing still on a hill a snowmobile holds itself; skis let go only where it is steep enough.
      const rub=Math.min(pace/dt,s.rub+(this.running&&!sled?s.tuck:s.drag)*along*along);
      const still=pace<.25&&size<.01&&(sled||Math.abs(hill)<.75);
      along=still?0:along+(hill*(sled&&pace<.6&&size<.01?0:1)+push-Math.sign(along)*rub)*dt;
      if(against&&!sled&&along<0)along=0;
      const k=clamp(pace/15,0,1),most=(s.turn+(s.turnFast-s.turn)*k)*(this.racing?1.75:1)*(sled?Math.min(1,.12+pace/3.2):1);
      if(size>.01&&!against)turning=clamp(off*3.2,-most,most)*size;
      else if(against&&sled&&along<-.2)turning=-clamp(wrap(want+Math.PI-this.yaw)*2,-1,1)*-1;
      else if(!sled&&pace>1.2&&size<.01){
        // Left alone, skis find the way down.
        const steep=Math.hypot(...slope);if(steep>.08)turning=clamp(wrap(Math.atan2(-slope[0],-slope[1])-this.yaw)*.9,-.5,.5)*Math.min(1,steep*3);
      }
      aside*=Math.exp(-dt*s.grip*(this.racing?1.9:1));
    } else if(size>.01&&!against)turning=clamp(off*2,-1,1)*size;
    this.yaw=wrap(this.yaw+turning*dt);
    this.carve=this.airborne?0:Math.abs(turning)*pace/16+Math.abs(aside)*.14+(against&&pace>1?.5:0);
    this.lean+=(clamp(-turning*pace*(sled?.018:.026),-.36,.36)-this.lean)*(1-Math.exp(-dt*7));
    this.backwards=along<-.15;
    this.vx=sin*along+cos*aside;this.vz=cos*along-sin*aside;
    const edge=this.edge;
    if(edge?.side){
      // Against the bank: the way outwards is lost, and it turns one along the run again.
      const out=Math.sign(edge.side),ox=Math.cos(edge.yaw)*out,oz=-Math.sin(edge.yaw)*out,deep=Math.min(1.6,Math.abs(edge.side)),away=this.vx*ox+this.vz*oz,back=Math.max(0,away)*(1-Math.exp(-dt*16))+deep*13*dt;
      this.vx-=ox*back;this.vz-=oz*back;this.yaw=wrap(this.yaw+wrap(edge.yaw-this.yaw)*(1-Math.exp(-dt*3.2*Math.min(1,deep*1.6))));
    }
    let x=this.x+this.vx*dt,z=this.z+this.vz*dt;
    // Round what stands there: the part of the way that leads into it is lost.
    for(const reach of s.long?[s.long,-s.long*.8]:[0]){
      const out=world.hit(x+sin*reach,z+cos*reach,s.half,this.y+.25,this.y+1.4);if(!out)continue;
      x+=out[0];z+=out[1];
      const d=Math.hypot(...out)||1,into=(this.vx*out[0]+this.vz*out[1])/d;
      if(into<0){this.vx-=out[0]/d*into*1.15;this.vz-=out[1]/d*into*1.15;if(into<-2.5)this.bumped=Math.max(this.bumped,-into);}
    }
    const here=world.ground(this.x,this.z),there=world.ground(x,z),way=Math.hypot(x-this.x,z-this.z);
    // Neither into the sea, nor off the isle, nor up a wall.
    if(!this.limit(x,z)||there<.3||there-Math.max(here,this.y)>Math.max(.05,way*1.05)){
      const [gx,gz]=slope,g=Math.hypot(gx,gz);
      if(this.limit(x,z)&&there>=.3&&g>.4){const up=(this.vx*gx+this.vz*gz)/g;if(up>0){this.vx-=gx/g*up;this.vz-=gz/g*up;}}else this.vx=this.vz=0;
      x=this.x;z=this.z;
    }
    this.x=x;this.z=z;
    const floor=world.ground(x,z),rise=this.vx*slope[0]+this.vz*slope[1];
    if(this.airborne){
      this.vy-=FALL*dt;this.y+=this.vy*dt;
      if(this.y<=floor){this.airborne=false;this.landed=Math.max(0,rise-this.vy);this.y=floor;this.vy=rise;this.quiet=.12;}
    } else {
      this.quiet=Math.max(0,this.quiet-dt);
      const thrown=this.y+this.vy*dt-FALL*dt*dt/2;
      if(floor<thrown-.02&&this.vy>floor-this.y&&this.speed>6&&!this.quiet){this.airborne=true;this.y=thrown;this.vy-=FALL*dt;}
      else{this.y+=(floor-this.y)*(1-Math.exp(-dt*(floor>this.y?60:34)));this.vy+=(rise-this.vy)*(1-Math.exp(-dt*22));}
    }
  }
  /** Somewhere beside it to put one's paws down. */
  stepOff():Point|undefined {
    if(this.airborne)return undefined;
    for(const reach of [1.35,1.8,2.4])for(const a of [Math.PI/2,-Math.PI/2,2.2,-2.2,Math.PI,.5,-.5]){
      const x=this.x+Math.sin(this.yaw+a)*reach,z=this.z+Math.cos(this.yaw+a)*reach,y=this.world.ground(x,z);
      if(y>=.3&&Math.abs(y-this.y)<1.1&&!this.world.hit(x,z,.42,y+.3,y+1.3))return [x,z];
    }
    return undefined;
  }
}

/** From the cable down to the seat's cushion (rides.py). */
const SEAT_DROP=3.18;
/** A seat on the lift: the cable does the work. Waits at the foot for the next chair and says when it is at the top. */
export class LiftSeat extends Carrier {
  done=false;
  riding=false;
  private readonly chair:number;
  private readonly from:number;
  private readonly at={x:0,y:0,z:0,yaw:0,up:true,s:0,swing:0};
  private aboard=0;
  private readonly foot:{x:number;y:number;z:number};
  /** Large pets sit a little smaller. */
  readonly scale:number;
  /** How far before the middle of the seat the pet sits, so that its back clears the backrest (rides.py: 0.72 m behind). */
  private readonly forward:number;
  constructor(walk:Walk,private readonly country:SnowCountry,foot:{x:number;y:number;z:number;yaw:number},back:number) {
    super(walk,foot);this.foot={...foot};
    const room=back>.75?.17:.10;this.scale=back>.75?Math.max(.6,Math.min(.8,1.05/back)):1;this.forward=Math.max(-.30,back*this.scale+room-.72);
    // The chair that will be the next to come round the lower wheel.
    const travel=country.chairTravel(),whole=country.lift.long*2,gap=whole/Math.max(1,country.chairCount);
    this.chair=Math.ceil((whole-((travel%whole)+whole)%whole)/gap-1)%Math.max(1,country.chairCount);
    this.from=travel+this.chair*gap;
  }
  private get along(){const {country}=this,whole=country.lift.long*2,gap=whole/Math.max(1,country.chairCount);return country.chairTravel()+this.chair*gap-Math.ceil(this.from/whole)*whole;}
  /** Seconds until the chair comes. */
  get wait(){return Math.max(0,-(this.along-2.2)/CHAIR_SPEED);}
  step(_dt?:number,_direction?:Point,_options?:object) {
    const s=this.along,{long}=this.country.lift;
    if(s<2.2)return 0;
    this.riding=true;
    if(s>=long-2.6){this.done=true;return 0;}
    const at=this.country.chairAt(s,this.at),x=this.x,z=this.z,drop=SEAT_DROP,sin=Math.sin(at.swing),cos=Math.cos(at.swing);
    // The seat hangs, and swings, from the cable: the pet goes with it. A short hop up onto it first.
    const along=-drop*sin+this.forward*cos,down=-drop*cos-this.forward*sin,sx=at.x+Math.sin(at.yaw)*along,sz=at.z+Math.cos(at.yaw)*along,sy=at.y+down;
    this.aboard=Math.min(1,this.aboard+(_dt??.016)/.55);const e=this.aboard*this.aboard*(3-2*this.aboard),f=this.foot;
    this.x=f.x+(sx-f.x)*e;this.z=f.z+(sz-f.z)*e;this.y=f.y+(sy-f.y)*e+Math.sin(Math.PI*e)*.45;this.yaw=at.yaw;
    this.walk.place(this.x,this.y,this.z,{});
    return Math.hypot(this.x-x,this.z-z);
  }
  motion(){return {speed:this.riding?CHAIR_SPEED:0,heading:this.yaw,running:false,grounded:true,verticalSpeed:0,flying:false,flapping:false,floating:false,balloon:false};}
  support(){return {y:this.y,normal:{x:0,y:1,z:0}};}
  groundUnder(p:{x:number;z:number}){return this.country.ground(p.x,p.z);}
}
