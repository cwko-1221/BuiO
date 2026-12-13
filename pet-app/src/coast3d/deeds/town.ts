import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SEA_VIEW } from '../terrain';
import type { ModelFetch } from '../model-fetch';
import { createIslandModelLoader } from '../world';
import { disposeGroup } from '../../coast/scenery';
import type { Place, Spot, Stage } from './stage';

export type DeedId='paint'|'treasure'|'planting'|'stones'|'circuit'|'cargo'|'recycle'|'planets'|'braziers'|'foodchain';
export const DEED_IDS:readonly DeedId[]=['paint','treasure','planting','stones','circuit','cargo','recycle','planets','braziers','foodchain'];

/** Where everything stands, in the town's metres. The sky's plaza and the giant clam are the realms' own. */
export const SITES={
  fountain:{x:121,z:88,reach:13,buckets:[[110.5,98.6],[115.6,102.2],[121,103.6],[126.4,102.2],[131.5,98.6]]},
  field:{x:71.2,z:90.4,step:1.16},bell:{x:76.2,z:92.9},
  lagoon:{from:[44.1,126.4],to:[56.4,129.5],slabs:[[39.4,119.6],[43,117.6],[47.2,116.6],[40.2,125.6],[43.6,121.6],[38.4,131],[41.6,128.2],[46.4,119.6]]},
  circuit:{x:63,z:58.6,bits:[[56.4,60.6],[58.6,63.4],[61.8,64.6],[65,64.6],[68,63.2],[70,60.4],[55.6,57.2]],poles:[[52.6,57.4],[58.6,66.4],[69,66.2],[74.6,57.2],[63.6,44]]},
  quay:{x:218.6,z:87.3,boat:[217.4,91.2],crates:[[212.6,84],[214.4,83.4],[216.4,83.4],[218.4,83.8],[222.4,86.2],[223.8,88.8],[224.8,91.6]],flags:[[208.4,82.6],[214.6,81.9],[220.4,83.2],[227.2,91],[227.6,98.4]]},
  bins:[[179.6,146.4],[181.8,146.1],[184,146],[186.2,146.1],[188.4,146.4]],
  litter:[[178.4,139.4],[183.8,141.8],[189,139.6],[193,143.4],[190.4,134.8],[197.2,136.6],[177.4,150.2],[183,150.6],[200.6,138.2]],
  heavens:{x:180.9,z:48.5,step:1.46,loose:[[185.6,44.8],[189.6,45],[193,46],[176.4,41.6],[173.6,42.2],[195.4,42]]},
  meadow:{x:122,z:168},
  fires:{x:121,z:65,radius:5.4},
  chain:{x:-94,z:132.6,step:2.3,loose:[[-100.8,129.2],[-87.2,129.2],[-101.7,124.5],[-86.3,124.5],[-96.5,136.6],[-91.5,136.6]]},
} as const;

const line=(a:T.Vector3,b:T.Vector3,sag:number)=>new T.QuadraticBezierCurve3(a,a.clone().lerp(b,.5).setY((a.y+b.y)/2-sag*2),b);

/** What the class has done for the town, and everything that looks different because of it. */
export class DeedTown {
  /** 0 by day, 1 when the stars are out. */
  night=0;
  readonly done=new Set<DeedId>();
  readonly parts:Record<'town'|'sky'|'sea'|'always',T.Group>={town:new T.Group(),sky:new T.Group(),sea:new T.Group(),always:new T.Group()};
  readonly bulb={lit:0};
  readonly boat=new T.Group();
  readonly stands:T.Group[]=[];
  readonly fires:T.Group[]=[];
  private readonly flowers:{mesh:T.InstancedMesh;base:T.Matrix4}[]=[];
  private readonly grown=new Float32Array(24);private readonly wanted=new Float32Array(24);
  private readonly steps:{object:T.Object3D;x:number;z:number;rise:number;goal:number;solid:boolean}[]=[];
  private readonly petals:T.Object3D[]=[];private open=0;private opening=0;
  private readonly dye=new T.Vector4();private dyeUntil=0;private dyeGoal=new T.Vector4();
  private beads?:T.InstancedMesh;private readonly beadLight=new T.MeshBasicMaterial({color:0x8a7a62,toneMapped:false});private glow?:T.Points;private lit=0;
  private glass?:T.MeshStandardMaterial;
  private sail={t:0,going:false,away:false,load:0,tilt:0};
  private readonly orbiters:T.Object3D[]=[];private aloft=0;
  private readonly stars=new T.Group();private nightGoal=0;private nightUntil=0;
  private readonly beam=new T.Group();private beaming=0;
  private shoal?:T.InstancedMesh;private reefGlow?:T.Mesh;private gathering=0;
  private butterflies?:T.InstancedMesh;private fluttering=0;
  private readonly litter:T.Object3D[]=[];private chest=new T.Group();private lid?:T.Object3D;
  private readonly owned:{dispose():void}[]=[];private readonly borrowed:T.Object3D[]=[];
  constructor(private readonly stage:Stage,private readonly host:{ground:(place:Place,x:number,z:number)=>number;dye:{value:T.Vector4};stone:(id:string,at?:{x:number;z:number;r:number;top:number})=>void;reduced:boolean}) {
    for(const [name,part] of Object.entries(this.parts)){part.name='deeds-'+name;stage.group.add(part);}
  }
  private own<V extends {dispose():void}>(item:V){this.owned.push(item);return item;}
  private town(x:number,z:number){return this.host.ground(null,x,z);}

  async build(load:ModelFetch) {
    const loader=createIslandModelLoader(),files=import.meta.glob<string>('../models/{lavender,hydrangea,daisy,sailboat}.glb',{eager:true,query:'?url',import:'default'});
    const [lavender,hydrangea,daisy,boat]=await Promise.all(['lavender','hydrangea','daisy','sailboat'].map(n=>load(loader,files['../models/'+n+'.glb']).then(g=>g.scene)));
    this.borrowed.push(lavender,hydrangea,daisy,boat);
    const {stage,parts}=this,put=(part:T.Group,object:T.Object3D,x:number,y:number,z:number,yaw=0)=>{object.position.set(x,y,z);object.rotation.y=yaw;part.add(object);return object;};
    // ---- the flower field
    const f=SITES.field,pose=new T.Object3D();
    const plots=this.plots();
    plots.forEach(p=>put(parts.town,stage.model('plot',f.step*.95),p.x,p.y-.02,p.z));
    [lavender,hydrangea,daisy].forEach((scene,kind)=>{
      scene.updateMatrixWorld(true);
      scene.traverse(node=>{
        if(!(node instanceof T.Mesh))return;
        for(const m of Array.isArray(node.material)?node.material:[node.material])if(m instanceof T.MeshStandardMaterial&&(m.transparent||m.alphaTest>0)){m.transparent=false;m.depthWrite=true;m.alphaTest=Math.max(m.alphaTest,.42);m.side=T.DoubleSide;}
        const mesh=new T.InstancedMesh(node.geometry,node.material,8);mesh.name='deed-flowers';mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.userData.kind=kind;
        this.flowers.push({mesh,base:node.matrixWorld.clone()});parts.town.add(mesh);this.owned.push(mesh);
      });
    });
    this.plantAll();
    put(parts.town,stage.model('bell'),SITES.bell.x,this.town(SITES.bell.x,SITES.bell.z),SITES.bell.z,-.5);
    // ---- the lotus in the lagoon
    const [lx,lz]=SITES.lagoon.to;
    put(parts.town,stage.model('lotus-stage'),lx,.235,lz);
    for(let k=0;k<14;k++){
      const petal=stage.model('petal',k<6?.72:1.05),arm=new T.Group();arm.rotation.y=k<6?k*Math.PI/3:(k-6)*Math.PI/4+.3;arm.add(petal);petal.position.z=k<6?.10:.22;
      arm.position.set(lx,.30,lz);parts.town.add(arm);this.petals.push(petal);
    }
    const heart=new T.Mesh(this.own(new T.SphereGeometry(.2,20,14)),this.own(new T.MeshBasicMaterial({color:0xffe69a,toneMapped:false})));heart.position.set(lx,.50,lz);parts.town.add(heart);
    // ---- lights over the market
    const heads=SITES.circuit.poles.map(([x,z])=>{put(parts.town,stage.model('pole'),x,this.town(x,z),z);return new T.Vector3(x,this.town(x,z)+4.5,z);});
    const wires=[[0,1],[1,2],[2,3],[3,0],[0,4],[4,3],[1,3],[0,2]].map(([a,b])=>line(heads[a],heads[b],.55));
    const cable=new T.Mesh(this.own(mergeGeometries(wires.map(w=>new T.TubeGeometry(w,18,.018,5)))!),this.own(new T.MeshStandardMaterial({color:0x2c2a28,roughness:.8})));parts.town.add(cable);
    const spots=wires.flatMap(w=>{const n=Math.round(w.getLength()/1.25);return Array.from({length:n-1},(_,i)=>w.getPoint((i+1)/n));});
    const beads=this.beads=new T.InstancedMesh(this.own(new T.SphereGeometry(.115,12,9)),this.beadLight,spots.length);this.owned.push(beads,this.beadLight);
    const warm=['#ffd27a','#ff9d6e','#8fe0c8','#ffe9a8','#f7a8c8'].map(c=>new T.Color(c));
    spots.forEach((p,i)=>{pose.position.copy(p).y-=.13;pose.rotation.set(0,0,0);pose.scale.setScalar(1);pose.updateMatrix();beads.setMatrixAt(i,pose.matrix);beads.setColorAt(i,warm[i%5]);});
    beads.frustumCulled=false;parts.town.add(beads);
    const halo=this.own(new T.BufferGeometry().setFromPoints(spots.map(p=>new T.Vector3(p.x,p.y-.13,p.z))));
    halo.setAttribute('color',new T.Float32BufferAttribute(spots.flatMap((_,i)=>warm[i%5].toArray()),3));
    this.glow=new T.Points(halo,this.own(new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{lit:{value:0},high:{value:800}},
      vertexShader:'uniform float high;attribute vec3 color;varying vec3 c;void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(220.,high*1.5/max(1.,-p.z));c=color;}',
      fragmentShader:'uniform float lit;varying vec3 c;void main(){float r=length(gl_PointCoord-.5)*2.,a=max(0.,1.-r);gl_FragColor=vec4(c*a*a*a*.55*lit,1.);}'})));
    this.glow.frustumCulled=false;this.glow.renderOrder=5;parts.town.add(this.glow);
    this.buildCircuit(put);
    // ---- the boat at the quay, and flags that fly once she has sailed
    boat.updateMatrixWorld(true);boat.traverse(n=>{if(n instanceof T.Mesh)n.castShadow=true;});boat.scale.setScalar(1.75);
    this.boat.add(boat);parts.town.add(this.boat);this.berth();
    const cloth=this.own(new T.BufferGeometry());cloth.setAttribute('position',new T.Float32BufferAttribute([0,0,0,0,-.62,0,1.15,-.31,.10],3));cloth.setAttribute('normal',new T.Float32BufferAttribute([0,0,1,0,0,1,0,0,1],3));
    const dyes=['#e2574c','#f2b632','#3f8fd0','#4aa870'].map(c=>this.own(new T.MeshStandardMaterial({color:c,side:T.DoubleSide,roughness:.8})));
    SITES.quay.flags.forEach(([x,z],i)=>{const pole=put(parts.town,stage.model('pole',.9),x,this.town(x,z),z);for(let k=0;k<3;k++){const c=new T.Mesh(cloth,dyes[(i+k)%4]);c.position.set(.05,4.75-k*.72,0);c.castShadow=true;pole.add(c);this.cloths.push(c);}});
    // ---- bins, and what people dropped
    (['blue','yellow','brown','green','grey'] as const).forEach((c,i)=>{const [x,z]=SITES.bins[i];put(parts.town,stage.model('bin-'+c),x,this.town(x,z),z);});
    ['newspaper','can','bottle','carton','jar','tin','tissue','pizza-box','shampoo'].forEach((name,i)=>{const [x,z]=SITES.litter[i];this.litter.push(put(parts.town,stage.model(name),x,this.town(x,z),z,i*1.7));});
    const wing=stage.geometryOf('wing')!,shape=wing.geometry.clone();shape.applyMatrix4(wing.matrix);this.own(shape);
    this.butterflies=new T.InstancedMesh(shape,this.own(new T.MeshBasicMaterial({side:T.DoubleSide})),36);this.butterflies.frustumCulled=false;this.owned.push(this.butterflies);
    const bright=['#ff9d3c','#4fb4ff','#ffd84a','#f27ac0','#b58cff'].map(c=>new T.Color(c));
    for(let i=0;i<36;i++)this.butterflies.setColorAt(i,bright[(i>>1)%5]);
    this.butterflies.visible=false;parts.town.add(this.butterflies);
    // ---- the planets' stands before the observatory
    const h=SITES.heavens;
    for(let i=0;i<9;i++){const x=h.x+i*h.step,g=put(parts.town,stage.model('stand',.82),x,this.town(x,h.z),h.z) as T.Group;this.stands.push(g);}
    put(parts.town,stage.model('sun',.62),h.x,this.town(h.x,h.z)+.75,h.z);
    ['mercury','venus','earth','mars','jupiter','saturn','uranus','neptune'].forEach((name,i)=>{const o=stage.model(name,5.2);o.visible=false;o.userData.reach=13+i*4.1;o.userData.pace=.34/Math.sqrt(i+1.4);parts.always.add(o);this.orbiters.push(o);});
    const star=stage.model('sun',7);star.position.set(184,42,32);star.visible=false;parts.always.add(star);this.orbiters.push(star);
    this.buildStars();
    // ---- treasure, found
    const m=SITES.meadow,my=this.town(m.x-2.6,m.z-1.8);
    this.chest=put(parts.town,stage.model('chest'),m.x-2.6,my,m.z-1.8,.5) as T.Group;
    this.lid=stage.model('chest-lid');this.lid.position.set(0,.60,-.36);this.lid.rotation.x=-1.9;this.chest.add(this.lid);
    put(parts.town,stage.model('flag'),m.x,this.town(m.x,m.z),m.z);
    // ---- fires in the sky
    const r=SITES.fires;
    for(let i=0;i<8;i++){const a=(i+.5)*Math.PI/4,x=r.x+Math.cos(a)*r.radius,z=r.z+Math.sin(a)*r.radius;this.fires.push(put(parts.sky,stage.model('brazier'),x,this.host.ground('sky',x,z),z) as T.Group);}
    const shaft=this.own(new T.CylinderGeometry(9,2.2,150,40,1,true).translate(0,75,0));
    for(const [k,wide] of [1,.55].entries()){
      const ray=new T.Mesh(shaft,this.own(new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms:{lit:{value:0},clock:stage.clock},
        vertexShader:'varying vec2 vUv;varying float face;void main(){vUv=uv;vec4 p=modelViewMatrix*vec4(position,1.);face=abs(dot(normalize(normalMatrix*normal),normalize(p.xyz)));gl_Position=projectionMatrix*p;}',
        fragmentShader:`uniform float lit,clock;varying vec2 vUv;varying float face;void main(){float s=.75+.25*sin(vUv.x*56.+clock*${k?'-1.3':'.8'})*sin(vUv.y*30.-clock*3.);gl_FragColor=vec4(vec3(1.,.80,.42)*pow(face,1.8)*pow(1.-vUv.y,1.4)*s*lit*${k?'.75':'.45'},1.);}`})));
      ray.scale.set(wide,1,wide);ray.renderOrder=4;ray.frustumCulled=false;this.beam.add(ray);
    }
    this.beam.position.set(121,78,28);this.beam.visible=false;parts.always.add(this.beam);
    // ---- life round the clam
    const c=SITES.chain;
    for(let i=0;i<5;i++){const x=c.x+(i-2)*c.step;put(parts.sea,stage.model('stand',.9),x,this.host.ground('sea',x,c.z),c.z);}
    const body=stage.geometryOf('small-fish')!,fish=body.geometry.clone();body.updateMatrix();fish.applyMatrix4(body.matrix);this.own(fish);
    this.shoal=new T.InstancedMesh(fish,body.material,70);this.owned.push(this.shoal);this.shoal.frustumCulled=false;this.shoal.visible=false;parts.sea.add(this.shoal);
    this.reefGlow=new T.Mesh(this.own(new T.CylinderGeometry(9.4,10.4,7,48,1,true).translate(0,3.5,0)),this.own(new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms:{lit:{value:0},clock:stage.clock},
      vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'uniform float lit,clock;varying vec2 vUv;void main(){float w=.5+.5*sin(vUv.x*75.+clock*.8+sin(vUv.y*6.-clock));gl_FragColor=vec4(mix(vec3(.15,.9,.8),vec3(.95,.45,.9),.5+.5*sin(vUv.x*12.+clock*.4))*pow(1.-vUv.y,2.2)*(.35+.65*w)*lit*.75,1.);}'})));
    this.reefGlow.position.set(-94,this.host.ground('sea',-94,135),126);this.reefGlow.visible=false;parts.sea.add(this.reefGlow);
    for(const id of DEED_IDS)this.apply(id,false);
  }

  // ---- the circuit on its bench
  readonly nodes:T.Vector3[]=[];private readonly wiring:T.Mesh[]=[];private bench=new T.Group();
  private buildCircuit(put:(part:T.Group,object:T.Object3D,x:number,y:number,z:number,yaw?:number)=>T.Object3D) {
    const {x,z}=SITES.circuit,y=this.town(x,z);
    put(this.parts.town,this.stage.model('battery'),x-4.6,y,z);put(this.parts.town,this.stage.model('bulb',1.25),x+4.6,y,z);
    this.glass=this.own(new T.MeshStandardMaterial({color:0xfff6dd,transparent:true,opacity:.42,roughness:.08,emissive:0xffc24a,emissiveIntensity:0,depthWrite:false}));
    const glass=this.stage.model('bulb-glass',1.25);glass.traverse(n=>{if(n instanceof T.Mesh){n.material=this.glass!;n.castShadow=false;n.renderOrder=3;}});put(this.parts.town,glass,x+4.6,y,z);
    this.parts.town.add(this.bench);this.layCircuit(1);
  }
  /** Battery, so many gaps between pairs of clips, bulb, and a return wire behind. Gives the middle of each gap. */
  layCircuit(gaps:number) {
    for(const wire of this.wiring){wire.geometry.dispose();(wire.material as T.Material).dispose();}
    this.wiring.length=0;this.bench.clear();this.nodes.length=0;
    const {x,z}=SITES.circuit,y=this.town(x,z)+.06,at=(dx:number,dy=0,dz=0)=>new T.Vector3(x+dx,y+dy,z+dz);
    const wire=(points:T.Vector3[])=>{const m=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points,false,'centripetal'),30,.030,8),new T.MeshStandardMaterial({color:0xb8452f,roughness:.45,emissive:0xffc040,emissiveIntensity:0}));m.castShadow=true;this.bench.add(m);this.wiring.push(m);};
    let from=-4.05;
    for(let i=0;i<gaps;i++){
      const mid=-3.6+7.2*(i+1)/(gaps+1),half=.34;
      for(const s of [-1,1]){const clip=this.stage.model('clip');clip.position.copy(at(mid+s*half,-.06));clip.rotation.y=Math.PI/2;this.bench.add(clip);}
      wire([at(from,i?.82:.5),at(from+.35,.1),at(mid-half-.3,.05),at(mid-half,.80)]);
      this.nodes.push(at(mid,.72));from=mid+half;
    }
    wire([at(from,.82),at(from+.3,.06),at(3.7,.05),at(4.2,.22)]);
    wire([at(5,.2),at(5.3,.05,.6),at(4.4,.04,1.5),at(0,.04,1.75),at(-4.4,.04,1.5),at(-5.4,.05,.6),at(-5.1,.4)]);
    return this.nodes;
  }
  /** Wires that carry the current so far, and whether the bulb has it. */
  power(sections:number,bulb:boolean) {
    this.wiring.forEach((w,i)=>{(w.material as T.MeshStandardMaterial).emissiveIntensity=bulb||i<sections?1.1:0;});
    this.bulb.lit=bulb?1:0;
  }

  // ---- the field
  plots():Spot[] {
    const {x,z,step}=SITES.field;
    return Array.from({length:24},(_,i)=>{const px=x+(i%6-2.5)*step,pz=z+(Math.floor(i/6)-1.5)*step;return {x:px,y:this.town(px,pz),z:pz};});
  }
  grow(index:number,on:boolean) {this.wanted[index]=on?1:0;}
  private plantAll() {
    const pose=new T.Object3D(),m=new T.Matrix4(),plots=this.plots();
    for(const {mesh,base} of this.flowers){
      for(let k=0;k<8;k++){
        const i=k*3+mesh.userData.kind,p=plots[i],s=Math.max(.001,this.grown[i]);
        pose.position.set(p.x,p.y+.08,p.z);pose.rotation.set(0,i*2.4,0);pose.scale.setScalar(s*1.05*(1+.18*Math.sin(Math.min(1,s)*Math.PI)));pose.updateMatrix();
        mesh.setMatrixAt(k,m.multiplyMatrices(pose.matrix,base));
      }
      mesh.instanceMatrix.needsUpdate=true;
    }
  }

  // ---- stepping stones
  stoneSpots(count:number):{x:number;z:number}[] {
    const [ax,az]=SITES.lagoon.from,[bx,bz]=SITES.lagoon.to,d=Math.hypot(bx-ax,bz-az),end=d-2.9;
    return Array.from({length:count},(_,i)=>{const s=end*(count===1?1:i/(count-1));return {x:ax+(bx-ax)*s/d+(i?.2*Math.sin(i*2.1):0),z:az+(bz-az)*s/d+(i?.3*Math.sin(i*1.7+.6):0)};});
  }
  layStones(count:number,up:boolean) {
    // A short sentence has fewer stones, so they are broader: the steps between them stay short enough to walk.
    this.clearStones();this.breadth=count<6?1.24:1;
    this.stoneSpots(count).forEach(({x,z},i)=>{const object=this.stage.model('step',1.12*this.breadth);object.rotation.y=i*1.3;this.parts.town.add(object);this.steps.push({object,x,z,rise:up?1:0,goal:up?1:0,solid:false});});
  }
  raiseStone(index:number) {if(this.steps[index])this.steps[index].goal=1;}
  stoneTop(index:number):Spot {const s=this.steps[index];return {x:s.x,y:.24,z:s.z};}
  private breadth=1;
  private clearStones() {this.steps.forEach((s,i)=>{s.object.removeFromParent();if(s.solid)this.host.stone('word-'+i);});this.steps.length=0;}
  openLotus(on:boolean){this.opening=on?1:0;}

  // ---- colour, freight, sky
  dyeFountain(rgb:readonly number[]|undefined,seconds=90) {
    if(rgb){this.dyeGoal.set(rgb[0],rgb[1],rgb[2],.92);this.dyeUntil=seconds;}else{this.dyeGoal.w=0;this.dyeUntil=0;}
  }
  berth(){const [x,z]=SITES.quay.boat;this.sail={t:0,going:false,away:false,load:0,tilt:0};this.boat.position.set(x,.04,z);this.boat.rotation.set(0,1.2,0);}
  loadBoat(share:number,tilt=0){this.sail.load=share;this.sail.tilt=tilt;}
  deckSpot(i:number):Spot{const a=this.boat.rotation.y,r=-.9+(i%3)*.85;return {x:this.boat.position.x+Math.sin(a)*r,y:.85+(i>2?.72:0),z:this.boat.position.z+Math.cos(a)*r};}
  setSail(){this.sail.going=true;}
  nightfall(seconds:number,depth=1){this.nightGoal=depth;this.nightUntil=seconds;}
  showLitter(index:number,on:boolean){this.litter[index].visible=on;}
  hideLitter(){for(const l of this.litter)l.visible=false;}
  showChest(on:boolean){this.chest.visible=on;}

  /** Puts the town as the day's work has left it. `fresh` when it has just been done in front of the player. */
  apply(id:DeedId,on:boolean,fresh=false) {
    if(on)this.done.add(id);else this.done.delete(id);
    if(id==='paint'&&!fresh)this.dyeFountain(undefined);
    if(id==='treasure')this.showChest(on);
    if(id==='planting')for(let i=0;i<24;i++)if(!fresh||on)this.wanted[i]=on?1:0;
    if(id==='stones'&&!fresh){if(on)this.layStones(6,true);else this.layStones(0,false);}
    if(id==='stones')this.openLotus(on);
    if(id==='circuit'){if(!fresh)this.power(0,on);if(on&&!fresh)this.bulb.lit=1;}
    if(id==='cargo'&&!fresh){this.berth();if(on){this.sail.away=true;this.sail.t=1;}}
    if(id==='cargo')for(const c of this.cloths)c.visible=on;
    if(id==='recycle')for(const l of this.litter)l.visible=!on;
  }
  private readonly cloths:T.Mesh[]=[];

  private buildStars() {
    const random=(()=>{let s=97;return()=>(s=s*16807%2147483647)/2147483647;})(),at:number[]=[],size:number[]=[];
    for(let i=0;i<900;i++){const a=random()*Math.PI*2,y=.06+random()*.94,r=Math.sqrt(1-y*y);at.push(Math.cos(a)*r*400,y*400,Math.sin(a)*r*400);size.push(1+2.4*random()**4);}
    // The Plough over the sea to the north, Orion and the Winter Triangle to the south.
    const figures:readonly (readonly [number,number,readonly (readonly [number,number])[],readonly (readonly [number,number])[]])[]=[
      [-.35,.62,[[0,0],[.10,-.03],[.19,-.01],[.28,.03],[.31,.13],[.45,.12],[.46,-.01]],[[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,3]]],
      [2.75,.58,[[0,.22],[.20,.20],[.07,.03],[.11,.015],[.15,0],[.03,-.20],[.23,-.18]],[[0,2],[1,4],[2,3],[3,4],[2,5],[4,6],[0,1],[5,6]]],
      [.95,.66,[[0,0],[.11,.10],[.21,0],[.31,.09],[.42,.01]],[[0,1],[1,2],[2,3],[3,4]]],
    ];
    const lines:number[]=[];
    for(const [turn,up,points,links] of figures){
      const dir=points.map(([u,v])=>{const a=turn+u,e=up+v;return [Math.sin(a)*Math.cos(e)*398,Math.sin(e)*398,-Math.cos(a)*Math.cos(e)*398];});
      for(const d of dir){at.push(...d);size.push(5.2);}
      for(const [a,b] of links)lines.push(...dir[a],...dir[b]);
    }
    const g=this.own(new T.BufferGeometry());g.setAttribute('position',new T.Float32BufferAttribute(at,3));g.setAttribute('size',new T.Float32BufferAttribute(size,1));
    const lit={value:0},points=new T.Points(g,this.own(new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{lit,clock:this.stage.clock,ratio:{value:1}},
      vertexShader:'uniform float clock,ratio;attribute float size;varying float a;void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=size*ratio*1.5;a=.72+.28*sin(clock*2.+position.x);}',
      fragmentShader:'uniform float lit;varying float a;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(.92,.95,1.)*pow(max(0.,1.-r),1.6)*a*lit*1.6,1.);}'})));
    const net=new T.LineSegments(this.own(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(lines,3))),this.own(new T.LineBasicMaterial({color:0x7fa8ff,transparent:true,opacity:0,fog:false,depthWrite:false,toneMapped:false})));
    points.frustumCulled=net.frustumCulled=false;points.renderOrder=net.renderOrder=-8;
    this.stars.add(points,net);this.stars.visible=false;this.stars.userData={lit,points,net};this.parts.always.add(this.stars);
  }

  update(time:number,dt:number,pet:{x:number;y:number;z:number;place:Place},camera:T.Camera,view:{ratio:number;height:number},overview:boolean) {
    const s=time/1000,still=this.host.reduced,toward=(v:number,goal:number,rate:number)=>v+Math.sign(goal-v)*Math.min(Math.abs(goal-v),rate*dt);
    const eye=camera.position,under=eye.y<-.02&&!overview;
    this.parts.town.visible=!under&&(eye.y<75||overview);this.parts.sky.visible=eye.y>30&&!overview||overview&&pet.place==='sky';this.parts.sea.visible=under||overview&&pet.place==='sea';this.parts.always.visible=!under&&!overview;
    // flowers
    let moved=false;for(let i=0;i<24;i++){const n=toward(this.grown[i],this.wanted[i],1.7);if(n!==this.grown[i]){this.grown[i]=n;moved=true;}}
    if(moved)this.plantAll();
    // stones
    this.steps.forEach((stone,i)=>{
      stone.rise=toward(stone.rise,stone.goal,.9);const k=stone.rise*stone.rise*(3-2*stone.rise);
      stone.object.position.set(stone.x,-1.5+1.73*k,stone.z);stone.object.visible=stone.rise>.01;
      const solid=stone.rise>.97;if(solid!==stone.solid){stone.solid=solid;this.host.stone('word-'+i,solid?{x:stone.x,z:stone.z,r:1.04*this.breadth,top:.24}:undefined);}
    });
    if(!this.lotusSolid){this.lotusSolid=true;const [x,z]=SITES.lagoon.to;this.host.stone('lotus',{x,z,r:2.5,top:.30});}
    this.open=toward(this.open,this.opening,.5);
    this.petals.forEach((p,k)=>{const o=this.open*this.open*(3-2*this.open);p.rotation.x=(k<6?.12+.62*o:.20+1.12*o)+(still?0:.015*Math.sin(s*1.3+k));});
    // fountain: the colour just mixed, then every colour in turn once the class has painted it
    if(this.dyeUntil>0){this.dyeUntil-=dt;if(this.dyeUntil<=0&&!this.done.has('paint'))this.dyeGoal.w=0;}
    const goal=this.dyeGoal;
    if(this.dyeUntil<=0&&this.done.has('paint')){const c=new T.Color().setHSL((s*.016)%1,.85,.42);goal.set(c.r,c.g,c.b,.88);}
    this.dye.lerp(goal,1-Math.exp(-dt*1.6));this.host.dye.value.copy(this.dye);
    // lights
    const on=this.done.has('circuit')||this.forceLights;this.lit=toward(this.lit,on?1:0,.8);
    this.beadLight.color.setRGB(.28+1.1*this.lit,.25+1.05*this.lit,.21+.95*this.lit);
    (this.glow!.material as T.ShaderMaterial).uniforms.lit.value=this.lit*(.45+.55*this.night)*(still?1:.92+.08*Math.sin(s*3));(this.glow!.material as T.ShaderMaterial).uniforms.high.value=view.height;this.glow!.visible=this.lit>.01;
    if(this.glass){this.glass.emissiveIntensity=toward(this.glass.emissiveIntensity,this.bulb.lit*2.4,5);this.glass.opacity=.42+.4*this.glass.emissiveIntensity/2.4;}
    // boat
    const b=this.sail,[bx,bz]=SITES.quay.boat;
    if(b.going){b.t=Math.min(1,b.t+dt/17);if(b.t>=1){b.going=false;b.away=true;}}
    if(b.going||b.away){
      const k=b.t*b.t*(1.6-.6*b.t),turn=Math.min(1,b.t*3.2);
      this.boat.position.set(bx+k*34,.04-.16*Math.max(0,1-b.t*2)+(still?0:.05*Math.sin(s*1.1)),bz+k*27+6*Math.sin(b.t*Math.PI*.5)*(1-k));
      this.boat.rotation.set(still?0:.02*Math.sin(s*.9),1.2+(-.28)*turn,still?0:.05*Math.sin(s*.8));
    } else {
      this.boat.position.y+=((.04-.30*Math.min(1.25,b.load)+(still?0:.035*Math.sin(s*1.2)))-this.boat.position.y)*(1-Math.exp(-dt*3));
      this.boat.rotation.z+=(b.tilt+(still?0:.02*Math.sin(s*.9))-this.boat.rotation.z)*(1-Math.exp(-dt*3));
    }
    // butterflies
    this.fluttering=toward(this.fluttering,this.done.has('recycle')?1:0,.6);const bf=this.butterflies!;bf.visible=this.fluttering>.02&&Math.hypot(eye.x-186,eye.z-144)<70;
    if(bf.visible){
      const o=new T.Object3D();
      for(let i=0;i<18;i++){
        const a=s*(.24+.05*(i%4))+i*1.9,x=187+Math.cos(a)*(4+i%6*1.6)+Math.sin(s*.7+i)*1.2,z=143+Math.sin(a*.9)*(3+i%5*1.5),y=this.town(187,143)+1.1+(i%5)*.35+.35*Math.sin(s*1.9+i*2);
        const flap=.25+.95*Math.abs(Math.sin(s*9+i));
        for(const side of [0,1]){o.position.set(x,y,z);o.rotation.set(0,-a-1.2,0);o.rotateZ(side?Math.PI-flap:flap);o.scale.setScalar(this.fluttering*1.15);if(side)o.scale.z*=1;o.updateMatrix();bf.setMatrixAt(i*2+side,o.matrix);}
      }
      bf.instanceMatrix.needsUpdate=true;
    }
    // planets on their rounds, and the night
    this.aloft=toward(this.aloft,this.done.has('planets')?1:0,.35);
    this.orbiters.forEach((o,i)=>{
      o.visible=this.aloft>.01;if(!o.visible)return;
      const k=this.aloft*this.aloft*(3-2*this.aloft);
      if(i===8){o.position.y=16+26*k;o.scale.setScalar(7*k);o.rotation.y=s*.1;return;}
      const a=s*o.userData.pace*(still?.2:1)+i*2.2,r=o.userData.reach*k;
      o.position.set(184+Math.cos(a)*r,16+26*k+Math.sin(a+.6)*r*.16,32+Math.sin(a)*r);o.scale.setScalar(5.2*(i<4?1.25:.95)*k);o.rotation.y=s*.5;
    });
    if(this.nightUntil>0){this.nightUntil-=dt;if(this.nightUntil<=0)this.nightGoal=0;}
    this.night=toward(this.night,this.nightGoal,.35);SEA_VIEW.dark.value=this.night;
    this.stars.visible=this.night>.02;
    if(this.stars.visible){this.stars.position.copy(eye);const {lit,points,net}=this.stars.userData;lit.value=this.night;points.material.uniforms.ratio.value=view.ratio;net.material.opacity=.5*this.night;}
    // the temple's beam
    this.beaming=toward(this.beaming,this.done.has('braziers')?1:0,.5);this.beam.visible=this.beaming>.01;
    for(const ray of this.beam.children as T.Mesh[])(ray.material as T.ShaderMaterial).uniforms.lit.value=this.beaming*(.8+.5*this.night);
    // the shoal
    this.gathering=toward(this.gathering,this.done.has('foodchain')?1:0,.5);const shoal=this.shoal!;shoal.visible=this.reefGlow!.visible=this.gathering>.01;
    if(shoal.visible&&this.parts.sea.visible){
      (this.reefGlow!.material as T.ShaderMaterial).uniforms.lit.value=this.gathering;
      const o=new T.Object3D(),y0=this.reefGlow!.position.y;
      for(let i=0;i<70;i++){
        const a=-s*.42+i*.0897+.12*Math.sin(i*3.1),r=7.6+1.7*Math.sin(i*1.7+s*.5),y=y0+3.4+1.6*Math.sin(i*.9+s*.6)+(i%5)*.35;
        o.position.set(-94+Math.cos(a)*r,y,126+Math.sin(a)*r);o.rotation.set(0,-a+.12*Math.sin(s*6+i),0);o.scale.setScalar(.85*this.gathering*(.8+.4*(i%3)/2));o.updateMatrix();shoal.setMatrixAt(i,o.matrix);
      }
      shoal.instanceMatrix.needsUpdate=true;
    }
    this.cloths.forEach((c,i)=>{c.rotation.y=still?.2:.2+.22*Math.sin(s*2.1+i*.8);});
  }
  forceLights=false;private lotusSolid=false;
  release() {
    this.clearStones();this.layCircuit(0);
    for(const wire of this.wiring){wire.geometry.dispose();(wire.material as T.Material).dispose();}
    this.owned.forEach(o=>o.dispose());this.borrowed.forEach(disposeGroup);SEA_VIEW.dark.value=0;
    for(const part of Object.values(this.parts))part.removeFromParent();
  }
}
