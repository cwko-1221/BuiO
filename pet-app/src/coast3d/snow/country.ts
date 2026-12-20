import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { disposeGroup } from '../../coast/scenery';
import { FADES } from '../fade';
import { joinSnow, SNOW_ISLE, type Point } from '../island';
import type { ModelFetch } from '../model-fetch';
import { coarser, grain } from '../coarser';
import { groundGrid, loadRealmModel, NO_GROUND, realmMapCamera, shiftGraph, tiled, worldSurface } from '../realms/realm';
import { SEA_VIEW } from '../terrain';
import type { IslandCollider } from '../world';
import { loadSnowSurfaces, SNOW_HAZE, SnowFinishes } from './finishes';
import { FLATS, overSnow, RUNS, snowEdge, SnowLand } from './lie';
import { hearths, lanternGlow, snowfall, Spray, Trails } from './weather';
import modelUrl from './models/snow.glb?url';
import farUrl from './models/snow-far.glb?url';
import firsUrl from './models/snow-firs.glb?url';
import { Herd, type KitPart } from './herd';

const kits=import.meta.glob<string>(['./models/snow-kit.glb','./models/snow-rides.glb','./models/sled-far-*.glb','./models/chair-far.glb'],{eager:true,query:'?url',import:'default'});

const WOOD=44;
/** A packed mesh's own shape, in metres. */
function metres(mesh:T.Mesh) {
  const geometry=mesh.geometry,source=geometry.getAttribute('position'),at=new Float32Array(source.count*3),p=new T.Vector3();mesh.updateMatrix();
  for(let i=0;i<source.count;i++)p.fromBufferAttribute(source,i).applyMatrix4(mesh.matrix).toArray(at,i*3);
  geometry.setAttribute('position',new T.BufferAttribute(at,3));geometry.computeBoundingSphere();return geometry;
}
const ORIGIN={x:SNOW_ISLE[0],y:0,z:SNOW_ISLE[1]} as const;
type Spot=[number,number,number];
type Extras={smoke:Spot[];lamps:Spot[];sleds:Spot[];gates:Spot[];arches:Record<'start'|'finish',[number,number,number,number,number,number,number]>;seats:[number,number,number,number][];lights:[number,number,number,number][];boards:[number,number,number,number][];tree:[number,number,number];fire:Spot;gate:Spot;lodge:[number,number];castle:[number,number,number,number];
  lift:{masts:Spot[];gauge:number;sag:number}};
export type SledBerth={at:Point;y:number;yaw:number};
/** The chair lift: its masts as x, height, z; how far apart the two cables hang; how deep they sag between masts. */
export type LiftLine={masts:{x:number;y:number;z:number;s:number}[];long:number;gauge:number;sag:number};
export type Gate={x:number;z:number;yaw:number};

const [dragon,rabbit]=RUNS;
/** Where the isle's own map leads, and the way there. */
export const SNOW_PLACES=([['snow-gate','雪國之門','Snow Gate','#8fd0f2',296,155],['snow-village','雪村','Snow Village','#e2574c',317,160],['snow-meadow','雪人草原','Snowman Meadow','#f2a24a',356,208],['snow-lake','鏡冰湖','Mirror Lake','#5fb4e6',369,171],
  ['snow-castle','冰雪城堡','Ice Castle','#9b8cf0',340.3,72.4],['snow-half','半山坪','Halfway Ledge','#63b98c',421,145],['snow-summit','龍脊山頂','Dragon Summit','#4f6fc4',Math.round(RUNS[0].path[0].x-6),Math.round(RUNS[0].path[0].z+8)]] as const)
  .map(([id,zh,en,tint,x,z])=>({id,zh,en,tint,at:[x,z] as Point}));
export type SnowPlace=(typeof SNOW_PLACES)[number];

/** The Snow Kingdom: an isle of mountains east of the village, walked on like the rest of the town. */
export class SnowCountry {
  readonly group=new T.Group();
  readonly far=new T.Group();
  readonly surfaces:T.BufferGeometry[]=[];
  boxes:IslandCollider[]=[];
  sleds:SledBerth[]=[];
  gates:Gate[]=[];
  arches!:Record<'start'|'finish',{x:number;y:number;z:number;yaw:number;s:number}>;
  /** The race's starting seats, from the left looking down the run, and the five lamps over them. */
  seats:{x:number;y:number;z:number;yaw:number}[]=[];
  lights:{x:number;y:number;z:number;yaw:number}[]=[];
  lift!:LiftLine;
  land?:SnowLand;
  finishes?:SnowFinishes;
  trails?:Trails;
  spray?:Spray;
  /** The parts of what is ridden and built here, by name. */
  readonly kit=new Map<string,KitPart[]>();
  /** A tablet or phone: things change to their simpler shapes from nearer by. */
  get lean(){return this.compact;}
  readonly clock={value:0};
  private built:(x:number,z:number)=>number=()=>NO_GROUND;
  private falling?:ReturnType<typeof snowfall>;
  private smoke?:ReturnType<typeof hearths>;
  private glow?:ReturnType<typeof lanternGlow>;
  private chairs?:Herd;private farChairs?:Herd;
  private close=true;
  /** The woods in squares: boughs drawn one by one close by, plain firs further off. */
  private readonly woods=new Map<string,{x:number;z:number;near:T.Object3D[];mid:T.Object3D[];far:T.Object3D[];level:number}>();
  private readonly signs:{dispose():void}[]=[];
  constructor(private readonly compact:boolean,private readonly reduced:boolean,private readonly zh:boolean) {this.group.name='snow-kingdom';this.far.name='snow-kingdom-afar';}

  /** Height of the snow, the bridge or the castle's floor; NO_GROUND anywhere else. */
  readonly ground=(x:number,z:number)=>x<208?NO_GROUND:Math.max(this.land?.ground(x,z)??NO_GROUND,this.built(x,z));
  /** Snow to ski on, to roll up and to leave a trail in: not planks, ice or water. */
  readonly snowy=(x:number,z:number)=>{
    const y=this.land?.ground(x,z)??NO_GROUND;
    return y>.25&&this.built(x,z)<y+.05&&!(Math.hypot(x-FLATS.lake.x,z-FLATS.lake.z)<17&&Math.abs(y-FLATS.lake.y+.3)<.06);
  };

  async load(scene:T.Scene,load:ModelFetch,signal:AbortSignal,borrowed:()=>ReadonlyMap<string,readonly T.Texture[]>|undefined,mirror:()=>T.Texture|undefined) {
    const land=SnowLand.open(),[model,{scene:afar},{scene:firs},surfaces,parcels]=await Promise.all([loadRealmModel(modelUrl,load,ORIGIN),load(new GLTFLoader(),farUrl),load(new GLTFLoader(),firsUrl),loadSnowSurfaces(this.compact),Promise.all(Object.entries(kits).map(async([path,url])=>({path,scene:(await load(new GLTFLoader(),url)).scene})))]);
    if(signal.aborted){disposeGroup(model.root);disposeGroup(afar);disposeGroup(firs);for(const p of parcels)disposeGroup(p.scene);return;}
    const extras=model.root.userData as unknown as Extras;
    this.land=land;
    this.boxes=shiftGraph(model.graph,ORIGIN).boxes;
    const floors=model.walk.map(worldSurface);
    this.built=await groundGrid(floors,[ORIGIN.x-190,ORIGIN.z-84,ORIGIN.x-30,ORIGIN.z+32]);
    this.surfaces.push(...floors,...land.tiles(1,200));
    this.sleds=extras.sleds.map(([x,z,yaw])=>({at:[x+ORIGIN.x,z+ORIGIN.z],y:land.ground(x+ORIGIN.x,z+ORIGIN.z),yaw}));
    this.gates=extras.gates.map(([x,z,yaw])=>({x:x+ORIGIN.x,z:z+ORIGIN.z,yaw}));
    const stand=([x,y,z,yaw]:[number,number,number,number])=>({x:x+ORIGIN.x,y,z:z+ORIGIN.z,yaw});
    this.seats=extras.seats.map(stand);this.lights=extras.lights.map(stand);
    this.arches=Object.fromEntries(Object.entries(extras.arches).map(([k,[x,y,z,yaw,s]])=>[k,{x:x+ORIGIN.x,y,z:z+ORIGIN.z,yaw,s}])) as typeof this.arches;
    let s=0;
    const masts=extras.lift.masts.map(([x,z,y],i,all)=>{if(i)s+=Math.hypot(x-all[i-1][0],z-all[i-1][1]);return {x:x+ORIGIN.x,y,z:z+ORIGIN.z,s};});
    this.lift={masts,long:s,gauge:extras.lift.gauge,sag:extras.lift.sag};
    this.ways();

    const finishes=this.finishes=new SnowFinishes(surfaces,borrowed()??new Map(),mirror(),this.clock,this.compact);
    const coat=(kind:string,away=false)=>(away?finishes.far:finishes.kinds).get(kind)??(away?finishes.far:finishes.kinds).get('')!;
    // The land, in tiles that can be left out when behind the camera.
    for(const geometry of land.tiles(1,this.compact?44:30)){const mesh=new T.Mesh(geometry,finishes.ground);mesh.name='snow-land';mesh.receiveShadow=true;mesh.matrixAutoUpdate=false;this.group.add(mesh);}
    for(const geometry of land.tiles(4,64)){const mesh=new T.Mesh(geometry,finishes.farGround);mesh.name='snow-land-far';mesh.matrixAutoUpdate=false;this.far.add(mesh);}
    // Joined by surface and by part of the isle.
    const merged=new Map<string,T.BufferGeometry[]>();
    for(const mesh of model.solids){
      const [part,kind='']=mesh.parent!.name.split('@'),geometry=mesh.geometry,source=geometry.getAttribute('position'),at=new Float32Array(source.count*3),p=new T.Vector3();
      for(let i=0;i<source.count;i++)p.fromBufferAttribute(source,i).applyMatrix4(mesh.matrixWorld).toArray(at,i*3);
      geometry.setAttribute('position',new T.BufferAttribute(at,3));
      for(const name of Object.keys(geometry.attributes))if(!['position','normal','color','uv'].includes(name))geometry.deleteAttribute(name);
      const region=/^(castle|crown|walk-castle)/.test(part)?'castle':/bridge|^gate/.test(part)?'bridge':/^(lift|cable|arch-start|icefall|shed)/.test(part)?'mountain':/snowman|igloo/.test(part)?'meadow':'village';
      const flat=/^(walk|cable)/.test(part)?'flat':'',key=kind+'|'+region+'|'+flat;
      merged.get(key)?.push(geometry)??merged.set(key,[geometry]);
    }
    for(const [key,list] of merged){
      const [kind,region,flat]=key.split('|'),joined=list.length>1?mergeGeometries(list):list[0];
      if(!joined)throw Error('Snow Kingdom parts do not match: '+key);
      if(list.length>1)list.forEach(g=>g.dispose());
      const mesh=new T.Mesh(joined,coat(kind));mesh.name='snow-'+region+'-'+(kind||'plain');mesh.castShadow=!flat&&kind!=='glass';if(kind==='glass')mesh.renderOrder=3;mesh.receiveShadow=true;mesh.matrixAutoUpdate=false;this.group.add(mesh);
    }
    const boughs=new Map([...firs.children].map(node=>[node.name.split('@')[0],metres(node.children[0] as T.Mesh)]));
    for(const prop of model.props){
      const [name,kind='']=prop.name.split('@'),away=false;
      if(name.startsWith('fir')){prop.geometry.dispose();prop.geometry=boughs.get(name)!;}
      prop.material=name.startsWith('fir')?finishes.boughs:coat(kind,away);prop.name='snow-'+name;prop.castShadow=/^(fir|boulder|lamp)/.test(name)&&!away;prop.receiveShadow=!away&&name!=='floe';
      if(name==='fir-mid'){
        // The same plain firs stand for the wood from out at sea, joined with the isle's likeness.
        const plain=boughs.get('fir-far')!,likeness=new T.InstancedMesh(this.compact?coarser(plain,grain(plain,5)):plain,finishes.farBoughs,prop.count);likeness.instanceMatrix=prop.instanceMatrix;likeness.instanceColor=prop.instanceColor;likeness.position.set(ORIGIN.x,ORIGIN.y,ORIGIN.z);likeness.name='snow-firs-far';this.far.add(likeness);
      }
      this.group.attach(prop);
      // What stands all over the isle is drawn in squares; what is small is not worth a thousand draws of one.
      if(/^(fir|boulder)/.test(name))for(const part of tiled(prop,WOOD)){
        part.position.copy(prop.position);part.updateMatrix();part.matrixAutoUpdate=false;
        if(!name.startsWith('fir'))continue;
        const e=part.instanceMatrix.array,i=Math.floor(e[12]/WOOD),j=Math.floor(e[14]/WOOD),key=i+','+j;
        const wood=this.woods.get(key)??{x:(i+.5)*WOOD+ORIGIN.x,z:(j+.5)*WOOD+ORIGIN.z,near:[] as T.Object3D[],mid:[] as T.Object3D[],far:[] as T.Object3D[],level:0};this.woods.set(key,wood);(name==='fir-mid'?wood.mid:wood.near).push(part);
        if(name!=='fir-mid')continue;
        // Across the valley a wood is a few broad boughs to each tree, with the same places and colours.
        const sparse=new T.InstancedMesh(boughs.get('fir-far')!,finishes.boughs,part.count);sparse.instanceMatrix=part.instanceMatrix;sparse.instanceColor=part.instanceColor;sparse.position.copy(part.position);sparse.updateMatrix();sparse.matrixAutoUpdate=false;sparse.name='snow-fir-far';sparse.receiveShadow=true;sparse.visible=false;sparse.computeBoundingSphere();part.parent!.add(sparse);wood.far.push(sparse);
      } else prop.computeBoundingSphere();
    }
    // The village's great tree, in the same boughs; what hangs on it is part of the green.
    {const [x,y,z]=extras.tree;for(const [into,material] of [[this.group,finishes.boughs],[this.far,finishes.farBoughs]] as const){
      const tree=new T.Mesh(boughs.get('fir-xmas')!,material);tree.name='snow-great-fir';tree.position.set(x+ORIGIN.x,y,z+ORIGIN.z);tree.updateMatrix();tree.matrixAutoUpdate=false;tree.castShadow=tree.receiveShadow=into===this.group;into.add(tree);
    }}
    afar.position.set(ORIGIN.x,ORIGIN.y,ORIGIN.z);
    afar.traverse(node=>{if(node instanceof T.Mesh){(node.material as T.Material).dispose();node.material=coat(node.parent!.name.split('@')[1]??'',true);}});
    this.far.add(afar);
    for(const {path,scene:parcel} of parcels)for(const node of [...parcel.children]){
      const mesh=node.children[0] as T.Mesh,[own,kind='']=node.name.split('@'),name=/far/.test(path)?path.replace(/^.*\/|\.glb$/g,''):own,parts=this.kit.get(name)??[];
      parts.push({geometry:metres(mesh),kind,at:node.position.toArray()});this.kit.set(name,parts);
    }
    this.hangChairs();
    this.writeSigns(extras);
    this.falling=snowfall(this.clock,this.compact);
    this.smoke=hearths(extras.smoke.map(([x,y,z])=>[x+ORIGIN.x,y,z+ORIGIN.z] as const),[extras.fire[0]+ORIGIN.x,extras.fire[1],extras.fire[2]+ORIGIN.z],this.clock);
    this.glow=lanternGlow(extras.lamps.map(([x,y,z])=>[x+ORIGIN.x,y,z+ORIGIN.z] as const));
    this.trails=new Trails(this.ground,this.clock,this.compact);this.spray=new Spray(this.compact);
    this.group.add(this.falling.mesh,this.smoke.group,this.glow.mesh,this.trails.mesh,this.spray.mesh);
    this.far.visible=false;
    this.group.updateMatrixWorld(true);this.far.updateMatrixWorld(true);
    scene.add(this.group,this.far);
  }

  /** The isle's paths joined to the town's: over the bridge, round the village, and up both runs. */
  private ways() {
    const y=(x:number,z:number)=>this.ground(x,z),points:[string,number,number,number][]=[],links:[string,string][]=[];
    const add=(id:string,x:number,z:number)=>{points.push([id,x,z,y(x,z)]);return id;};
    const chain=(...ids:string[])=>{for(let i=1;i<ids.length;i++)links.push([ids[i-1],ids[i]]);};
    for(const p of SNOW_PLACES)add(p.id,...p.at);
    chain('snow-bridge',add('snow-deck',250,155),'snow-gate',add('snow-entry',306,157),'snow-village');
    chain('snow-village',add('snow-south',331.5,177.5),add('snow-bend',343.5,193.5),'snow-meadow');
    chain(add('snow-shore-path',349,178),'snow-lake');chain('snow-bend','snow-shore-path');
    chain('snow-entry',add('snow-north',316,138),add('snow-west',316,110),add('snow-rise',322,90),add('snow-steps',331.5,80),'snow-castle');
    for(const run of [dragon,rabbit]){
      let before='';
      for(const [i,p] of run.path.entries())if(i%4===0||i===run.path.length-1){
        // The two runs part at the ledge: the second begins there, not a step beside it.
        const id=run===rabbit&&i===0?'snow-half':add('snow-'+run.id+'-'+i,p.x,p.z);
        if(before)links.push([before,id]);before=id;
      }
      links.push([before,run===dragon?'snow-village':'snow-meadow']);
    }
    links.push(['snow-summit','snow-dragon-0']);
    const near=dragon.path.map((p,i)=>[Math.hypot(p.x-FLATS.perch.x,p.z-FLATS.perch.z),i] as const).filter(([,i])=>i%4===0).sort((a,b)=>a[0]-b[0])[0][1];
    links.push(['snow-half','snow-dragon-'+near]);
    joinSnow(points,links);
  }

  private hangChairs() {
    const count=this.chairCount=Math.round(this.lift.long*2/CHAIR_GAP);
    this.chairs=new Herd(this.kit,'chair',this.finishes!,count);this.farChairs=new Herd(this.kit,'chair-far',this.finishes!,count);
    this.group.add(this.chairs.group,this.farChairs.group);
  }
  chairCount=0;
  /** Where a chair hangs, so many metres along the loop: up on the right-hand cable, down on the left. */
  chairAt(along:number,out:{x:number;y:number;z:number;yaw:number;up:boolean;s:number;swing:number}) {
    const {masts,long,gauge,sag}=this.lift,whole=long*2,q=((along%whole)+whole)%whole,up=q<=long,s=up?q:whole-q;
    let i=1;while(i<masts.length-1&&masts[i].s<s)i++;
    const a=masts[i-1],b=masts[i],t=(s-a.s)/(b.s-a.s),dx=(b.x-a.x)/(b.s-a.s),dz=(b.z-a.z)/(b.s-a.s),side=up?-1:1;
    // Round the wheel at each end rather than from one cable to the other in a jump.
    const turn=Math.min(1,Math.min(s,long-s)/1.75),wide=gauge*Math.sin(turn*Math.PI/2);
    out.x=a.x+(b.x-a.x)*t+dz*side*wide;out.z=a.z+(b.z-a.z)*t-dx*side*wide;out.y=a.y+(b.y-a.y)*t-sag*4*t*(1-t);
    out.yaw=Math.atan2(dx,dz)+(up?0:Math.PI);out.up=up;out.s=s;
    // A slow swing of its own, the same on every device; none at the stations.
    out.swing=Math.sin(along*.35+Math.floor(along/whole)*2.1)*.022*Math.min(1,Math.max(0,Math.min(s,long-s)-3)/9);
    return out;
  }
  private seen=false;
  private readonly chairSpot={x:0,y:0,z:0,yaw:0,up:true,s:0,swing:0};
  private readonly pose=new T.Object3D();
  /** Every device reads the same clock, so a class sees its chairs in the same places. */
  chairTravel(){return (Date.now()/1000%86400)*CHAIR_SPEED;}
  private runChairs(eye:T.Vector3) {
    const {chairs,farChairs,chairCount}=this;if(!chairs||!farChairs)return;
    const travel=this.chairTravel(),gap=this.lift.long*2/chairCount,reach=this.compact?22:44;let near=0,far=0;
    for(let i=0;i<chairCount;i++){
      const at=this.chairAt(travel+i*gap,this.chairSpot);
      this.pose.position.set(at.x,at.y,at.z);this.pose.rotation.set(at.swing,at.yaw,0,'YXZ');this.pose.updateMatrix();
      if(Math.hypot(at.x-eye.x,at.y-3-eye.y,at.z-eye.z)<reach)chairs.set(near++,this.pose.matrix);else farChairs.set(far++,this.pose.matrix);
    }
    chairs.show(near);farChairs.show(far);
  }

  private writeSigns(extras:Extras) {
    const make=(w:number,h:number,title:string,sub:string,ink:string,back:string)=>{
      const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const c=canvas.getContext('2d')!;
      c.fillStyle=back;c.fillRect(0,0,w,h);c.strokeStyle=ink;c.lineWidth=h*.035;c.strokeRect(h*.07,h*.07,w-h*.14,h-h*.14);
      c.textAlign='center';c.textBaseline='middle';c.fillStyle=ink;
      const fit=(text:string,px:number,y:number)=>{const font=(q:number)=>`800 ${q}px "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif`;c.font=font(px);const wide=c.measureText(text).width;if(wide>w*.84)c.font=font(px*w*.84/wide);c.fillText(text,w/2,y);};
      fit(title,h*.46,h*(sub?.42:.52));if(sub)fit(sub,h*.17,h*.77);
      const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=this.compact?2:8;
      const material=new T.MeshBasicMaterial({map});this.signs.push(map,material);return material;
    };
    const plate=(material:T.Material,w:number,h:number,x:number,y:number,z:number,yaw:number)=>{const mesh=new T.Mesh(new T.PlaneGeometry(w,h),material);mesh.position.set(x,y,z);mesh.rotation.y=yaw;mesh.name='snow-sign';this.group.add(mesh);};
    const {zh}=this,small=this.compact?.5:1,[gx,gy,gz]=extras.gate;
    const name=make(1024*small,230*small,zh?'雪 之 國 度':'SNOW KINGDOM',zh?'SNOW KINGDOM · 雪山 · 滑雪 · 堆雪人':'MOUNTAINS · SKIING · SNOWMEN','#eaf8ff','#2c6ea8');
    for(const way of [-1,1])plate(name,5.6,1.26,gx+ORIGIN.x+way*.5,gy+6.55,gz+ORIGIN.z,way*Math.PI/2);
    const start=make(768*small,110*small,zh?'🐉 雪龍道 · 起點':'🐉 DRAGON RUN · START','','#ffffff','#2f7a55'),end=make(768*small,110*small,zh?'🏁 雪龍道 · 終點':'🏁 DRAGON RUN · FINISH','','#ffffff','#b83232');
    for(const [material,[x,y,z,yaw,,up,off],w,h] of [[start,extras.arches.start,6.7,.96],[end,extras.arches.finish,8.4,1.2]] as const)for(const way of [0,1]){const a=yaw+way*Math.PI;plate(material,w,h,x+ORIGIN.x+Math.sin(a)*off,y+up,z+ORIGIN.z+Math.cos(a)*off,a);}
    const lift=make(512*small,104*small,zh?'🚡 登山吊椅':'🚡 SUMMIT LIFT','','#ffffff','#b3202a');
    for(const [x,y,z,yaw] of extras.boards){const a=yaw+Math.PI;plate(lift,2.5,.50,x+ORIGIN.x+Math.sin(a)*.36,y+.16,z+ORIGIN.z+Math.cos(a)*.36,a);}
    // The seats' numbers, read from before and behind.
    const shapes:T.BufferGeometry[]=[],numbers=document.createElement('canvas');numbers.width=512;numbers.height=128;const c=numbers.getContext('2d')!;c.fillStyle='#11161f';c.fillRect(0,0,512,128);c.textAlign='center';c.textBaseline='middle';c.font='900 104px "Noto Sans TC",sans-serif';
    this.seats.forEach((s,i)=>{
      c.fillStyle=['#ff6a5c','#5ea8ff','#4be08c','#ffc95a'][i];c.fillText(String(i+1),64+128*i,70);
      for(const way of [0,1]){
        const g=new T.PlaneGeometry(.50,.50),uv=g.getAttribute('uv');for(let k=0;k<uv.count;k++)uv.setX(k,(uv.getX(k)+i)/4);
        g.translate(0,0,.042).rotateY(way*Math.PI).translate(-1.04,1.44,1.26).rotateY(s.yaw).translate(s.x,s.y,s.z);shapes.push(g);
      }
    });
    const number=new T.CanvasTexture(numbers);number.colorSpace=T.SRGBColorSpace;const plates=new T.Mesh(mergeGeometries(shapes)!,new T.MeshBasicMaterial({map:number}));shapes.forEach(g=>g.dispose());plates.name='snow-sign';this.signs.push(number,plates.material);this.group.add(plates);
  }

  /** How near the isle the eye is: nothing over it or on its bridge, then metres out to sea. */
  private static away(x:number,z:number){return x>268?Math.max(0,-snowEdge(x,z)):Math.hypot(x-268,z-155)+18;}
  /** In full from as far off as the device can afford, and by its likeness beyond. Answers whether the two changed places. */
  update({time,eye,pet,overview,own,under,height}:{time:number;eye:T.Vector3;pet:{x:number;y:number;z:number};overview:boolean;own:boolean;under:boolean;height:number}) {
    if(!this.finishes)return false;
    this.clock.value=this.reduced?0:time/1000%3600;
    const away=SnowCountry.away(eye.x,eye.z),reach=this.compact?64:92,was=this.close;
    this.close=overview?own:!under&&away<(this.close?reach+10:reach);
    const now=overview||under||was===this.close&&!FADES.changing(this.far);
    FADES.set(this.far,!this.close&&!under,0,now);
    this.group.visible=!under&&(this.close||!now&&FADES.share(this.far)<1);
    // Thin enough from the town for the mountain to be seen; closer to the truth the closer one comes.
    SNOW_HAZE.value=.40+.22*(1-T.MathUtils.smoothstep(away,0,150));
    if(!this.group.visible)return was!==this.close;
    for(const wood of this.woods.values()){
      const d=Math.hypot(Math.max(0,Math.abs(wood.x-eye.x)-WOOD/2),Math.max(0,Math.abs(wood.z-eye.z)-WOOD/2),Math.max(0,eye.y-150)),one=(this.compact?26:58)*(wood.level<1?1.16:1),two=(this.compact?84:150)*(wood.level<2?1.1:1),level=overview?1:d<one?0:d<two?1:2;
      // Both looks cross over through the weave; out of sight, or on the map, at once.
      const jump=overview||was!==this.close||!this.seen;
      wood.level=level;for(const part of wood.near)FADES.set(part,level===0,0,jump);for(const part of wood.mid)FADES.set(part,level===1,1,jump);for(const part of wood.far)FADES.set(part,level===2,0,jump);
    }
    this.seen=!overview;
    this.falling!.mesh.visible=!overview&&!this.reduced&&away<26;
    this.smoke!.group.visible=!overview&&!this.reduced&&away<40;
    this.trails!.mesh.visible=!overview;
    this.glow!.mesh.visible=!overview&&SEA_VIEW.dark.value+SEA_VIEW.dusk.value>.02;
    this.finishes.pet.value.set(overview?1e5:pet.x,pet.y+.7,pet.z);
    this.glow!.size.value=this.falling!.size.value=this.smoke!.size.value=this.spray!.size.value=height;
    this.runChairs(eye);
    return was!==this.close;
  }
  step(dt:number){this.spray?.update(dt);}
  afterDraw(){this.trails?.sent();}

  nearest(x:number,z:number):SnowPlace{return SNOW_PLACES.reduce((a,b)=>Math.hypot(a.at[0]-x,a.at[1]-z)<=Math.hypot(b.at[0]-x,b.at[1]-z)?a:b);}
  /** Whether this spot counts as the Snow Kingdom: for the map, the sign with the place's name, and who stands where. */
  static here(x:number,z:number){return overSnow(x,z)&&snowEdge(x,z)>-14;}
  mapCamera(aspect:number) {
    const outline=[[284,0,150],[300,0,60],[352,0,18],[440,30,-10],[540,60,-20],[604,206,114],[640,60,40],[682,0,120],[640,0,210],[560,0,250],[440,0,262],[370,0,240],[304,0,200]] as const;
    return realmMapCamera(aspect,outline.map(([x,y,z])=>[x,y,z] as const),.86);
  }
  release() {
    this.group.removeFromParent();this.far.removeFromParent();
    this.falling?.release();this.smoke?.release();this.glow?.release();this.trails?.release();this.spray?.release();
    disposeGroup(this.group);disposeGroup(this.far);
    for(const item of this.signs)item.dispose();for(const g of this.surfaces)g.dispose();for(const parts of this.kit.values())for(const p of parts)p.geometry.dispose();this.chairs?.release();this.farChairs?.release();
    this.finishes?.release();
  }
}
/** Metres between chairs on the cable, and how fast they go. */
export const CHAIR_GAP=16, CHAIR_SPEED=5;
