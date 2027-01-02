import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { coarser, grain } from '../coarser';
import { detectDeviceTier } from '../device';
import { SEA_VIEW } from '../terrain';
import type { ModelFetch } from '../model-fetch';
import { createIslandModelLoader } from '../world';
import { painted } from '../realms/paint';
import { FADES } from '../fade';
import { disposeGroup } from '../../coast/scenery';
import type { Place, Spot, Stage } from './stage';

import { LESSON_IDS, LESSONS, isLesson, type LessonId } from './lessons';
import { lessonProp } from './lesson-props';

export type DeedId=LessonId|'paint'|'treasure'|'planting'|'stones'|'circuit'|'cargo'|'recycle'|'planets'|'braziers'|'foodchain';
export const DEED_IDS:readonly DeedId[]=[...LESSON_IDS,'paint','treasure','planting','stones','circuit','cargo','recycle','planets','braziers','foodchain'];

/** Where everything stands, in the town's metres. The sky's plaza and the giant clam are the realms' own. */
export const SITES={
  fountain:{x:121,z:88,reach:13,buckets:[[110.5,98.6],[115.6,102.2],[121,103.6],[126.4,102.2],[131.5,98.6]]},
  field:{x:71.2,z:90.4,step:1.16},bell:{x:66.4,z:94.6},
  lagoon:{from:[46.1,126.9],to:[56.4,129.5],slabs:[[39.2,119.4],[42.6,116.9],[46.4,116.2],[40.2,124.8],[43.6,121.2],[46.8,119.4],[37.4,122.4],[40.9,121.9]]},
  circuit:{x:63,z:58.6,bits:[[56.4,60.8],[59,62.6],[61.8,63.6],[64.8,63.6],[67.6,62.6],[70,60.8],[55.2,58]],poles:[[52.6,57.4],[54.4,68.4],[73,68.2],[74.6,57.2],[63.6,44]]},
  quay:{x:218.6,z:87.3,boat:[217.4,91.2],crates:[[212.6,84],[214.4,83.4],[216.4,83.4],[218.4,83.8],[222.4,86.2],[223.8,88.8],[224.8,91.6]],flags:[[207.2,82.4],[224.6,104.2],[220.6,106],[216.6,107.2],[212.8,109]]},
  bins:[[179.6,146.4],[181.8,146.1],[184,146],[186.2,146.1],[188.4,146.4]],
  litter:[[178.4,139.4],[183.8,141.8],[189,139.6],[193,143.4],[190.4,134.8],[197.2,136.6],[177.4,150.2],[183,150.6],[200.6,138.2]],
  heavens:{x:180.9,z:48.5,step:1.46,loose:[[185.6,44.8],[189.6,45],[193,46],[176.4,41.6],[173.6,42.2],[195.4,42]]},
  meadow:{x:122,z:168},
  // Round the outside of the Wave Court's blue border, clear of the paths, the stair and the planting.
  fires:{x:121,z:60,radius:9.5,turns:[28,70,110,152,208,250,290,332]},
  chain:{x:-94,z:132.6,step:2.3,loose:[[-101.8,131.2],[-86.2,131.2],[-102.6,135.6],[-85.4,135.6],[-97,137.8],[-91,137.8]]},
} as const;

/** The middle of the planets' rounds above the observatory, and how far their plane leans towards the terrace. */
export const ORRERY={x:170,y:31,z:74,tip:1.05};
/** Which way "behind" lies for someone on the terrace looking at them. */
const FACE=(()=>{const a=Math.atan2(ORRERY.x-188,ORRERY.z-47);return {a,s:Math.sin(a),c:Math.cos(a)};})();
const BERTHED=1.2-Math.PI;
/** Out of the basin by the gap past the end of the quay, and away to sea. */
const COURSE=new T.CatmullRomCurve3([[217.4,91.2],[212.6,94.6],[208.2,101],[206.6,109],[208.4,117.5],[217,125],[232,130.5],[248,133]].map(([x,z])=>new T.Vector3(x,0,z)),false,'centripetal');
function softDisc(){const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d')!,r=g.createRadialGradient(64,64,0,64,64,64);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.35,'rgba(255,255,255,.42)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,128,128);return new T.CanvasTexture(c);}
const line=(a:T.Vector3,b:T.Vector3,sag:number)=>new T.QuadraticBezierCurve3(a,a.clone().lerp(b,.5).setY((a.y+b.y)/2-sag*2),b);

/** How long each completed deed's celebration effect remains visible before smoothly fading away. */
const DEED_EFFECT_SECONDS=60;

/** What the class has done for the town, and everything that looks different because of it. */
export class DeedTown {
  /** 0 by day, 1 when the stars are out. */
  night=0;
  ambientNight=0;
  /** The sky city is drawn in its own stone (or on its way to it), so its braziers are worth drawing too. */
  skyShown=false;
  private benchOverview=false;
  readonly done=new Set<DeedId>();
  private readonly until=new Map<DeedId,number>();
  readonly parts:Record<'town'|'sky'|'sea'|'always',T.Group>={town:new T.Group(),sky:new T.Group(),sea:new T.Group(),always:new T.Group()};
  readonly bulb={lit:0};
  readonly boat=new T.Group();private readonly hull=new Set<T.Material>();

  readonly fires:T.Group[]=[];private readonly flames:T.Group[]=[];
  private readonly flowers:{mesh:T.InstancedMesh;base:T.Matrix4}[]=[];
  private readonly grown=new Float32Array(42);private readonly wanted=new Float32Array(42);
  private readonly steps:{object:T.Object3D;x:number;z:number;rise:number;goal:number;solid:boolean}[]=[];
  private readonly petals:T.Object3D[]=[];private open=0;private opening=0;
  private readonly dye=new T.Vector4();private dyeUntil=0;private dyeGoal=new T.Vector4();
  private beads?:T.InstancedMesh;private readonly beadLight=new T.MeshBasicMaterial({color:0x8a7a62,toneMapped:false});private glow?:T.Points;private lit=0;private beadTones:T.Color[]=[];private warmth?:T.InstancedMesh<T.BufferGeometry,T.ShaderMaterial>;private shownLit=-1;
  private glass?:T.MeshStandardMaterial;
  readonly bins:T.Object3D[]=[];private current?:T.InstancedMesh;private loop:T.Vector3[]=[];
  private wake=0;
  private sail={t:0,going:false,away:false,load:0,tilt:0};
  private standSun?:T.Object3D;private sunHome=1;private launched=0;
  /** The quest is being played (again), so the Sun is wanted on its stand. */
  sunOut=false;
  private readonly orbiters:T.Object3D[]=[];private readonly rounds=new T.Group();private aloft=0;
  private readonly stars=new T.Group();private nightGoal=0;private nightUntil=0;
  private glare?:T.Sprite;private motes=0;private readonly beam=new T.Group();private beaming=0;
  private shoal?:T.InstancedMesh;private reefGlow?:T.Mesh;private gathering=0;
  private butterflies?:T.InstancedMesh;private fluttering=0;private humming=0;
  private readonly litter:T.Object3D[]=[];private chest=new T.Group();private lid?:T.Object3D;
  private readonly fair=new T.Group();private fairUp=0;private glint=0;
  private readonly owned:{dispose():void}[]=[];private readonly borrowed:T.Object3D[]=[];
  constructor(private readonly stage:Stage,private readonly host:{ground:(place:Place,x:number,z:number)=>number;dye:{value:T.Vector4};
    pool:{base:{value:T.Vector4};bloom:{value:T.Vector4};front:{value:T.Vector4};paint:{value:T.Vector4};x:number;y:number;z:number;radius:number};stone:(id:string,at?:{x:number;z:number;r:number;top:number})=>void;reduced:boolean}) {
    for(const [name,part] of Object.entries(this.parts)){part.name='deeds-'+name;stage.group.add(part);}
  }
  private own<V extends {dispose():void}>(item:V){this.owned.push(item);return item;}
  private town(x:number,z:number){return this.host.ground(null,x,z);}

  async build(load:ModelFetch) {
    const loader=createIslandModelLoader(),files=import.meta.glob<string>('../models/{lavender,hydrangea,daisy,sailboat}.glb',{eager:true,query:'?url',import:'default'});
    const [lavender,hydrangea,daisy,boat]=await Promise.all(['lavender','hydrangea','daisy','sailboat'].map(n=>load(loader,files['../models/'+n+'.glb']).then(g=>g.scene)));
    this.borrowed.push(lavender,hydrangea,daisy,boat);
    const light=detectDeviceTier()!=='desktop',{stage,parts}=this,put=(part:T.Group,object:T.Object3D,x:number,y:number,z:number,yaw=0)=>{object.position.set(x,y,z);object.rotation.y=yaw;part.add(object);return object;};
    // ---- the flower field
    const f=SITES.field,pose=new T.Object3D();
    const plots=this.plots();
    parts.town.add(stage.row('plot',plots.map(p=>({x:p.x,y:p.y-.02,z:p.z})),f.step*.95,light?26:0));
    [lavender,hydrangea,daisy].forEach((scene,kind)=>{
      scene.updateMatrixWorld(true);
      scene.traverse(node=>{
        if(!(node instanceof T.Mesh))return;
        for(const m of Array.isArray(node.material)?node.material:[node.material])if(m instanceof T.MeshStandardMaterial&&(m.transparent||m.alphaTest>0)){m.transparent=false;m.depthWrite=true;m.alphaTest=Math.max(m.alphaTest,.42);m.side=T.DoubleSide;}
        const mesh=new T.InstancedMesh(node.geometry,node.material,14);mesh.name='deed-flowers';mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.userData.kind=kind;
        this.flowers.push({mesh,base:node.matrixWorld.clone()});parts.town.add(mesh);this.owned.push(mesh);
      });
    });
    {const mesh=this.shoots=new T.InstancedMesh(this.own(stage.shapeOf('sprout')),stage.geometryOf('sprout')!.material,24);this.owned.push(mesh);mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.name='deed-shoots';parts.town.add(mesh);}
    this.plantAll();
    this.rainbow.position.set(this.host.pool.x,this.host.pool.y,this.host.pool.z);this.rainbow.scale.setScalar(17);this.rainbow.renderOrder=6;this.rainbow.visible=false;parts.town.add(this.rainbow);this.own(this.rainbow.geometry);this.own(this.rainbow.material as T.Material);
    put(parts.town,stage.model('bell'),SITES.bell.x,this.town(SITES.bell.x,SITES.bell.z),SITES.bell.z,.45);
    // ---- the lotus in the lagoon
    const [lx,lz]=SITES.lagoon.to;
    put(parts.town,stage.model('lotus-stage'),lx,.235,lz);
    for(let k=0;k<14;k++){
      const petal=stage.model('petal',k<6?1.0:1.5),arm=new T.Group();arm.rotation.y=k<6?k*Math.PI/3:(k-6)*Math.PI/4+.3;arm.add(petal);petal.position.z=k<6?.30:.48;
      arm.position.set(lx,.30,lz);parts.town.add(arm);this.petals.push(petal);
    }
    const heart=new T.Mesh(this.own(new T.SphereGeometry(.16,20,14)),this.own(new T.MeshBasicMaterial({color:0xffe69a,toneMapped:false})));heart.position.set(lx,.36,lz);parts.town.add(heart);this.buildLilies();this.buildCloud();
    // ---- lights over the market
    parts.town.add(stage.row('pole',SITES.circuit.poles.map(([x,z])=>({x,y:this.town(x,z),z})),1.5));
    const heads=SITES.circuit.poles.map(([x,z])=>new T.Vector3(x,this.town(x,z)+6.85,z));
    const wires=[[0,1],[1,2],[2,3],[3,0],[0,4],[4,3],[1,3],[0,2]].map(([a,b])=>line(heads[a],heads[b],.55));
    const cable=new T.Mesh(this.own(mergeGeometries(wires.map(w=>new T.TubeGeometry(w,18,.018,5)))!),this.own(new T.MeshStandardMaterial({color:0x2c2a28,roughness:.8})));parts.town.add(cable);
    const spots=wires.flatMap(w=>{const n=Math.round(w.getLength()/1.25);return Array.from({length:n-1},(_,i)=>w.getPoint((i+1)/n));});
    const beads=this.beads=new T.InstancedMesh(this.own(new T.SphereGeometry(.115,light?6:12,light?5:9)),this.beadLight,spots.length);this.owned.push(beads,this.beadLight);
    const warm=['#ffd27a','#ff9d6e','#8fe0c8','#ffe9a8','#f7a8c8'].map(c=>new T.Color(c));
    spots.forEach((p,i)=>{pose.position.copy(p).y-=.13;pose.rotation.set(0,0,0);pose.scale.setScalar(1);pose.updateMatrix();beads.setMatrixAt(i,pose.matrix);beads.setColorAt(i,warm[i%5]);});
    beads.frustumCulled=false;parts.town.add(beads);this.beadTones=spots.map((_,i)=>warm[i%5]);
    const halo=this.own(new T.BufferGeometry().setFromPoints(spots.map(p=>new T.Vector3(p.x,p.y-.13,p.z))));
    halo.setAttribute('turn',new T.Float32BufferAttribute(spots.map((_,i)=>i/spots.length),1));halo.setAttribute('color',new T.Float32BufferAttribute(spots.flatMap((_,i)=>warm[i%5].toArray()),3));
    this.glow=new T.Points(halo,this.own(new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{lit:{value:0},high:{value:800},reach:{value:0}},
      vertexShader:'uniform float high,reach;attribute float turn;attribute vec3 color;varying vec3 c;void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;float k=clamp((reach-turn)*14.,0.,1.);gl_PointSize=min(220.,high*1.5/max(1.,-p.z))*(1.+.8*k*(1.-k)*4.);c=color*k;}',
      fragmentShader:'uniform float lit;varying vec3 c;void main(){float r=length(gl_PointCoord-.5)*2.,a=max(0.,1.-r);gl_FragColor=vec4(c*a*a*a*.55*lit,1.);}'})));
    this.glow.frustumCulled=false;this.glow.renderOrder=5;parts.town.add(this.glow);
    this.buildCircuit(put);
    const lamps=[[SITES.circuit.x+4.6,SITES.circuit.z,9],...spots.filter((_,i)=>i%5===2).map(p=>[p.x,p.z,7])],warmth=this.warmth=new T.InstancedMesh(this.own(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2)),this.own(new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{lit:{value:0}},
      vertexShader:'varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
      fragmentShader:'uniform float lit;varying vec2 p;void main(){float r=max(0.,1.-length(p));gl_FragColor=vec4(vec3(1.,.62,.24)*r*r*lit,1.);}'})),lamps.length);this.owned.push(warmth);
    lamps.forEach(([x,z,size],i)=>{pose.position.set(x,this.town(x,z)+.14,z);pose.rotation.set(0,0,0);pose.scale.setScalar(size);pose.updateMatrix();warmth.setMatrixAt(i,pose.matrix);});warmth.frustumCulled=false;warmth.visible=false;warmth.renderOrder=2;parts.town.add(warmth);
    // ---- the boat at the quay, and flags that fly once she has sailed
    boat.updateMatrixWorld(true);boat.traverse(n=>{if(n instanceof T.Mesh){n.castShadow=true;for(const m of Array.isArray(n.material)?n.material:[n.material]){m.transparent=true;m.depthWrite=true;this.hull.add(m);}}});boat.scale.setScalar(1.75);
    this.boat.add(boat);parts.town.add(this.boat);this.berth();
    const dyes=[0xe2574c,0xf2b632,0x3f8fd0,0x4aa870];
    parts.town.add(stage.row('pole',SITES.quay.flags.map(([x,z])=>({x,y:this.town(x,z),z})),1.35));
    SITES.quay.flags.forEach(([x,z],i)=>{const pole=put(parts.town,new T.Group(),x,this.town(x,z),z);pole.scale.setScalar(1.35);for(let k=0;k<3;k++){const c=stage.cloth(dyes[(i+k)%4],.95,.48,.8);c.position.set(.04,4.62-k*.56,0);pole.add(c);this.cloths.push(c);}});
    // ---- bins, and what people dropped
    (['blue','yellow','brown','green','grey'] as const).forEach((c,i)=>{const [x,z]=SITES.bins[i];this.bins.push(put(parts.town,stage.model('bin-'+c),x,this.town(x,z),z));});
    ['newspaper','can','bottle','carton','jar','tin','tissue','pizza-box','shampoo'].forEach((name,i)=>{const [x,z]=SITES.litter[i];this.litter.push(put(parts.town,stage.model(name),x,this.town(x,z),z,i*1.7));});
    const shape=this.own(stage.shapeOf('wing'));
    this.butterflies=new T.InstancedMesh(shape,this.own(new T.MeshBasicMaterial({side:T.DoubleSide})),64);this.butterflies.frustumCulled=false;this.owned.push(this.butterflies);
    const bright=['#ff9d3c','#4fb4ff','#ffd84a','#f27ac0','#b58cff'].map(c=>new T.Color(c));
    for(let i=0;i<64;i++)this.butterflies.setColorAt(i,bright[(i>>1)%5]);
    this.butterflies.visible=false;parts.town.add(this.butterflies);
    this.buildMills(put);this.showRubbish(false);
    // ---- the planets' stands before the observatory
    const h=SITES.heavens;
    parts.town.add(stage.row('stand',Array.from({length:9},(_,i)=>{const x=h.x+i*h.step;return {x,y:this.town(x,h.z),z:h.z};}),.82));
    this.standSun=put(parts.town,stage.model('sun',.62),h.x,this.town(h.x,h.z)+.75,h.z);this.standSun.userData.y=this.standSun.position.y;this.standSun.userData.size=this.standSun.scale.x;
    ['mercury','venus','earth','mars','jupiter','saturn','uranus','neptune'].forEach((name,i)=>{const o=stage.model(name,5.2);o.visible=false;o.userData.reach=5.3+i*1.82+(i>3?.8:0);o.userData.pace=.42/Math.sqrt(i+1.4);parts.always.add(o);this.orbiters.push(o);});
    const star=stage.model('sun',7);star.position.set(ORRERY.x,ORRERY.y,ORRERY.z);star.visible=false;parts.always.add(star);this.orbiters.push(star);
    // Up there they are lit by their own Sun, not by the town's evening.
    const sunlit=this.own(painted(new T.MeshStandardMaterial({roughness:.7,side:T.DoubleSide,fog:false}),{},{surface:'outgoingLight=diffuseColor.rgb*(.62+.55*max(0.,dot(normal,normalize(vec3(-.4,.5,.8)))));'},'deed-sunlit'));for(const o of this.orbiters)o.traverse(n=>{if(n instanceof T.Mesh){n.material=sunlit;n.castShadow=n.receiveShadow=false;}});
    this.buildStars();
    {const ring=this.own(new T.RingGeometry(.992,1,160)),line=this.own(new T.MeshBasicMaterial({color:0xbcd4ff,transparent:true,opacity:0,side:T.DoubleSide,depthWrite:false,fog:false,toneMapped:false}));for(let i=0;i<8;i++){const m=new T.Mesh(ring,line);m.scale.setScalar(this.orbiters[i].userData.reach);this.rounds.add(m);}this.rounds.position.set(ORRERY.x,ORRERY.y,ORRERY.z);this.rounds.rotation.set(Math.PI/2-ORRERY.tip,FACE.a,0,'YXZ');this.rounds.visible=false;this.rounds.userData.line=line;parts.always.add(this.rounds);}
    // ---- treasure, found
    const m=SITES.meadow,my=this.town(m.x-2.6,m.z-1.8);
    this.chest=put(parts.town,stage.model('chest',1.3),m.x-2.6,my+.06,m.z-1.8,.5) as T.Group;{const pit=stage.model('hole',1.27);pit.position.y=-.04;this.chest.add(pit);}
    this.lid=stage.model('chest-lid');this.lid.position.set(0,.60,-.36);this.lid.rotation.x=-1.9;this.chest.add(this.lid);
    put(parts.town,stage.flag(),m.x,this.town(m.x,m.z),m.z);
    this.buildFair(put);
    // ---- fires in the sky
    const r=SITES.fires;
    for(let i=0;i<8;i++){const a=r.turns[i]*Math.PI/180,x=r.x+Math.cos(a)*r.radius,z=r.z+Math.sin(a)*r.radius;this.fires.push(put(parts.sky,new T.Group(),x,this.host.ground('sky',x,z),z) as T.Group);}
    this.setOut('sky','brazier',this.fires,1);
    // Once the class has lit them they burn all day.
    for(const f of this.fires){const flame=stage.fire(1.25);flame.position.set(f.position.x,f.position.y+1,f.position.z);flame.visible=false;parts.sky.add(flame);this.flames.push(flame);}
    const shaft=this.own(new T.CylinderGeometry(9,2.2,150,40,1,true).translate(0,75,0));
    for(const [k,wide] of [1.5,.5].entries()){
      const ray=new T.Mesh(shaft,this.own(new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{lit:{value:0},clock:stage.clock},
        vertexShader:'varying vec2 vUv;varying float face;void main(){vUv=uv;vec4 p=modelViewMatrix*vec4(position,1.);face=abs(dot(normalize(normalMatrix*normal),normalize(p.xyz)));gl_Position=projectionMatrix*p;}',
        fragmentShader:`uniform float lit,clock;varying vec2 vUv;varying float face;void main(){float s=.75+.25*sin(vUv.x*56.+clock*${k?'-1.3':'.8'})*sin(vUv.y*30.-clock*3.);float a=pow(face,${k?'2.2':'4.2'})*pow(1.-vUv.y,.8)*s*lit*${k?'1.15':'.62'};gl_FragColor=vec4(mix(vec3(1.,.60,.10),vec3(1.,.93,.62),clamp(a*1.25,0.,1.)),min(.95,a));}`})));
      ray.scale.set(wide,1,wide);ray.renderOrder=4;ray.frustumCulled=false;this.beam.add(ray);
    }
    const glare=new T.Sprite(this.own(new T.SpriteMaterial({map:this.own(softDisc()),color:0xffc65a,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false,toneMapped:false})));glare.position.set(0,9,0);glare.renderOrder=3;this.beam.add(glare);this.glare=glare;
    this.beam.position.set(121,78,28);this.beam.visible=false;parts.always.add(this.beam);
    // ---- life round the clam
    const c=SITES.chain;
    for(let i=0;i<5;i++){const x=c.x+(i-2)*c.step;this.reefStands.push(put(parts.sea,new T.Group(),x,this.host.ground('sea',x,c.z),c.z));}
    this.setOut('sea','stand',this.reefStands,.9);
    const body=stage.geometryOf('small-fish')!,fish=this.own(stage.shapeOf('small-fish'));
    this.shoal=new T.InstancedMesh(fish,body.material,70);this.owned.push(this.shoal);this.shoal.frustumCulled=false;this.shoal.visible=false;parts.sea.add(this.shoal);
    this.reefGlow=new T.Mesh(this.own(new T.CylinderGeometry(8.6,9.8,11,48,1,true).translate(0,5,0)),this.own(new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms:{lit:{value:0},clock:stage.clock},
      vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'uniform float lit,clock;varying vec2 vUv;void main(){float w=.5+.5*sin(vUv.x*75.+clock*.8+sin(vUv.y*6.-clock));gl_FragColor=vec4(mix(vec3(.15,.9,.8),vec3(.95,.45,.9),.5+.5*sin(vUv.x*12.+clock*.4))*smoothstep(0.,.42,vUv.y)*pow(1.-vUv.y,1.3)*pow(w,2.2)*(.75+.25*sin(clock*.9))*lit*.46,1.);}'})));
    this.reefGlow.position.set(-94,this.host.ground('sea',-94,135),126);this.reefGlow.visible=false;parts.sea.add(this.reefGlow);
    for(const id of DEED_IDS)this.apply(id,false);
  }

  /** Once the treasure is found the meadow is dressed for a fair: staffs with pennants, and bunting from one to the next. */
  private buildFair(put:(part:T.Group,object:T.Object3D,x:number,y:number,z:number,yaw?:number)=>T.Object3D) {
    const {stage}=this,m=SITES.meadow,dyes=[0xe2574c,0xf2b632,0x3f8fd0,0x4aa870,0xe888b4],n=10,heads:T.Vector3[]=[];
    this.parts.town.add(this.fair);
    for(let i=0;i<n;i++){
      const a=(i+.5)/n*Math.PI*2,x=m.x+Math.cos(a)*14.2,z=m.z+Math.sin(a)*7.8,y=this.town(x,z),staff=stage.model('pole',.82),cloth=stage.cloth(dyes[i%5],1.5,.72,.86);
      cloth.position.set(.04,4.55,0);staff.add(cloth);put(this.fair,staff,x,y,z,-.5);heads.push(new T.Vector3(x,y+3.1,z));
    }
    const triangle=this.own(new T.BufferGeometry());triangle.setAttribute('position',new T.Float32BufferAttribute([-.15,0,0,.15,0,0,0,-.34,0],3));triangle.setAttribute('normal',new T.Float32BufferAttribute([0,0,1,0,0,1,0,0,1],3));
    const at:{p:T.Vector3;yaw:number}[]=[],cords:T.BufferGeometry[]=[];
    heads.forEach((head,i)=>{const next=heads[(i+1)%n],w=line(head,next,.42);cords.push(new T.TubeGeometry(w,14,.014,4));const count=Math.round(w.getLength()/.46);for(let k=1;k<count;k++)at.push({p:w.getPoint(k/count),yaw:-Math.atan2(next.z-head.z,next.x-head.x)});});
    const cord=new T.Mesh(this.own(mergeGeometries(cords)!),this.own(new T.MeshStandardMaterial({color:0xf4ead2,roughness:.9})));cords.forEach(c=>c.dispose());this.fair.add(cord);
    const flags=new T.InstancedMesh(triangle,this.own(new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.8})),at.length),o=new T.Object3D(),tone=new T.Color();this.owned.push(flags);
    at.forEach(({p,yaw},i)=>{o.position.copy(p);o.rotation.set(0,yaw,0);o.updateMatrix();flags.setMatrixAt(i,o.matrix);flags.setColorAt(i,tone.set(dyes[i%5]));});flags.frustumCulled=false;this.fair.add(flags);
    this.fair.visible=false;
  }
  // ---- the circuit on its bench
  readonly nodes:T.Vector3[]=[];private readonly wiring:T.Mesh[]=[];private bench=new T.Group();
  private buildCircuit(put:(part:T.Group,object:T.Object3D,x:number,y:number,z:number,yaw?:number)=>T.Object3D) {
    const {x,z}=SITES.circuit,y=this.town(x,z);
    put(this.parts.town,this.stage.model('battery'),x-4.6,y,z);put(this.parts.town,this.stage.model('bulb',.88),x+4.6,y,z);
    this.glass=this.own(new T.MeshStandardMaterial({color:0xffdc90,transparent:true,opacity:.72,roughness:.14,metalness:.12,side:T.DoubleSide,emissive:0xffb236,emissiveIntensity:.18,depthWrite:false}));
    // Faceted 6-sided Fontaine crystal lantern housing replacing the rounded modern bulb silhouette.
    const profile=[[.11,.50],[.22,.64],[.23,.94],[.14,1.12],[0,1.22]];
    const glass=new T.Mesh(this.own(new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),6)),this.glass);
    glass.scale.setScalar(1.02);glass.renderOrder=3;put(this.parts.town,glass,x+4.6,y,z);
    this.parts.town.add(this.bench);
    this.current=new T.InstancedMesh(this.own(new T.SphereGeometry(.075,10,8)),this.own(new T.MeshBasicMaterial({color:0xfff2a0,toneMapped:false})),34);
    this.owned.push(this.current);this.current.frustumCulled=false;this.current.visible=false;this.parts.town.add(this.current);
    this.layCircuit(2);
  }
  /** Battery, so many gaps between pairs of clips, bulb, and a return wire behind. Gives the middle of each gap. */
  layCircuit(gaps:number) {
    for(const wire of this.wiring){wire.geometry.dispose();(wire.material as T.Material).dispose();}
    this.wiring.length=0;this.clips?.traverse(o=>{if(o instanceof T.InstancedMesh)o.dispose();});this.bench.clear();this.nodes.length=0;
    const clips:{x:number;y:number;z:number;yaw:number}[]=[];
    const {x,z}=SITES.circuit,y=this.town(x,z)+.06,at=(dx:number,dy=0,dz=0)=>new T.Vector3(x+dx,y+dy,z+dz);
    this.loop=[];
    const wire=(points:T.Vector3[])=>{const curve=new T.CatmullRomCurve3(points,false,'centripetal');this.loop.push(...curve.getSpacedPoints(Math.max(4,Math.round(curve.getLength()/.22))));const m=new T.Mesh(new T.TubeGeometry(curve,Math.max(30,Math.ceil(curve.getLength()*12)),.028,8),new T.MeshStandardMaterial({color:0x9e6c3a,roughness:.42,metalness:.46,emissive:0xffc040,emissiveIntensity:0}));m.castShadow=true;this.bench.add(m);this.wiring.push(m);};
    let from=-4.35;
    for(let i=0;i<gaps;i++){
      const mid=-3.6+7.2*(i+1)/(gaps+1),half=.34;
      for(const s of [-1,1]){const p=at(mid+s*half,-.06);clips.push({x:p.x,y:p.y,z:p.z,yaw:Math.PI/2});}
      wire([at(from,i?.82:.5),at(from+.35,.1),at(mid-half-.3,.05),at(mid-half,.80)]);
      this.nodes.push(at(mid,.72));from=mid+half;
    }
    if(clips.length)this.bench.add(this.clips=this.stage.row('clip',clips));
    wire([at(from,.82),at(from+.3,.06),at(3.7,.05),at(4.5,.20)]);
    wire([at(4.7,.2),at(5.14,.09,.24),at(5.28,.05,.65),at(4.4,.04,1.5),at(0,.04,1.75),at(-4.4,.04,1.5),at(-5.4,.05,.6),at(-4.85,.4)]);
    return this.nodes;
  }
  private clips?:T.Group;
  private readonly bridges=new T.Group();
  /** Lays these things across the gaps, for as long as the market is lit. */
  bridge(names:readonly string[]) {
    this.bridges.clear();this.parts.town.add(this.bridges);
    names.forEach((name,i)=>{const n=this.nodes[i];if(!n)return;const lie=this.stage.across(name,{x:n.x,y:n.y+.17,z:n.z},.80),o=this.stage.model(name,lie.scale);o.position.set(lie.at.x,lie.at.y,lie.at.z);o.quaternion.copy(lie.turn);this.bridges.add(o);});
  }
  /** Current runs only once the ring is closed: then every wire has it, and the bulb. */
  power(closed:boolean) {
    for(const w of this.wiring)(w.material as T.MeshStandardMaterial).emissiveIntensity=closed?.8:0;
    this.bulb.lit=closed?1:0;
  }

  private readonly reefStands:T.Object3D[]=[];
  private readonly sets:Partial<Record<'sky'|'sea',T.Group>>={};
  /** The eight braziers, the five stands on the reef: one row of shapes wherever the markers now stand. */
  private setOut(place:'sky'|'sea',name:string,at:readonly T.Object3D[],scale:number) {
    const old=this.sets[place];
    old?.traverse(o=>{if(o instanceof T.InstancedMesh)o.dispose();});old?.removeFromParent();
    this.parts[place].add(this.sets[place]=this.stage.row(name,at.map(o=>({x:o.position.x,y:o.position.y,z:o.position.z})),scale));
  }
  /** Deferred realms initially have only an approximate floor. Match their actual walkmesh on arrival. */
  alignRealm(place:'sky'|'sea') {
    const align=(object:T.Object3D)=>{
      const p=object.position;
      p.y=this.host.ground(place,p.x,p.z);
      object.updateMatrix();
    };
    if(place==='sky'){
      this.fires.forEach((fire,i)=>{
        align(fire);
        this.flames[i].position.y=fire.position.y+1;
        this.flames[i].updateMatrix();
      });
      this.setOut('sky','brazier',this.fires,1);
    }
    else {
      this.reefStands.forEach(align);this.setOut('sea','stand',this.reefStands,.9);
      if(this.reefGlow)this.reefGlow.position.y=this.host.ground('sea',-94,135);
    }
  }
  /** What the quests have set up for good, as place, x, z, radius and height: nobody walks through these. */
  solids():(readonly [Place,number,number,number,number])[] {
    const c=SITES.circuit,h=SITES.heavens,sea=SITES.chain,b=SITES.bell,m=SITES.meadow,turn=-.45;
    return [...SITES.bins.slice(0,4).map(([x,z])=>[null,x,z,.44,1.2] as const),[null,c.x-4.6,c.z,.62,1.2],[null,c.x+4.6,c.z,.36,1.4],...c.poles.map(([x,z])=>[null,x,z,.14,6] as const),
      ...Array.from({length:9},(_,i)=>[null,h.x+i*h.step,h.z,.34,1] as const),...[-1,1].map(s=>[null,b.x+Math.cos(turn)*s*.78,b.z+Math.sin(turn)*s*.78,.12,2.4] as const),[null,m.x,m.z,.14,2] as const,
      ...this.fires.map(f=>['sky',f.position.x,f.position.z,.42,1.2] as const),...Array.from({length:5},(_,i)=>['sea',sea.x+(i-2)*sea.step,sea.z,.36,1] as const)];
  }
  // ---- the field
  plots():Spot[] {
    const {x,z,step}=SITES.field;
    return Array.from({length:24},(_,i)=>{const px=x+(i%6-2.5)*step,pz=z+(Math.floor(i/6)-1.5)*step;return {x:px,y:this.town(px,pz),z:pz};});
  }
  /** First a seedling, then (when the planting is right) the flower itself. */
  grow(index:number,on:boolean,flower=true) {this.wanted[index]=on&&flower?1:0;this.shootWanted[index]=on&&!flower?1:0;}
  readonly cloud=new T.Group();
  private buildCloud() {
    const puff=this.own(new T.IcosahedronGeometry(1,3)),white=this.own(new T.MeshStandardMaterial({color:0xffffff,roughness:1,emissive:0xbfd4e6,emissiveIntensity:.35}));
    for(const [x,y,z,r] of [[0,0,0,.95],[-.95,-.12,.1,.72],[.95,-.10,-.1,.76],[-.45,.42,-.1,.66],[.42,.46,.1,.70],[-1.6,-.28,0,.46],[1.62,-.26,0,.48]] as const){const m=new T.Mesh(puff,white);m.position.set(x,y,z);m.scale.set(r,r*.82,r);m.castShadow=true;this.cloud.add(m);}
    this.cloud.visible=false;this.parts.town.add(this.cloud);
  }
  private shoots?:T.InstancedMesh;private readonly shootGrown=new Float32Array(24);private readonly shootWanted=new Float32Array(24);
  private beds?:Spot[];
  private plantAll() {
    const pose=new T.Object3D(),m=new T.Matrix4(),plots=this.beds??=[...this.plots(),...Array.from({length:18},(_,k)=>{const x=178.2+k*.70,z=144.5-.45*(k%2)-.5*Math.sin(k*.37);return {x,y:this.town(x,z)-.08,z};})];
    for(const {mesh,base} of this.flowers){
      let count=0;
      for(let k=0;k<14;k++){
        const i=k*3+mesh.userData.kind,p=plots[i],s=Math.max(.001,this.grown[i]);
        if(s<=.001)continue;
        pose.position.set(p.x,p.y+.08,p.z);pose.rotation.set(0,i*2.4,0);pose.scale.setScalar(s*1.05*(1+.18*Math.sin(Math.min(1,s)*Math.PI)));pose.updateMatrix();
        mesh.setMatrixAt(count++,m.multiplyMatrices(pose.matrix,base));
      }
      mesh.count=count;
      mesh.visible=count>0;
      if(count){mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.frustumCulled=true;}
    }
    for(let i=0;i<24;i++){const p=plots[i],g=this.shootGrown[i],s=Math.max(.001,g<1?1-(1-g)**3*(1+1.6*Math.sin(g*7)):1);pose.position.set(p.x,p.y+.10,p.z);pose.rotation.set(0,i*1.9,0);pose.scale.set(1.55*Math.min(1,s+.2),1.55*s,1.55*Math.min(1,s+.2));if(g<=.001)pose.scale.setScalar(.001);pose.updateMatrix();this.shoots!.setMatrixAt(i,pose.matrix);}
    this.shoots!.visible=this.shootGrown.some(value=>value>.001);
    this.shoots!.instanceMatrix.needsUpdate=true;
  }

  // ---- stepping stones
  /** Round the great lotus small ones lie closed in the water, and open after it. */
  private lilies?:T.InstancedMesh;private readonly lilyAt:{x:number;z:number;size:number;turn:number;late:number}[]=[];private bloom=0;private shownBloom=-1;
  private buildLilies() {
    const petal=this.stage.geometryOf('petal')!,[lx,lz]=SITES.lagoon.to;let seed=11;const random=()=>(seed=seed*16807%2147483647)/2147483647;
    for(let tries=0;tries<500&&this.lilyAt.length<22;tries++){
      const a=random()*Math.PI*2,r=4.6+random()*11,x=lx+Math.cos(a)*r,z=lz+Math.sin(a)*r;
      if([[0,0],[1,0],[-1,0],[0,1],[0,-1]].some(([i,j])=>this.town(x+i,z+j)>-.25)||this.lilyAt.some(l=>Math.hypot(l.x-x,l.z-z)<2)||this.stoneSpots(8).some(p=>Math.hypot(p.x-x,p.z-z)<1.8))continue;
      this.lilyAt.push({x,z,size:.42+random()*.34,turn:random()*6.28,late:r/16});
    }
    const whole=this.own(this.stage.shapeOf('petal')),shape=detectDeviceTier()==='desktop'?whole:coarser(whole,grain(whole,5));if(shape!==whole)this.own(shape);
    const mesh=this.lilies=new T.InstancedMesh(shape,petal.material,this.lilyAt.length*13),tone=new T.Color();this.owned.push(mesh);mesh.frustumCulled=false;mesh.name='deed-lilies';mesh.userData.site=[lx,lz,85];
    this.lilyAt.forEach((l,i)=>{for(let k=0;k<13;k++)mesh.setColorAt(i*13+k,tone.set(['#ffffff','#ffd9ec','#fff0c8','#e6d6ff'][i%4]));});this.parts.town.add(mesh);
  }
  private openLilies() {
    const o=new T.Object3D(),mesh=this.lilies;if(!mesh)return;
    o.rotation.order='YXZ';
    this.lilyAt.forEach((l,i)=>{
      const k=Math.max(0,Math.min(1,this.bloom*2.2-l.late*1.2)),e=k<1?1-(1-k)**3*(1+1.1*Math.sin(k*6)):1;
      for(let p=0;p<13;p++){const inner=p<5,a=l.turn+(inner?p*1.2566:(p-5)*.7854+.3);o.rotation.set(inner?.10+.55*e:.16+1.02*e,a,0);const s=l.size*(inner?.7:1)*(.55+.45*e);o.position.set(l.x+Math.sin(a)*.12*s,.02,l.z+Math.cos(a)*.12*s);o.scale.setScalar(s);o.updateMatrix();mesh.setMatrixAt(i*13+p,o.matrix);}
    });mesh.instanceMatrix.needsUpdate=true;
    mesh.computeBoundingSphere();mesh.frustumCulled=true;
  }
  /** Cuts a word into the top of a stepping stone, to be read on the way out. */
  carveStone(index:number,text:string) {
    const s=this.steps[index];if(!s)return;
    const [ax,az]=SITES.lagoon.from,[bx,bz]=SITES.lagoon.to,word=this.stage.carve(text,1.16,.58);word.rotation.order='YXZ';word.rotation.set(-Math.PI/2,Math.atan2(-(bx-ax),-(bz-az))-s.object.rotation.y,0);word.position.y=.024;s.object.add(word);
  }
  stoneSpots(count:number):{x:number;z:number}[] {
    const [ax,az]=SITES.lagoon.from,[bx,bz]=SITES.lagoon.to,d=Math.hypot(bx-ax,bz-az),end=d-3.38;
    // Bow out into the lagoon so the shorter shore-to-lotus run still has room for the words.
    return Array.from({length:count},(_,i)=>{
      const fraction=count===1?1:i/(count-1);
      const t=fraction-.027*Math.sin(2*Math.PI*fraction),along=end*t;
      const bend=(count<6?1.65:count===6?2.45:3.05)*Math.sin(Math.PI*t);
      return {x:ax+((bx-ax)*along-(bz-az)*bend)/d,z:az+((bz-az)*along+(bx-ax)*bend)/d};
    });
  }
  layStones(count:number,up:boolean) {
    // A short sentence has fewer stones, so they are broader: the steps between them stay short enough to walk.
    this.clearStones();this.breadth=count<6?1.24:1;
    this.stoneSpots(count).forEach(({x,z},i)=>{const object=this.stage.model('step',1.12*this.breadth);object.rotation.y=i*1.3;this.parts.town.add(object);this.steps.push({object,x,z,rise:up?1:0,goal:up?1:0,solid:false});});
  }
  /** The stones back to the shore, for someone out on the water. */
  ashore(x:number,z:number):{x:number;z:number}[] {
    const spots=this.steps.filter(s=>s.solid);if(!spots.length)return [];
    const [lx,lz]=SITES.lagoon.to,here=Math.hypot(x-lx,z-lz)<2.7?spots.length:spots.findIndex(s=>Math.hypot(x-s.x,z-s.z)<1.3);
    return here<0?[]:[...spots.slice(0,here).reverse().map(({x,z})=>({x,z})),{x:42.4,z:124.6}];
  }
  /** From the shore out to the lotus, when the stones are up. */
  across(x:number,z:number):{x:number;z:number}[] {
    const [lx,lz]=SITES.lagoon.to;
    return Math.hypot(x-lx,z-lz)<1&&this.steps.length?[{x:42.4,z:126},...this.steps.map(({x,z})=>({x,z}))]:[];
  }
  raiseStone(index:number) {if(this.steps[index])this.steps[index].goal=1;}
  stoneTop(index:number):Spot {const s=this.steps[index];return {x:s.x,y:.24,z:s.z};}
  private breadth=1;
  private clearStones() {this.steps.forEach((s,i)=>{this.stage.uncarve(s.object);s.object.removeFromParent();if(s.solid)this.host.stone('word-'+i);});this.steps.length=0;}
  openLotus(on:boolean){this.opening=on?1:0;}

  // ---- colour, freight, sky
  get pool(){return this.host.pool;}
  private readonly rainbow=new T.Mesh(new T.PlaneGeometry(1,.5).translate(0,.25,0),new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{lit:{value:0},drawn:{value:0}},
    vertexShader:'varying vec2 p;void main(){p=vec2(position.x*2.,position.y*2.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform float lit,drawn;varying vec2 p;
      void main(){float r=length(p),b=(r-.80)/.18,a=atan(p.y,p.x)/3.14159;if(b<-.1||b>1.1)discard;
        float s=clamp(b,0.,.999)*7.,k=floor(s),f=smoothstep(.30,.70,fract(s));
        vec3 q[8];q[0]=vec3(.30,.05,.62);q[1]=vec3(.12,.12,.72);q[2]=vec3(.02,.36,.92);q[3]=vec3(.04,.62,.16);q[4]=vec3(.98,.80,.02);q[5]=vec3(1.,.36,.01);q[6]=vec3(.90,.03,.04);q[7]=q[6];
        int j=int(k);vec3 c=mix(q[j],q[j+1],j<6?f*.0+smoothstep(.72,1.,fract(s)):0.);
        float lead=1.-smoothstep(drawn-.10,drawn,1.-a);
        float edge=smoothstep(-.12,.16,b)*(1.-smoothstep(.84,1.12,b)),ends=smoothstep(0.,.14,a)*smoothstep(0.,.14,1.-a);
        gl_FragColor=vec4(c,edge*ends*lead*lit);
        #include <colorspace_fragment>
      }`}));
  private bow=0;private hue=0;
  /** A rainbow in the spray, turned to whoever made it. */
  showRainbow(fromX:number,fromZ:number){const p=this.host.pool;this.rainbow.rotation.y=Math.atan2(fromX-p.x,fromZ-p.z);this.bow=30;(this.rainbow.material as T.ShaderMaterial).uniforms.drawn.value=0;}
  private spread=-1;
  /** Paint has gone in at (x, z): the new colour unfurls from there, and the jets take it up a little later. */
  pourDye(rgb:readonly number[],paint:readonly number[],x:number,z:number,seconds=120) {
    const p=this.host.pool;if(this.spread>=0)p.base.value.copy(p.bloom.value);
    this.dyeGoal.set(rgb[0],rgb[1],rgb[2],.92);this.dyeUntil=seconds;
    p.bloom.value.copy(this.dyeGoal);p.paint.value.set(paint[0],paint[1],paint[2],1);p.front.value.set(x-p.x,-(z-p.z),.25,0);this.spread=0;
  }
  dyeFountain(rgb:readonly number[]|undefined,seconds=90) {
    if(rgb){this.dyeGoal.set(rgb[0],rgb[1],rgb[2],.92);this.dyeUntil=seconds;}else{this.dyeGoal.w=0;this.dyeUntil=0;}
  }
  berth(){const [x,z]=SITES.quay.boat;this.sail={t:0,going:false,away:false,load:0,tilt:0};this.boat.position.set(x,.26,z);this.boat.rotation.set(0,BERTHED,0);}
  loadBoat(share:number,tilt=0){this.sail.load=share;this.sail.tilt=tilt;}
  deckSpot(i:number):Spot{const a=this.boat.rotation.y,r=-.9+(i%3)*.85;return {x:this.boat.position.x+Math.sin(a)*r,y:.85+(i>2?.72:0),z:this.boat.position.z+Math.cos(a)*r};}
  setSail(){this.sail.going=true;}
  nightfall(seconds:number,depth=1){this.nightGoal=depth;this.nightUntil=seconds;}
  showRubbish(on:boolean){this.bins[4].visible=on;}
  private readonly mills:{group:T.Object3D;sails:T.Object3D;late:number;turn:number}[]=[];private milled=0;
  private buildMills(put:(part:T.Group,object:T.Object3D,x:number,y:number,z:number,yaw?:number)=>T.Object3D) {
    for(const [i,[x,z,size]] of ([[178.5,143.4,1.15],[181,142.6,1.4],[184,142.2,1.65],[187,142.6,1.4],[189.5,143.4,1.15]] as const).entries()){
      const group=this.stage.model('pinwheel',size),sails=this.stage.model('pinwheel-sails');sails.position.set(0,1.9,.04);group.add(sails);group.userData.size=size;group.visible=false;put(this.parts.town,group,x,this.town(x,z),z);this.mills.push({group,sails,late:Math.abs(i-2)/3,turn:i});
    }
  }
  /** The lid bobs as something drops in. */
  gulp(index:number){const bin=this.bins[index];this.stage.tween(.5,t=>{const k=Math.sin(t*Math.PI*3)*(1-t);bin.scale.set(1+.10*k,1-.16*k,1+.10*k);},()=>bin.scale.setScalar(1));}
  showLitter(index:number,on:boolean){this.litter[index].visible=on;}
  hideLitter(){for(const l of this.litter)l.visible=false;}
  /** It stays where it was dug up. */
  settleChest(at:{x:number;y:number;z:number},yaw:number){this.chest.position.set(at.x,at.y,at.z);this.chest.rotation.y=yaw;}
  showChest(on:boolean){this.chest.visible=on;}

  /** Activates or clears a deed's visual effect. Completed deed effects last 60s and then fade out smoothly. */
  private readonly awards=new Map<LessonId,T.Group>();
  apply(id:DeedId,on:boolean,fresh=false) {
    if(isLesson(id)){
      let ring=this.awards.get(id);
      if(on&&!ring){
        const {place,spots}=LESSONS[id],[x,z]=spots[1];
        ring=lessonProp('award',0,'');
        ring.position.set(x,this.host.ground(place,x,z)+2.5,z);
        this.parts[place??'town'].add(ring);
        this.awards.set(id,ring);
      }
      if(ring)ring.visible=on;
    }
    if(on){this.done.add(id);this.until.set(id,DEED_EFFECT_SECONDS);}
    else {this.done.delete(id);this.until.delete(id);}
    if(id==='paint'&&(!fresh||!on)){this.dyeFountain(undefined);if(!on)this.bow=0;}
    if(id==='treasure')this.showChest(on);
    if(id==='planting')for(let i=0;i<24;i++)if(!fresh||on)this.grow(i,on);
    if(id==='stones'&&!fresh){if(on)this.layStones(6,true);else this.layStones(0,false);}
    if(id==='stones')this.openLotus(on);
    if(id==='circuit'&&(!fresh||!on)){if(on&&!this.bridges.children.length)this.bridge(['key','spoon']);else if(!on)this.bridge([]);this.power(on);}
    if(id==='cargo'&&(!fresh||!on)){this.berth();if(on){this.sail.away=true;this.sail.t=1;}}
    if(id==='cargo')this.flagsUp=on;
    if(id==='recycle'){for(const l of this.litter)l.visible=!on;for(let i=24;i<42;i++)this.wanted[i]=on?1:0;}
  }
  private readonly cloths:T.Mesh[]=[];private flagsUp=false;private hoisted=0;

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
    if(!still)for(const ring of this.awards.values())if(ring.visible)ring.rotation.y=s*.82;
    // Expire active deed visual effects cleanly after 60 seconds so the coastal town stays calm and uncluttered.
    for(const [id,left] of [...this.until]){
      const next=left-dt;
      if(next<=0){
        this.until.delete(id);
        if(id==='stones'){this.done.delete(id);this.openLotus(false);for(const stone of this.steps)stone.goal=0;}
        else this.apply(id,false);
      } else this.until.set(id,next);
    }
    const eye=camera.position,under=eye.y<-.02&&!overview;
    this.parts.town.visible=!under;this.parts.sky.visible=this.skyShown&&!overview||overview&&pet.place==='sky';this.parts.sea.visible=under||overview&&pet.place==='sea';this.parts.always.visible=!under&&!overview;
    {
      const near=(eye.x-SITES.circuit.x)**2+(eye.z-SITES.circuit.z)**2<(FADES.shows(this.bench)?90:85)**2;
      FADES.set(this.bench,overview||near,0,overview!==this.benchOverview);this.benchOverview=overview;
    }
    // flowers
    let moved=false;for(let i=0;i<42;i++){const n=toward(this.grown[i],this.wanted[i],1.9);if(n!==this.grown[i]){this.grown[i]=n;moved=true;}}
    for(let i=0;i<24;i++){const n=toward(this.shootGrown[i],this.shootWanted[i],2.4);if(n!==this.shootGrown[i]){this.shootGrown[i]=n;moved=true;}}
    if(moved)this.plantAll();
    // stones
    this.steps.forEach((stone,i)=>{
      stone.rise=toward(stone.rise,stone.goal,.9);const k=stone.rise*stone.rise*(3-2*stone.rise);
      stone.object.position.set(stone.x,-1.5+1.73*k,stone.z);stone.object.visible=stone.rise>.01;
      const solid=stone.rise>.97;if(solid!==stone.solid){stone.solid=solid;this.host.stone('word-'+i,solid?{x:stone.x,z:stone.z,r:1.04*this.breadth,top:.24}:undefined);}
    });
    if(!this.lotusSolid){this.lotusSolid=true;const [x,z]=SITES.lagoon.to;this.host.stone('lotus',{x,z,r:2.5,top:.30});}
    this.open=toward(this.open,this.opening,.5);
    this.bloom=toward(this.bloom,this.done.has('stones')?1:0,.34);if(this.bloom!==this.shownBloom){this.shownBloom=this.bloom;this.openLilies();}
    this.petals.forEach((p,k)=>{const o=this.open*this.open*(3-2*this.open);p.rotation.x=(k<6?.12+1.02*o:.20+1.28*o)+(still?0:.015*Math.sin(s*1.3+k));});
    // fountain: the colour just mixed, then every colour in turn once the class has painted it
    if(this.dyeUntil>0){
      this.dyeUntil-=dt;if(this.dyeUntil<=0&&!this.done.has('paint'))this.dyeGoal.w=0;
      // The round of colours sets out from the one just made.
      if(this.dyeUntil<=0&&this.done.has('paint')){const h={h:0,s:0,l:0};new T.Color(this.dye.x,this.dye.y,this.dye.z).getHSL(h);this.hue=((h.h-s*.016)%1+1)%1;}
    }
    const goal=this.dyeGoal;
    if(this.dyeUntil<=0&&this.done.has('paint')){const c=new T.Color().setHSL((s*.016+this.hue)%1,.85,.42);goal.set(c.r,c.g,c.b,.88);}
    const pool=this.host.pool,bow=(this.rainbow.material as T.ShaderMaterial).uniforms;
    this.bow=Math.max(0,this.bow-dt);if(bow.drawn.value<1.1&&this.bow>0){
      bow.drawn.value=Math.min(1.1,bow.drawn.value+dt*.50);const a=Math.PI*(1-Math.min(1,bow.drawn.value-.05)),r=17*.445,c=Math.cos(this.rainbow.rotation.y),n=Math.sin(this.rainbow.rotation.y);
      if(a>0)this.stage.burst({x:pool.x+Math.cos(a)*r*c,y:pool.y+Math.sin(a)*r,z:pool.z-Math.cos(a)*r*n},2,[0xffffff,0xfff0b0,0xffd0e8],.9,.8);
    }bow.lit.value=toward(bow.lit.value,this.bow>0?.74:0,.6);this.rainbow.visible=bow.lit.value>.005;
    if(this.spread>=0){
      this.spread+=dt;const a=this.spread,k=Math.min(1,a/5.4);pool.front.value.z=.25+pool.radius*2.75*(1-(1-k)**1.55);pool.front.value.w=a;pool.paint.value.w=Math.max(0,1-a/3.4);
      if(k>=1){pool.base.value.copy(pool.bloom.value);this.dye.copy(pool.bloom.value);pool.front.value.z=0;this.spread=-1;}
    }
    this.dye.lerp(goal,(this.spread<0||this.spread>1?1:0)*(1-Math.exp(-dt*(this.spread<0?1.6:1.1))));this.host.dye.value.copy(this.dye);if(this.spread<0)pool.base.value.copy(this.dye);
    // lights
    const on=this.done.has('circuit')||this.forceLights;this.lit=toward(this.lit,on?1:0,.42);const reach=this.lit*1.08;
    if(this.lit!==this.shownLit){
      this.shownLit=this.lit;this.beadLight.color.setRGB(1,1,1);const tone=new T.Color();
      this.beadTones.forEach((c,i)=>{const k=Math.max(0,Math.min(1,(reach-i/this.beadTones.length)*14));this.beads!.setColorAt(i,tone.copy(c).multiplyScalar(.26+1.1*k));});this.beads!.instanceColor!.needsUpdate=true;
    }
    (this.glow!.material as T.ShaderMaterial).uniforms.reach.value=reach;
    (this.glow!.material as T.ShaderMaterial).uniforms.lit.value=(.45+.55*this.night)*(still?1:.92+.08*Math.sin(s*3));(this.glow!.material as T.ShaderMaterial).uniforms.high.value=view.height;this.glow!.visible=this.lit>.01;
    {const w=this.warmth!,k=this.lit*(.10+.55*this.night);w.material.uniforms.lit.value=k;w.visible=k>.01;}
    const current=this.current!;current.visible=this.bulb.lit>0&&Math.hypot(eye.x-SITES.circuit.x,eye.z-SITES.circuit.z)<45;
    if(current.visible){
      const m=new T.Matrix4(),n=this.loop.length;
      for(let i=0;i<34;i++){const at=((i/34+(still?0:s*.045))%1)*(n-1),k=Math.floor(at),p=this.loop[k].clone().lerp(this.loop[Math.min(n-1,k+1)],at-k);m.makeTranslation(p.x,p.y,p.z);current.setMatrixAt(i,m);}
      current.instanceMatrix.needsUpdate=true;
    }
    if(this.glass){this.glass.emissiveIntensity=toward(this.glass.emissiveIntensity,this.bulb.lit*2.4,5);this.glass.opacity=.60+.24*this.glass.emissiveIntensity/2.4;}
    // boat
    const b=this.sail,[bx,bz]=SITES.quay.boat;
    if(b.going){b.t=Math.min(1,b.t+dt/14);if(b.t>=1){b.going=false;b.away=true;}}
    if(b.going||b.away){
      const k=b.t**1.45,at=COURSE.getPointAt(Math.min(1,k)),way=COURSE.getTangentAt(Math.min(1,k)),want=Math.atan2(way.x,way.z),turn=Math.min(1,b.t*6),yaw=BERTHED+Math.atan2(Math.sin(want-BERTHED),Math.cos(want-BERTHED))*turn;
      this.boat.position.set(at.x,-.36+(still?0:.05*Math.sin(s*1.1)),at.z);
      this.boat.rotation.set(still?0:.02*Math.sin(s*.9),yaw,still?0:.05*Math.sin(s*.8)+.07*Math.sin(Math.PI*Math.min(1,b.t*2)));
      if(b.going&&!still&&(this.wake-=dt)<0){this.wake=.10;const a=this.boat.rotation.y,p=this.boat.position,foam=new T.Color(0xe8fbff);for(const side of [-1,1])this.stage.liquid.splash({x:p.x+Math.sin(a)*1.6+Math.cos(a)*side*.7,y:.06,z:p.z+Math.cos(a)*1.6-Math.sin(a)*side*.7},foam,2,{up:1.5,out:.9,size:.045,pale:.5});}
    } else {
      this.boat.position.y+=((.26-.62*Math.min(1.3,b.load)+(still?0:.035*Math.sin(s*1.2)))-this.boat.position.y)*(1-Math.exp(-dt*3));
      this.boat.rotation.z+=(b.tilt+(still?0:.02*Math.sin(s*.9))-this.boat.rotation.z)*(1-Math.exp(-dt*3));
    }
    const clear=Math.max(0,Math.min(1,(Math.hypot(eye.x-this.boat.position.x,eye.z-this.boat.position.z)-5)/2.2));this.boat.visible=overview||clear>.01;for(const m of this.hull)m.opacity=overview?1:clear;
    // the fair in the meadow comes up out of the ground, and the treasure glints
    this.fairUp=toward(this.fairUp,this.done.has('treasure')?1:0,.55);const m=SITES.meadow;this.fair.visible=this.fairUp>.01;
    if(this.fair.visible){const k=this.fairUp,up=k<1?1-(1-k)**3*(1+1.2*Math.sin(k*7)):1;this.fair.scale.y=Math.max(.01,up);this.fair.position.y=this.town(m.x,m.z)*(1-this.fair.scale.y);}
    if(this.chest.visible&&(this.glint-=dt)<0&&Math.hypot(eye.x-m.x,eye.z-m.z)<30){this.glint=.9+Math.random();const c=this.chest.position;this.stage.burst({x:c.x+(Math.random()-.5)*.7,y:c.y+.75,z:c.z+(Math.random()-.5)*.4},3,[0xfff3b0,0xffd24a],.25,1.1);}
    // what was collected has become pinwheels, which come up one after another and turn in the breeze
    this.milled=toward(this.milled,this.done.has('recycle')?1:0,.42);for(const m of this.mills){const k=Math.max(0,Math.min(1,this.milled*2-m.late)),e=k<1?1-(1-k)**3*(1+1.5*Math.sin(k*7)):1;m.group.visible=k>.01;m.group.scale.set(m.group.userData.size,Math.max(.01,m.group.userData.size*e),m.group.userData.size);if(!still)m.sails.rotation.z=-(s*(1.5+.35*Math.sin(s*.6+m.turn))+m.turn);}
    // the quay's flags run up their staffs one after another
    this.hoisted=toward(this.hoisted,this.flagsUp?1:0,.42);this.cloths.forEach((c,i)=>{const k=Math.max(0,Math.min(1,this.hoisted*2.2-(i/this.cloths.length)*1.2)),e=k*k*(3-2*k);c.visible=k>.01;c.position.y=1.4+(4.62-(i%3)*.56-1.4)*e;});
    // butterflies
    this.fluttering=toward(this.fluttering,this.done.has('recycle')?1:0,.6);this.humming=toward(this.humming,this.done.has('planting')?1:0,.6);const bf=this.butterflies!,village=this.fluttering>.02&&Math.hypot(eye.x-186,eye.z-144)<70,field=this.humming>.02&&Math.hypot(eye.x-71,eye.z-90)<70;bf.visible=village||field;
    if(bf.visible){
      const o=new T.Object3D();
      for(let i=0;i<32;i++){
        const here=i<18,cx=here?187:SITES.field.x,cz=here?143:SITES.field.z,wide=here?1:.52,size=here?this.fluttering:this.humming;
        const a=s*(.24+.05*(i%4))+i*1.9,x=cx+(Math.cos(a)*(4+i%6*1.6)+Math.sin(s*.7+i)*1.2)*wide,z=cz+Math.sin(a*.9)*(3+i%5*1.5)*wide,y=this.town(cx,cz)+1.1+(i%5)*.35+.35*Math.sin(s*1.9+i*2);
        const flap=.25+.95*Math.abs(Math.sin(s*9+i));
        for(const side of [0,1]){o.position.set(x,y,z);o.rotation.set(0,-a-1.2,0);o.rotateZ(side?Math.PI-flap:flap);o.scale.setScalar(Math.max(.001,size*(here?1.05:.72)));o.updateMatrix();bf.setMatrixAt(i*2+side,o.matrix);}
      }
      bf.instanceMatrix.needsUpdate=true;
    }
    // planets on their rounds, and the night
    if(this.aloft<.005)this.launched=s;
    // There is one Sun: it stands on its stand for the question, and then goes up with the rest.
    if(this.standSun){const o=this.standSun,wanted=!this.done.has('planets')||this.sunOut?1:0;this.sunHome=toward(this.sunHome,wanted,1.1);o.visible=this.sunHome>.01;o.scale.setScalar(Math.max(.001,o.userData.size*this.sunHome));o.position.y=o.userData.y+(1-this.sunHome)*(1-this.sunHome)*4;}
    this.aloft=toward(this.aloft,this.done.has('planets')?1:0,.5);
    this.orbiters.forEach((o,i)=>{
      o.visible=this.aloft>.01;if(!o.visible)return;
      const k=this.aloft*this.aloft*(3-2*this.aloft);
      if(i===8){o.position.y=ORRERY.y-12*(1-k);o.scale.setScalar(4.3*k);o.rotation.y=s*.1;return;}
      const a=(s-this.launched)*o.userData.pace*(still?.2:1)+[-3.0,-1.0,3.35,-1.5,2.2,.3,-.45,2.85][i],r=o.userData.reach*k,out=Math.sin(a)*r;
      const side=Math.cos(a)*r,back=out*Math.cos(ORRERY.tip);o.position.set(ORRERY.x+side*FACE.c+back*FACE.s,ORRERY.y-12*(1-k)+out*Math.sin(ORRERY.tip),ORRERY.z-side*FACE.s+back*FACE.c);o.scale.setScalar([3.2,3.6,3.9,3.5,3.7,3.3,3.5,3.5][i]*k);o.rotation.y=s*.5;
    });
    this.rounds.visible=this.aloft>.3;(this.rounds.userData.line as T.MeshBasicMaterial|undefined)?.setValues({opacity:Math.max(0,this.aloft-.3)*(.16+.5*this.night)});
    if(this.nightUntil>0){this.nightUntil-=dt;if(this.nightUntil<=0)this.nightGoal=0;}
    this.night=toward(this.night,Math.max(this.ambientNight,this.nightGoal),.6);SEA_VIEW.dark.value=this.night;
    this.stars.visible=this.night>.02;
    if(this.stars.visible){this.stars.position.copy(eye);const {lit,points,net}=this.stars.userData;lit.value=this.night;points.material.uniforms.ratio.value=view.ratio;net.material.opacity=.5*this.night;}
    // the temple's beam
    this.beaming=toward(this.beaming,this.done.has('braziers')?1:0,.75);this.beam.visible=this.beaming>.01;this.flames.forEach((f,i)=>{const k=Math.max(0,Math.min(1,this.beaming*2-i/8));f.visible=k>.01;f.scale.setScalar(Math.max(.01,1.25*k));});
    if(this.glare){this.glare.scale.setScalar(22+2*Math.sin(s*1.3));this.glare.material.opacity=this.beaming*(.42+.10*Math.sin(s*1.9));}
    if(this.beam.visible&&!still&&eye.y>55&&(this.motes-=dt)<0){this.motes=.07;const a=Math.random()*6.28,r=Math.random()*2.4;this.stage.burst({x:121+Math.cos(a)*r,y:79+Math.random()*9,z:28+Math.sin(a)*r},1,[0xffe9a0,0xffc64a],.25,4.2);}
    for(const ray of this.beam.children)if(ray instanceof T.Mesh)(ray.material as T.ShaderMaterial).uniforms.lit.value=this.beaming*(.8+.5*this.night);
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
    
  }
  forceLights=false;private lotusSolid=false;
  release() {
    this.until.clear();
    this.awards.forEach(disposeGroup);this.awards.clear();
    this.clearStones();this.layCircuit(0);
    for(const wire of this.wiring){wire.geometry.dispose();(wire.material as T.Material).dispose();}
    this.owned.forEach(o=>o.dispose());this.borrowed.forEach(disposeGroup);SEA_VIEW.dark.value=0;
    for(const part of Object.values(this.parts))part.removeFromParent();
  }
}
