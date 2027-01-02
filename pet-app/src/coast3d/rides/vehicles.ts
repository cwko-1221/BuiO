import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { contactShadow, disposeGroup } from '../../coast/scenery';
import type { ModelFetch } from '../model-fetch';
import { SEA_VIEW } from '../terrain';
import { Exhaust, Jets, type FlameColours } from './thrusters';
import { Ride, type Home, type RideFrame, type RideId, type Seat } from './ride';

const models=import.meta.glob<string>('./models/*.glb',{eager:true,query:'?url',import:'default'});
const pictures=import.meta.glob<string>('./models/*.webp',{eager:true,query:'?url',import:'default'});
/** `spare`: a device with the least memory (memory.ts) does without the pictures of relief and sheen. */
export type Look={compact:boolean;spare?:boolean;mirror?:T.Texture};

async function skin(name:string,{compact,spare,mirror}:Look) {
  const loader=new T.TextureLoader(), small=compact?'-small':'';
  const one=async(kind:string)=>{
    const map=await loader.loadAsync(pictures['./models/'+name+'-'+kind+(kind==='glow'?'':small)+'.webp']);
    map.flipY=false;map.anisotropy=compact?2:8;if(kind==='color'||kind==='glow')map.colorSpace=T.SRGBColorSpace;
    return map;
  };
  const [map,normalMap,orm,emissiveMap]=await Promise.all([one('color'),spare?null:one('normal'),spare?null:one('orm'),one('glow')]);
  const car=name.startsWith('car');
  map.userData.keepSize=!car&&!spare;
  const material=new T.MeshStandardMaterial({map,normalMap,roughnessMap:orm,metalnessMap:orm,emissiveMap,emissive:0xffffff,emissiveIntensity:.2,roughness:spare?.5:car?.82:1,metalness:spare?.2:car?.75:.5,envMap:mirror??null,envMapIntensity:car?.95:.85});
  // Painted for a brighter studio than this town's sun: lifted, so that their plates can be told apart in the shade.
  if(!car)material.color.setScalar(name==='mech-red'?1.75:1.25);
  // A weak device has no film pass to lift the shade and soften the glare: there dark metal turns black with white
  // rims. Its robots are painted plates instead, hardly mirroring, in the colours a computer ends up with.
  if(!car&&compact){
    material.metalnessMap=null;material.metalness=.12;material.envMapIntensity=.25;material.roughness=spare?.85:1.1;
    material.color.setRGB(...(name==='mech-red'?[4.3,3.75,3.35]:[4.2,3.7,2.6]) as [number,number,number]);
  }
  material.name='ride-'+name;
  return {material,release(){for(const t of [map,normalMap,orm,emissiveMap])t?.dispose();material.dispose();}};
}
type Skin=Awaited<ReturnType<typeof skin>>;

/** Three degrees of detail, changed by how far off it is, with room either side so that it never flickers between two. */
class Levels {
  private now=-1;
  constructor(private readonly sets:T.Object3D[][],private readonly far:readonly [number,number]) {}
  show(distance:number,weak:boolean) {
    const ends=this.far.map((d,i)=>(weak&&i===0?0:d)*(this.now<=i?1.12:1));
    const next=distance<ends[0]?0:distance<ends[1]?1:2;
    if(next===this.now)return;
    this.now=next;this.sets.forEach((set,i)=>{for(const o of set)o.visible=i===next;});
  }
}

/** The grey pool of shade under something too quick for the sun's own shadow map. */
function shade(w:number,d:number) {
  const mesh=contactShadow();mesh.scale.set(w/5.4,1,d/4.8);mesh.renderOrder=1;mesh.name='ride-shade';
  return mesh;
}

/** A nozzle: the bone that carries it, where its mouth is as the robot stands (metres), which way it blows, its width and the length of its flame. */
type Nozzle={bone:string;at:readonly [number,number,number];way:readonly [number,number,number];wide:number;long:number;share:number;bell?:boolean};
type RobotLook={model:string;height:number;zh:string;en:string;hue:number;flames:FlameColours;nozzles:readonly Nozzle[]};
const ROBOTS={
  'robot-red':{model:'mech-red',height:21,zh:'烈焰機械人',en:'Blaze robot',hue:0xff5a3c,
    flames:{core:'#fff6d8',hot:'#ffc04a',warm:'#ff6a14',end:'#d81e06'},nozzles:[
      {bone:'footL',at:[4.7,.35,.9],way:[0,-1,-.04],wide:1.35,long:9,share:1},{bone:'footR',at:[-4.6,.35,.9],way:[0,-1,-.04],wide:1.35,long:9,share:1},
      {bone:'chest',at:[2.15,13.1,-4.9],way:[.10,-.86,-.5],wide:1.0,long:8.5,share:1,bell:true},{bone:'chest',at:[-2.15,13.1,-4.9],way:[-.10,-.86,-.5],wide:1.0,long:8.5,share:1,bell:true}]},
  'robot-blue':{model:'mech-blue',height:21,zh:'蒼藍機械人',en:'Azure robot',hue:0x5ce0ff,
    flames:{core:'#f4fdff',hot:'#7fe6ff',warm:'#2f8dff',end:'#ff7a2a'},nozzles:[
      {bone:'footL',at:[4.95,.4,-3.6],way:[0,-1,-.05],wide:1.15,long:8.5,share:1},{bone:'footR',at:[-4.2,.4,.2],way:[0,-1,-.05],wide:1.15,long:8.5,share:1},
      {bone:'chest',at:[3.75,14.75,-6.2],way:[.05,-.42,-1],wide:.95,long:9,share:1},{bone:'chest',at:[-2.35,14.35,-6.1],way:[-.05,-.42,-1],wide:.95,long:9,share:1}]},
} as const satisfies Record<string,RobotLook>;
export type RobotId=keyof typeof ROBOTS;
/** How the limbs hang in the air: turned about the robot's own sideways (x) and forward (z) axes; `dash` is added as it speeds along. */
const AIRBORNE:readonly {bone:string;x:number;z?:number;dash?:number}[]=[
  {bone:'chest',x:.04,dash:-.06},{bone:'head',x:.10,dash:-.34},
  {bone:'thighL',x:-.30,z:.07,dash:.34},{bone:'shinL',x:.50,dash:-.12},{bone:'footL',x:.26,dash:.16},
  {bone:'thighR',x:.10,z:-.07,dash:.16},{bone:'shinR',x:.34,dash:-.06},{bone:'footR',x:.22,dash:.18},
  {bone:'armL',x:.06,z:.26,dash:.42},{bone:'forearmL',x:-.16,dash:.20},{bone:'armR',x:.06,z:-.26,dash:.30},{bone:'forearmR',x:-.16,dash:.16},
];
/** The share of its height at which it leans. */
const MIDDLE=.52;
const DUST=new T.Color('#cfc6b4'), SPRAY=new T.Color('#eefaff'), SMOKE=new T.Color('#b9bcc4');

/** Twenty times as tall as a pet. The pet stands in a glass cockpit on its shoulders, and it flies on four jets. */
export class Robot extends Ride {
  /** Off the ground: said by whoever steers it (driver.ts), or by the server for a classmate's. */
  aloft=false;
  /** Metres between its feet and whatever lies beneath, and whether that is water. */
  drop=0;
  wet=false;
  /** Set for an instant by a landing, for the dust it throws up. */
  landed=false;
  private readonly hull=new T.Group();
  /** `rest`: how the clips alone would hold the limb. They write a bone only when its own value changes, so it is put back before they run. */
  private readonly limbs:{bone:T.Object3D;x:number;z:number;dash:number;rest:T.Quaternion}[]=[];
  private readonly nozzles:T.Object3D[]=[];
  private jets?:Jets;
  private exhaust?:Exhaust;
  private fly=0;
  private thrust=0;
  /** How loud its jets are. */
  get roar(){return this.thrust;}
  private dash=0;
  private bank=0;
  private surge=0;
  private before?:{y:number;yaw:number;speed:number};
  private spill=0;
  private lit=false;
  private hot=new T.Color();
  private readonly turnA=new T.Quaternion();private readonly turnB=new T.Quaternion();private readonly turnC=new T.Quaternion();private readonly eulers=new T.Euler();private readonly mouth=new T.Vector3();private readonly blow=new T.Vector3();
  readonly height:number;
  private mixer?:T.AnimationMixer;
  private idle?:T.AnimationAction;
  private walk?:T.AnimationAction;
  private gait=0;
  private power=0;
  private stride=.27;
  private levels?:Levels;
  private skin?:Skin;
  private shadow?:T.Mesh;
  private readonly cockpit=new T.Group();
  private readonly seen=new T.Vector3();
  /** Counts the footfalls, so that the ground can be felt to shake. */
  steps=0;
  private half=0;
  constructor(id:RobotId,home:Home) {
    super(id,'robot',home,{zh:ROBOTS[id].zh,en:ROBOTS[id].en,icon:'🤖'},8.5);
    this.height=ROBOTS[id].height;
  }
  async load(load:ModelFetch,look:Look,exhaust:Exhaust,clock:{value:number}) {
    const {model,hue,flames,nozzles}:RobotLook=ROBOTS[this.id as RobotId];
    const [gltf,coat]=await Promise.all([load(new GLTFLoader(),models['./models/'+model+'.glb']),skin(model,look)]);
    this.skin=coat;
    const root=new T.Group(), body=gltf.scene, rig=body.getObjectByName('rig')!, tall=Number(rig.userData.height)||1;
    this.stride=Number(rig.userData.strideSpeed)||.27;
    body.scale.setScalar(this.height/tall);root.name=this.id;
    // It leans about its middle, not about its feet.
    this.hull.position.y=this.height*MIDDLE;body.position.y=-this.height*MIDDLE;this.hull.add(body);root.add(this.hull);root.rotation.order='YXZ';
    const sets:T.Object3D[][]=[[],[],[]];let crown=0;
    body.traverse(node=>{
      if(!(node instanceof T.SkinnedMesh))return;
      const level=Number(node.name.match(/body-?(\d)/)?.[1]??0);
      node.material=coat.material;node.receiveShadow=true;node.castShadow=true;
      // A moving body: one ball round all its poses, rather than the one it was made in.
      node.boundingSphere=new T.Sphere(new T.Vector3(0,tall*.5,0),tall*.82);
      sets[level].push(node);
      if(level)return;
      // The top of its back, between whatever it carries on its shoulders: where the cockpit goes.
      const p=node.geometry.getAttribute('position');
      for(let i=0;i<p.count;i++)if(Math.abs(p.getX(i))<.045*tall&&p.getZ(i)>-.16*tall&&p.getZ(i)<.03*tall)crown=Math.max(crown,p.getY(i));
    });
    root.updateMatrixWorld(true);
    const k=this.height/tall, glass=new T.MeshStandardMaterial({color:0xbfefff,roughness:.05,metalness:.1,transparent:true,opacity:.24,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,envMap:look.mirror??null,envMapIntensity:1.1});
    const steel=new T.MeshStandardMaterial({color:0x9fb0c0,roughness:.35,metalness:.8,envMap:look.mirror??null}), light=new T.MeshBasicMaterial({color:hue}), worn=new T.MeshStandardMaterial({color:0x4a4544,roughness:.55,metalness:.7,side:T.DoubleSide,envMap:look.mirror??null});
    this.cockpit.add(new T.Mesh(new T.CylinderGeometry(1.45,1.0,.5,20),steel),new T.Mesh(new T.TorusGeometry(1.45,.09,8,28).rotateX(Math.PI/2),light),new T.Mesh(new T.SphereGeometry(1.42,24,12,0,Math.PI*2,0,Math.PI*.5),glass));
    this.cockpit.children[0].position.y=-.2;this.cockpit.children[1].position.y=.08;this.cockpit.children[2].position.y=.06;this.cockpit.children[2].scale.y=1.35;this.cockpit.children[2].renderOrder=3;
    this.cockpit.position.set(0,crown*k+.25,-.055*this.height);
    root.add(this.cockpit);root.updateMatrixWorld(true);
    rig.getObjectByName('chest')?.attach(this.cockpit);
    this.exhaust=exhaust;this.jets=new Jets(flames,clock);this.hot.set(flames.hot);
    for(const {bone,at,way,wide,long,share,bell} of nozzles){
      const mouth=new T.Object3D();mouth.position.set(...at);mouth.quaternion.setFromUnitVectors(new T.Vector3(0,-1,0),new T.Vector3(...way).normalize());
      if(bell){
        const cup=new T.Mesh(new T.CylinderGeometry(wide*.72,wide*1.16,1.5,18,1,true),worn), rim=new T.Mesh(new T.TorusGeometry(wide*1.12,.10,8,24).rotateX(Math.PI/2),light);
        cup.position.y=.62;rim.position.y=-.12;mouth.add(cup,rim);
      }
      root.add(mouth);root.updateMatrixWorld(true);rig.getObjectByName(bone)?.attach(mouth);
      this.jets.add(mouth,wide,long,share);this.nozzles.push(mouth);
    }
    for(const {bone,x,z=0,dash=0} of AIRBORNE){const node=rig.getObjectByName(bone);if(node)this.limbs.push({bone:node,x,z,dash,rest:node.quaternion.clone()});}
    this.levels=new Levels(sets,look.compact?[38,95]:[46,130]);this.levels.show(0,false);
    const mixer=this.mixer=new T.AnimationMixer(body), clip=(name:string)=>mixer.clipAction(gltf.animations.find(a=>a.name===name)!);
    this.idle=clip('Idle');this.walk=clip('Walk');
    for(const a of [this.idle,this.walk])a.play();
    this.walk.setEffectiveWeight(0);mixer.update(0);
    this.upright.copy(this.cockpit.quaternion);
    this.shadow=shade(17,15);this.shade=(this.shadow.material as T.Material).opacity;this.shadow.visible=false;root.add(this.shadow);
    this.object=root;this.sendHome();root.rotation.y=this.yaw;
  }
  override aboard(on:boolean) {
    this.object?.traverse(node=>{if(node instanceof T.SkinnedMesh)node.castShadow=!on;});
    if(this.shadow)this.shadow.visible=on;
  }
  seat(out:Seat) {
    this.object!.updateMatrixWorld(true);
    this.seen.set(0,.08,0).applyMatrix4(this.cockpit.matrixWorld);
    out.x=this.seen.x;out.y=this.seen.y;out.z=this.seen.z;out.scale=1.25;out.label=2.6;return out;
  }
  update({dt,seconds,speed,eye,weak,reduced}:RideFrame) {
    const o=this.object;if(!o)return;
    o.rotation.y=this.yaw;
    this.levels!.show(this.seen.set(o.position.x,o.position.y+this.height*.5,o.position.z).distanceTo(eye)-this.height*.4,weak);
    this.power+=((this.riding?1:0)-this.power)*(1-Math.exp(-dt*1.8));
    this.skin!.material.emissiveIntensity=.16+this.power*(.95+.8*SEA_VIEW.dark.value)+.22*SEA_VIEW.dark.value;
    if(!this.riding)this.aloft=false;
    const want=this.aloft?0:Math.min(1,speed/(this.stride*this.height*.42));
    this.gait+=(want-this.gait)*(1-Math.exp(-dt*(want>this.gait?5:3.4)));
    this.soar(dt,seconds,speed,weak,reduced);
    if(this.gait<.004&&!this.riding&&this.power<.01&&this.fly<.002)return;
    const walk=this.walk!,idle=this.idle!;
    walk.setEffectiveWeight(this.gait);idle.setEffectiveWeight(1-this.gait);
    walk.timeScale=T.MathUtils.clamp(speed/(this.stride*this.height),.35,1.9);
    idle.timeScale=this.power;
    for(const {bone,rest} of this.limbs)bone.quaternion.copy(rest);
    this.mixer!.update(dt);
    for(const {bone,rest} of this.limbs)rest.copy(bone.quaternion);
    if(this.fly>.001)this.spread();
    const half=Math.floor(walk.time/walk.getClip().duration*2+.12);
    if(half!==this.half){this.half=half;if(this.gait>.45)this.steps++;}
  }
  /** Lean, jets and what they blow about, from how it is seen to move: the same for this pupil's robot and a classmate's. */
  private soar(dt:number,seconds:number,speed:number,weak:boolean,reduced:boolean) {
    const was=this.before??={y:this.rest,yaw:this.yaw,speed}, step=Math.max(dt,1e-3);
    const climb=T.MathUtils.clamp((this.rest-was.y)/step,-14,14), gather=T.MathUtils.clamp((speed-was.speed)/step,-12,12), turning=T.MathUtils.clamp(Math.atan2(Math.sin(this.yaw-was.yaw),Math.cos(this.yaw-was.yaw))/step,-2,2);
    was.y=this.rest;was.yaw=this.yaw;was.speed=speed;
    const ease=(k:number)=>1-Math.exp(-dt*k), on=this.aloft?1:0;
    this.fly+=(on-this.fly)*ease(on?2.6:3.4);if(this.fly<.001)this.fly=0;
    this.dash+=((on?Math.min(1.25,speed/15):0)-this.dash)*ease(2.6);
    this.surge+=((on?gather:0)-this.surge)*ease(2.2);
    this.bank+=((on?-turning*Math.min(1,speed/8)*.30:0)-this.bank)*ease(2.8);
    const push=on?T.MathUtils.clamp(.50+.055*climb+.26*Math.min(1.5,speed/15)+.03*Math.max(0,this.surge),.34,1.15):0;
    this.thrust+=(push-this.thrust)*ease(push>this.thrust?4.5:on?2.6:5);if(this.thrust<.004)this.thrust=0;
    const {hull,fly}=this, sway=reduced?0:fly;
    hull.rotation.set(fly*(.34*this.dash+.018*this.surge)+sway*.012*Math.sin(seconds*1.3),0,fly*this.bank+sway*.016*Math.sin(seconds*.9));
    hull.position.y=this.height*MIDDLE+sway*.22*Math.sin(seconds*1.7);
    this.jets!.update(this.thrust);
    if(this.shadow){
      const k=1/(1+this.drop*.045);this.shadow.position.y=-this.drop+.03;this.shadow.scale.set(17/5.4*(.55+.45*k),1,15/4.8*(.55+.45*k));
      (this.shadow.material as T.Material).opacity=this.shade*(.25+.75*k);
    }
    if(this.thrust>.03)this.blast(dt,weak,reduced);
    if(this.landed){this.landed=false;if(!reduced)this.ring(weak?10:20,10);}
    if(on&&!this.lit&&!reduced)this.ring(weak?10:20,8);
    this.lit=!!on;
  }
  /** The limbs out of their walking pose and into the air, each turned in the robot's own frame. */
  private spread() {
    const {turnA,turnB,turnC,eulers,fly,dash}=this;
    this.hull.updateWorldMatrix(true,false);this.hull.getWorldQuaternion(turnC);const inverse=turnB.copy(turnC).invert().clone();
    for(const {bone,x,z,dash:more} of this.limbs){
      bone.parent!.updateWorldMatrix(true,false);
      // How the parent stands, seen from the robot; the turn is made there and carried back to the bone.
      const parent=bone.parent!.getWorldQuaternion(turnA).premultiply(inverse);
      const turn=turnB.setFromEuler(eulers.set((x+more*dash)*fly,0,z*fly));
      bone.quaternion.premultiply(turnC.copy(parent).invert().multiply(turn).multiply(parent));
      bone.updateMatrix();
    }
    // The cockpit hangs level however the robot leans: nobody is tipped out.
    const carrier=this.cockpit.parent!;carrier.updateWorldMatrix(true,false);carrier.getWorldQuaternion(turnA);
    this.object!.getWorldQuaternion(turnB);this.level.copy(turnA).invert().multiply(turnB);
    this.cockpit.quaternion.copy(this.upright).slerp(this.level,fly);
  }
  private readonly level=new T.Quaternion();private readonly upright=new T.Quaternion();private shade=.5;
  /** Sparks from the mouths, smoke behind it at speed, and dust or spray driven out along the ground when it is low. */
  private blast(dt:number,weak:boolean,reduced:boolean) {
    const {exhaust,mouth,blow,thrust}=this;if(!exhaust)return;
    this.nozzles.forEach((nozzle,i)=>{
      mouth.setFromMatrixPosition(nozzle.matrixWorld);
      exhaust.light(mouth.x,mouth.y,mouth.z,(i<2?3.1:2.7)*(.5+.6*thrust),this.hot,.62*Math.min(1,thrust*1.4));
    });
    if(reduced)return;
    this.spill+=dt*thrust*(weak?12:30);
    while(this.spill>1){
      this.spill--;
      const i=Math.floor(Math.random()*this.nozzles.length), nozzle=this.nozzles[i];
      mouth.setFromMatrixPosition(nozzle.matrixWorld);blow.setFromMatrixColumn(nozzle.matrixWorld,1).normalize().negate();
      const fast=9+Math.random()*11, stray=()=>(Math.random()-.5)*4.5, out=2+Math.random()*4;
      exhaust.puff({x:mouth.x+blow.x*out,y:mouth.y+blow.y*out,z:mouth.z+blow.z*out,vx:blow.x*fast+stray(),vy:blow.y*fast+stray(),vz:blow.z*fast+stray(),life:.35+Math.random()*.5,from:.16,to:.04,colour:this.hot,alpha:1,body:0,drag:1.2,rise:3});
      if(Math.random()<.34){
        const far=5.5+Math.random()*2.5;
        exhaust.puff({x:mouth.x+blow.x*far,y:mouth.y+blow.y*far,z:mouth.z+blow.z*far,vx:blow.x*5+stray()*.5,vy:blow.y*5+stray()*.5,vz:blow.z*5+stray()*.5,life:.9+Math.random()*.8,from:.8,to:2.5+Math.random()*1.4,colour:SMOKE,alpha:.17,body:1,drag:1.6,rise:1.6});
      }
      if(this.drop<15&&Math.random()<1.1*(1-this.drop/15))this.ring(1,7+4*Math.random());
    }
  }
  private ring(count:number,fast:number) {
    const [x,z]=this.at, y=this.rest-this.drop, near=1-Math.min(1,this.drop/17);
    for(let i=0;i<count;i++){
      const a=count>1?(i+Math.random())/count*Math.PI*2:Math.random()*Math.PI*2, r=3+Math.random()*3.5;
      this.exhaust?.puff({x:x+Math.cos(a)*r,y:y+.5,z:z+Math.sin(a)*r,vx:Math.cos(a)*fast,vy:this.wet?2.4:.7,vz:Math.sin(a)*fast,life:.9+Math.random()*.7,from:.8,to:this.wet?2.2:3.2+Math.random(),colour:this.wet?SPRAY:DUST,alpha:(this.wet?.5:.5)*(.35+.65*near),body:1,drag:1.7,rise:this.wet?-5:.7});
    }
  }
  override blocks() {
    if(this.riding)return [];
    const side=this.height*.19, c=Math.cos(this.yaw), s=Math.sin(this.yaw), [x,z]=this.at;
    return [-1,1].map(k=>({x:x+c*side*k,z:z-s*side*k,w:3.4,d:3.4,h:9,round:true}));
  }
  override sendHome(){super.sendHome();this.aloft=false;this.before=undefined;this.drop=0;}
  release(){this.mixer?.stopAllAction();this.jets?.release();if(this.object){this.object.removeFromParent();disposeGroup(this.object);}this.skin?.release();}
}

/** Where each car's roof can open: how far along from its middle, towards the nose, as a share of its length. */
const CARS={
  'car-blue':{roof:-.02,zh:'藍箭跑車',en:'Blue Arrow'},
  'car-stripe':{roof:-.13,zh:'疾風跑車',en:'Gale Racer'},
  'car-race':{roof:-.05,zh:'白虎賽車',en:'White Tiger'},
} as const;
export type CarId=keyof typeof CARS;
const LENGTH=5;

/** A sports car with the roof hatch open, as no pet fits behind the wheel otherwise. */
export class Car extends Ride {
  private readonly tilt=new T.Group();
  private readonly wheels:{node:T.Group;front:boolean;radius:number}[]=[];
  private readonly hatch=new T.Group();
  private levels?:Levels;
  private skin?:Skin;
  private shadow?:T.Mesh;
  private spin=0;
  /** Set by whoever drives: how far the front wheels are turned, how the ground slopes, and whether it rolls backwards. */
  steer=0;pitch=0;roll=0;backwards=false;
  private steered=0;
  private before?:number;
  private readonly seen=new T.Vector3();
  constructor(id:CarId,home:Home) {super(id,'car',home,{zh:CARS[id].zh,en:CARS[id].en,icon:'🏎️'},3.9);}
  async load(load:ModelFetch,look:Look) {
    const [{scene},coat]=await Promise.all([load(new GLTFLoader(),models['./models/'+this.id+'.glb']),skin(this.id,look)]);
    this.skin=coat;
    const root=new T.Group(), sets:T.Object3D[][]=[[],[],[]], turning=new Map<number,T.Group>(), along=CARS[this.id as CarId].roof;let roof=0;
    root.name=this.id;root.rotation.order='YXZ';root.add(this.tilt);this.tilt.scale.setScalar(LENGTH);
    for(const node of [...scene.children]){
      const mesh=node as T.Mesh, [,part,number,level]=mesh.name.match(/(body|wheel)(\d?)-?(\d)$/)??[];
      if(!part)continue;
      mesh.material=coat.material;mesh.castShadow=part==='body';mesh.receiveShadow=true;
      sets[Number(level)].push(mesh);
      if(part==='body'){
        this.tilt.add(mesh);
        const p=mesh.geometry.getAttribute('position');
        if(level==='0')for(let i=0;i<p.count;i++)if(Math.abs(p.getX(i))>.02&&Math.abs(p.getX(i))<.07&&Math.abs(p.getZ(i)-along)<.06)roof=Math.max(roof,p.getY(i));
        continue;
      }
      const k=Number(number);let group=turning.get(k);
      if(!group){
        group=new T.Group();group.rotation.order='YXZ';group.position.copy(mesh.position);turning.set(k,group);this.tilt.add(group);
        // Numbered left then right, front before back (artifacts/.../future/thin.py).
        this.wheels.push({node:group,front:k%2===1,radius:mesh.position.y*LENGTH});
      }
      mesh.position.set(0,0,0);group.add(mesh);
    }
    const dark=new T.MeshStandardMaterial({color:0x14181f,roughness:.7}), rim=new T.MeshStandardMaterial({color:0xd7e2ea,roughness:.22,metalness:.9,envMap:look.mirror??null});
    const hole=new T.Mesh(new T.CircleGeometry(.105,24).rotateX(-Math.PI/2),dark), ring=new T.Mesh(new T.TorusGeometry(.107,.0085,8,28).rotateX(Math.PI/2),rim);
    hole.scale.z=ring.scale.z=1.16;hole.position.y=.0035;
    this.hatch.add(hole,ring);this.hatch.position.set(0,roof+.002,along);this.tilt.add(this.hatch);
    this.levels=new Levels(sets,look.compact?[13,48]:[26,80]);this.levels.show(0,false);
    this.shadow=shade(LENGTH*.66,LENGTH*1.3);this.shadow.position.y=.05;root.add(this.shadow);
    this.object=root;this.sendHome();
  }
  override aboard(on:boolean){this.object?.traverse(node=>{if(node instanceof T.Mesh&&node.name.startsWith('body'))node.castShadow=!on;});}
  seat(out:Seat,height:number) {
    this.object!.updateMatrixWorld(true);
    // Paws on the seat, head and shoulders out of the hatch.
    this.seen.set(0,0,0).applyMatrix4(this.hatch.matrixWorld);
    out.scale=.92;out.x=this.seen.x;out.z=this.seen.z;out.y=this.seen.y-height*out.scale*.40;out.label=height*.95+.3;return out;
  }
  override put(x:number,y:number,z:number,yaw:number){super.put(x,y,z,yaw);}
  override sendHome(){super.sendHome();this.steer=this.pitch=this.roll=0;this.before=undefined;}
  update({dt,speed,eye,weak}:RideFrame) {
    const o=this.object;if(!o)return;
    // A classmate's car steers by how fast it is seen to turn.
    if(typeof this.rider==='number'&&dt>0){
      const turned=this.before===undefined?0:Math.atan2(Math.sin(this.yaw-this.before),Math.cos(this.yaw-this.before));
      this.steer=speed>.6?T.MathUtils.clamp(turned/dt*2.6/Math.max(2,speed),-.55,.55):this.steer*.94;
    }
    this.before=this.yaw;
    o.rotation.y=this.yaw;
    this.tilt.rotation.x+=(this.pitch-this.tilt.rotation.x)*(1-Math.exp(-dt*10));
    this.tilt.rotation.z+=(this.roll-this.tilt.rotation.z)*(1-Math.exp(-dt*10));
    this.levels!.show(this.seen.copy(o.position).distanceTo(eye),weak);
    this.steered+=(this.steer-this.steered)*(1-Math.exp(-dt*12));
    this.spin+=(this.backwards?-speed:speed)*dt;
    for(const {node,front,radius} of this.wheels){node.rotation.x=(this.spin/radius)%(Math.PI*2);node.rotation.y=front?this.steered:0;}
    this.skin!.material.emissiveIntensity=(this.riding?1.1:.15)+(this.riding?1.3:.35)*SEA_VIEW.dark.value;
  }
  override blocks() {
    if(this.riding)return [];
    const [x,z]=this.at;return [{x,z,w:2.1,d:LENGTH*.96,h:1.25,round:false}];
  }
  release(){if(this.object){this.object.removeFromParent();disposeGroup(this.object);}this.skin?.release();}
}
/** How long a car is, and half the width it needs. */
export const CAR_SIZE={length:LENGTH,half:1.02} as const;
export const isRobot=(ride:Ride|undefined):ride is Robot=>ride?.kind==='robot';
export const isCar=(ride:Ride|undefined):ride is Car=>ride?.kind==='car';
export type { RideId };
