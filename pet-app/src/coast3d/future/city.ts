import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { disposeGroup } from '../../coast/scenery';
import type { AssetId } from '../assets';
import { FADES } from '../fade';
import { FUTURE_CITY, type Point } from '../island';
import type { ModelFetch } from '../model-fetch';
import { groundGrid, loadRealmModel, NO_GROUND, shiftGraph, worldSurface } from '../realms/realm';
import { SEA_VIEW } from '../terrain';
import type { IslandCollider } from '../world';
import { FutureFinishes, loadFutureSurfaces } from './finishes';
import modelUrl from './models/future.glb?url';
import farUrl from './models/future-far.glb?url';

const ORIGIN={x:FUTURE_CITY[0],y:0,z:FUTURE_CITY[1]} as const;
type Extras={robots:[number,number,number][];cars:[number,number,number][];solid:[number,number,number][];gate:number;deck:number;star:[number,number,number];screen:[number,number,number];
  track:{r:number;y:number;start:number;end:number};trees:[AssetId,number,number,number,number,number][]};
export type Berth={at:Point;y:number;yaw:number};

/** Text on a lit screen: a title, a line under it, and a frame, in the city's own colours. */
function slide(context:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,{title,sub,icon,hue}:{title:string;sub?:string;icon?:string;hue:string}) {
  const back=context.createLinearGradient(x,y,x+w,y+h);back.addColorStop(0,'#071a33');back.addColorStop(1,'#12325c');
  context.fillStyle=back;context.fillRect(x,y,w,h);
  context.strokeStyle=hue;context.lineWidth=Math.max(3,h*.014);context.strokeRect(x+h*.04,y+h*.04,w-h*.08,h-h*.08);
  context.textAlign='center';context.textBaseline='middle';context.shadowColor=hue;context.shadowBlur=h*.06;
  const font=(px:number)=>`800 ${px}px "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif`;
  const fit=(text:string,px:number,most:number)=>{context.font=font(px);const wide=context.measureText(text).width;if(wide>most)context.font=font(px*most/wide);};
  const tall=h/w>.6;
  if(icon){context.font=font(tall?h*.30:h*.4);context.fillText(icon,x+w/2,y+h*.31);}
  context.fillStyle='#f2fbff';fit(title,tall?h*.17:h*.46,w*.84);context.fillText(title,x+w/2,y+h*(icon?.62:sub?.42:.5));
  if(sub){context.shadowBlur=0;context.fillStyle=hue;fit(sub,tall?h*.085:h*.17,w*.82);context.fillText(sub,x+w/2,y+h*(icon?.80:.76));}
}
function screenMaterial(map:T.Texture,slides:number,clock:{value:number}) {
  return new T.ShaderMaterial({uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),map:{value:map},clock,dark:SEA_VIEW.dark},fog:true,
    vertexShader:`varying vec2 vUv;\n#include <common>\n#include <fog_pars_vertex>\nvoid main(){vUv=uv;vec4 mvPosition=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}`,
    fragmentShader:`uniform sampler2D map;uniform float clock,dark;varying vec2 vUv;\n#include <common>\n#include <fog_pars_fragment>
      vec3 page(float i){return texture2D(map,vec2(vUv.x,(vUv.y+${slides}.-1.-mod(i,${slides}.))/${slides}.)).rgb;}
      void main(){float t=clock/5.,f=fract(t),i=floor(t);
        vec3 c=${slides>1?'mix(page(i),page(i+1.),smoothstep(0.,1.,(f-.9)*10.+ (vUv.x-.5)*2.*(1.-abs(f-.95)*20.)*.5))':'page(0.)'};
        c*=.94+.06*sin(vUv.y*260.+clock*3.);c+=vec3(.10,.28,.36)*smoothstep(.03,.0,abs(vUv.y-fract(clock*.11)))*.5;
        gl_FragColor=vec4(c*(1.05+.45*dark),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`});
}

/** The Future City: a platform in the bay, walked on like the rest of the town. */
export class FutureCity {
  readonly group=new T.Group();
  readonly far=new T.Group();
  readonly surfaces:T.BufferGeometry[]=[];
  boxes:IslandCollider[]=[];
  /** What a robot cannot walk through: towers, the gate, the bridge. x, z, radius, and how high it stands. */
  solid:[number,number,number,number?][]=[];
  /** The raised line, for whoever flies (rides/driver.ts). */
  get rail(){const t=this.track;return t&&{x:ORIGIN.x,z:ORIGIN.z,r:t.r,y:t.y,runs:(bearing:number)=>{const a=T.MathUtils.euclideanModulo(T.MathUtils.radToDeg(this.gate-bearing),360);return a>t.start-4&&a<t.end+4;}};}
  robots:Berth[]=[];
  cars:Berth[]=[];
  private floor:(x:number,z:number)=>number=()=>NO_GROUND;
  private readonly clock={value:0};
  private finishes?:FutureFinishes;
  private orbits:T.Object3D[]=[];
  private readonly train:T.Object3D[]=[];
  private pods:T.InstancedMesh[]=[];
  private track?:Extras['track'];
  private gate=0;
  private halo?:T.Sprite;
  private readonly owned:{dispose():void}[]=[];
  private readonly pose=new T.Object3D();
  private readonly pet={value:new T.Vector3(1e5,0,0)};
  private releaseTrees?:()=>void;
  private close=true;
  constructor(private readonly compact:boolean,private readonly reduced:boolean,private readonly zh:boolean) {this.group.name='future-city';this.far.name='future-city-afar';}

  /** Height of the platform, its bridge and ramp; NO_GROUND anywhere else. */
  ground=(x:number,z:number)=>this.floor(x,z);

  async load(scene:T.Scene, load:ModelFetch, treeLoad:ModelFetch, signal:AbortSignal, mirror:()=>T.Texture|undefined) {
    const [model,{scene:afar},surfaces]=await Promise.all([loadRealmModel(modelUrl,load,ORIGIN),load(new GLTFLoader(),farUrl),loadFutureSurfaces(this.compact)]);
    const drop=()=>{disposeGroup(model.root);disposeGroup(afar);for(const s of surfaces)for(const m of s.maps)m.dispose();};
    if(signal.aborted){drop();return;}
    const extras=model.root.userData as unknown as Extras, world=([x,z]:readonly [number,number,...number[]]):Point=>[x+ORIGIN.x,z+ORIGIN.z];
    this.boxes=shiftGraph(model.graph,ORIGIN).boxes;
    this.surfaces.push(...model.walk.map(worldSurface));
    this.floor=await groundGrid(this.surfaces,[ORIGIN.x-57,ORIGIN.z-82,ORIGIN.x+68,ORIGIN.z+57]);
    this.robots=extras.robots.map(([x,z,yaw])=>({at:world([x,z]),y:extras.deck+.16,yaw}));
    this.cars=extras.cars.map(([x,z,yaw])=>({at:world([x,z]),y:extras.deck+.06,yaw}));
    this.solid=extras.solid.map(([x,z,r])=>[x+ORIGIN.x,z+ORIGIN.z,r,r<2?17:r<6?11:0]);
    this.track=extras.track;this.gate=extras.gate;
    // A robot is wider than the bridge, so it wades beside it.
    for(let r=54;r<=92;r+=3)this.solid.push([ORIGIN.x+Math.sin(this.gate)*r,ORIGIN.z+Math.cos(this.gate)*r,2.4,r<58?17.5:10]);
    const finishes=this.finishes=new FutureFinishes(surfaces,mirror(),this.clock), dress=(mesh:T.Mesh,name:string)=>{mesh.material=finishes.kinds.get(name.split('@')[1]??'')??finishes.kinds.get('')!;};

    // Things that move keep their own shape; the rest is joined, one mesh for each surface and side of the city.
    const merged=new Map<string,T.BufferGeometry[]>(), across=[Math.cos(this.gate),-Math.sin(this.gate)] as const, podParts:T.Mesh[]=[], trainParts=new Map<string,T.Mesh[]>();
    for(const mesh of model.solids){
      const name=mesh.parent!.name, part=name.split('@')[0];
      dress(mesh,name);
      if(part.startsWith('orbit-')){mesh.castShadow=false;this.orbits.push(mesh.parent!);continue;}
      if(part==='pod'){podParts.push(mesh);continue;}
      if(part.startsWith('train-')){trainParts.get(part)?.push(mesh)??trainParts.set(part,[mesh]);continue;}
      const geometry=mesh.geometry, source=geometry.getAttribute('position'), at=new Float32Array(source.count*3), p=new T.Vector3();
      for(let i=0;i<source.count;i++)p.fromBufferAttribute(source,i).applyMatrix4(mesh.matrixWorld).toArray(at,i*3);
      // How high each tower stands, for whoever flies over it.
      if(part.startsWith('tower-'))for(const tower of this.solid)if(tower[2]>6)for(let i=0;i<at.length;i+=3)if(at[i+1]>tower[3]!&&Math.hypot(at[i]-tower[0],at[i+2]-tower[1])<tower[2]+1.5)tower[3]=at[i+1];
      geometry.setAttribute('position',new T.BufferAttribute(at,3));
      geometry.computeBoundingSphere();
      const c=geometry.boundingSphere!.center, side=/^(tower|walks)/.test(part)?((c.x-ORIGIN.x)*across[0]+(c.z-ORIGIN.z)*across[1]>0?'a':'b'):'';
      const flat=/^(walk-|lines|rail)/.test(part), key=(name.split('@')[1]??'')+'|'+side+'|'+(flat?'flat':'');
      merged.get(key)?.push(geometry)??merged.set(key,[geometry]);
    }
    for(const [key,list] of merged){
      const [kind,side,flat]=key.split('|');
      for(const g of list)for(const name of Object.keys(g.attributes))if(!['position','normal','color','uv'].includes(name))g.deleteAttribute(name);
      for(const g of list)if(!g.getAttribute('uv'))g.setAttribute('uv',new T.BufferAttribute(new Int16Array(g.getAttribute('position').count*2),2));
      const joined=mergeGeometries(list);
      if(!joined)throw Error('Future City parts do not match: '+key);
      list.forEach(g=>g.dispose());
      const mesh=new T.Mesh(joined,finishes.kinds.get(kind)??finishes.kinds.get('')!);
      mesh.name='future-'+(kind||'plain')+side;mesh.castShadow=!flat&&kind!=='road';mesh.receiveShadow=true;mesh.matrixAutoUpdate=false;
      this.group.add(mesh);
    }
    for(const orbit of this.orbits){this.group.attach(orbit);}
    for(const prop of model.props){dress(prop,prop.name);prop.castShadow=!this.compact;prop.receiveShadow=true;prop.computeBoundingSphere();this.group.attach(prop);}
    const inMotion=new T.Group();inMotion.name='future-traffic';this.group.add(inMotion);
    // Nose, two cars and a nose the other way about.
    for(const [part,turned] of [['train-nose',false],['train-car',false],['train-car',false],['train-nose',true]] as const){
      const car=new T.Group(), shell=new T.Group();
      for(const mesh of trainParts.get(part)??[]){const copy=new T.Mesh(mesh.geometry,mesh.material);copy.position.copy(mesh.position);copy.scale.copy(mesh.scale);copy.receiveShadow=true;shell.add(copy);}
      shell.rotation.y=turned?Math.PI:0;car.add(shell);inMotion.add(car);this.train.push(car);
    }
    const flights=this.compact?7:12;
    for(const mesh of podParts){
      const geometry=mesh.geometry.clone();mesh.updateMatrix();
      const source=geometry.getAttribute('position'), at=new Float32Array(source.count*3), p=new T.Vector3();
      for(let i=0;i<source.count;i++)p.fromBufferAttribute(source,i).applyMatrix4(mesh.matrix).toArray(at,i*3);
      geometry.setAttribute('position',new T.BufferAttribute(at,3));
      const many=new T.InstancedMesh(geometry,mesh.material as T.Material,flights);many.frustumCulled=false;many.name='future-pods';
      mesh.geometry.dispose();this.pods.push(many);inMotion.add(many);
    }
    this.signs(extras);
    this.group.add(this.glint(extras.star));
    afar.position.set(ORIGIN.x,ORIGIN.y,ORIGIN.z);
    afar.traverse(node=>{if(node instanceof T.Mesh){(node.material as T.Material).dispose();node.material=finishes.far.get(node.parent!.name.split('@')[1]??'')??finishes.far.get('')!;node.castShadow=node.receiveShadow=false;}});
    this.far.add(afar);this.far.visible=false;
    const {planting}=await import('../realms/olympus');
    const garden=await planting(extras.trees.map(([id,x,y,z,yaw,s])=>[id,x+ORIGIN.x,y,z+ORIGIN.z,yaw,s]),treeLoad,this.compact,this.pet);
    garden.group.name='future-garden';this.group.add(garden.group);this.releaseTrees=garden.release;
    if(signal.aborted){this.release();return;}
    this.group.updateMatrixWorld(true);this.far.updateMatrixWorld(true);
    scene.add(this.group,this.far);
  }

  private signs(extras:Extras) {
    const zh=this.zh, make=(w:number,h:number,slides:Parameters<typeof slide>[5][])=>{
      const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h*slides.length;
      const context=canvas.getContext('2d')!;slides.forEach((s,i)=>slide(context,0,h*i,w,h,s));
      const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=this.compact?2:8;this.owned.push(map);
      const material=screenMaterial(map,slides.length,this.clock);this.owned.push(material);return material;
    };
    const plate=(material:T.Material,w:number,h:number,x:number,y:number,z:number,yaw:number)=>{
      const geometry=new T.PlaneGeometry(w,h), mesh=new T.Mesh(geometry,material);
      mesh.position.set(x+ORIGIN.x,y,z+ORIGIN.z);mesh.rotation.y=yaw;mesh.name='future-screen';this.group.add(mesh);
    };
    // Over the gate, read from both ways.
    const name=make(this.compact?512:1024,this.compact?120:240,[{title:zh?'未 來 之 城':'FUTURE CITY',sub:zh?'FUTURE CITY · 歡迎光臨':'WELCOME TO MOONBAY',hue:'#5fe6ff'}]);
    const [gx,gz]=[Math.sin(this.gate)*50.6,Math.cos(this.gate)*50.6];
    for(const s of [0,1]){const yaw=this.gate+s*Math.PI;plate(name,8,1.86,gx+Math.sin(yaw)*.2,extras.deck+10.3,gz+Math.cos(yaw)*.2,yaw);}
    const show=make(this.compact?384:768,this.compact?440:880,[
      {title:zh?'機械人基地':'ROBOT BASE',sub:zh?'登上機械人，一起飛上天空':'Climb in and take to the sky',icon:'🤖',hue:'#ff8ad6'},
      {title:zh?'環城大道':'RING ROAD',sub:zh?'三部跑車，一人一部':'Three cars, one driver each',icon:'🏎️',hue:'#ffd166'},
      {title:zh?'未來之城':'FUTURE CITY',sub:zh?'今天也是探索的好日子':'A fine day to explore',icon:'🐾',hue:'#5fe6ff'}]);
    const [sx,sz,yaw]=extras.screen;
    plate(show,8.2,9.6,sx+Math.sin(yaw)*5.02,extras.deck+13.6,sz+Math.cos(yaw)*5.02,yaw);
  }
  /** Light round the star on the spire, where no glow pass draws one. */
  private glint([x,y,z]:readonly [number,number,number]) {
    const size=64, canvas=document.createElement('canvas');canvas.width=canvas.height=size;
    const context=canvas.getContext('2d')!, g=context.createRadialGradient(32,32,2,32,32,32);
    g.addColorStop(0,'rgba(190,248,255,.95)');g.addColorStop(.25,'rgba(90,220,255,.42)');g.addColorStop(1,'rgba(60,150,255,0)');
    context.fillStyle=g;context.fillRect(0,0,size,size);
    const map=new T.CanvasTexture(canvas), material=new T.SpriteMaterial({map,transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:false});
    this.owned.push(map,material);
    const halo=this.halo=new T.Sprite(material);halo.position.set(x+ORIGIN.x,y,z+ORIGIN.z);halo.scale.setScalar(22);halo.name='future-halo';halo.renderOrder=4;
    return halo;
  }

  /** What a diver swims round: the platform's foot, down to the sea bed. */
  readonly foot:IslandCollider={x:ORIGIN.x,z:ORIGIN.z,y:-16,w:97,d:97,h:20,yaw:0,shape:'round'};

  /** `height` is the pet's own; the city is drawn in full from as far off as the device can afford, and by its likeness beyond. */
  update({time,eye,pet,overview,under,level=0}:{time:number;eye:T.Vector3;pet:{x:number;y:number;z:number};overview:boolean;under:boolean;level?:number}) {
    if(!this.finishes)return false;
    const t=this.clock.value=this.reduced?0:time/1000, away=Math.hypot(eye.x-ORIGIN.x,eye.z-ORIGIN.z,eye.y*.6);
    const reach=level>0?118-(level-1)*9:this.compact?118:140;
    const was=this.close;
    // Under water only the foot of the platform can be made out, and only from close by.
    this.close=overview?true:away<(under?100:this.close?reach+9:reach);
    const now=overview||under||was===this.close&&!FADES.changing(this.far);
    // As with the sky city, only the light likeness goes through a door: the city itself stays opaque.
    FADES.set(this.far,!this.close&&!under,0,now);
    this.group.visible=this.close||!now&&FADES.share(this.far)<1;
    this.pet.value.set(overview?1e5:pet.x,pet.y+.7,pet.z);
    if(!this.group.visible)return was!==this.close;
    this.orbits.forEach((o,i)=>{const k=Number(o.name.match(/\d/)?.[0]??i);o.rotation.set(Math.sin(t*(.23+.05*k)+k*2.1)*.9,t*(.5-.12*k),Math.cos(t*(.19+.04*k)+k)*.7);});
    if(this.halo)this.halo.material.opacity=(.42+.5*SEA_VIEW.dark.value)*(.9+.1*Math.sin(t*2.2));
    this.runTrain(t);this.runPods(t);
    return was!==this.close;
  }
  /** To one end of the line, a stop, and back. */
  private runTrain(t:number) {
    const {r,y,start,end}=this.track!, trip=34, stop=6, phase=(t+9)%((trip+stop)*2), back=phase>=trip+stop, k=Math.min(1,(back?phase-trip-stop:phase)/trip);
    const ease=k*k*(3-2*k), inset=13, go=back?1-ease:ease, middle=start+inset+(end-start-inset*2)*go;
    this.train.forEach((car,i)=>{
      const a=this.gate-T.MathUtils.degToRad(middle+(1.5-i)*5.95);
      car.position.set(ORIGIN.x+Math.sin(a)*r,y,ORIGIN.z+Math.cos(a)*r);
      car.rotation.y=a-Math.PI/2;
    });
  }
  private runPods(t:number) {
    const {pose}=this, n=this.pods[0]?.count??0;
    for(let i=0;i<n;i++){
      const lane=i%3, way=lane===1?-1:1, r=[34,50,66][lane]+3*Math.sin(i*2.4), a=way*t*(8.5/r)+i*2.399, y=[33,43,27][lane]+2.6*Math.sin(t*.31+i*1.7);
      pose.position.set(ORIGIN.x+Math.sin(a)*r,y+4,ORIGIN.z+Math.cos(a)*r);
      pose.rotation.set(0,a+way*Math.PI/2,way*-.16,'YXZ');pose.updateMatrix();
      for(const mesh of this.pods)mesh.setMatrixAt(i,pose.matrix);
    }
    for(const mesh of this.pods)mesh.instanceMatrix.needsUpdate=true;
  }
  release() {
    this.releaseTrees?.();this.group.removeFromParent();this.far.removeFromParent();
    disposeGroup(this.group);disposeGroup(this.far);for(const item of this.owned)item.dispose();for(const s of this.surfaces)s.dispose();
    this.finishes?.release();
  }
}
