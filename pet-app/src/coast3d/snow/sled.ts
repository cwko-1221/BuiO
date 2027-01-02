import * as T from 'three';
import { FADES } from '../fade';
import { Ride, type RideFrame, type Seat } from '../rides/ride';
import { SEA_VIEW } from '../terrain';
import type { SledBerth, SnowCountry } from './country';
import { MARK } from './weather';

export type SledId='sled-red'|'sled-blue'|'sled-green'|'sled-gold';
const SLEDS:Record<SledId,{zh:string;en:string;paint:number}>={
  'sled-red':{zh:'紅色雪地電單車',en:'Red snowmobile',paint:0xe0352f},'sled-blue':{zh:'藍色雪地電單車',en:'Blue snowmobile',paint:0x2468d8},
  'sled-green':{zh:'綠色雪地電單車',en:'Green snowmobile',paint:0x1fa36b},'sled-gold':{zh:'金色雪地電單車',en:'Golden snowmobile',paint:0xf2a51c},
};
export const SLED_IDS=Object.keys(SLEDS) as SledId[];
const CLEATS=26,HALF=.76,ROUND=.165,LOOP=HALF*4+Math.PI*ROUND*2;

/** An electric snowmobile. It stays where it is left, like every ride the class shares. */
export class Sled extends Ride {
  private readonly tilt=new T.Group();
  /** Every spring and stitch, and the same with a fifteenth of the triangles for further off. */
  private readonly whole=new T.Group();private readonly far=new T.Group();private near=true;
  private readonly turning:T.Object3D[]=[];
  private bars?:T.Object3D;
  private cleats?:T.InstancedMesh;
  private lamp?:T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>;
  private travelled=0;private before?:number;private sideways=0;
  /** Set by its driver: the lean into a turn, and how hard it digs in. */
  lean=0;carve=0;airborne=false;
  private readonly seen=new T.Vector3();
  private readonly pose=new T.Object3D();
  constructor(id:SledId,berth:SledBerth,private readonly country:SnowCountry) {super(id,'sled',{place:null,...berth},{zh:SLEDS[id].zh,en:SLEDS[id].en,icon:'🛷'},2.5);}
  build() {
    const {kit,finishes}=this.country,root=new T.Group(),hue=SLEDS[this.id as SledId].paint,coat=finishes!.tinted(hue,'gloss');
    const of=(kind:string)=>finishes!.kinds.get(kind)??finishes!.kinds.get('')!,whole=this.whole,far=this.far;
    const part=(name:string,paint:boolean,into:T.Object3D=whole)=>{
      const group=new T.Group();group.name=name;
      for(const {geometry,kind,at} of kit.get(name)!){const mesh=new T.Mesh(geometry,paint&&kind==='gloss'?coat:of(kind));mesh.name=name;mesh.castShadow=kind!=='glass'&&!/belt|bars/.test(name);mesh.receiveShadow=true;group.position.set(...at);group.add(mesh);}
      into.add(group);return group;
    };
    part('sled-body',false);part('sled-paint',true);part('sled-belt',false);part('sled-glass',false);
    this.bars=part('sled-bars',true);
    for(const name of ['sled-ski-l','sled-ski-r'])this.turning.push(part(name,true));
    for(const name of ['sled-far-body','sled-far-paint'])part(name,name.endsWith('paint'),far);
    const cleats=this.cleats=new T.InstancedMesh(kit.get('sled-cleat')![0].geometry,of(''),CLEATS);
    for(let i=0;i<CLEATS;i++)cleats.setColorAt(i,new T.Color(1,1,1));
    cleats.name='sled-cleats';cleats.frustumCulled=false;whole.add(cleats);this.roll();
    this.tilt.add(whole,far);far.visible=false;
    // The beam on the snow ahead, by night and at dusk: a soft patch of light, not a lamp (that would rebuild every shader).
    const canvas=document.createElement('canvas');canvas.width=64;canvas.height=128;
    const c=canvas.getContext('2d')!,g=c.createRadialGradient(32,96,4,32,64,62);g.addColorStop(0,'rgba(255,244,206,.95)');g.addColorStop(.4,'rgba(255,236,184,.42)');g.addColorStop(1,'rgba(255,230,170,0)');c.fillStyle=g;c.fillRect(0,0,64,128);
    const lamp=this.lamp=new T.Mesh(new T.PlaneGeometry(4.2,8.5).rotateX(-Math.PI/2),new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,blending:T.AdditiveBlending,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-8,fog:false}));
    lamp.position.set(0,.12,5.6);lamp.name='sled-beam';lamp.renderOrder=2;lamp.visible=false;this.tilt.add(lamp);
    root.name=this.id;root.rotation.order='YXZ';this.tilt.rotation.order='YXZ';root.add(this.tilt);this.object=root;this.sendHome();
    return this;
  }
  private roll() {
    const {pose}=this,m=this.cleats!,flat=HALF*2,turn=Math.PI*ROUND;
    for(let i=0;i<CLEATS;i++){
      const q=((((i/CLEATS)*LOOP-this.travelled)%LOOP)+LOOP)%LOOP;let y:number,z:number,a=0;
      if(q<flat){z=HALF-q;y=0;}
      else if(q<flat+turn){a=(q-flat)/ROUND;z=-HALF-Math.sin(a)*ROUND;y=ROUND-Math.cos(a)*ROUND;}
      else if(q<flat*2+turn){z=-HALF+(q-flat-turn);y=ROUND*2;a=Math.PI;}
      else{a=Math.PI+(q-flat*2-turn)/ROUND;z=HALF-Math.sin(a)*ROUND;y=ROUND-Math.cos(a)*ROUND;}
      pose.position.set(0,y+.004,z-.44);pose.rotation.set(a,0,0);pose.updateMatrix();m.setMatrixAt(i,pose.matrix);
    }
    m.instanceMatrix.needsUpdate=true;
  }
  seat(out:Seat,_height:number) {
    this.object!.updateMatrixWorld(true);
    this.seen.set(0,.845,-.30).applyMatrix4(this.tilt.matrixWorld);
    out.x=this.seen.x;out.y=this.seen.y;out.z=this.seen.z;out.scale=.92;out.label=.9;return out;
  }
  override sendHome(){super.sendHome();this.lean=this.carve=0;this.before=undefined;}
  update({dt,speed,eye}:RideFrame) {
    const o=this.object;if(!o)return;
    const turned=this.before===undefined?0:Math.atan2(Math.sin(this.yaw-this.before),Math.cos(this.yaw-this.before));this.before=this.yaw;
    // A classmate's leans and digs in by how fast it is seen to turn.
    if(typeof this.rider==='number'&&dt>0){this.lean+=(T.MathUtils.clamp(-turned/dt*speed*.018,-.34,.34)-this.lean)*(1-Math.exp(-dt*7));this.carve=Math.abs(turned/dt)*speed/16;}
    else if(this.rider===null){this.lean*=Math.exp(-dt*6);this.carve=0;}
    const ground=this.country.ground,[x,z]=this.at,s=Math.sin(this.yaw),c=Math.cos(this.yaw),ease=1-Math.exp(-dt*(this.airborne?2.5:11));
    const front=ground(x+s*.95,z+c*.95),back=ground(x-s*1.05,z-c*1.05),right=ground(x+c*.5,z-s*.5),left=ground(x-c*.5,z+s*.5);
    const pitch=this.airborne?-.06:T.MathUtils.clamp(-Math.atan2(front-back,2),-.75,.75),roll=T.MathUtils.clamp(Math.atan2(right-left,1),-.5,.5);
    o.rotation.y=this.yaw;
    const reach=(this.country.lean?13:30)*(this.near?1.15:1),near=this.rider==='me'||o.position.distanceTo(eye)<reach;
    if(near!==this.near){this.near=near;FADES.set(this.whole,near,0);FADES.set(this.far,!near,1);}
    this.tilt.rotation.x+=(pitch-this.tilt.rotation.x)*ease;this.tilt.rotation.z+=(roll+this.lean-this.tilt.rotation.z)*ease;
    const steer=T.MathUtils.clamp(dt>0?turned/dt*1.4/Math.max(1.5,speed*.35):0,-.5,.5);this.sideways+=(steer-this.sideways)*(1-Math.exp(-dt*10));
    for(const ski of this.turning)ski.rotation.y=this.sideways;if(this.bars)this.bars.rotation.y=this.sideways*1.1;
    if(speed>.05&&o.position.distanceTo(eye)<46){this.travelled=(this.travelled+speed*dt)%LOOP;this.roll();}
    const lit=this.riding?Math.max(SEA_VIEW.dark.value,SEA_VIEW.dusk.value*.35):0;this.lamp!.visible=lit>.03&&!this.airborne;this.lamp!.material.opacity=lit*.85;
    if(this.riding&&speed>.4&&!this.airborne&&this.country.snowy(x,z)){
      this.country.trails?.press(this.id,MARK.sled,x-s*.6,z-c*.6);
      if(speed>3.5&&Math.random()<dt*(14+this.carve*60))this.country.spray?.throw(x-s*1.3,o.position.y+.05,z-c*1.3,-s*speed*.16,1.1+speed*.10,-c*speed*.16,.16+.012*speed,this.carve>.35?3:1);
    }
  }
  override blocks() {
    if(this.riding)return [];
    const [x,z]=this.at;return [{x,z,w:1.2,d:2.7,h:1.1,round:false}];
  }
  release(){
    if(!this.object)return;
    this.object.removeFromParent();this.cleats?.dispose();
    if(this.lamp){this.lamp.geometry.dispose();this.lamp.material.map?.dispose();this.lamp.material.dispose();}
  }
}
export const isSled=(ride:Ride|undefined):ride is Sled=>ride?.kind==='sled';
