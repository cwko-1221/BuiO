import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { ModelFetch } from '../model-fetch';
import type { Finishes } from '../realms/finishes';
import { carryLamp, painted } from '../realms/paint';
import type { RealmId } from '../realms/realm';
import modelUrl from '../realms/models/deeds.glb?url';
import type { Words } from './content';

export type Spot={x:number;y:number;z:number};
export type Place=RealmId|null;
/** Something within reach that the interact button can do. */
export interface Usable{at:()=>Spot;reach:number;verb:Words;ready?:()=>boolean;act:()=>void}
export interface Item{key:string;object:T.Group;home:Spot;label?:T.Sprite;name:Words;held:boolean;placed:boolean;busy:boolean;shake:number;size:number}
export interface PetState{x:number;y:number;z:number;heading:number;height:number;place:Place}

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
  private flame?:T.ShaderMaterial;
  items:Item[]=[];
  constructor(private readonly scene:T.Scene,private readonly t:(zh:string,en:string)=>string,private readonly reduced:boolean) {
    this.group.name='deeds';scene.add(this.group);
    this.ring=new T.Mesh(new T.RingGeometry(.62,.78,40).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0xffe08a,transparent:true,opacity:.9,depthWrite:false,fog:false,toneMapped:false}));
    this.ring.visible=false;this.ring.renderOrder=4;this.group.add(this.ring);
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
      const maps=finishes?.maps.get(kind),shiny=/gold|bronze|marble|shell/.test(kind);
      material=painted(new T.MeshStandardMaterial({name:kind?'Deed '+kind:'Deed plaster',roughness:kind?1:.52,...(maps?{map:maps[0],normalMap:maps[1],roughnessMap:maps[2],metalnessMap:maps[2],metalness:1,normalScale:new T.Vector2(.8,.8)}:{}),
        ...(finishes&&(shiny||!kind)?{envMap:finishes.mirror,envMapIntensity:/gold|bronze/.test(kind)?.75:.22}:{}),side:/shell|^$/.test(kind)?T.DoubleSide:T.FrontSide}),{},{glow:'1.'},'deed-'+kind);
      this.materials.push(material);made.set(kind,material);return material;
    };
    for(const node of [...scene.children]){
      const [name,kind='']=node.name.split('@'),list=this.shapes.get(name)??[];
      node.traverse(child=>{if(child instanceof T.Mesh){(child.material as T.Material).dispose();child.material=dress(kind);child.castShadow=child.receiveShadow=true;}});
      list.push(node);this.shapes.set(name,list);
    }
    const all=new T.Group();for(const nodes of this.shapes.values())all.add(...nodes);
    carryLamp(all);
  }
  /** A copy of one of the models; its geometry and materials are shared. */
  model(name:string,scale=1) {
    const group=new T.Group();group.name='deed-'+name;
    for(const node of this.shapes.get(name)??[])group.add(node.clone(true));
    group.scale.setScalar(scale);return group;
  }
  geometryOf(name:string) {
    const node=this.shapes.get(name)?.[0];let mesh:T.Mesh|undefined;node?.traverse(n=>{if(n instanceof T.Mesh)mesh??=n;});
    return mesh;
  }
  add(object:T.Object3D,at:Spot,yaw=0) {object.position.set(at.x,at.y,at.z);object.rotation.y=yaw;this.group.add(object);return object;}

  /** A name plate that always faces the camera. */
  label(text:string,at:Spot,look:{size?:number;tone?:'paper'|'gold'|'blue'|'green'}={}) {
    const sprite=new T.Sprite(new T.SpriteMaterial({map:this.plate(text,look.tone??'paper'),transparent:true,depthWrite:false,fog:false,toneMapped:false}));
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
  unlabel(sprite?:T.Sprite) {if(!sprite)return;this.labels.delete(sprite);sprite.removeFromParent();sprite.material.map?.dispose();sprite.material.dispose();}

  // ---- things to use
  use(usable:Usable) {this.usables.add(usable);return usable;}
  unuse(usable?:Usable) {if(usable)this.usables.delete(usable);}
  nearest(pet:PetState) {
    let best:Usable|undefined,near=Infinity;
    for(const u of this.usables){
      if(u.ready&&!u.ready())continue;
      const at=u.at(),d=Math.hypot(at.x-pet.x,at.z-pet.z);
      if(d<u.reach&&d<near&&Math.abs(at.y-pet.y)<3.2){best=u;near=d;}
    }
    return best;
  }
  /** Something to pick up. It waits at home, rides over the pet's head, or stays where it has been put. */
  item(key:string,model:string|T.Group,name:Words,home:Spot,options:{scale?:number;label?:string;tone?:'paper'|'gold'|'blue'|'green';yaw?:number;size?:number;usable?:boolean}={}) {
    const object=typeof model==='string'?this.model(model,options.scale??1):model;
    this.add(object,home,options.yaw??0);
    const item:Item={key,object,home,name,held:false,placed:false,busy:false,shake:0,size:options.size??1,label:this.label(options.label??this.t(name.zh,name.en),home,{size:.8,tone:options.tone})};
    this.items.push(item);
    if(options.usable!==false)this.use({at:()=>item.object.position,reach:1.9,verb:{zh:'拿起',en:'Pick up'},ready:()=>!item.held&&!item.placed&&!item.busy,act:()=>this.pickUp(item)});
    return item;
  }
  pickUp(item:Item) {if(this.carried)this.sendHome(this.carried);item.held=true;this.carried=item;this.onCarry?.(item);}
  onCarry?:(item:Item)=>void;
  /** Back where it came from, with a little shake when it was the wrong thing. */
  sendHome(item:Item,wrong=false) {
    if(this.carried===item)this.carried=undefined;
    item.held=item.placed=false;item.busy=true;
    this.fly(item.object,item.home,.6,1.2,()=>{item.busy=false;if(wrong)item.shake=1;});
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
      vertexShader:'uniform float clock;varying vec2 vUv;varying float id;void main(){vUv=uv;vec3 at=(modelMatrix*vec4(0.,0.,0.,1.)).xyz;id=at.x*1.7+at.z*2.3;vec3 p=position;float k=uv.y*uv.y;p.x+=k*.16*sin(clock*6.+id+uv.y*4.);p.z+=k*.12*cos(clock*5.+id+uv.y*3.);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
      fragmentShader:`uniform float clock;varying vec2 vUv;varying float id;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
        void main(){vec2 p=vec2(vUv.x*2.-1.,vUv.y);float f=n(vec2(p.x*2.4+id,p.y*3.-clock*2.8))*.6+n(vec2(p.x*5.+id,p.y*6.-clock*5.))*.4;
        float body=1.-smoothstep(.0,.55,abs(p.x)/(1.05-p.y*.92)+p.y*.35-(f-.5)*.95),a=body*smoothstep(0.,.07,p.y)*(1.-p.y);
        vec3 c=mix(vec3(1.,.20,.02),vec3(1.,.72,.22),smoothstep(.1,.7,a));c=mix(c,vec3(1.,.96,.72),smoothstep(.55,.95,a));gl_FragColor=vec4(c*a*1.25,1.);}`});
    const group=new T.Group(),sheet=new T.PlaneGeometry(1,1.5,1,6).translate(0,.75,0);
    for(let k=0;k<3;k++){const m=new T.Mesh(sheet,this.flame);m.rotation.y=k*Math.PI/3;m.renderOrder=5;group.add(m);}
    group.scale.setScalar(scale);return group;
  }

  update(time:number,dt:number,pet:PetState,camera:T.PerspectiveCamera,high:number,near:Usable|undefined) {
    const s=time/1000;this.clock.value=s;
    for(const tween of [...this.tweens]){
      tween.left-=dt;tween.step(Math.min(1,1-tween.left/tween.span));
      if(tween.left<=0){this.tweens.delete(tween);tween.done?.();}
    }
    for(const item of this.items){
      item.shake=Math.max(0,item.shake-dt*1.6);
      if(item.held){
        item.object.position.set(pet.x,pet.y+pet.height+.16+(this.reduced?0:.04*Math.sin(s*4)),pet.z);item.object.rotation.y=pet.heading;
      } else if(item.shake)item.object.rotation.z=.16*Math.sin(item.shake*24)*item.shake;
      if(item.label){const p=item.object.position;item.label.visible=item.object.visible;item.label.position.set(p.x,p.y+item.size+.42,p.z);}
    }
    for(const label of this.labels){
      const far=camera.position.distanceTo(label.position),size=.40*label.userData.size*(.42+.58*Math.min(1,far/7)+Math.min(1.8,far/20));
      label.scale.set(size*label.material.map!.userData.aspect,size,1);
    }
    this.ring.visible=!!near;
    if(near){const at=near.at();this.ring.position.set(at.x,pet.y+.06,at.z);this.ring.scale.setScalar(1+(this.reduced?0:.08*Math.sin(s*5)));}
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
    for(const item of this.items){item.object.removeFromParent();this.unlabel(item.label);}
    this.items=[];this.usables.clear();
  }
  release() {
    this.clear();for(const label of [...this.labels])this.unlabel(label);
    for(const nodes of this.shapes.values())for(const node of nodes)node.traverse(n=>{if(n instanceof T.Mesh)n.geometry.dispose();});
    this.materials.forEach(m=>m.dispose());this.flame?.dispose();
    this.ring.geometry.dispose();(this.ring.material as T.Material).dispose();this.sparks.geometry.dispose();(this.sparks.material as T.Material).dispose();
    this.scene.remove(this.group);
  }
}
