import { coarser, grain } from '../coarser';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { ModelFetch } from '../model-fetch';
import type { Finishes } from '../realms/finishes';
import { carryLamp, painted } from '../realms/paint';
import type { RealmId } from '../realms/realm';
import modelUrl from '../realms/models/deeds.glb?url';
import type { Words } from './content';
import { Bits, Liquid } from './pour';

export type Spot={x:number;y:number;z:number};
export type Place=RealmId|null;
/** Something within reach that the interact button can do. `put` marks where a carried thing goes: that comes before picking up another. */
export interface Usable{at:()=>Spot;reach:number;verb:Words;icon?:string;put?:boolean;/** No ring on the ground for it. */quiet?:boolean;ready?:()=>boolean;act:()=>void}
export interface Item{key:string;object:T.Group;home:Spot;label?:T.Sprite;name:Words;held:boolean;placed:boolean;busy:boolean;shake:number;size:number;
  /** Where it lies, and how it waits there: small things float and turn, heavy ones stand. */
  rest:Spot;still:boolean;bulk:number;blocks:boolean;/** Turns like a flower to whoever is looking. */faces:boolean;disc:T.Mesh;scale:number;grown:number}
export interface PetState{x:number;y:number;z:number;heading:number;height:number;place:Place;crown?:{y:number;z:number}}

const ease=(t:number)=>t*t*(3-2*t);

/** The models, labels, sparks and hands of the hands-on quests, in whichever part of the world the pet is. */
export class Stage {
  readonly group=new T.Group();
  readonly clock={value:0};
  carried?:Item;
  private readonly shapes=new Map<string,T.Object3D[]>();
  private readonly materials:T.Material[]=[];
  private readonly usables=new Set<Usable>();
  private readonly tweens=new Set<{left:number;span:number;step:(t:number)=>void;done?:()=>void}>();
  private readonly labels=new Set<T.Sprite>();
  private readonly ring:T.Mesh;
  private readonly sparks:T.Points;
  private readonly spark={at:new Float32Array(900),speed:new Float32Array(900),tone:new Float32Array(900),life:new Float32Array(300),next:0};
  readonly liquid=new Liquid(this.clock);
  readonly earth=new Bits(new T.DodecahedronGeometry(1,0),new T.MeshStandardMaterial({roughness:.95,flatShading:true}),70,'clod');
  readonly coins=new Bits(new T.CylinderGeometry(1,1,.22,18),new T.MeshStandardMaterial({roughness:.28,metalness:.35,emissive:0x6a3c00,emissiveIntensity:.5}),60,'coin');
  private readonly cloths:T.Material[]=[];
  private readonly petAt=new T.Vector3();
  private flame?:T.ShaderMaterial;
  private readonly discs=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  private readonly discPaint=new Map<number,T.ShaderMaterial>();
  private readonly waves:{mesh:T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>;age:number;size:number}[]=[];
  private readonly trail:T.InstancedMesh;private readonly arrow=new T.Group();
  private path:Spot[]=[];private pathLength=0;private goal?:Spot;private low=false;
  items:Item[]=[];
  constructor(private readonly scene:T.Scene,private readonly t:(zh:string,en:string)=>string,private readonly reduced:boolean) {
    this.group.name='deeds';scene.add(this.group);this.group.add(this.liquid.group,this.earth.mesh,this.coins.mesh);
    this.ring=new T.Mesh(new T.RingGeometry(.62,.78,40).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0xffe08a,transparent:true,opacity:.9,depthWrite:false,fog:false,toneMapped:false}));
    this.ring.visible=false;this.ring.renderOrder=4;this.group.add(this.ring);
    // Chevrons that run along the ground to where the quest goes next, and an arrow over the place itself.
    const shape=new T.Shape([[0,.34],[.36,-.10],[.36,-.34],[0,.06],[-.36,-.34],[-.36,-.10]].map(([x,y])=>new T.Vector2(x,y)));
    this.trail=new T.InstancedMesh(new T.ShapeGeometry(shape).rotateX(Math.PI/2),new T.MeshBasicMaterial({color:0xffc83d,transparent:true,opacity:.92,depthWrite:false,side:T.DoubleSide,fog:false,toneMapped:false}),9);
    this.trail.frustumCulled=false;this.trail.visible=false;this.trail.renderOrder=4;this.group.add(this.trail);
    const gold=new T.MeshBasicMaterial({color:0xffc02e,fog:false,toneMapped:false}),rim=new T.MeshBasicMaterial({color:0xfff6d8,fog:false,toneMapped:false,side:T.BackSide});
    for(const [paint,fat] of [[rim,.07],[gold,0]] as const){
      const tip=new T.Mesh(new T.ConeGeometry(.46+fat,.62+fat*2,4).rotateX(Math.PI).rotateY(Math.PI/4),paint),stem=new T.Mesh(new T.BoxGeometry(.28+fat*2,.5+fat,.28+fat*2).translate(0,.5,0),paint);
      this.arrow.add(tip,stem);
    }
    this.arrow.visible=false;this.group.add(this.arrow);
    for(let i=0;i<4;i++){const mesh=new T.Mesh(new T.RingGeometry(.78,1,48).rotateX(-Math.PI/2),new T.MeshBasicMaterial({transparent:true,depthWrite:false,fog:false,toneMapped:false}));mesh.visible=false;mesh.renderOrder=4;this.group.add(mesh);this.waves.push({mesh,age:1,size:1});}
    const points=new T.BufferGeometry();
    points.setAttribute('position',new T.BufferAttribute(this.spark.at,3));points.setAttribute('tone',new T.BufferAttribute(this.spark.tone,3));points.setAttribute('life',new T.BufferAttribute(this.spark.life,1));
    this.sparks=new T.Points(points,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{high:{value:800}},
      vertexShader:'uniform float high;attribute vec3 tone;attribute float life;varying vec4 c;void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=life<=0.?0.:high*.16*(.5+.5*life)/max(1.,-p.z);c=vec4(tone,min(1.,life*2.));}',
      fragmentShader:'varying vec4 c;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;gl_FragColor=vec4(c.rgb,c.a*(1.-r*r));\n#include <colorspace_fragment>\n}'}));
    this.sparks.frustumCulled=false;this.sparks.renderOrder=6;this.group.add(this.sparks);
  }

  async load(fetch:ModelFetch,finishes:Finishes|undefined) {
    const {scene}=await fetch(new GLTFLoader(),modelUrl);
    scene.updateMatrixWorld(true);
    const made=new Map<string,T.Material>();
    const dress=(kind:string)=>{
      let material=made.get(kind);if(material)return material;
      const maps=finishes?.maps.get(kind),shiny=/gold|bronze|marble|shell|metal/.test(kind),metal=kind==='metal',fish=kind==='fish';
      material=painted(new T.MeshStandardMaterial({name:kind?'Deed '+kind:'Deed plaster',roughness:metal?.24:fish?.38:kind?1:.52,...(metal?{metalness:.92}:{}),...(maps?{map:maps[0],normalMap:maps[1],roughnessMap:maps[2],metalnessMap:maps[2],metalness:1,normalScale:new T.Vector2(.8,.8)}:{}),
        ...(finishes&&(shiny||!kind)?{envMap:finishes.mirror,envMapIntensity:metal?1.15:/gold|bronze/.test(kind)?.75:.22}:{}),side:/shell|metal|fish|^$/.test(kind)?T.DoubleSide:T.FrontSide}),fish?{clock:this.clock}:{},{glow:'1.',...(fish?{vertexHead:'uniform float clock;',vertex:'{float back=smoothstep(.30,-1.,position.z),at=modelMatrix[3].x*1.7+modelMatrix[3].z;transformed.x+=sin(clock*6.5+position.z*3.4+at)*(.015+.13*back*back);}'}:{}),albedo:'if(length(vViewPosition)<3.3&&fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))>smoothstep(1.7,3.3,length(vViewPosition)))discard;'.replaceAll('3.3',kind==='bronze'?'6.2':'3.3').replaceAll('1.7',kind==='bronze'?'4.2':'1.7'),...(metal?{surface:'{float turnAway=1.-abs(dot(normalize(normal),normalize(vViewPosition)));outgoingLight*=mix(1.12,.30,smoothstep(.45,.95,turnAway));outgoingLight+=vec3(1.,.96,.88)*pow(max(0.,dot(normalize(normal),normalize(vec3(-.25,.62,.74)))),26.)*.75;}'}:{})},'deed-near-'+kind);
      this.materials.push(material);made.set(kind,material);return material;
    };
    for(const node of [...scene.children]){
      // Fish bend as they swim, so their points must be in metres, about their own middle.
      if(node.name.endsWith('@fish'))node.traverse(child=>{
        if(!(child instanceof T.Mesh))return;
        const from=child.geometry.getAttribute('position'),at=new Float32Array(from.count*3);for(let i=0;i<from.count;i++)at.set([from.getX(i),from.getY(i),from.getZ(i)],i*3);
        child.geometry.setAttribute('position',new T.BufferAttribute(at,3));child.updateMatrix();child.geometry.applyMatrix4(child.matrix);child.position.set(0,0,0);child.rotation.set(0,0,0);child.scale.set(1,1,1);child.updateMatrix();child.geometry.computeBoundingSphere();
      });
      const [name,kind='']=node.name.split('@'),list=this.shapes.get(name)??[];
      node.traverse(child=>{if(child instanceof T.Mesh){(child.material as T.Material).dispose();child.material=dress(kind);child.castShadow=child.receiveShadow=true;}});
      list.push(node);this.shapes.set(name,list);
    }
    const all=new T.Group();for(const nodes of this.shapes.values())all.add(...nodes);
    carryLamp(all);
    // Out of sight, but there when the shaders are built.
    const ready=new T.Group();ready.visible=false;ready.add(this.disc(0xffd35a,1),this.fire());this.group.add(ready);
  }
  /** A copy of one of the models; its geometry and materials are shared. */
  model(name:string,scale=1) {
    const group=new T.Group();group.name='deed-'+name;
    for(const node of this.shapes.get(name)??[])group.add(node.clone(true));
    group.scale.setScalar(scale);return group;
  }
  /** The same model set out many times and never moved again: one draw for each of its materials, wherever they stand. */
  row(name:string,places:readonly {x:number;y:number;z:number;yaw?:number}[],scale=1,parts=0) {
    const row=new T.Group(),middle=new T.Vector3(),pose=new T.Object3D(),matrix=new T.Matrix4();row.name='deed-'+name+'-row';
    for(const p of places)middle.add(pose.position.set(p.x,p.y,p.z));
    row.position.copy(middle.divideScalar(places.length));
    for(const node of this.shapes.get(name)??[]){
      node.updateWorldMatrix(true,true);
      node.traverse(part=>{
        if(!(part instanceof T.Mesh))return;
        const less=parts?coarser(part.geometry,grain(part.geometry,parts)):part.geometry;
        if(less!==part.geometry)this.lesser.push(less);
        const all=new T.InstancedMesh(less,part.material,places.length);
        places.forEach((p,i)=>{
          pose.position.set(p.x,p.y,p.z).sub(row.position);pose.rotation.set(0,p.yaw??0,0);pose.scale.setScalar(scale);pose.updateMatrix();
          all.setMatrixAt(i,matrix.multiplyMatrices(pose.matrix,part.matrixWorld));
        });
        all.name=part.name;all.castShadow=part.castShadow;all.receiveShadow=part.receiveShadow;all.computeBoundingSphere();
        row.add(all);this.rows.push(all);
      });
    }
    return row;
  }
  private readonly rows:T.InstancedMesh[]=[];
  private readonly lesser:T.BufferGeometry[]=[];
  geometryOf(name:string) {
    const node=this.shapes.get(name)?.[0];let mesh:T.Mesh|undefined;node?.traverse(n=>{if(n instanceof T.Mesh)mesh??=n;});
    return mesh;
  }
  /** One model as a shape of its own in metres, for setting out by the dozen. (The files keep points as whole numbers, which would round to nothing.) */
  shapeOf(name:string) {
    const mesh=this.geometryOf(name)!,shape=mesh.geometry.clone(),from=shape.getAttribute('position'),at=new Float32Array(from.count*3);
    for(let i=0;i<from.count;i++)at.set([from.getX(i),from.getY(i),from.getZ(i)],i*3);
    shape.setAttribute('position',new T.BufferAttribute(at,3));mesh.updateMatrix();return shape.applyMatrix4(mesh.matrix);
  }
  add(object:T.Object3D,at:Spot,yaw=0) {object.position.set(at.x,at.y,at.z);object.rotation.y=yaw;this.group.add(object);return object;}

  /** A soft pool of light that says: this can be taken. */
  disc(colour:number,size:number) {
    let paint=this.discPaint.get(colour);
    if(!paint){paint=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{tone:{value:new T.Color(colour)},clock:this.clock},
      vertexShader:'varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'uniform vec3 tone;uniform float clock;varying vec2 p;void main(){float r=length(p),w=.5+.5*sin(clock*2.6),a=(1.-smoothstep(.0,.92,r))*.42+smoothstep(.10,.0,abs(r-.80+.05*w))*(.55+.35*w);if(a<.01)discard;gl_FragColor=vec4(tone,a);\n#include <colorspace_fragment>\n}'});this.discPaint.set(colour,paint);}
    const mesh=new T.Mesh(this.discs,paint);mesh.scale.setScalar(size);mesh.renderOrder=3;this.group.add(mesh);return mesh;
  }
  private readonly tiltTo=new T.Vector3();
  /** Lies an object flat on ground that slopes, turned by yaw. */
  hug(object:T.Object3D,at:Spot,yaw=0) {
    const f=this.floor;if(!f)return;
    const e=.45,dx=f(at.x+e,at.z,at.y)-f(at.x-e,at.z,at.y),dz=f(at.x,at.z+e,at.y)-f(at.x,at.z-e,at.y);
    if(Math.hypot(dx,dz)>1.4)return;
    object.quaternion.setFromUnitVectors(object.up,this.tiltTo.set(-dx,2*e,-dz).normalize());if(yaw)object.rotateY(yaw);
  }
  /** A ring that spreads from where something has gone right. */
  wave(at:Spot,colour=0xffe27a,size=2.6) {
    const w=this.waves.reduce((a,b)=>b.age>a.age?b:a);w.age=0;w.size=size;w.mesh.material.color.set(colour);w.mesh.position.set(at.x,at.y+.07,at.z);w.mesh.quaternion.identity();this.hug(w.mesh,at);w.mesh.visible=true;
  }
  /** A word that floats up and away. */
  pop(text:string,at:Spot,tone:'paper'|'gold'|'blue'|'green'='green',rise=1.3,seconds=1.5) {
    const sprite=this.label(text,at,{size:1.15,tone});
    this.tweens.add({left:seconds,span:seconds,step:t=>{sprite.position.y=at.y+rise*t*(2-t);sprite.userData.fade=Math.min(1,(1-t)*3);},done:()=>this.unlabel(sprite)});
  }
  /** Shows the way: `path` from the pet onwards, and the place it leads to. */
  lead(path:Spot[],goal?:Spot,low=false) {
    this.low=low;
    this.path=path;this.goal=goal;this.pathLength=path.slice(1).reduce((s,p,i)=>s+Math.hypot(p.x-path[i].x,p.z-path[i].z),0);
  }
  private along(far:number) {
    for(let i=1;i<this.path.length;i++){
      const a=this.path[i-1],b=this.path[i],d=Math.hypot(b.x-a.x,b.z-a.z);
      if(far<=d||i===this.path.length-1){const k=d?Math.min(1,far/d):0;return {x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k,z:a.z+(b.z-a.z)*k,yaw:Math.atan2(b.x-a.x,b.z-a.z)};}
      far-=d;
    }
    return undefined;
  }
  floor?:(x:number,z:number,y:number)=>number;
  /** Things with some bulk stop a pet: it goes round them, not through. */
  solid?:(id:string,at?:{x:number;z:number;y:number;r:number;h:number})=>void;
  /** Words cut into stone, as a sheet just proud of its face. */
  carve(text:string,wide:number,high:number,ink='#4b3f30') {
    const c=document.createElement('canvas'),g=c.getContext('2d')!;c.width=512;c.height=Math.round(512*high/wide);
    let px=c.height*.62;const face=(n:number)=>`900 ${n}px "PingFang HK","Microsoft JhengHei","Arial Rounded MT Bold",Arial,sans-serif`;
    g.font=face(px);px=Math.min(px,px*470/g.measureText(text).width);g.font=face(px);g.textAlign='center';g.textBaseline='middle';
    g.fillStyle='rgba(255,250,236,.85)';g.fillText(text,256,c.height/2+px*.035);g.fillStyle=ink;g.fillText(text,256,c.height/2);
    const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    const mesh=new T.Mesh(new T.PlaneGeometry(wide,high),new T.MeshStandardMaterial({map,transparent:true,roughness:.9,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));mesh.receiveShadow=true;mesh.userData.carved=true;return mesh;
  }
  uncarve(root:T.Object3D){root.traverse(n=>{if(n instanceof T.Mesh&&n.userData.carved){n.geometry.dispose();(n.material as T.MeshStandardMaterial).map?.dispose();(n.material as T.Material).dispose();}});}
  private readonly pose=new T.Object3D();
  private showWay(s:number,eye:T.Vector3) {
    const on=!!this.goal,o=this.pose,flow=this.reduced?.5:(s*1.1)%1;
    this.trail.visible=on&&this.pathLength>3;this.arrow.visible=on;
    if(!on)return;
    this.arrow.position.set(this.goal!.x,this.goal!.y+(this.low?1.5:3.1)+(this.reduced?0:.28*Math.sin(s*3.6)),this.goal!.z);this.arrow.rotation.y=s*1.6;this.arrow.scale.setScalar(Math.max(.4,Math.min(1.15,this.arrow.position.distanceTo(eye)/13)));
    if(this.trail.visible)for(let i=0;i<9;i++){
      const far=1.3+(i+flow)*1.35,p=far<this.pathLength-.8?this.along(far):undefined,k=i===0?flow:i===8?1-flow:1;
      if(p){o.position.set(p.x,(this.floor?.(p.x,p.z,p.y)??p.y)+.13,p.z);o.rotation.set(0,p.yaw,0);o.scale.setScalar(Math.max(.001,k));}else o.scale.setScalar(.0001);
      o.updateMatrix();this.trail.setMatrixAt(i,o.matrix);
    }
    this.trail.instanceMatrix.needsUpdate=true;
  }

  /** A name plate that always faces the camera. */
  label(text:string,at:Spot,look:{size?:number;tone?:'paper'|'gold'|'blue'|'green'}={}) {
    const sprite=new T.Sprite(new T.SpriteMaterial({map:this.plate(text,look.tone??'paper'),transparent:true,depthWrite:false,depthTest:false,fog:false,toneMapped:false}));
    sprite.renderOrder=7;sprite.userData.size=look.size??1;sprite.userData.text=text;
    sprite.position.set(at.x,at.y,at.z);this.group.add(sprite);this.labels.add(sprite);return sprite;
  }
  relabel(sprite:T.Sprite,text:string,tone:'paper'|'gold'|'blue'|'green'='paper') {
    if(sprite.userData.text===text&&sprite.userData.tone===tone)return;
    sprite.material.map?.dispose();sprite.material.map=this.plate(text,tone);sprite.userData.text=text;sprite.userData.tone=tone;
  }
  private plate(text:string,tone:'paper'|'gold'|'blue'|'green') {
    const c=document.createElement('canvas'),g=c.getContext('2d')!,font='900 64px "PingFang HK","Microsoft JhengHei","Arial Rounded MT Bold",Arial,sans-serif';
    g.font=font;const wide=Math.max(96,Math.ceil(g.measureText(text).width)+64);
    c.width=wide;c.height=112;
    const [paper,edge,ink]={paper:['#fffaf0','#c98a3c','#2c3a34'],gold:['#fff0b8','#d08a12','#5a3300'],blue:['#eaf6ff','#2f86b8','#12394f'],green:['#e6f9ec','#2f9a66','#124a30']}[tone];
    g.beginPath();g.roundRect(5,5,wide-10,102,44);g.fillStyle=paper;g.fill();g.lineWidth=7;g.strokeStyle=edge;g.stroke();
    g.font=font;g.fillStyle=ink;g.textAlign='center';g.textBaseline='middle';g.fillText(text,wide/2,60);
    const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.userData.aspect=wide/112;return map;
  }
  unlabel(sprite?:T.Sprite) {if(!sprite||!this.labels.has(sprite))return;this.labels.delete(sprite);sprite.removeFromParent();sprite.material.map?.dispose();sprite.material.dispose();}

  // ---- things to use
  use(usable:Usable) {this.usables.add(usable);return usable;}
  unuse(usable?:Usable) {if(usable)this.usables.delete(usable);}
  nearest(pet:PetState) {
    let best:Usable|undefined,near=Infinity;
    for(const u of this.usables){
      if(best?.put&&!u.put||u.ready&&!u.ready())continue;
      const at=u.at(),d=Math.hypot(at.x-pet.x,at.z-pet.z);
      if(d<u.reach&&(d<near||u.put&&!best?.put)&&Math.abs(at.y-pet.y)<3.2){best=u;near=d;}
    }
    return best;
  }
  /** Something to pick up. It waits at home, rides over the pet's head, or stays where it has been put. */
  item(key:string,model:string|T.Group,name:Words,home:Spot,options:{scale?:number;label?:string;tone?:'paper'|'gold'|'blue'|'green';yaw?:number;size?:number;usable?:boolean;still?:boolean;glow?:number;/** How wide it stands in the way. */bulk?:number;faces?:boolean}={}) {
    const object=typeof model==='string'?this.model(model,options.scale??1):model;
    this.add(object,home,options.yaw??0);
    const item:Item={key,object,home,name,held:false,placed:false,busy:false,shake:0,size:options.size??1,rest:home,still:!!options.still,bulk:options.bulk??0,faces:!!options.faces,blocks:false,scale:object.scale.x,grown:1,disc:this.disc(options.glow??0xffd35a,options.usable===false?2.2:1.9),label:this.label(options.label??this.t(name.zh,name.en),home,{size:.8,tone:options.tone})};
    this.items.push(item);
    if(options.usable!==false)this.use({at:()=>item.object.position,reach:2,verb:{zh:'拿起',en:'Pick up'},icon:'✋',ready:()=>!item.held&&!item.placed&&!item.busy,act:()=>this.pickUp(item)});
    return item;
  }
  pickUp(item:Item) {if(this.carried)this.sendHome(this.carried);item.held=true;this.carried=item;this.onCarry?.(item);}
  onCarry?:(item:Item)=>void;
  /** Back where it came from, with a little shake when it was the wrong thing. */
  sendHome(item:Item,wrong=false) {
    if(this.carried===item)this.carried=undefined;
    item.held=item.placed=false;item.busy=true;item.rest=item.home;
    this.fly(item.object,item.home,.6,1.2,()=>{item.busy=false;if(wrong)item.shake=1;});
  }
  /** How a thing lies from one clip to the other: along the gap, as long as the gap is wide, its middle at that spot. */
  across(name:string,at:Spot,span:number) {
    const probe=this.model(name),box=new T.Box3().setFromObject(probe),size=box.getSize(new T.Vector3()),mid=box.getCenter(new T.Vector3()),tall=size.y>=size.x*.95;
    const scale=span/(tall?size.y:size.x),turn=new T.Quaternion();if(tall)turn.setFromAxisAngle(new T.Vector3(0,0,1),-Math.PI/2);
    const off=mid.multiplyScalar(scale).applyQuaternion(turn);return {scale,turn,at:{x:at.x-off.x,y:at.y-off.y,z:at.z-off.z}};
  }
  /** Cloth that streams from x = 0 in the wind; taper makes a pennant of it. */
  cloth(colour:number,wide:number,high:number,taper=0) {
    const shape=new T.PlaneGeometry(wide,high,14,4).translate(wide/2,-high/2,0),at=shape.getAttribute('position');
    for(let i=0;i<at.count;i++){const u=at.getX(i)/wide;at.setY(i,-high/2+(at.getY(i)+high/2)*(1-taper*u));}
    const paint=new T.MeshStandardMaterial({color:colour,side:T.DoubleSide,roughness:.82});this.cloths.push(paint);
    paint.onBeforeCompile=shader=>{
      shader.uniforms.clock=this.clock;
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform float clock;')
        .replace('#include <beginnormal_vertex>',`float run=position.x/${wide.toFixed(2)},beat=clock*5.2-position.x*${(5.4/wide).toFixed(2)}+modelMatrix[3].x*.9+position.y*1.2;
          vec3 objectNormal=normalize(vec3(-cos(beat)*.42*run,0.,1.));`)
        .replace('#include <begin_vertex>',`vec3 transformed=position;transformed.z+=sin(beat)*.13*run*${wide.toFixed(2)};transformed.y-=.10*run*run*${wide.toFixed(2)};transformed.x*=1.-.04*run*abs(sin(beat));`);
    };
    // Dock pennants retain the general close-up effect.
    const bend=paint.onBeforeCompile;if(taper)paint.onBeforeCompile=(shader,renderer)=>{bend.call(paint,shader,renderer);shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n      if(fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))>smoothstep(2.6,5.,length(vViewPosition)))discard;');};
    paint.customProgramCacheKey=()=>'cloth-'+wide+'-'+taper;
    const mesh=new T.Mesh(shape,paint);mesh.castShadow=true;return mesh;
  }
  /** A flag on its staff. */
  flag(colour=0xd63a2e) {
    const group=this.model('flag'),cloth=this.cloth(colour,.95,.56);
    cloth.position.set(.03,2.06,0);group.add(cloth);
    // All parts use the same sight line. Keep the marker visible beside the
    // player, but clear the complete silhouette when it crosses the camera.
    const at=new T.Vector3(),ray=new T.Vector3(),offset=new T.Vector3();
    group.traverse(node=>{
      if(!(node instanceof T.Mesh))return;
      if(node!==cloth){
        // The standard quest prop shader dithers independently per fragment.
        // Alpha stores glow in this GLB. Decode it before blending opacity.
        node.material=painted(node.material.clone(),{},{},'flag-staff');
        this.cloths.push(node.material);
      }
      const paint=node.material as T.Material;
      paint.transparent=true;paint.depthWrite=false;paint.forceSinglePass=true;
      node.onBeforeRender=(_renderer,_scene,camera)=>{
        at.setFromMatrixPosition(group.matrixWorld);
        ray.subVectors(this.petAt,camera.position);ray.y=0;
        offset.subVectors(at,camera.position);offset.y=0;
        const length=ray.length();ray.divideScalar(Math.max(.001,length));
        const along=offset.dot(ray),side=offset.addScaledVector(ray,-along).length();
        const inFront=1-T.MathUtils.smoothstep(along-length,.04,.62);
        const across=1-T.MathUtils.smoothstep(side,.46,.93);
        paint.opacity=T.MathUtils.smoothstep(camera.position.distanceTo(at),2.8,4.6)*(1-inFront*across);
      };
    });
    return group;
  }
  /** What was not needed goes away before the finale. */
  tidy() {for(const item of this.items)if(!item.placed&&!item.held){this.burst({x:item.rest.x,y:item.rest.y+.4,z:item.rest.z},5,[0xffffff,0xffe9a8],.8,1.6);item.object.visible=false;}}
  /** Set down just here, to be fetched again. */
  drop(item:Item,at:Spot) {
    if(this.carried===item)this.carried=undefined;
    item.held=item.placed=false;item.busy=true;item.rest=at;
    this.fly(item.object,at,.3,.3,()=>{item.busy=false;});
  }
  put(item:Item,at:Spot,then?:()=>void,lift=.6) {
    if(this.carried===item)this.carried=undefined;
    item.held=false;item.placed=true;item.busy=true;
    this.fly(item.object,at,.38,lift,()=>{item.busy=false;then?.();});
  }
  fly(object:T.Object3D,to:Spot,seconds:number,lift:number,done?:()=>void) {
    const from=object.position.clone();
    this.tween(seconds,t=>{const k=ease(t);object.position.set(from.x+(to.x-from.x)*k,from.y+(to.y-from.y)*k+lift*4*t*(1-t),from.z+(to.z-from.z)*k);},done);
  }
  tween(seconds:number,step:(t:number)=>void,done?:()=>void) {
    if(this.reduced)seconds=Math.min(seconds,.15);
    step(0);this.tweens.add({left:seconds,span:seconds,step,done});
  }
  after(seconds:number,then:()=>void) {this.tweens.add({left:seconds,span:seconds,step:()=>{},done:then});}

  burst(at:Spot,count:number,colours:readonly number[],speed=3,up=3.2) {
    const c=new T.Color();
    for(let k=0;k<(this.reduced?Math.ceil(count/3):count);k++){
      const i=this.spark.next++%300,a=Math.random()*Math.PI*2,v=speed*(.35+.65*Math.random());
      this.spark.at.set([at.x,at.y,at.z],i*3);this.spark.speed.set([Math.cos(a)*v,up*(.4+.8*Math.random()),Math.sin(a)*v],i*3);
      c.set(colours[k%colours.length]);this.spark.tone.set([c.r,c.g,c.b],i*3);this.spark.life[i]=1;
    }
    (this.sparks.geometry.getAttribute('tone') as T.BufferAttribute).needsUpdate=true;
  }
  /** Three crossed sheets that lick upwards. */
  fire(scale=1) {
    this.flame??=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms:{clock:this.clock},
      vertexShader:'uniform float clock;varying vec2 vUv;varying float id,close;void main(){vUv=uv;vec3 at=(modelMatrix*vec4(0.,0.,0.,1.)).xyz;close=smoothstep(4.2,7.4,distance(at,cameraPosition));id=at.x*1.7+at.z*2.3;vec3 p=position;float k=uv.y*uv.y;p.x+=k*.16*sin(clock*6.+id+uv.y*4.);p.z+=k*.12*cos(clock*5.+id+uv.y*3.);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
      fragmentShader:`uniform float clock;varying vec2 vUv;varying float id,close;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
        void main(){vec2 p=vec2(vUv.x*2.-1.,vUv.y);float f=n(vec2(p.x*2.4+id,p.y*3.-clock*2.8))*.6+n(vec2(p.x*5.+id,p.y*6.-clock*5.))*.4;
        float body=1.-smoothstep(.0,.55,abs(p.x)/(1.05-p.y*.92)+p.y*.35-(f-.5)*.95),a=body*smoothstep(0.,.07,p.y)*(1.-p.y);
        vec3 c=mix(vec3(1.,.20,.02),vec3(1.,.72,.22),smoothstep(.1,.7,a));c=mix(c,vec3(1.,.96,.72),smoothstep(.55,.95,a));gl_FragColor=vec4(c*a*1.25*close,1.);}`});
    const group=new T.Group(),sheet=new T.PlaneGeometry(1,1.5,1,6).translate(0,.75,0);
    for(let k=0;k<3;k++){const m=new T.Mesh(sheet,this.flame);m.rotation.y=k*Math.PI/3;m.renderOrder=5;group.add(m);}
    group.scale.setScalar(scale);return group;
  }

  private readonly ride={x:0,z:0,speed:0,stride:0,pitch:0,tilt:0};
  /** Balanced on the head: it rides the steps, hangs back when the pet sets off and nods when it stops. */
  private carry(item:Item,pet:PetState,dt:number) {
    const l=this.ride,step=Math.hypot(pet.x-l.x,pet.z-l.z),speed=dt>0&&step<2?Math.min(9,step/dt):l.speed,gain=dt>0?(speed-l.speed)/dt:0;
    l.x=pet.x;l.z=pet.z;l.speed+=(speed-l.speed)*(1-Math.exp(-dt*12));l.stride+=dt*(3.2+l.speed*2.6);
    const pace=this.reduced?0:Math.min(1,l.speed/5);
    l.tilt+=((-l.pitch*70-l.tilt*9)-Math.max(-14,Math.min(14,gain))*1.6)*dt;l.pitch=Math.max(-.34,Math.min(.34,l.pitch+l.tilt*dt));
    const crown=pet.crown??{y:pet.height*.85,z:0},sin=Math.sin(pet.heading),cos=Math.cos(pet.heading),o=item.object;
    o.position.set(pet.x+sin*crown.z,pet.y+crown.y-.035+Math.abs(Math.sin(l.stride))*.075*pace,pet.z+cos*crown.z);
    if(o.rotation.order!=='YXZ')o.rotation.order='YXZ';o.rotation.set(this.reduced?0:l.pitch,pet.heading,Math.sin(l.stride)*.075*pace);
  }
  /** While something is being shown, whatever stands between it and the camera shrinks out of the way. */
  aside=false;
  private readonly ndc=new T.Vector3();
  update(time:number,dt:number,pet:PetState,camera:T.PerspectiveCamera,view:{height:number;ratio:number},near:Usable|undefined) {
    const s=time/1000,high=view.height;this.clock.value=s;
    this.petAt.set(pet.x,pet.y,pet.z);
    for(const tween of [...this.tweens]){
      tween.left-=dt;tween.step(Math.min(1,1-tween.left/tween.span));
      if(tween.left<=0){this.tweens.delete(tween);tween.done?.();}
    }
    for(const item of this.items){
      item.shake=Math.max(0,item.shake-dt*1.6);
      if(item.bulk){
        const lies=!item.held&&!item.placed&&!item.busy&&item.object.visible,clear=Math.hypot(pet.x-item.rest.x,pet.z-item.rest.z)>item.bulk+.5;
        if(lies!==item.blocks&&(!lies||clear)){item.blocks=lies;this.solid?.('item-'+item.key,lies?{...item.rest,r:item.bulk,h:1}:undefined);}
      }
      const waiting=!item.held&&!item.placed&&item.object.visible,at=item.object.position,wanted=waiting&&near&&Math.hypot(near.at().x-at.x,near.at().z-at.z)<.05?1.16:1;
      const inWay=this.aside&&waiting&&camera.position.distanceTo(at)<Math.hypot(camera.position.x-pet.x,camera.position.z-pet.z)+4.5;
      item.grown+=((inWay?.001:wanted)-item.grown)*(1-Math.exp(-dt*12));item.object.scale.setScalar(item.scale*item.grown);
      item.disc.visible=waiting&&item.grown>.6;if(waiting&&item.disc.userData.at!==item.rest){item.disc.userData.at=item.rest;item.disc.position.set(item.rest.x,item.rest.y+.06,item.rest.z);this.hug(item.disc,item.rest);}
      if(waiting&&!item.busy&&!item.still&&!this.reduced){at.y=item.rest.y+.16+.07*Math.sin(s*2.4+item.rest.x*3);if(!item.shake)item.object.rotation.y+=dt*.9;}
      if(waiting&&item.faces){const want=Math.atan2(camera.position.x-at.x,camera.position.z-at.z),turn=Math.atan2(Math.sin(want-item.object.rotation.y),Math.cos(want-item.object.rotation.y));item.object.rotation.y+=turn*(1-Math.exp(-dt*4));}
      if(waiting&&!item.shake){const r=item.object.rotation,k=Math.exp(-dt*10);r.x*=k;r.z*=k;}
      if(item.held){
        this.carry(item,pet,dt);
      } else if(item.shake)item.object.rotation.z=.16*Math.sin(item.shake*24)*item.shake;
      if(item.label){const p=item.object.position;item.label.visible=item.object.visible&&!item.label.userData.off&&item.grown>.6&&!(this.aside&&waiting);item.label.position.set(p.x,p.y+item.size+.42,p.z);}
    }
    // Plates keep much the same size on the screen however near they are, let the pet be seen through them, and fade with distance.
    const css=Math.max(1,high/view.ratio),lens=2*Math.tan(camera.fov*Math.PI/360),eye=this.ndc.set(pet.x,pet.y+pet.height*.5,pet.z),petFar=camera.position.distanceTo(eye),self=eye.clone().project(camera);
    for(const label of this.labels){
      const far=camera.position.distanceTo(label.position),px=label.userData.size*(css<260?23:css<480?32:39)*Math.max(.62,Math.min(1.12,(10/far)**.45)),size=px/css*far*lens;
      label.scale.set(size*label.material.map!.userData.aspect,size,1);
      const tooNear=label.userData.beyond?Math.max(0,Math.min(1,(far-label.userData.beyond)/2)):1;
      const p=this.ndc.copy(label.position).project(camera),over=Math.abs(p.x-self.x)*camera.aspect<.30&&Math.abs(p.y-self.y)<.22,before=over&&(far<petFar-.4||label.userData.shy);
      label.material.opacity=Math.max(0,Math.min(1,(label.userData.reach??46)/8-far/8))*(label.userData.fade??1)*tooNear*(before?label.userData.shy?.12:.3:1);
    }
    this.liquid.update(dt);this.earth.update(dt);this.coins.update(dt);
    for(const w of this.waves){if(w.age>=1)continue;w.age=Math.min(1,w.age+dt*1.5);const k=1-(1-w.age)**3;w.mesh.scale.setScalar(Math.max(.01,w.size*k));w.mesh.material.opacity=.9*(1-w.age);w.mesh.visible=w.age<1;}
    this.showWay(s,camera.position);
    this.ring.visible=!!near&&!near.quiet;
    if(near){const at=near.at();this.ring.position.set(at.x,pet.y+.11,at.z);this.hug(this.ring,at);this.ring.scale.setScalar(1+(this.reduced?0:.08*Math.sin(s*5)));}
    const {at,speed,life}=this.spark;let alive=false;
    for(let i=0;i<300;i++){
      if(life[i]<=0)continue;
      alive=true;life[i]-=dt*.85;speed[i*3+1]-=dt*6.5;
      for(let k=0;k<3;k++)at[i*3+k]+=speed[i*3+k]*dt;
    }
    this.sparks.visible=alive;
    if(alive){(this.sparks.material as T.ShaderMaterial).uniforms.high.value=high;for(const n of ['position','life'])(this.sparks.geometry.getAttribute(n) as T.BufferAttribute).needsUpdate=true;}
  }
  /** Clears what one quest set out. What it changed in the town belongs to the town, and stays. */
  clear() {
    this.carried=undefined;this.onCarry=undefined;
    for(const item of this.items){if(item.blocks)this.solid?.('item-'+item.key);this.uncarve(item.object);item.object.removeFromParent();item.disc.removeFromParent();this.unlabel(item.label);}
    this.items=[];this.usables.clear();this.lead([]);this.liquid.hide();this.aside=false;this.earth.clear();this.coins.clear();
  }
  release() {
    this.clear();for(const label of [...this.labels])this.unlabel(label);
    for(const row of this.rows.splice(0))row.dispose();
    for(const shape of this.lesser.splice(0))shape.dispose();
    for(const nodes of this.shapes.values())for(const node of nodes)node.traverse(n=>{if(n instanceof T.Mesh)n.geometry.dispose();});
    this.materials.forEach(m=>m.dispose());this.flame?.dispose();
    this.liquid.release();this.earth.release();this.coins.release();this.cloths.forEach(m=>m.dispose());this.discs.dispose();this.discPaint.forEach(m=>m.dispose());
    for(const root of [this.trail,this.arrow,...this.waves.map(w=>w.mesh)])root.traverse(n=>{if(n instanceof T.Mesh){n.geometry.dispose();(n.material as T.Material).dispose();}});
    this.ring.geometry.dispose();(this.ring.material as T.Material).dispose();this.sparks.geometry.dispose();(this.sparks.material as T.Material).dispose();
    this.scene.remove(this.group);
  }
}
