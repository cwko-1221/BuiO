import * as T from 'three';
import type { Point } from './island';

const radians=Math.PI/180;
const wrap=(angle:number)=>Math.atan2(Math.sin(angle),Math.cos(angle));
export const CAMERA = {
  pitch:13*radians, travelPitch:19*radians, verticalFov:40, lowAngleFov:48, distance:8.8, compactDistance:9.3,
  upPitch:-42*radians, minPitch:3*radians, maxPitch:75*radians,
  followSeconds:.17, heightSeconds:.21, orbitSeconds:.055,
  turnDelay:.52, maxYawSpeed:44*radians, yawDeadZone:6*radians, manualPause:3,
} as const;
const damp=(dt:number,seconds:number)=>1-Math.exp(-dt/seconds);

export class FollowCamera {
  readonly camera=new T.PerspectiveCamera(CAMERA.verticalFov,1,.12,620);
  private angle=0;
  private requestedAngle=0;
  private elevation:number=CAMERA.pitch;
  private requestedElevation:number=CAMERA.pitch;
  private restPitch:number=CAMERA.pitch;
  /** How far down to look by default. A view the player has chosen is left alone. */
  settle(pitch?:number){
    const next=pitch??CAMERA.pitch;
    if(Math.abs(this.requestedElevation-this.restPitch)<.02)this.requestedElevation=next;
    this.restPitch=next;
  }
  /** Further back for something larger than a pet, such as the balloon. */
  reach=1;
  private reached=1;
  // Preserve hand-framed views and quest close-ups. Pull up gradually as the
  // player leaves the arrival steps, with the same pose on the return walk.
  frameTown(x:number,z:number,entry:Point) {
    const t=T.MathUtils.smoothstep(Math.hypot(x-entry[0],z-entry[1]),3,14);
    this.settle(T.MathUtils.lerp(CAMERA.pitch,CAMERA.travelPitch,t));
  }
  private travel=0;
  private lastHeading?:number;
  private autoPause=0;
  private dragging=false;
  private distance:number=CAMERA.distance;
  private readonly focus=new T.Vector3();
  private readonly look=new T.Vector3();
  private readonly boom=new T.Vector3();
  private readonly intended=new T.Vector3();
  private readonly probeFrom=new T.Vector3();
  private readonly probeTo=new T.Vector3();
  private initialized=false;

  get yaw(){return wrap(this.angle);}
  get pitch(){return this.elevation;}
  private pauseAuto(){this.autoPause=CAMERA.manualPause;this.travel=0;this.lastHeading=undefined;}
  rotate(yaw:number,pitch=0){
    this.requestedAngle+=yaw;
    this.requestedElevation=T.MathUtils.clamp(this.requestedElevation+pitch,CAMERA.upPitch,CAMERA.maxPitch);
    this.pauseAuto();
  }
  /** Swing gently round to look at something from where the pet stands; with nothing, back to the usual height. */
  face(way?:Point,pitch?:number,reach=1,aim?:{x:number;y:number;z:number},share=0){
    this.slow=1.6;this.closer=reach;this.aim=aim&&share?{...aim,share}:undefined;this.requestedElevation=pitch??this.restPitch;this.pauseAuto();
    if(way)this.requestedAngle=this.angle+wrap(Math.atan2(-way[0],-way[1])-this.angle);
  }
  /** Something to put in the middle of the picture rather than the pet, and by how much. */
  private aim?:{x:number;y:number;z:number;share:number};private drawn=0;private readonly last=new T.Vector3();
  private slow=0;private closer=1;
  /** Looking up at something in the sky, rather than at the pet. */
  get showing(){return this.closer>1.12||this.requestedElevation<-.1;}
  beginManual(){this.slow=0;this.aim=undefined;this.dragging=true;this.pauseAuto();}
  endManual(){this.dragging=false;this.pauseAuto();}
  reset(){this.requestedAngle=this.angle-wrap(this.angle);this.requestedElevation=this.restPitch;this.pauseAuto();}
  /** The same view from the matching spot in another layer. */
  shift(x:number,y:number,z:number){this.focus.x+=x;this.focus.y+=y;this.focus.z+=z;}
  resize(aspect:number) {this.camera.aspect=aspect;this.camera.updateProjectionMatrix();}

  turn(dt:number,direction:Point,followRoute:boolean,reduced:boolean) {
    if(!this.dragging)this.autoPause=Math.max(0,this.autoPause-dt);
    this.slow=Math.max(0,this.slow-dt);
    const response=reduced?1:damp(dt,this.slow?.38:CAMERA.orbitSeconds);
    const elevationError=this.requestedElevation-this.elevation;
    this.elevation=Math.abs(elevationError)>.0005?this.elevation+elevationError*response:this.requestedElevation;
    const pending=this.requestedAngle-this.angle;
    if(Math.abs(pending)>.0005){
      this.angle+=pending*response;
      return;
    }
    this.angle=this.requestedAngle;
    if(!followRoute||(!direction[0]&&!direction[1])||this.autoPause||this.dragging||reduced){
      this.travel=0;this.lastHeading=undefined;return;
    }
    const behind=Math.atan2(-direction[0],-direction[1]);
    if(this.lastHeading===undefined||Math.abs(wrap(this.lastHeading-behind))>.40){
      this.lastHeading=behind;this.travel=0;
    }
    this.travel+=dt;
    if(this.travel<=CAMERA.turnDelay)return;
    const delta=wrap(behind-this.angle),remaining=Math.max(0,Math.abs(delta)-CAMERA.yawDeadZone);
    this.angle+=Math.sign(delta)*Math.min(remaining,dt*CAMERA.maxYawSpeed,remaining*damp(dt,.30));
    this.requestedAngle=this.angle;
  }

  /** Behind a car or a robot: swing round after it as it turns, unless the player has just looked elsewhere. */
  chase(dt:number,heading:number,seconds:number) {
    if(this.autoPause||this.dragging)return;
    const delta=wrap(heading+Math.PI-this.angle);
    this.angle+=delta*damp(dt,seconds);this.requestedAngle=this.angle;
  }
  // The pitch is ignored for locomotion; these axes are the rendered camera's
  // right and forward on the ground plane, including during an orbit.
  groundDirection([x,z]:Point):Point {
    const sin=Math.sin(this.angle),cos=Math.cos(this.angle);
    return [x*cos+z*sin,z*cos-x*sin];
  }

  follow(dt:number,position:{x:number;y:number;z:number},
    clear:(subject:T.Vector3,eye:T.Vector3)=>number, reduced:boolean,_moon?:T.Box3) {
    this.drawn+=((this.aim?.share??0)-this.drawn)*(reduced?1:damp(dt,.45));if(this.aim)this.last.set(this.aim.x,this.aim.y,this.aim.z);
    const k=this.drawn>.002?this.drawn:0,x=position.x+(this.last.x-position.x)*k,y=position.y+(this.last.y-position.y)*k,z=position.z+(this.last.z-position.z)*k;
    const immediate=reduced||!this.initialized;
    const horizontal=immediate?1:damp(dt,CAMERA.followSeconds);
    this.focus.x+=(x-this.focus.x)*horizontal;
    // Track climbs faster than drops so walking up stairs/hills never leaves focus buried inside steps.
    const yRate=y>this.focus.y?CAMERA.heightSeconds*.55:CAMERA.heightSeconds;
    this.focus.y+=(y-this.focus.y)*(immediate?1:damp(dt,yRate));
    if(!immediate&&this.focus.y<y-.16)this.focus.y=y-.16;
    this.focus.z+=(z-this.focus.z)*horizontal;
    const sin=Math.sin(this.angle),cos=Math.cos(this.angle),low=Math.max(CAMERA.minPitch,this.elevation),flat=Math.cos(low);
    this.reached+=(this.reach*this.closer-this.reached)*(immediate?1:damp(dt,.5));
    this.look.copy(this.focus).add(this.intended.set(-sin*.32,.43,-cos*.32));
    this.boom.set(sin*flat,Math.sin(low),cos*flat);
    const desired=(this.camera.aspect<1?CAMERA.compactDistance:CAMERA.distance)*this.reached;
    // Cast the collision probe from the pet's real elevated centre (never from the forward-shifted/lagging look
    // point, which dips into rising stairs and uphill slopes and caused sudden forward camera flashes).
    this.probeFrom.set(x,Math.max(y,this.focus.y)+.82,z);
    this.probeTo.copy(this.probeFrom).addScaledVector(this.boom,desired);
    const available=desired*clear(this.probeFrom,this.probeTo);
    const pullRate=available<this.distance?.095:.24;
    this.distance=immediate?available:this.distance+(available-this.distance)*damp(dt,pullRate);
    this.camera.position.copy(this.look).addScaledVector(this.boom,this.distance);
    // Gentle eye-height lift when compressed close against a real wall/cliff so camera never buries in pet fur.
    const compression=1-T.MathUtils.clamp((this.distance-2.45)/3.1,0,1);
    if(compression>0)this.camera.position.y+=.55*compression;
    // Uniform 360-degree low-angle horizon view everywhere on the island (no fountain-only restriction).
    const lowAngle=1-T.MathUtils.smoothstep(this.elevation,CAMERA.minPitch,26*radians);
    const fov=T.MathUtils.lerp(CAMERA.verticalFov,CAMERA.lowAngleFov,lowAngle);
    this.look.y+=1.55*lowAngle-.06*Math.sin(Math.PI*lowAngle);
    // The camera stays above the ground; below the horizon's line it only tilts up, towards the sky.
    if(this.elevation<low)this.look.y+=this.distance*Math.tan(low-this.elevation);
    if(Math.abs(this.camera.fov-fov)>.01){this.camera.fov=fov;this.camera.updateProjectionMatrix();}
    this.camera.lookAt(this.look);this.camera.updateMatrixWorld();this.initialized=true;
  }
}
