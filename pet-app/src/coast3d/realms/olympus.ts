import * as T from 'three';
import { disposeGroup } from '../../coast/scenery';
import type { AssetId } from '../assets';
import { detectDeviceTier } from '../device';
import type { ModelFetch } from '../model-fetch';
import type { Finishes } from './finishes';
import { createIslandModelLoader } from '../world';
import { SEA_VIEW } from '../terrain';
import { painted, parted } from './paint';
import { groundGrid, inSmallSteps, loadRealmModel, pathFinder, joinStill, realmMapCamera, shiftGraph, SKY_ORIGIN, tiled, worldSurface, type Realm } from './realm';
import { distributeGrove, groveDoors, groveLevels } from '../grove-lod';
import { detailFor } from '../detail';
import { coarser, grain } from '../coarser';
import { FADES } from '../fade';
import modelUrl from './models/olympus.glb?url';

const trees=import.meta.glob<string>('../models/{gold-tree,pink-tree,green-tree,pine,shrub,lavender,hydrangea,daisy}.glb',{eager:true,query:'?url',import:'default'});

/** Cumulus drifting among the islands: soft lit puffs that one can fly straight through. */
export function cloudBank(count:number, clock:{value:number}) {
  const size=128, canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const context=canvas.getContext('2d')!, image=context.createImageData(size,size);
  const hash=(x:number,y:number)=>{const n=Math.sin(x*127.1+y*311.7)*43758.5453;return n-Math.floor(n);};
  const noise=(x:number,y:number)=>{const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g);return (hash(i,j)*(1-u)+hash(i+1,j)*u)*(1-v)+(hash(i,j+1)*(1-u)+hash(i+1,j+1)*u)*v;};
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size*2-1,v=y/size*2-1,r=Math.hypot(u,v),n=noise(x*.06,y*.06)*.5+noise(x*.13+9,y*.13)*.3+noise(x*.29,y*.29+5)*.2;
    const density=Math.max(0,Math.min(1,(1-r)*1.9-(1-n)*.95)), i=(y*size+x)*4;
    image.data[i]=image.data[i+1]=image.data[i+2]=Math.round(255*(.72+.28*n));image.data[i+3]=Math.round(255*density*density*(3-2*density));
  }
  context.putImageData(image,0,0);
  const map=new T.CanvasTexture(canvas), quad=new T.PlaneGeometry(1,1), geometry=new T.InstancedBufferGeometry();
  geometry.index=quad.index;geometry.setAttribute('position',quad.getAttribute('position'));geometry.setAttribute('uv',quad.getAttribute('uv'));
  const at=new Float32Array(count*4), look=new Float32Array(count*3);
  let heap=0;
  // Heaps of seven to ten puffs: wide below, rounded above.
  const random=(()=>{let s=77;return ()=>(s=(s*16807)%2147483647)/2147483647;})();
  let cx=0,cy=0,cz=0,w=0,left=0;
  for(let i=0;i<count;i++){
    if(!left){
      const a=random()*Math.PI*2,d=24+78*Math.sqrt(random());
      cx=80+Math.cos(a)*d;cz=76+Math.sin(a)*d*.86;cy=-8-random()*17;w=9+random()*13;left=7+Math.floor(random()*4);heap++;
      // Keep the front of the arrival and the way up from the square clear.
      if(Math.hypot(cx-85,cz-147)<15)cx+=30;
    }
    left--;
    const t=random()*2-1,up=(1-t*t)*random();
    at.set([cx+t*w,cy+up*w*.42,cz+(random()*2-1)*w*.5,w*(.62+.5*(1-Math.abs(t)))],i*4);
    look.set([random()*6.28,up,heap],i*3);
  }
  geometry.setAttribute('puff',new T.InstancedBufferAttribute(at.slice(),4));geometry.setAttribute('look',new T.InstancedBufferAttribute(look.slice(),3));geometry.instanceCount=count;
  const material=new T.ShaderMaterial({transparent:true,depthWrite:false,fog:true,uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),map:{value:map},clock,dark:SEA_VIEW.dark},
    vertexShader:`attribute vec4 puff; attribute vec3 look; uniform float clock; varying vec2 vUv; varying float lit,near;
      #include <fog_pars_vertex>
      void main(){
        vec3 c=puff.xyz+vec3(sin(clock*.03+look.z)*5.,sin(clock*.11+look.z*2.)*.5,cos(clock*.023+look.z*1.7)*4.);
        vec4 mvPosition=modelViewMatrix*vec4(c,1.); float s=sin(look.x),k=cos(look.x); vec2 p=position.xy; p=vec2(p.x*k-p.y*s,p.x*s+p.y*k);
        mvPosition.xy+=p*puff.w; vUv=uv; lit=.30+.70*look.y+.35*p.y; near=smoothstep(3.,16.,-mvPosition.z);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`uniform sampler2D map; uniform float dark; varying vec2 vUv; varying float lit,near;
      #include <fog_pars_fragment>
      void main(){
        vec4 t=texture2D(map,vUv); if(t.a<.01)discard;
        vec3 c=mix(vec3(.66,.75,.86),vec3(1.12,1.07,1.0),clamp(lit*t.r*1.25,0.,1.));
        gl_FragColor=vec4(c*mix(vec3(1.),vec3(.10,.14,.27),dark),t.a*.82*near);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`});
  const mesh=new T.Mesh(geometry,material);
  mesh.name='olympus-clouds';mesh.frustumCulled=false;mesh.renderOrder=2;
  return {mesh,at,
    /** Far puffs first, so near ones lie over them. */
    sort(eye:T.Vector3){
      const order=Array.from({length:count},(_,i)=>i).map(i=>({i,d:(at[i*4]-eye.x)**2+(at[i*4+1]-eye.y)**2+(at[i*4+2]-eye.z)**2})).sort((a,b)=>b.d-a.d);
      const puff=geometry.getAttribute('puff') as T.InstancedBufferAttribute,style=geometry.getAttribute('look') as T.InstancedBufferAttribute;
      order.forEach(({i},k)=>{puff.setXYZW(k,at[i*4],at[i*4+1],at[i*4+2],at[i*4+3]);style.setXYZ(k,look[i*3],look[i*3+1],look[i*3+2]);});
      puff.needsUpdate=style.needsUpdate=true;
    },
    release(){geometry.dispose();quad.dispose();material.dispose();map.dispose();}};
}

/**
 * A tablet or phone: things set out by the dozen (trees, columns, railings), each kind in one batch for the whole place
 * and at three levels of detail by distance, changing over as the town's trees do (grove-lod.ts).
 */
export class Crowds {
  private readonly all:{grove:ReturnType<typeof distributeGrove>;tiers:T.InstancedMesh[];reach:readonly [number,number];vanish:boolean}[]=[];
  private readonly shapes=new Set<T.BufferGeometry>();
  private x=Infinity;private y=0;private z=0;private map=false;
  /** `levels`: the middle and the distant shape. With `vanish` the distant one is nothing at all. */
  add(near:T.InstancedMesh,levels:readonly T.BufferGeometry[],reach:readonly [number,number],vanish=false) {
    const most=near.count,tiers=[near,...levels.map((shape,k)=>{
      if(shape!==near.geometry)this.shapes.add(shape);
      const lod=new T.InstancedMesh(shape,near.material,most);
      lod.name=near.name+'-lod'+(k+1);lod.castShadow=near.castShadow;lod.receiveShadow=near.receiveShadow;lod.layers.mask=near.layers.mask;lod.renderOrder=near.renderOrder;
      lod.count=0;lod.visible=false;near.parent!.add(lod);return lod;
    })];
    for(const tier of tiers)tier.instanceMatrix.setUsage(T.DynamicDrawUsage);
    const doors=groveDoors(tiers,most);near.parent!.add(...doors);
    this.all.push({grove:distributeGrove(tiers,doors,[],()=>false),tiers,reach,vanish});
  }
  private show(){for(const {tiers,vanish} of this.all)tiers.forEach((tier,k)=>{tier.visible=tier.count>0&&!(vanish&&k===2);});}
  /** Where the pet is, in the place's own metres. */
  follow(x:number,y:number,z:number,overview:boolean,time:number) {
    if(!this.all.length)return;
    const gone=Math.hypot(x-this.x,y-this.y,z-this.z),turned=overview!==this.map;
    if(gone>2||turned){
      const now=turned||gone>20;
      for(const {grove,reach,vanish} of this.all)grove.place(x,z,overview&&!vanish,overview&&vanish?EVERYWHERE:reach,now,y);
      this.x=x;this.y=y;this.z=z;this.map=overview;this.show();
    }
    let settled=false;for(const {grove} of this.all)settled=grove.step(time)||settled;
    if(settled)this.show();
  }
  release(){for(const shape of this.shapes)shape.dispose();}
}
const EVERYWHERE=[1e9,1e9] as const;
/** The town's own trees and flowers, set out on the islands. */
export async function planting(spots:[AssetId,number,number,number,number,number][], load:ModelFetch, compact:boolean, pet:{value:T.Vector3}, crowds=new Crowds()) {
  const {trees:reach,small}=detailFor(detectDeviceTier()),blooms=[small[0],small[0]] as const;
  const group=new T.Group(), loader=createIslandModelLoader(), owned:T.Object3D[]=[];
  group.name='olympus-garden';
  for(const id of new Set(spots.map(s=>s[0]))){
    const {scene}=await load(loader,trees['../models/'+id+'.glb']);
    owned.push(scene);
    scene.updateMatrixWorld(true);
    const here=spots.filter(s=>s[0]===id), pose=new T.Object3D(), m=new T.Matrix4();
    scene.traverse(node=>{
      if(!(node instanceof T.Mesh))return;
      for(const material of Array.isArray(node.material)?node.material:[node.material])if(material instanceof T.MeshStandardMaterial&&(material.transparent||material.alphaTest>0)){
        material.transparent=false;material.depthWrite=true;material.alphaTest=Math.max(material.alphaTest,.42);material.side=T.DoubleSide;
      }
      if(/tree|pine/.test(id))for(const material of Array.isArray(node.material)?node.material:[node.material])if(!material.userData.parted){material.userData.parted=true;parted(material,pet);}
      const many=new T.InstancedMesh(node.geometry,node.material,here.length);
      here.forEach(([,x,y,z,yaw,s],i)=>{pose.position.set(x,y,z);pose.rotation.set(0,yaw,0);pose.scale.setScalar(s);pose.updateMatrix();many.setMatrixAt(i,m.multiplyMatrices(pose.matrix,node.matrixWorld));});
      many.name='olympus-'+id;many.castShadow=!/lavender|daisy|hydrangea/.test(id)&&!compact||/tree|pine/.test(id);many.receiveShadow=true;
      group.add(many);
      if(!compact){tiled(many,44);return;}
      // A tablet or phone: one batch for the whole garden, as in the town. Trees go down through three levels of
      // detail, flowers give way to nothing; tile by tile it was a hundred draws and half a million triangles.
      const flowers=!/tree|pine/.test(id);let canopy=false;
      for(let up:T.Object3D|null=node;up&&up!==scene;up=up.parent)if(up.name==='canopy')canopy=true;
      const bare=()=>{const none=new T.BufferGeometry();for(const [name,attribute] of Object.entries(node.geometry.attributes))none.setAttribute(name,attribute as T.BufferAttribute);none.setIndex([]);none.boundingSphere=node.geometry.boundingSphere;none.boundingBox=node.geometry.boundingBox;return none;};
      const levels=flowers?[node.geometry,bare()]:groveLevels(node.geometry,canopy);
      if(!levels){tiled(many,88);return;}
      crowds.add(many,canopy||flowers?levels:[levels[0],coarser(levels[1],grain(levels[1],14))],flowers?blooms:reach,flowers);
    });
  }
  return {group,release(){owned.forEach(disposeGroup);}};
}

export async function openOlympus(load:ModelFetch, finishes:Finishes, reduced:boolean,pause=inSmallSteps()):Promise<Realm> {
  const tier=detectDeviceTier(), compact=tier!=='desktop', clock={value:0}, pet={value:new T.Vector3(1e5,0,0)};
  const {kinds,mirror,lamp}=finishes, model=await loadRealmModel(modelUrl,load,SKY_ORIGIN);
  const group=new T.Group();group.name='olympus';
  const plain=painted(new T.MeshStandardMaterial({roughness:.72,side:T.DoubleSide}),{clock},{head:'uniform float clock;',glow:'1.3+.12*sin(clock*7.+vWorld.x*3.)'},'olympus-plain');
  const fall=painted(new T.MeshStandardMaterial({roughness:.18,transparent:true,depthWrite:false,side:T.DoubleSide}),{clock,fDark:SEA_VIEW.dark,fDusk:SEA_VIEW.dusk,fRain:SEA_VIEW.rain},{head:`uniform float clock,fDark,fDusk,fRain;
    float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}`,albedo:`
    float run=vColor.r, travel=9.*sqrt(run+.02), side=vWorld.x*.8+vWorld.z*.9;
    float strands=n(vec2(side*3.1,travel*1.3-clock*2.6))*.5+n(vec2(side*8.3,travel*3.-clock*5.1))*.3+n(vec2(side*19.,travel*6.-clock*9.))*.2;
    float white=smoothstep(.34,.72,strands+run*.22);
    float fromTown=1.-smoothstep(24.,48.,cameraPosition.y);
    vec3 mistCol=vec3(.88,.95,1.02);
    mistCol=mix(mistCol,vec3(1.15,.78,.68),fDusk);
    mistCol=mix(mistCol,vec3(.42,.52,.66),fRain);
    mistCol=mix(mistCol,vec3(.09,.15,.30),fDark);
    diffuseColor.rgb=mix(mix(vec3(.16,.36,.40),vec3(.94,.98,1.),white),mistCol,fromTown*.86);
    float bottomFade=smoothstep(42.,62.,vWorld.y);
    diffuseColor.a=(.50+.45*white)*(1.-smoothstep(.45,1.,run+.12*strands))*smoothstep(0.,.02,run+.012)*mix(1.,.26*bottomFade,fromTown);`,surface:`
    float fromTownS=1.-smoothstep(24.,48.,cameraPosition.y);
    vec3 mistS=mix(vec3(.78,.92,1.10),vec3(1.18,.72,.58),fDusk);
    mistS=mix(mistS,vec3(.08,.14,.28),fDark);
    outgoingLight=mix(outgoingLight,mistS,fromTownS*.78);`},'olympus-fall');
  const pool=painted(new T.MeshStandardMaterial({color:0x2d7f88,roughness:.08,metalness:.1,envMap:mirror,envMapIntensity:.9}),{clock},{head:'uniform float clock;',albedo:`
    vec2 q=vWorld.xz*3.1; float w=sin(q.x+clock+sin(q.y*1.3-clock*.7))*sin(q.y*1.1-clock*.9+sin(q.x*.9)); diffuseColor.rgb=vec3(.10,.36,.40)+vec3(.16,.22,.20)*smoothstep(.55,.95,w);`},'olympus-pool');
  const crowds=new Crowds();
  const dress=(mesh:T.Mesh,name:string)=>{
    const [part,kind]=name.split('@');
    mesh.material=part.startsWith('fall-')?fall:part==='water-pool'?pool:kinds.get(kind)??plain;
    const water=part.startsWith('fall-')||part==='water-pool';
    mesh.receiveShadow=!water;
    mesh.castShadow=!water&&!/^(walk|paving|ring-)/.test(part);
    if(part.includes('hidden'))mesh.visible=false;
    if(part.startsWith('fall-'))mesh.renderOrder=3;
  };
  for(const mesh of model.solids)dress(mesh,mesh.parent!.name);
  for(const prop of model.props){await pause();dress(prop,prop.name);prop.castShadow=prop.name!=='baluster@marble'||!compact;
    const shape=prop.geometry,tall=/^(ionic|doric)/.test(prop.name);
    if(compact&&(shape.index?.count??0)>180)crowds.add(prop,[coarser(shape,grain(shape,tall?72:22)),coarser(shape,grain(shape,tall?34:prop.name.startsWith('baluster')?6:15))],tall?[24,64]:[14,36]);
    else tiled(prop,compact?88:64);}
  const garden=await planting(model.graph.plants as [AssetId,number,number,number,number,number][],load,compact,pet,crowds);
  model.root.add(garden.group);
  const clouds=cloudBank(compact?170:380,clock);
  model.root.add(clouds.mesh);

  // Flames in every brazier: three crossed sheets that lick upwards.
  const fires=model.graph.fires as [number,number,number,number][];
  const flame=new T.InstancedMesh(new T.PlaneGeometry(1,1.5,1,6).translate(0,.75,0),new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms:{clock},
    vertexShader:`uniform float clock; varying vec2 vUv; varying float id; void main(){vUv=uv;id=float(gl_InstanceID/3)*2.3;vec3 p=position;float k=uv.y*uv.y;
      p.x+=k*.16*sin(clock*6.+id+uv.y*4.);p.z+=k*.12*cos(clock*5.+id*1.7+uv.y*3.);gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);}`,
    fragmentShader:`uniform float clock; varying vec2 vUv; varying float id;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
      void main(){vec2 p=vec2(vUv.x*2.-1.,vUv.y); float f=n(vec2(p.x*2.4+id,p.y*3.-clock*2.8))*.6+n(vec2(p.x*5.+id,p.y*6.-clock*5.))*.4;
        float body=1.-smoothstep(.0,.55,abs(p.x)/(1.05-p.y*.92)+p.y*.35-(f-.5)*.95); float a=body*smoothstep(0.,.07,p.y)*(1.-p.y);
        vec3 c=mix(vec3(1.,.20,.02),vec3(1.,.72,.22),smoothstep(.1,.7,a)); c=mix(c,vec3(1.,.96,.72),smoothstep(.55,.95,a)); gl_FragColor=vec4(c*a*1.25,1.);}`}),fires.length*3);
  const pose=new T.Object3D();
  fires.forEach(([x,y,z,s],i)=>{for(let k=0;k<3;k++){pose.position.set(x,y-.06*s,z);pose.rotation.set(0,k*Math.PI/3+i,0);pose.scale.setScalar(s*.95);pose.updateMatrix();flame.setMatrixAt(i*3+k,pose.matrix);}});
  flame.frustumCulled=false;flame.renderOrder=4;model.root.add(flame);
  // Light of the temple's sun.
  const [lx,ly,lz]=(model.graph.lights as [number,number,number][])[0];lamp.at.value.set(lx+SKY_ORIGIN.x,ly+SKY_ORIGIN.y,lz+SKY_ORIGIN.z);

  const ship=model.parts.filter(p=>p.name.startsWith('trireme')), hoops=[0,1,2].map(i=>model.parts.filter(p=>p.name.startsWith('ring-'+i))), suns=model.parts.filter(p=>p.name.startsWith('ring-sun'));
  // From sea level the floating islands obscure their gardens. Draw the planting
  // together with its ground, keeping just the clouds and waterfalls below.
  const detail=new T.Group();detail.name='olympus-detail';
  const lasting=new Set<T.Object3D>([clouds.mesh]);
  for(const child of [...model.root.children])if(!lasting.has(child)&&!child.name.startsWith('fall-'))detail.add(child);
  model.root.add(detail);
  group.add(model.root);group.updateMatrixWorld(true);
  const floors:T.BufferGeometry[]=[], graph=shiftGraph(model.graph,SKY_ORIGIN);
  for(const mesh of model.walk){await pause();floors.push(worldSurface(mesh));}
  const ground=await groundGrid(floors,[SKY_ORIGIN.x-6,SKY_ORIGIN.z-6,SKY_ORIGIN.x+162,SKY_ORIGIN.z+152],.5,pause);
  const place=graph.places, y=SKY_ORIGIN.y;
  const outline=([[70,142,7],[90,142,7],[8,71,14],[150,82,10],[81,9,20],[80,56,32],[40,14,24],[122,19,24],[134,113,8]] as const).map(([x,z,up])=>[x+SKY_ORIGIN.x,up+y,z+SKY_ORIGIN.z] as const);
  const quarters:{near:T.Mesh;far:T.Mesh;box:T.Box3}[]=[],stand=new T.Vector3();
  let stood=new T.Vector3(Infinity,0,0),drawnMap=false;
  const lookAround=(overview:boolean)=>{
    const gone=stand.distanceTo(stood);
    if(gone<2&&overview===drawnMap)return;
    const now=!(gone<20)||overview!==drawnMap;stood.copy(stand);drawnMap=overview;
    for(const {near,far,box} of quarters){
      const away=overview||box.distanceToPoint(stand)>(FADES.shows(far)?30:36);
      FADES.set(near,!away,0,now);FADES.set(far,away,1,now);
    }
  };
  if(compact){
    const moves=/^(trireme|ring-|fall-)/,still=model.solids.filter(mesh=>{
      let top:T.Object3D=mesh;while(top.parent&&top.parent!==detail)top=top.parent;
      return mesh.visible&&top.parent===detail&&!moves.test(top.name)&&!mesh.name.startsWith('fall-')&&!Array.isArray(mesh.material);
    });
    await pause();
    // A quarter of the city some way off needs none of its steps and mouldings. Never two looks in one frame: fade.ts.
    // Suns, garlands and meanders are all outline: those stay as they are, and so few that it hardly matters.
    const stone=new Set(['marble','ashlar','cliff','roof','tile','terracotta'].map(kind=>kinds.get(kind)));
    for(const near of joinStill(detail,still)){
      if(!stone.has(near.material as T.MeshStandardMaterial))continue;
      await pause();
      const shape=coarser(near.geometry,.2);
      if(shape===near.geometry)continue;
      const far=new T.Mesh(shape,near.material);far.name='still-afar';far.castShadow=near.castShadow;far.receiveShadow=near.receiveShadow;far.renderOrder=near.renderOrder;far.layers.mask=near.layers.mask;far.visible=false;
      near.geometry.computeBoundingBox();detail.add(far);quarters.push({near,far,box:near.geometry.boundingBox!});
    }
    group.updateMatrixWorld(true);
  }
  let sorted=-Infinity; const eye=new T.Vector3();
  return {
    id:'sky',group,surfaces:floors,boxes:graph.boxes,ground,spawn:graph.spawn,water:false,gate:y-30,ceiling:y+42,isles:graph.isles!,detail,
    places:([['arrival','眾神之門','Gate of the Gods','#d8a648'],['plaza','海浪廣場','Wave Court','#4d86b4'],['palace','太陽神殿','Temple of the Sun','#f0c04f'],['tree','金蘋果園','Garden of Hesperides','#c9a227'],['port','三列槳船埠','Trireme Mole','#b5573c'],
      ['rings','天球環','Armillary of Heaven','#8a7350'],['garden','泉水圓殿','Tholos of the Spring','#6aa5b8'],['rest','勝利女神像','Winged Victory','#e6dcc8']] as const).map(([id,zh,en,tint])=>({id,zh,en,tint,at:place[id]})),
    route:pathFinder(graph),
    mapCamera:aspect=>realmMapCamera(aspect,outline,.8),
    update({time,camera,overview,x,y:height,z}){
      pet.value.set(overview?1e5:x,height+.7,z);
      const t=clock.value=reduced?0:time/1000;
      clouds.mesh.visible=!overview;
      if(detail.visible){
        stand.set(x-SKY_ORIGIN.x,height-SKY_ORIGIN.y,z-SKY_ORIGIN.z);
        crowds.follow(stand.x,stand.y,stand.z,overview,time);lookAround(overview);
      }
      hoops.forEach((parts,i)=>{for(const h of parts){h.rotation.y=t*(.20-.07*i);h.rotation.x=Math.sin(t*.13+i)*.28;}});
      for(const s of suns)s.rotation.y=t*.12;
      for(const s of ship){s.position.set(143.2,8.6+Math.sin(t*.5)*.22,103);s.rotation.set(Math.sin(t*.42)*.02,-Math.PI/2+Math.sin(t*.17)*.015,0);}
      lamp.strength.value=38*(1+.08*Math.sin(t*5)+.05*Math.sin(t*11.3));
      if(time-sorted>700){sorted=time;clouds.sort(model.root.worldToLocal(eye.copy(camera.position)));}
    },
    release(){
      floors.forEach(f=>f.dispose());clouds.release();garden.release();crowds.release();
      group.removeFromParent();disposeGroup(group);plain.dispose();fall.dispose();pool.dispose();
    },
  };
}
