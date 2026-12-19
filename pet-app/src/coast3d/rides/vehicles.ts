import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { contactShadow, disposeGroup } from '../../coast/scenery';
import type { ModelFetch } from '../model-fetch';
import { SEA_VIEW } from '../terrain';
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

const ROBOTS={
  'robot-red':{model:'mech-red',height:21,zh:'烈焰機械人',en:'Blaze robot',hue:0xff5a3c},
  'robot-blue':{model:'mech-blue',height:21,zh:'蒼藍機械人',en:'Azure robot',hue:0x5ce0ff},
} as const;
export type RobotId=keyof typeof ROBOTS;

/** Twenty times as tall as a pet. The pet stands in a glass cockpit on its shoulders. */
export class Robot extends Ride {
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
  async load(load:ModelFetch,look:Look) {
    const {model,hue}=ROBOTS[this.id as RobotId];
    const [gltf,coat]=await Promise.all([load(new GLTFLoader(),models['./models/'+model+'.glb']),skin(model,look)]);
    this.skin=coat;
    const root=new T.Group(), body=gltf.scene, rig=body.getObjectByName('rig')!, tall=Number(rig.userData.height)||1;
    this.stride=Number(rig.userData.strideSpeed)||.27;
    body.scale.setScalar(this.height/tall);root.add(body);root.name=this.id;root.rotation.order='YXZ';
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
    const steel=new T.MeshStandardMaterial({color:0x9fb0c0,roughness:.35,metalness:.8,envMap:look.mirror??null}), light=new T.MeshBasicMaterial({color:hue});
    this.cockpit.add(new T.Mesh(new T.CylinderGeometry(1.45,1.0,.5,20),steel),new T.Mesh(new T.TorusGeometry(1.45,.09,8,28).rotateX(Math.PI/2),light),new T.Mesh(new T.SphereGeometry(1.42,24,12,0,Math.PI*2,0,Math.PI*.5),glass));
    this.cockpit.children[0].position.y=-.2;this.cockpit.children[1].position.y=.08;this.cockpit.children[2].position.y=.06;this.cockpit.children[2].scale.y=1.35;this.cockpit.children[2].renderOrder=3;
    this.cockpit.position.set(0,crown*k+.25,-.055*this.height);
    root.add(this.cockpit);root.updateMatrixWorld(true);
    rig.getObjectByName('chest')?.attach(this.cockpit);
    this.levels=new Levels(sets,look.compact?[38,95]:[46,130]);this.levels.show(0,false);
    const mixer=this.mixer=new T.AnimationMixer(body), clip=(name:string)=>mixer.clipAction(gltf.animations.find(a=>a.name===name)!);
    this.idle=clip('Idle');this.walk=clip('Walk');
    for(const a of [this.idle,this.walk])a.play();
    this.walk.setEffectiveWeight(0);mixer.update(0);
    this.shadow=shade(17,15);this.shadow.visible=false;root.add(this.shadow);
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
  update({dt,speed,eye,weak}:RideFrame) {
    const o=this.object;if(!o)return;
    o.rotation.y=this.yaw;
    this.levels!.show(this.seen.set(o.position.x,o.position.y+this.height*.5,o.position.z).distanceTo(eye)-this.height*.4,weak);
    this.power+=((this.riding?1:0)-this.power)*(1-Math.exp(-dt*1.8));
    this.skin!.material.emissiveIntensity=.16+this.power*(.95+.8*SEA_VIEW.dark.value)+.22*SEA_VIEW.dark.value;
    const want=Math.min(1,speed/(this.stride*this.height*.42));
    this.gait+=(want-this.gait)*(1-Math.exp(-dt*(want>this.gait?5:3.4)));
    if(this.gait<.004&&!this.riding&&this.power<.01)return;
    const walk=this.walk!,idle=this.idle!;
    walk.setEffectiveWeight(this.gait);idle.setEffectiveWeight(1-this.gait);
    walk.timeScale=T.MathUtils.clamp(speed/(this.stride*this.height),.35,1.9);
    idle.timeScale=this.power;
    this.mixer!.update(dt);
    const half=Math.floor(walk.time/walk.getClip().duration*2+.12);
    if(half!==this.half){this.half=half;if(this.gait>.45)this.steps++;}
  }
  override blocks() {
    if(this.riding)return [];
    const side=this.height*.19, c=Math.cos(this.yaw), s=Math.sin(this.yaw), [x,z]=this.at;
    return [-1,1].map(k=>({x:x+c*side*k,z:z-s*side*k,w:3.4,d:3.4,h:9,round:true}));
  }
  release(){this.mixer?.stopAllAction();if(this.object){this.object.removeFromParent();disposeGroup(this.object);}this.skin?.release();}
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
