import * as T from 'three';
import type {TownLife,TownWorld} from '../life/town';
import type {Job} from '../life/play';
import {say} from '../life/words';
import type { Locale, PetDefinition } from '../types';
import { canFlyPet, coastWalkerHeight, loadWalker } from '../coast/pet-model';
import { contactShadow, disposeGroup } from '../coast/scenery';
import { lockGameBrowserInteractions } from '../game/GameBrowserInteractions';
import { createPetWebGLRenderer, PetWebGLUnavailableError } from '../game/pet-webgl';
import { ASSETS, type AssetId } from './assets';
import { CoastClassmates } from './classmates';
import { CLASSMATE_LAYER } from './classmate-models';
import { appleTouchDevice, detectDeviceTier, graphicsTrial, softwareGraphics, wideScreen, type DeviceTier } from './device';
import { programsReady } from '../game/programs-ready';
import { useLiteShading } from './lite-shading';
import { CoastScene } from './matrix-walk';
import { BRIDGE_CHECKPOINTS, DISTRICTS, FUTURE_CITY, SPAWN, district, dist, fastGround, fastShore, ground, nearestTrail, nodes, onStairTread, route, visibleFoot, type Point } from './island';
import { CAMERA, FollowCamera } from './follow-camera';
import { createMovement, WALK_SPEED } from './movement';
import type { IslandCollider } from './world';
import { paceOf } from './pace';
import { createModelFetch, ModelDownloadError, type ModelFetch } from './model-fetch';
import { isLesson } from './deeds/lessons';
import { createNpcWanderSystem, type NpcWanderSystem } from './npc-wander';
import { applyGenshinNPR } from './genshin-npr';
import { TRIAL_MODELS, residentRealm, type TrialModelId } from './trial-placements';
import { getNpcStory, type NpcStoryProfile } from './npc-stories';
import { CoastQuestController } from './quest-ui';
import { HarbourLanterns, LANTERN_PLACES, REACH } from './harbour-lanterns';
import { PACE, SKY_ORIGIN, WORLD, type Realm, type RealmId } from './realms/realm';
import { floorStrips, frameSlices, predictLayer, streamBudget, type YieldWork } from './realms/stream';
import { SkyLinks, Waterline } from './realms/links';
import { FutureCity } from './future/city';
import { Fleet } from './rides/fleet';
import type { Ride, Seat } from './rides/ride';
import { audio } from '../audio';
import { Blocks, Driver, type Country } from './rides/driver';
import { SNOW_PLACES, SnowCountry } from './snow/country';
import { Glider, SLED } from './snow/glide';
import { overSnow, snowEdge, SNOW_SKY } from './snow/lie';
import { SnowPlay } from './snow/play';
import { isSled, Sled, SLED_IDS } from './snow/sled';
import { isRobot, type Car, type Robot } from './rides/vehicles';
import { loadGround, releaseGround, weather, type GroundMaps } from './ground';
import { GenshinPost } from './post-bloom';
import { Upscaler } from './upscale';
import { affordable, desktopStartingLevel, FrameCapProbe, PHONE_MIN_FRAME_MS, SceneryGovernor, SPAREST, startingLevel } from './governor';
import { FrameHistory } from './frame-history';
import { installGenshinShadowFade, SHADOW_FADE, setShadowFade, setShadowLift, setShadowReach, shadowFocus } from './genshin-npr';
import { createFinishes, loadStones, type Finishes } from './realms/finishes';
import { carryLamp } from './realms/paint';
import { Deeds, deedOf } from './deeds/deeds';
import { Stage } from './deeds/stage';
import { DeedTown } from './deeds/town';
import { SEA_VIEW, prepareGround } from './terrain';
import type { ArtMaterials } from './terrain';
import { capArtTextures, capModelTextures, CLUTTER_LAYER, SHARP_LAYER, createIsland, DEFERRED_ISLAND_ASSETS, islandAssetDistance,
  lighting, OFFICIAL_ASSET_IDS, officialModels, overviewCamera, type Appearance, type LoadProgress } from './world';
import '../coast/coast.css';
import './view.css';
import { doorPattern, FADES, PET_MARK } from './fade';
import { mayReopen, memoryLevel, releasePictures, shrinkPicture, shrinkPictures, spareMore, texturesOf } from './memory';
import { TextureWarmup } from './texture-warmup';
import { ShadowFade } from './shadow-fade';
import { ShadowPass, SHADOW_BUDGET } from './shadow-pass';
import './coastal-hud.css';

const moves:Record<string,Point>={KeyW:[0,-1],ArrowUp:[0,-1],KeyS:[0,1],ArrowDown:[0,1],
  KeyA:[-1,0],ArrowLeft:[-1,0],KeyD:[1,0],ArrowRight:[1,0]};
const cameraKeys:Record<string,readonly [yaw:number,pitch:number]>={KeyQ:[-.10,0],KeyE:[.10,0],PageUp:[0,-.09],PageDown:[0,.09]};
const COMPASS_DIRS:readonly [zh:string,en:string][]=[
  ['北','N'],['東北','NE'],['東','E'],['東南','SE'],['南','S'],['西南','SW'],['西','W'],['西北','NW'],
];
const STILL:Point=[0,0];
/** How far one may fly or swim, and the height at which the floors that count are the sky's. */
/** How far the sun's shadows reach at each level of thinned scenery, as a share of the usual. */
const SHADOW_REACH=[1,1,.74,.5] as const;
/** The next shadow map is begun at this share of the way the pet may stray from the middle of the last: it takes some frames to draw. */
const SHADOW_AHEAD=.8;
const AIR=[WORLD[0],WORLD[2],WORLD[1],WORLD[3]] as const, SKY_FLOOR=SKY_ORIGIN.y-27, SURFACE=-.34;
function unit(x:number,z:number):Point {const l=Math.hypot(x,z);return l>0?[x/l,z/l]:[0,0];}
const nextFrame=(signal:AbortSignal)=>new Promise<void>(resolve=>{
  if(signal.aborted||document.hidden){resolve();return;}
  let settled=false;
  const finish=()=>{if(!settled){settled=true;resolve();}};
  requestAnimationFrame(finish);
  setTimeout(finish,40);
});
/** On the observatory's terrace, beside the orrery: open sky all the way up, a short drift from the Trireme Mole. */
const BALLOON_STAND:Point=[197.5,45];
const releaseWalker = (walker:Awaited<ReturnType<typeof loadWalker>>|undefined)=>{
  walker?.pivot.removeFromParent();walker?.release();
};

/** The highest point along the middle of a pet's back and head, found by feeling for it from above. */
function crownOf(pivot:T.Object3D,height:number) {
  pivot.updateMatrixWorld(true);
  const ray=new T.Raycaster(),from=new T.Vector3(),down=new T.Vector3(0,-1,0),base=pivot.getWorldPosition(new T.Vector3());let best={y:height*.82,z:height*.18},top=0;
  for(let k=-4;k<=8;k++){
    const z=k*.08*height;ray.set(from.set(base.x,base.y+height*1.6,base.z+z),down);
    const hit=ray.intersectObject(pivot,true).find(h=>h.object instanceof T.Mesh);
    if(hit&&hit.point.y-base.y>top){top=hit.point.y-base.y;best={y:top,z};}
  }
  return best;
}

const SHOW_MOST=3700000;
/** The narrow waters under the town's bridges, where river fish are found. */
const LIFE_INLETS=Object.values(BRIDGE_CHECKPOINTS).map(([x0,x1,z0,z1])=>[(x0+x1)/2,(z0+z1)/2]);
/** The pupil's daily life here (gathering, neighbours, pockets): made by src/life/town.ts, once their page of it has come. */
export type LifeMaker=(world:TownWorld)=>TownLife;

export class Coast3dView {
  private readonly scene=new CoastScene();
  private readonly camera=new FollowCamera();
  private readonly abort=new AbortController();
  private readonly modelAbort=new AbortController();
  private readonly farAbort=new AbortController();
  private readonly residentAbort=new AbortController();
  private loadNearbyArt?: (time: number, x: number, z: number) => void;
  private residentLoader?:(area:string)=>Promise<void>;
  private readonly residentAreas=new Set<string>(['square']);
  private readonly residentRetryAt=new Map<string,number>();
  private loadingResidents=false;
  private nextResidentScan=0;
  private allArtLoaded=false;
  private preloading=false;
  private pendingShadowRefresh=false;
  private readonly warmed=new WeakSet<T.Texture>();
  private readonly warmQueue=new TextureWarmup(this.warmed);
  private picturesCollected=false;
  private lastStreamShadowAt=0;
  private failed=false;
  private readonly prefersReduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly held=new Set<string>();
  private readonly framing=new T.Vector3();
  private readonly up=new T.Vector3(0,1,0);
  private readonly floorNormal=new T.Vector3(0,1,0);
  private readonly visualNormal=new T.Vector3(0,1,0);
  private footY?:number;
  private visualSpeed=0;
  private areaOf?:Realm;
  private moveHold=0;
  private renderer?:T.WebGLRenderer;
  private post?:GenshinPost;
  private sun?:T.DirectionalLight;
  private petShadow?:ReturnType<typeof contactShadow>;
  private island?: ReturnType<typeof createIsland>;
  private lanterns?: HarbourLanterns;
  private walker?: Awaited<ReturnType<typeof loadWalker>>;
  private walk?: ReturnType<typeof createMovement>;
  /** The layer the pet is in: the sky, the sea, or undefined for the town between them. */
  private realm?:Realm;
  /** The sky city drawn in its own stone rather than its likeness, and how things stood when last drawn. */
  private skyClose=false;
  /** How far the weak-device haze has come in, 0 to 1. */
  private hazeEase=0;
  /** How much of the glow pass is laid on, 0 to 1. */
  private glowEase=1;
  private skyComposed:{overview:boolean;under:boolean;detail:boolean}|null=null;
  private townWalk?: ReturnType<typeof createMovement>;
  private makeWalk?:(realm:Realm,start?:Point,girth?:number)=>ReturnType<typeof createMovement>;
  private get residents(){return this.realm?this.layers[this.realm.id]?.npcs:this.island?.npcs;}
  private readonly layers:Partial<Record<RealmId,{realm:Realm;walk:ReturnType<typeof createMovement>;npcs:NpcWanderSystem}>>={};
  private readonly opening=new Map<RealmId,Promise<void>>();
  private readonly retryLayer=new Map<RealmId,number>();
  private art:ArtMaterials={};
  private waterline?:Waterline;
  private stones?:Awaited<ReturnType<typeof loadStones>>;
  private finishes?:Finishes;
  private ground?:GroundMaps;
  private deeds?:Deeds;
  private deedButton='';
  private townSpot:Point=SPAWN;
  private links!:SkyLinks;
  /** The platform in the bay; the town's floors include its own (floorAt). */
  private city?:FutureCity;
  private fleet?:Fleet;
  /** What the pet rides, and what it stands beside. */
  private ride?:Ride;
  private nearRide?:Ride;
  private claiming=false;
  /** The Snow Kingdom, its floors the town's as well; what one does there on foot; and whether the pet is there now. */
  private snow?:SnowCountry;
  private play?:SnowPlay;
  private snowHere=false;
  private behind=0;
  private boarded=0;
  /** At the wheel of a robot, car or snowmobile: stands in for the pet's own movement. */
  private driver?:Driver|Glider;
  private rideSpeed=0;
  private readonly seat:Seat={x:0,y:0,z:0,scale:1,label:0};
  private readonly mateSeats=new Map<number,{seat:Seat;heading:number;speed:number}>();
  private readonly parked=new Map<Ride,{walk:ReturnType<typeof createMovement>;box:IslandCollider}[]>();
  private readonly unparked=new Set<Ride>();
  private quake=0;private footfalls=0;private lift=0;
  private get balloon(){return this.ride?.kind==='balloon'?this.ride:undefined;}
  /** The town's floor, the Future City's platform and bridge among it. */
  private readonly floorAt=(x:number,z:number)=>x>262?Math.max(-4.4,this.snow?.ground(x,z)??-200):Math.max(ground(x,z),this.deckAt(x,z));
  /** Floors that are not the town's own earth: the Future City's platform, and the Snow Kingdom with its bridge. */
  private readonly deckAt=(x:number,z:number)=>Math.max(this.city?.ground(x,z)??-200,this.snow?.ground(x,z)??-200);
  private jumpLabel='';
  private ridePrompt?:HTMLElement;
  private classmates?:CoastClassmates;
  private resize?:ResizeObserver;
  private frame=0;
  private last=0;
  private queued:Point[]=[];
  private target='';
  private analog:Point=STILL;
  private releasePointers?:()=>void;
  private overview=false;
  private mapNeedsRender=true;
  private mapCamera=overviewCamera(1);
  private locked=false;
  private stall=0;
  private shadowX=Infinity;
  private shadowDusk=0;
  private shadowY=Infinity;
  private shadowZ=Infinity;
  private lightMode='day';
  private tier:DeviceTier='desktop';
  private phoneViewport=false;
  private minFrameMs=0;
  private viewportHeight=1;
  private frameWorkMs=0;
  private readonly hiddenDrawMs:number[]=[];
  private streamGap=0;
  private reducedGraphics=false;
  /** Pixels a tablet or phone shades the town at: chosen while loading, then kept by the FrameGovernor. */
  private pixelBudget=0;
  private software=false;
  /** Tablets and phones: the town is shaded smaller and enlarged sharply to the full screen. */
  private upscaler?:Upscaler;
  /** The four passes that write the weave things fade through (fade.ts). */
  private weave?:T.Object3D;
  /** Draw the scene to the screen: through the glow pass on a computer, through the upscaler on a tablet or phone. */
  private present(scene:T.Object3D,camera:T.Camera) {
    if(this.weave)this.weave.visible=FADES.busy||this.preloading;
    if(this.post){
      if(this.waterline?.under&&!this.overview){this.post.drawPlain(scene as T.Scene,camera);return;}
      this.post.amount=this.glowEase;
      this.post.render(scene as T.Scene,camera,this.overview);
    }else if(this.upscaler)this.upscaler.render(scene,camera);
    else this.renderer!.render(scene,camera);
  }
  /**
   * Start building every shader `roots` draw with, for the one picture this device draws them into: the glow pass's on
   * a computer (its shaders differ from the screen's), the screen's on a tablet or phone. They are built side by side
   * in the background (KHR_parallel_shader_compile), and programsReady waits for them; one left for a first draw is
   * built there, on its own, holding the page: on Windows a whole district's took seconds.
   */
  private buildShaders(roots:readonly T.Object3D[],target=this.scene) {
    const through=this.post??this.renderer!,camera=this.camera.camera;
    // three.js draws a see-through two-sided thing twice, back then front, and sets its material up from scratch for
    // each, every frame: 6 to 12 a frame by the sky city's falls. Once, with both sides in it, looks the same.
    for(const root of roots)root.traverse(node=>{
      const material=(node as T.Mesh).material as T.Material|T.Material[]|undefined;
      if(material)for(const m of Array.isArray(material)?material:[material])if(m.transparent&&m.side===T.DoubleSide)m.forceSinglePass=true;
    });
    for(const root of roots)through.compile(root,camera,target);
  }
  private notUnderwater() {
    return [this.island!.group,this.life?.object,this.layers.sky?.realm.group,this.links.city,this.snow?.group,this.snow?.far,...this.fleet!.rides.filter(isSled).map(r=>r.object)].filter((o):o is NonNullable<typeof o>=>!!o) as T.Object3D[];
  }
  /** A single realm child may contain an entire city. Split by renderable
   * objects and elapsed time instead of by the number of top-level groups. */
  private async prepareLayerShaders(group:T.Group,pause?:YieldWork) {
    if(!pause){this.buildShaders([group]);return;}
    // Three traverses the entire target for lights on *every* compile.
    // Borrow only visible lights, without moving them out of the town.
    const target=new T.Scene();
    target.fog=this.scene.fog;target.environment=this.scene.environment;
    this.scene.traverseVisible(node=>{if(node instanceof T.Light)target.children.push(node);});
    const draws:T.Object3D[]=[],tiles=new Set<string>();
    group.traverse(node=>{
      if(!(node as T.Mesh).material)return;
      // Repeated reef/plant tiles share their geometry and material. Different
      // instance attributes still need their own shader program.
      if(node instanceof T.InstancedMesh&&!Array.isArray(node.material)){
        const key=[node.geometry.id,node.material.id,!!node.instanceColor,!!node.morphTexture].join('/');
        if(tiles.has(key))return;
        tiles.add(key);
      }
      draws.push(node);
    });
    const batch=new T.Group();
    for(let next=0;next<draws.length;next+=5){
      await pause(next===0);
      // Don't reparent the nodes. The group may be released at any yield.
      batch.children=draws.slice(next,next+5);
      this.buildShaders([batch],target);
    }
  }
  /** A computer: the shaders of everything seen under water, where the town and the sky city are not (post-bloom.ts). */
  private buildUnderwater(roots?:readonly T.Object3D[]) {
    if(!this.post)return;
    const away=this.notUnderwater();
    for(const root of roots??this.scene.children.filter(o=>!away.includes(o)))this.post.compile(root,this.camera.camera,this.scene,true);
  }
  /**
   * Put the pet's own shapes (body, gear, anything added to it since) on the sharp layer, or back on the town's.
   * Its lights stay where they are; the camera sees both layers either way.
   */
  private sharpenPet(on:boolean) {
    const pivot=this.walker?.pivot;
    if(!pivot)return false;
    pivot.traverse(node=>{
      if(!(node as T.Mesh).isMesh&&!(node as T.Points).isPoints&&!(node as T.Sprite).isSprite)return;
      const own=node.userData.townLayers??=node.layers.mask===1<<SHARP_LAYER?1:node.layers.mask;
      node.layers.mask=on?1<<SHARP_LAYER:own;
      // Where the pet shows, it marks the screen, for sharpenSheer. Only the screen has marks to keep: the smaller
      // picture has none, so this costs nothing there and needs no shader of its own.
      const material=(node as T.Mesh).material as T.Material|T.Material[]|undefined;
      if(material)for(const m of Array.isArray(material)?material:[material])if(!m.stencilWrite){
        m.stencilWrite=true;m.stencilRef=m.stencilWriteMask=PET_MARK;m.stencilFunc=T.AlwaysStencilFunc;m.stencilZPass=T.ReplaceStencilOp;
      }
    });
    return on;
  }
  /**
   * Up in the sky the pet flies through clouds and past falls and flames that write no depth. Drawn only in the
   * smaller picture they would be painted over by the sharp pet behind them, so while the pet is sharp up there they
   * are drawn once more after it, at the screen's sharpness, but only on the pixels the pet marked: elsewhere the
   * smaller picture already has them, and a cloud over a few hundredths of the screen costs next to nothing. The
   * smaller picture has no marks to test, so there they are drawn everywhere as before. Collected once per place.
   */
  private marksPet=false;
  private sheer=new Map<T.Object3D,{list:T.Object3D[];on:boolean}>();
  private sharpenSheer(group:T.Object3D|undefined,on:boolean) {
    if(!group)return;
    let entry=this.sheer.get(group);
    if(!entry){
      const list:T.Object3D[]=[];
      group.traverse(node=>{
        const material=(node as T.Mesh).material as T.Material|T.Material[]|undefined;
        if(!material||!(node as T.Mesh).isMesh&&!(node as T.Points).isPoints)return;
        if((Array.isArray(material)?material:[material]).some(m=>m.transparent&&!m.depthWrite))list.push(node);
      });
      entry={list,on:false};this.sheer.set(group,entry);
    }
    if(entry.on===on)return;
    entry.on=on;
    for(const node of entry.list){
      const own=node.userData.townLayers??=node.layers.mask;
      node.layers.mask=on?own|1<<SHARP_LAYER:own;
      const material=(node as T.Mesh).material as T.Material|T.Material[];
      for(const m of Array.isArray(material)?material:[material]){
        m.stencilWrite=on;m.stencilRef=on?PET_MARK:0;m.stencilFuncMask=on?PET_MARK:0xff;m.stencilFunc=on?T.EqualStencilFunc:T.AlwaysStencilFunc;
        m.stencilWriteMask=on?0:0xff;m.stencilZPass=T.KeepStencilOp;
      }
    }
  }
  private readonly patchBox=new T.Box3();
  private readonly patchCorner=new T.Vector3();
  private readonly patch=new T.Vector4();
  private readonly patchSize=new T.Vector2();
  /** The pet's patch of the screen in the renderer's pixels from the lower left, a little wide; null if not before the camera. */
  private petPatch(camera:T.Camera) {
    const pivot=this.walker?.pivot;
    if(!pivot)return null;
    const box=this.patchBox.setFromObject(pivot),corner=this.patchCorner;
    if(box.isEmpty())return null;
    // Wide enough for a wing or tail that swings past the shape's resting bounds.
    box.expandByScalar(.35*Math.max(box.max.x-box.min.x,box.max.y-box.min.y,box.max.z-box.min.z));
    let x0=1,y0=1,x1=-1,y1=-1;
    for(let i=0;i<8;i++){
      corner.set(i&1?box.max.x:box.min.x,i&2?box.max.y:box.min.y,i&4?box.max.z:box.min.z).project(camera);
      if(corner.z>1||corner.z<-1)return null;
      x0=Math.min(x0,corner.x);x1=Math.max(x1,corner.x);y0=Math.min(y0,corner.y);y1=Math.max(y1,corner.y);
    }
    const size=this.renderer!.getSize(this.patchSize),pad=8;
    const left=Math.max(0,(x0+1)/2*size.x-pad),bottom=Math.max(0,(y0+1)/2*size.y-pad);
    const right=Math.min(size.x,(x1+1)/2*size.x+pad),top=Math.min(size.y,(y1+1)/2*size.y+pad);
    if(right<=left||top<=bottom)return this.patch.set(0,0,0,0);
    return this.patch.set(left,bottom,right-left,top-bottom);
  }
  private lastDataset:Record<string,string>={};
  private openedAt=0;
  private startedAt=performance.now();
  private readonly displaySize=new T.Vector2();
  /** Width by height of the screen the canvas was last made for. */
  private canvasShape=0;
  /** The sun's last shadow map, fading out under each new one (shadow-fade.ts). */
  private shadowFade?:ShadowFade;
  /** Draws the sun's next shadow map a share a frame while the last one shows (shadow-pass.ts). */
  private shadowPass?:ShadowPass;
  /** How sparing this device must be with memory (memory.ts): 0 a computer, 1 a phone, 2 an iPad, 3 and 4 the weakest and those that lost the 3D. */
  private memory=0;
  private sweptAt=0;private sweptTextures=-1;
  private perfOn=['1','cost'].includes(new URLSearchParams(location.search).get('perf')??'');
  private costsOn=new URLSearchParams(location.search).get('perf')==='cost';
  private perfEl?:HTMLElement;
  private perfFrames=0;
  private perfLastReport=0;
  private perfJsSum=0;
  private perfPhysSum=0;
  private perfRenSum=0;
  private perfShd=0;
  private perfRafMax=0;
  private frameHistory?:FrameHistory;
  private pausePerf(){
    this.frameHistory?.pause();
    this.perfFrames=this.perfLastReport=this.perfJsSum=this.perfPhysSum=this.perfRenSum=this.perfShd=this.perfRafMax=0;
  }
  private runToggle=false;
  private sprintKey=false;
  private spaceHeld=false;
  private jumpButtonHeld=false;
  private readonly canFly:boolean;
  private wasFlying=false;
  private wasGrounded=true;
  private landSquash=0;
  private leaning=0;private leanGoal=0;
  /** Where something rests on the pet's head: how high, and how far forward. */
  private crown={y:1,z:0};
  private lastPointerJumpAt=-Infinity;
  private releaseBrowserLock?:()=>void;
  private nearNpcId:string|null=null;
  private dialogueNpc:NpcStoryProfile|null=null;
  private dialogueChapter=0;
  private dialoguePage=0;
  private dialogueFullText='';
  private dialogueShownChars=0;
  private dialogueCharAccum=0;
  private readonly npcStoryCursor=new Map<string,number>();
  private noticeTimer=0;
  private readonly quests:CoastQuestController;
  private compassDialEl?:HTMLElement;
  private compassLabelEl?:HTMLElement;
  private lastCompassDir=-1;
  private lastCompassDeg=NaN;
  private mapPinSizes=new Map<HTMLElement,[number,number]>();
  private mapQuestKey='';
  /** The district whose quests stand open on the island map; the others show their name and how many. */
  private mapDistrict='';

  constructor(
    private readonly root:HTMLElement,
    private readonly options:{
      locale:Locale;
      definition:PetDefinition;
      close:()=>void;
      retry?:()=>void;
      /** The same account opened the coast on another device: leave, and say why. */
      replaced?:()=>void;
      requireFinal?:boolean;
      className?:string;
      petId?:string;
      outfit?:string[];
      onQuestReward?:(reward:{coins:number;xp:number;evolved:boolean;balance:number})=>void;
      life?:()=>Promise<LifeMaker>;
    },
  ) {
    const t=(zh:string,en:string)=>this.t(zh,en);
    this.canFly=canFlyPet(options.definition.id);
    this.releaseBrowserLock=lockGameBrowserInteractions('coast-input-locked');
    root.className='moonbay moonbay-3d';
    if(this.canFly)root.dataset.canFly='true';
    const icon=(path:string)=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
    root.innerHTML=`
      <div class="moonbay-world"></div>
      <div class="coast3d-classmate-labels" aria-hidden="true"></div>
      <div class="moonbay-hud">
        <div class="moonbay-area" aria-live="polite"><strong>${t('月灣廣場','Crescent Square')}</strong><small class="coast3d-classmate-count" hidden></small><small class="coast3d-guide" hidden></small><small class="coast3d-perf" hidden></small></div>
        <div class="moonbay-actions">
          <button type="button" data-coast="turn" title="${t('鏡頭回正','Reset camera')}">${icon('M4 10a8 8 0 1 1 1 7M4 4v6h6M12 9v6m-3-3h6')}<span>${t('鏡頭回正','Reset camera')}</span></button>
          <button type="button" data-coast="map" aria-pressed="false" title="${t('全島地圖','Island map')}">${icon('M3 5l6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15M15 6v15')}<span>${t('全島地圖','Island map')}</span></button>
          <button type="button" data-coast="menu" aria-expanded="false" title="${t('選單','Menu')}">${icon('M3 6h18M3 12h18M3 18h18')}<span>${t('選單','Menu')}</span></button>
          <button type="button" data-coast="home" title="${t('回房間','My room')}">${icon('M2 11l10-8 10 8M5 9v12h5v-7h4v7h5V9')}<span>${t('回房間','My room')}</span></button>
        </div>
      </div>
      <div class="coast-light" role="group" aria-label="${t('光影與天氣','Light and weather')}">
        ${[['day','晴天','Day'],['dusk','黃昏','Dusk'],['night','星夜','Night'],['rain','細雨','Rain']].map(([mode,zh,en])=>
          `<button type="button" data-sky="${mode}" aria-pressed="${mode==='day'}">${t(zh,en)}</button>`).join('')}
      </div>
      <div class="coast3d-compass" aria-hidden="true">
        <div class="coast3d-compass-pointer"></div>
        <div class="coast3d-compass-ring">
          <div class="coast3d-compass-dial">
            <span class="c-n">${t('北','N')}</span>
            <span class="c-e">${t('東','E')}</span>
            <span class="c-s">${t('南','S')}</span>
            <span class="c-w">${t('西','W')}</span>
            <i class="coast3d-compass-needle"></i>
          </div>
        </div>
        <span class="coast3d-compass-readout">${t('北','N')}</span>
      </div>
      <div class="coast3d-map-north" hidden aria-hidden="true"><span>↑</span><b>${t('北 N','N')}</b></div>
      <div class="coast3d-map-marker" hidden aria-hidden="true">
        <span class="coast3d-map-me-ring"></span>
        <span class="coast3d-map-me-dot">🐾</span>
      </div>
      <div class="coast3d-map-quests" hidden aria-label="${t('地圖任務標記','Quest markers on map')}"></div>
      <div class="coast3d-classmate-map" aria-hidden="true" hidden></div>
      <div class="coast3d-destinations" aria-label="${t('選擇目的地','Choose a destination')}" hidden>
      </div>
      <div class="coast3d-joystick" aria-label="${t('移動搖桿','Movement joystick')}" role="group" aria-hidden="true"><span></span></div>
      <div class="coast3d-controls" role="group" aria-label="${t('動作控制','Action controls')}">
        <button type="button" class="coast3d-btn-second" data-coast="second" hidden><span></span></button>
        <button type="button" class="coast3d-btn-interact" data-coast="interact" data-available="false" aria-label="${t('與居民互動','Interact with villager')}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8A2.5 2.5 0 0 1 17.5 16H11l-4.2 3.6c-.5.4-1.3.05-1.3-.6V16A2.5 2.5 0 0 1 4 13.5v-8z"/></svg>
          <span>${t('互動','Talk')}</span>
        </button>
        <button type="button" class="coast3d-btn-run" data-coast="run" aria-pressed="false" aria-label="${t('跑步切換','Toggle run')}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2L4.5 13.5h6L9 22l10.5-12h-6L13 2z"/></svg>
          <span>${t('跑步','Run')}</span>
        </button>
        <button type="button" class="coast3d-btn-jump" data-coast="jump" ${this.canFly?'data-can-fly="true"':''} aria-label="${this.canFly?t('跳躍／拍翼飛翔','Jump / Flap to fly'):t('跳躍','Jump')}">
          <svg viewBox="0 0 24 24" aria-hidden="true">${this.canFly?'<path d="M12 4.5c-2.6 0-5.4 1.7-7.8 4.9-.5.6-.1 1.6.7 1.6h3.2c-1 1.4-2.1 2.7-3.4 3.7-.6.5-.3 1.5.5 1.5h4.2L12 20l2.6-3.8h4.2c.8 0 1.1-1 .5-1.5-1.3-1-2.4-2.3-3.4-3.7h3.2c.8 0 1.2-1 .7-1.6C17.4 6.2 14.6 4.5 12 4.5z"/>':'<path d="M12 4l-6.5 6.5 1.8 1.8L10.7 8.9V20h2.6V8.9l3.4 3.4 1.8-1.8L12 4z"/>'}</svg>
          <span>${this.canFly?t('飛翔','Fly'):t('跳躍','Jump')}</span>
        </button>
      </div>
      <section class="coast3d-dialogue" role="dialog" aria-modal="false" aria-live="polite" hidden>
        <div class="coast3d-dialogue-head">
          <div class="coast3d-dialogue-speaker">
            <span class="coast3d-dialogue-badge" aria-hidden="true"></span>
            <strong class="coast3d-dialogue-name"></strong>
            <small class="coast3d-dialogue-role"></small>
          </div>
          <button type="button" class="coast3d-dialogue-close" data-coast="dialogue-close" aria-label="${t('關閉對話','Close dialogue')}">✕</button>
        </div>
        <p class="coast3d-dialogue-text"></p>
        <div class="coast3d-dialogue-deliver" hidden>
          <button type="button" class="coast3d-qbtn primary" data-coast="dialogue-deliver-postman">✉️ ${t('遞交神秘明信片','Deliver mystery postcard')}</button>
        </div>
      </section>
      <span class="coast3d-ride-label" aria-hidden="true" hidden></span>
      <p class="moonbay-hint"><span class="coast3d-hint-desktop">${this.canFly?t('方向鍵移動 · Shift 加速 · 空白鍵起飛／長按或連按拍翼滑翔 · F 與居民互動 · 拖曳轉鏡頭','Arrow keys to move · Shift boost · Hold/tap Space to flap & glide · F talk · Drag to look'):t('方向鍵移動 · Shift 跑步 · 空白鍵跳躍 · F 互動 · 拖曳轉視角','Arrow keys to move · Shift run · Space jump · F talk · Drag to look')}</span><span class="coast3d-hint-touch">${this.canFly?t('左邊滑動移動 · 右邊轉視角 · 長按或連按「飛翔」拍翼滑翔','Hold left to move · Drag right to look · Hold or tap Fly to flap & glide'):t('左側移動 · 右側轉視角 · 右下方互動及跳躍','Hold left side to move · Drag right to look · Talk, Run & Jump on bottom right')}</span></p>
      <div class="moonbay-status" role="status">
        <div class="coast3d-status-head">
          <span class="coast3d-status-text">${t('正在載入海岸小鎮…','Loading Moonbay Coast…')}</span>
          <span class="coast3d-status-pct">0%</span>
        </div>
        <div class="coast3d-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" data-progress="0">
          <span class="coast3d-progress-bar"></span>
        </div>
        <button type="button" class="coast3d-retry" data-coast="retry" hidden></button>
      </div>`;
    this.ridePrompt=root.querySelector<HTMLElement>('.coast3d-ride-label')!;
    this.listDestinations();
    this.compassDialEl=root.querySelector<HTMLElement>('.coast3d-compass-dial')??undefined;
    this.compassLabelEl=root.querySelector<HTMLElement>('.coast3d-compass-readout')??undefined;
    this.quests=new CoastQuestController(root,{
      locale:options.locale,
      className:options.className,
      petId:options.petId,
      favours:()=>this.life?.favours()??[],
      onMarkersChange:markers=>{
        this.island?.npcs.setQuestMarkers(markers);
        for(const layer of Object.values(this.layers))layer.npcs.setQuestMarkers(markers);
      },
      onModalToggle:(open,npcId)=>{
        if(open){this.closeDialogue();this.clearInput();this.cancelRoute();}
        this.residents?.setTalking(open?npcId:null);
      },
      onOpenStory:npcId=>this.openDialogue(npcId),
      onRewardClaimed:reward=>this.options.onQuestReward?.(reward),
      onNotice:(text,ms)=>this.showStatusNote(text,ms??2600),
      onFollow:()=>this.followDeed(),
    });
    this.bind();
  }
  private t(zh:string,en:string){return this.options.locale==='zh-HK'?zh:en;}
  private get status(){return this.root.querySelector<HTMLElement>('.moonbay-status')!;}
  private highestProgress=0;
  private setProgress(percent:number,label?:string) {
    if(this.abort.signal.aborted||this.failed)return;
    const clamped=Math.max(this.highestProgress,Math.min(100,Math.round(percent)));
    this.highestProgress=clamped;
    const status=this.status;
    delete status.dataset.mode;
    if(label)status.querySelector('.coast3d-status-text')!.textContent=label;
    status.querySelector('.coast3d-status-pct')!.textContent=`${clamped}%`;
    const bar=status.querySelector<HTMLElement>('.coast3d-progress')!;
    bar.setAttribute('aria-valuenow',String(clamped));
    bar.dataset.progress=String(clamped);
    status.querySelector<HTMLElement>('.coast3d-progress-bar')!.style.width=`${clamped}%`;
  }
  private showStatusNote(text:string, autoHideMs=0) {
    const status=this.status;
    status.dataset.mode='notice';
    status.querySelector('.coast3d-status-text')!.textContent=text;
    status.hidden=false;
    if(this.noticeTimer){window.clearTimeout(this.noticeTimer);this.noticeTimer=0;}
    if(autoHideMs>0){
      this.noticeTimer=window.setTimeout(()=>{
        this.noticeTimer=0;
        if(!this.abort.signal.aborted && status.dataset.mode==='notice')status.hidden=true;
      },autoHideMs);
    }
  }

  async open() {
    const signal=this.abort.signal;
    const downloadDeadline=window.setTimeout(()=>this.modelAbort.abort(),60000);
    try {
      this.tier=detectDeviceTier();
      const coarsePointer=this.tier!=='desktop';
      installGenshinShadowFade();setShadowFade(coarsePointer);shadowFocus[2]=0;
      this.phoneViewport=this.tier==='phone';
      this.memory=memoryLevel(this.tier);
      this.root.dataset.memory=String(this.memory);
      this.minFrameMs=this.phoneViewport?PHONE_MIN_FRAME_MS:0;
      const renderer=createPetWebGLRenderer(T.WebGLRenderer, {
        // A computer draws into the glow pass's own smoothed picture; the screen gets one finished triangle.
        antialias:false,
        alpha:false,
        // Tablets and phones: the sharp pet marks its pixels, so a cloud in front of it can be laid over just those.
        stencil:coarsePointer,
        powerPreference:coarsePointer&&!wideScreen()?'default':'high-performance',
      });
      this.renderer=renderer;this.marksPet=!!renderer.getContext().getContextAttributes()?.stencil;
      this.software=coarsePointer&&wideScreen()&&softwareGraphics(renderer.getContext());
      this.reducedGraphics=this.software;
      if(coarsePointer)useLiteShading(renderer.getContext());
      if(coarsePointer&&renderer.capabilities.isWebGL2){this.upscaler=new Upscaler(renderer);this.upscaler.sharpLayer=SHARP_LAYER;}
      this.root.dataset.graphics=this.software?'software':coarsePointer?'compact':'full';
      if(graphicsTrial.renderer)console.info('[coast graphics]',this.root.dataset.graphics,graphicsTrial.renderer,graphicsTrial.ms.toFixed(1)+' ms');
      renderer.outputColorSpace=T.SRGBColorSpace;
      renderer.toneMapping=T.ACESFilmicToneMapping;
      renderer.toneMappingExposure=1.07;
      // Enable lightweight 4-level Selective HDR Bloom + Anime Color Grading on desktop GPUs (iPad stays zero-overhead single pass).
      if(!coarsePointer&&renderer.capabilities.isWebGL2)this.post=new GenshinPost(renderer);
      // The scene root stays at identity. Re-composing it forces every static
      // descendant to multiply its world matrix even when nothing moved.
      this.scene.matrixAutoUpdate=false;
      renderer.shadowMap.enabled=true;
      renderer.shadowMap.type=coarsePointer?T.PCFShadowMap:T.PCFSoftShadowMap;
      renderer.shadowMap.autoUpdate=false;
      this.camera.camera.layers.enable(CLUTTER_LAYER);
      this.camera.camera.layers.enable(CLASSMATE_LAYER);
      this.camera.camera.layers.enable(SHARP_LAYER);this.mapCamera.layers.enable(SHARP_LAYER);
      this.mapCamera.layers.enable(CLUTTER_LAYER);
      renderer.domElement.setAttribute('aria-label',this.t('完整 3D 海岸小鎮','Full 3D Moonbay Coast'));
      this.root.querySelector('.moonbay-world')!.append(renderer.domElement);
      renderer.domElement.addEventListener('webglcontextlost', e=>{
        e.preventDefault();
        this.contextLost();
      },{signal});
      const preview=import.meta.env.DEV||import.meta.env.VITE_COAST3D_PREVIEW==='1';
      const sources=preview&&!this.options.requireFinal?import('./trial-models'):undefined;
      const eagerResidents=new URLSearchParams(location.search).get('coast3d')==='1';
      const allArt = preview && eagerResidents;
      const deferredArt = new Set(allArt ? [] : DEFERRED_ISLAND_ASSETS);
      let loadedAssets=0,totalAssets=0,registrations=0;
      const expectedRegistrations=sources?5:2;
      const loadingModelsText=this.t('正在載入島嶼模型…','Loading island models…');
      const progress:LoadProgress={
        addTotal:(n:number)=>{totalAssets+=n;registrations++;},
        step:()=>{
          loadedAssets++;
          const denom=registrations>=expectedRegistrations?Math.max(1,totalAssets):Math.max(67,totalAssets);
          const pct=registrations>=expectedRegistrations
            ?5+Math.round(67*(loadedAssets/denom))
            :Math.min(18,5+Math.round(67*(loadedAssets/denom)));
          this.setProgress(pct,loadingModelsText);
        },
      };
      this.setProgress(5,loadingModelsText);
      progress.addTotal(1);
      const samplesTask=this.memory>=3?undefined:prepareGround(signal);
      const load=createModelFetch(this.modelAbort,coarsePointer?4:6,{compact:coarsePointer});
      const walkerTask=loadWalker(this.options.definition.id,coastWalkerHeight(this.options.definition.id),load,'CoastWalk',this.options.outfit).finally(()=>progress.step());
      const trials=sources?.then(module=>module.loadTrialModels(progress,load,
        placement=>!residentRealm(placement.area)&&(eagerResidents||!placement.wander||placement.area==='square')))??Promise.resolve([]);
      const drafts=sources?.then(module=>module.loadSculptedModels(OFFICIAL_ASSET_IDS,progress,load))??Promise.resolve(new Map());
      const materials:Promise<ArtMaterials>=sources?.then(module=>module.loadArtMaterials(progress))??Promise.resolve({});
      const initialArt = officialModels(progress, load, id => !deferredArt.has(id));
      // The city hangs over the square from the first moment: its likeness and its stone come with the town.
      const groundTask=loadGround(coarsePointer);groundTask.catch(()=>{});
      const stonesTask=loadStones(coarsePointer).catch(error=>{console.warn('[moonbay sky]',error);return undefined;});
      this.links=new SkyLinks({at:BALLOON_STAND,y:ground(...BALLOON_STAND)});
      this.city=new FutureCity(coarsePointer,this.prefersReduced,this.options.locale==='zh-HK');
      this.snow=new SnowCountry(coarsePointer,this.prefersReduced,this.options.locale==='zh-HK');
      this.fleet=new Fleet(this.links.balloons,(x,y,z)=>y>SKY_FLOOR&&!overSnow(x,z)?'sky':null);
      // A missing balloon or far skyline must not abort the walker and the town.
      const linksTask=this.links.load(this.scene,createModelFetch(this.modelAbort,1,{compact:coarsePointer,failFast:false}),signal)
        .catch(error=>{if(!signal.aborted&&!this.failed)console.warn('[moonbay sky]',error);});
      const [walker,assets,additions,sculpted,surfaces]=await Promise.allSettled([walkerTask,initialArt,trials,drafts,materials] as const);
      this.stones=await stonesTask;await linksTask;
      window.clearTimeout(downloadDeadline);
      if(walker.status==='fulfilled')this.walker=walker.value;
      if(signal.aborted||this.failed||walker.status==='rejected'||assets.status==='rejected'||additions.status==='rejected'||sculpted.status==='rejected'||surfaces.status==='rejected'){
        if(additions.status==='fulfilled')additions.value.forEach(item=>disposeGroup(item.object));
        if(sculpted.status==='fulfilled')sculpted.value.forEach(item=>disposeGroup(item.model));
        if(assets.status==='fulfilled')assets.value.forEach(item=>disposeGroup(item.model));
        if(surfaces.status==='fulfilled')for(const texture of Object.values(surfaces.value))texture?.dispose();
        if(signal.aborted||this.failed){
          releaseWalker(this.walker);
          this.walker=undefined;
          return;
        }
      }
      if(walker.status==='rejected')throw walker.reason;
      if(assets.status==='rejected')throw assets.reason;
      if(additions.status==='rejected')throw additions.reason;
      if(sculpted.status==='rejected')throw sculpted.reason;
      if(surfaces.status==='rejected')throw surfaces.reason;
      if(this.options.requireFinal && assets.value.size+deferredArt.size!==Object.keys(ASSETS).length)throw Error('Incomplete final Moonbay GLB collection');
      this.root.dataset.world='full-3d';
      this.root.dataset.models=String(assets.value.size);
      this.root.dataset.trialModels=String(additions.value.length);
      this.root.dataset.blenderModels=String(new Set([...assets.value.keys(),...sculpted.value.keys()]).size);
      this.root.dataset.previewModels=String([...sculpted.value].filter(([id,asset])=>asset.preview&&!assets.value.has(id)).length);
      this.root.dataset.joints=String(walker.value.joints);
      const maxAniso=Math.min(coarsePointer?4:8,renderer.capabilities.getMaxAnisotropy());
      walker.value.pivot.traverse(node=>{
        if(!(node instanceof T.Mesh))return;
        for(const mat of Array.isArray(node.material)?node.material:[node.material]){
          if(!mat)continue;
          for(const val of Object.values(mat))if(val instanceof T.Texture){val.anisotropy=maxAniso;val.needsUpdate=true;}
        }
      });
      const maxTextureDim=this.memory>=4?192:this.memory>=2||this.phoneViewport?256:coarsePointer?384:1024;
      const stripSecondary=coarsePointer;
      for(const item of assets.value.values())capModelTextures(item.model,maxTextureDim,stripSecondary,maxAniso);
      for(const item of sculpted.value.values())capModelTextures(item.model,maxTextureDim,stripSecondary,maxAniso);
      for(const item of additions.value)capModelTextures(item.object,maxTextureDim,stripSecondary,maxAniso);
      if(coarsePointer)capArtTextures(surfaces.value,Math.min(384,maxTextureDim));
      this.setProgress(75,this.t('正在建立島嶼地形與場景…','Building island & terrain…'));
      await nextFrame(signal);
      if(signal.aborted)return;
      this.art=surfaces.value;
      this.ground=await groundTask;
      if(signal.aborted){releaseGround(this.ground);return;}
      if(this.stones){this.finishes=createFinishes(this.stones,renderer,this.ground.meadow[0]);this.links.wear(this.finishes.kinds);}
      const age=(model:T.Object3D)=>weather(model,this.ground!.grain,this.finishes?.mirror);
      for(const {model} of assets.value.values())age(model);
      const spare=this.ground.slab, from=(name:string)=>this.finishes?.maps.get(name)??spare;
      const samples=await samplesTask;
      if(signal.aborted||this.failed)return;
      this.island=createIsland(this.scene,assets.value,additions.value,sculpted.value,surfaces.value,deferredArt,{maps:this.ground,sand:from('sand'),cliff:from('cliff')},samples);
      this.lanterns=new HarbourLanterns(this.scene,this.prefersReduced);
      this.quests.attachLanterns(this.lanterns);
      this.quests.syncMarkers();
      // Neither country beyond the bay may keep a pupil on a very slow line at the gate: the town opens without them for
      // this once, says so, and finds what did arrive in the browser's store the next time.
      const patience=window.setTimeout(()=>this.farAbort.abort(new ModelDownloadError('too slow a line')),Math.max(300,this.startedAt+27000-performance.now()));
      this.modelAbort.signal.addEventListener('abort',()=>this.farAbort.abort(this.modelAbort.signal.reason),{once:true});
      const cityTask=this.openCity(coarsePointer,signal),snowTask=this.openSnow(coarsePointer,signal);
      void Promise.allSettled([cityTask,snowTask]).then(()=>window.clearTimeout(patience));
      const deedTask=this.deedTask=this.prepareDeeds(load,signal);deedTask.catch(()=>{});
      this.lifeTask=this.openLife();
      carryLamp(walker.value.pivot);
      // The quests' own things stand on the ground, they are not part of it: on a slow line they come later.
      await Promise.all([cityTask,snowTask,Promise.race([deedTask,new Promise(resolve=>setTimeout(resolve,Math.max(0,this.startedAt+27000-performance.now())))])]);
      if(signal.aborted||this.failed)return;
      const collisionSurfaces=[...this.island.pieces.map(p=>p.geometry),...this.island.structures,...this.city?.surfaces??[],...this.snow?.surfaces??[]];
      // Its walls count as the town's: for the pet's walks, the tests' and the robots'.
      this.island.boxes.push(...this.city?.boxes??[],...this.snow?.boxes??[]);
      const radius=walker.value.radius;this.crown=crownOf(walker.value.pivot,coastWalkerHeight(this.options.definition.id));
      this.setProgress(82,this.t('正在建立移動與物理碰撞…','Building terrain physics…'));
      await nextFrame(signal);
      if(signal.aborted)return;
      const {walk:walkSpeed,run:runSpeed}=paceOf(this.options.definition.id);
      this.walk=createMovement(collisionSurfaces,this.island.boxes,{radius,walkSpeed,runSpeed,canFly:this.canFly,ceiling:SKY_ORIGIN.y+42,air:AIR,deck:this.deckAt});
      this.townWalk=this.walk;
      if(this.snow)this.openPlay(radius);
      for(const ride of this.fleet.rides)this.parkRide(ride);
      this.makeWalk=(realm,start=realm.spawn,girth=radius)=>createMovement(realm.surfaces,realm.boxes,{start,radius:girth,walkSpeed,runSpeed,canFly:this.canFly||realm.water,
        ground:realm.ground,gate:realm.gate,water:realm.water,ceiling:realm.ceiling,air:AIR,isles:realm.isles});
      const island = this.island, walk = this.walk;
      const bgConcurrency = this.memory ? 2 : coarsePointer ? 4 : 6;
      const loadBackground = createModelFetch(this.residentAbort,bgConcurrency,{failFast:false,compact:coarsePointer});
      const inFlightArt = new Set<AssetId>();
      let nextArtScan = 0, dressing = 0;
      const prepare = async (roots:T.Object3D[]) => {
        if (this.memory >= 2) shrinkPictures(roots,renderer,this.memory);
        this.queuePictures(roots);
        this.buildShaders(roots);
        await programsReady(renderer,signal);
        await nextFrame(signal);
      };
      const retryAt = new Map<AssetId, number>();
      const downloadedArt = new Map<AssetId, Appearance>();
      this.allArtLoaded = deferredArt.size === 0;
      this.residentAbort.signal.addEventListener('abort', () => {
        for (const {model} of downloadedArt.values()) disposeGroup(model);
        downloadedArt.clear();
      }, {once:true});
      const prefetchDistance = coarsePointer ? 52 : 76;
      const fullStreamDelayMs = 1400;
      this.loadNearbyArt = (time,x,z) => {
        if (this.pendingShadowRefresh && (time - this.lastStreamShadowAt >= 700 || (!deferredArt.size && !downloadedArt.size && !inFlightArt.size))) {
          this.pendingShadowRefresh = false;
          this.lastStreamShadowAt = time;
          this.redrawShadows();
        }
        if (time < nextArtScan || this.locked || this.realm || document.hidden || (!deferredArt.size && !downloadedArt.size)) {
          if (!deferredArt.size && !downloadedArt.size && !inFlightArt.size) this.allArtLoaded = true;
          return;
        }
        nextArtScan = time + (this.preloading ? 0 : downloadedArt.size ? 220 : 180);
        // Before the town opens nobody has moved: the residents' own places were chosen with the finished models in mind.
        const actors = this.preloading ? [{x,z,radius}] : [{x,z,radius}, ...island.npcs.agents];
        if (!dressing) for (const [id,appearance] of downloadedArt) {
          if (!island.canDressAsset(id,actors)) continue;
          downloadedArt.delete(id);
          try {
            dressing++;
            island.dressAsset(id,appearance,walk,prepare,()=>{
              dressing--;
              if(signal.aborted)return;
              island.showChunks(this.walk!.position().x,this.walk!.position().z,this.overview,true);
              this.mapNeedsRender=this.pendingShadowRefresh=true;
            });
            this.root.dataset.models = String(Number(this.root.dataset.models) + 1);
            this.root.dataset.blenderModels = String(Number(this.root.dataset.blenderModels) + 1);
            if (!this.pendingShadowRefresh) this.lastStreamShadowAt = time;
          } catch (error) {
            disposeGroup(appearance.model);
            console.warn('[moonbay art]',error);
          }
          break;
        }
        if (!deferredArt.size && !downloadedArt.size && !inFlightArt.size && !dressing) this.allArtLoaded = true;
        const streamAll = this.preloading || this.overview || (this.openedAt > 0 && time - this.openedAt >= fullStreamDelayMs);
        while (inFlightArt.size < bgConcurrency) {
          let target: AssetId | undefined;
          let nearest = streamAll ? Infinity : prefetchDistance;
          for (const id of deferredArt) {
            if (inFlightArt.has(id) || time < (retryAt.get(id) ?? 0)) continue;
            const distance = islandAssetDistance(id,x,z);
            if (distance < nearest) {
              target = id;
              nearest = distance;
            }
          }
          if (!target) break;
          const id = target;
          inFlightArt.add(id);
          void officialModels(undefined,loadBackground,key => key === id).then(async models => {
            const appearance = models.get(id)!;
            if (this.residentAbort.signal.aborted) {
              disposeGroup(appearance.model);
              return;
            }
            // Yield a frame between GLTF decode and texture capping/dressing so streaming never causes a frame hitch.
            await nextFrame(this.residentAbort.signal);
            if (this.residentAbort.signal.aborted) {
              disposeGroup(appearance.model);
              return;
            }
            capModelTextures(appearance.model,maxTextureDim,stripSecondary,maxAniso);
            age(appearance.model);
            // Pre-upload textures in tiny 2-texture batches across frames so dressAsset never stalls WebGL.
            if(this.memory>=2)shrinkPictures([appearance.model],renderer,this.memory);
            const textures = new Set<T.Texture>();
            appearance.model.traverse(node => {
              if (!(node instanceof T.Mesh)) return;
              for (const mat of Array.isArray(node.material) ? node.material : [node.material]) {
                if (!mat) continue;
                for (const val of Object.values(mat)) if (val instanceof T.Texture) textures.add(val);
              }
            });
            let uploaded = 0;
            for (const tex of textures) {
              if (this.residentAbort.signal.aborted) { disposeGroup(appearance.model); return; }
              while(this.probing&&!this.residentAbort.signal.aborted)await nextFrame(this.residentAbort.signal);
              renderer.initTexture(tex);this.warmed.add(tex);
              if (++uploaded % (this.preloading ? 12 : 2) === 0) await nextFrame(this.residentAbort.signal);
            }
            await nextFrame(this.residentAbort.signal);
            if (this.residentAbort.signal.aborted) {
              disposeGroup(appearance.model);
              return;
            }
            deferredArt.delete(id);
            retryAt.delete(id);
            downloadedArt.set(id,appearance);
          }).catch(() => {
            if (!this.residentAbort.signal.aborted) retryAt.set(id,performance.now() + 60000);
          }).finally(() => { inFlightArt.delete(id); });
        }
      };
      if(sources&&!eagerResidents){
        const fetchResidents=allArt
          ? createModelFetch(this.residentAbort,coarsePointer?1:2,{failFast:false,compact:coarsePointer}) : loadBackground;
        this.residentLoader=async area=>{
          const module=await sources;
          const models=await module.loadTrialModels(undefined,fetchResidents,
            placement=>!!placement.wander&&placement.area===area);
          if(this.residentAbort.signal.aborted){models.forEach(model=>disposeGroup(model.object));return;}
          for(const model of models)capModelTextures(model.object,maxTextureDim,stripSecondary,maxAniso);
          await prepare(models.map(model=>model.object));
          if(this.residentAbort.signal.aborted){models.forEach(model=>disposeGroup(model.object));return;}
          island.addResidents(models,walk.addObstacle);
          this.root.dataset.trialModels=String(Number(this.root.dataset.trialModels)+models.length);
          this.quests.syncMarkers();
          this.mapNeedsRender=true;
          this.pendingShadowRefresh=true;
        };
      }
      if (import.meta.env.DEV || import.meta.env.VITE_COAST3D_PREVIEW === '1') {
        const island=this.island;
        const trialPlacements=()=>additions.value.map(({id,placement,object,size})=>({
          id,area:placement.area,above:placement.above,position:object.position.toArray(),size:size.toArray(),
          roadDistance:nearestTrail(placement.x,placement.z).distance,
        }));
        const renderArt=(camera:T.PerspectiveCamera,focus?:[number,number,number])=>{
          camera.layers.enable(CLUTTER_LAYER);
          const fog=this.scene.fog,sun=this.sun!,pose=sun.position.clone(),target=sun.target.position.clone();
          const shadow=sun.shadow.camera;
          const bounds={left:shadow.left,right:shadow.right,top:shadow.top,bottom:shadow.bottom,far:shadow.far};
          this.scene.fog=null;island.showChunks(0,0,true,true);
          const point=focus??[121,4,95];
          sun.target.position.set(...point);
          sun.position.copy(sun.target.position).add(focus?new T.Vector3(-49,57,23):new T.Vector3(-77,172,105));
          if(!focus){Object.assign(shadow,{left:-141,right:141,top:109,bottom:-109,far:420});shadow.updateProjectionMatrix();}
          sun.target.updateMatrixWorld();renderer.shadowMap.needsUpdate=true;
          island.sky.mesh.position.set(camera.position.x,0,camera.position.z);
          island.fountain.update(renderer,this.scene,camera,true);
          renderer.render(this.scene,camera);
          const image=renderer.domElement.toDataURL('image/png');
          sun.position.copy(pose);sun.target.position.copy(target);sun.target.updateMatrixWorld();
          Object.assign(shadow,bounds);shadow.updateProjectionMatrix();
          renderer.shadowMap.needsUpdate=true;this.scene.fog=fog;
          return image.split(',')[1];
        };
        const captureArt=(eye?:[number,number,number],focus?:[number,number,number],fov=48)=>{
          const sz=renderer.getSize(new T.Vector2());
          const camera=eye&&focus?new T.PerspectiveCamera(fov,sz.x/sz.y,.15,650):overviewCamera(sz.x/sz.y);
          if(eye&&focus){camera.position.set(...eye);camera.lookAt(...focus);}
          return renderArt(camera,focus);
        };
        const fountainFrame=(x:number,z:number,phase:number)=>{
          const sz=renderer.getSize(new T.Vector2()), shot=new FollowCamera();
          const subject={x,y:ground(x,z),z};
          shot.resize(sz.x/sz.y);shot.rotate(Math.atan2(x-121,z-88),CAMERA.minPitch-CAMERA.pitch);
          shot.turn(1/60,STILL,false,true);
          shot.follow(1/60,subject,this.walk!.visibility,true,island.moonBounds);
          const {min,max}=island.moonBounds, screen=new T.Vector3();
          const corners=[];
          for(const cx of [min.x,max.x])for(const cy of [min.y,max.y])for(const cz of [min.z,max.z]){
            screen.set(cx,cy,cz).project(shot.camera);corners.push([screen.x,screen.y]);
          }
          const feet=screen.set(x,subject.y,z).project(shot.camera).y;
          const oldTime=island.fountain.clock.value, oldPosition=walker.value.pivot.position.clone();
          try {
            island.fountain.clock.value=phase;walker.value.pivot.position.set(x,subject.y+.008,z);
            return {corners,feet,image:renderArt(shot.camera,[x,subject.y,z])};
          } finally {
            island.fountain.clock.value=oldTime;walker.value.pivot.position.copy(oldPosition);
          }
        };
        const probe=(start:Point,end:Point)=>{
          const simulated=createMovement(collisionSurfaces,island.boxes,{start,radius:.42,deck:this.deckAt,air:AIR});
          try {
            for(let i=0;i<32;i++)simulated.step(1/60,STILL);
            const direction=unit(end[0]-start[0],end[1]-start[1]);
            let finish=simulated.position();
            const contact=[];
            for(let i=0;i<Math.ceil(dist(start,end)*60/WALK_SPEED)+75;i++){
              if(dist([finish.x,finish.z],end)<.17)break;
              simulated.step(1/60,direction);finish=simulated.position();
              if(i%5===0)contact.push({at:finish,support:simulated.support(finish)});
            }
            return {finish,support:simulated.support(finish),contact};
          } finally {simulated.release();}
        };
        const run=(ends=['garden','market','observatory','marina','village','future','harbour','lighthouse-yard','windmill-yard','isle-quay-end','square'],ownPace=false,body={radius,walkSpeed,runSpeed})=> {
          // Residents stroll about, and a pet on its way walks round them: only what stands still is tried here.
          const walker=createMovement(collisionSurfaces,island.boxes.filter(box=>!box.dynamic),{...(ownPace?body:{radius}),deck:this.deckAt,air:AIR});
          const report:Record<string,unknown>={};
          try {
            for(const end of ends) {
              const p=walker.position(), queue=route([p.x,p.z],end);
              let stalled=0,steps=0,crossedWest=false,crossedEast=false;
              for(let i=0;i<(ownPace?Math.max(6600,400/body.walkSpeed*60):6600) && queue.length;i++) {
                steps=i;
                const here=walker.position(),aim=queue[0];
                const inside=([x0,x1,z0,z1]:readonly number[])=>here.x>x0&&here.x<x1&&here.z>z0&&here.z<z1;
                crossedWest=crossedWest||inside(BRIDGE_CHECKPOINTS.west);
                crossedEast=crossedEast||inside(BRIDGE_CHECKPOINTS.east);
                if(dist([here.x,here.z],aim)<.31)queue.shift();
                else if(walker.step(1/60,unit(aim[0]-here.x,aim[1]-here.z))>.001)stalled=0;
                else if(++stalled>85)break;
              }
              report[end]={arrived:!queue.length,steps,position:walker.position(),blockedAt:queue[0],crossedWest,crossedEast};
            }
          } finally {walker.release();}
          return report;
        };
        const drawBreakdown=(eye?:[number,number,number],focus?:[number,number,number])=>{
          const cam=eye&&focus?new T.PerspectiveCamera(48,1648/545,.15,650):this.camera.camera;
          if(eye&&focus){cam.layers.enable(CLUTTER_LAYER);cam.position.set(...eye);cam.lookAt(...focus);cam.updateMatrixWorld();}
          const px=eye?eye[0]:this.walk!.position().x, pz=eye?eye[2]:this.walk!.position().z;
          island.showChunks(px,pz,false,true);island.aim(this.camera.yaw);
          cam.updateMatrixWorld();
          const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
          const byName=new Map<string,{calls:number;tris:number}>();
          let totalCalls=0, totalTris=0;
          const sphere=new T.Sphere();
          this.scene.traverse(obj=>{
            if(!obj.visible)return;
            for(let cur=obj.parent;cur;cur=cur.parent)if(!cur.visible)return;
            if(!(obj instanceof T.Mesh))return;
            if(!obj.layers.test(cam.layers))return;
            if(obj.frustumCulled){
              if(!obj.geometry.boundingSphere)obj.geometry.computeBoundingSphere();
              if(obj instanceof T.InstancedMesh){
                if(!obj.boundingSphere)obj.computeBoundingSphere();
                if(obj.boundingSphere){sphere.copy(obj.boundingSphere).applyMatrix4(obj.matrixWorld);if(!frustum.intersectsSphere(sphere))return;}
              } else if(obj.geometry.boundingSphere){
                sphere.copy(obj.geometry.boundingSphere).applyMatrix4(obj.matrixWorld);
                if(!frustum.intersectsSphere(sphere))return;
              }
            }
            const g=obj.geometry;
            const idx=g.index?g.index.count:(g.attributes.position?.count??0);
            const count=obj instanceof T.InstancedMesh?obj.count:1;
            const tris=Math.floor(idx/3)*count;
            const calls=Array.isArray(obj.material)?obj.material.length:1;
            const label=(obj.name||obj.parent?.name||'unnamed').replace(/-\d+-\d+$/,'');
            const cur=byName.get(label)??{calls:0,tris:0};
            cur.calls+=calls;cur.tris+=tris;byName.set(label,cur);
            totalCalls+=calls;totalTris+=tris;
          });
          const top=[...byName.entries()].map(([name,v])=>({name,...v})).sort((a,b)=>b.tris-a.tris).slice(0,25);
          const topCalls=[...byName.entries()].map(([name,v])=>({name,...v})).sort((a,b)=>b.calls-a.calls).slice(0,20);
          return {totalCalls,totalTris,topByTris:top,topByCalls:topCalls};
        };
        const interactNpc=(npcId:string)=>{if(!this.quests.handleNpcInteract(npcId))this.openDialogue(npcId);};
        const questDebug=()=>({...this.quests.debugState(),lanterns:this.lanterns?.debug(),deed:this.deeds?.debug(),done:[...this.deeds?.town.done??[]]});
        const nearestNode=(x:number,z:number)=>Object.keys(nodes).reduce((a,b)=>dist(nodes[a].at,[x,z])<dist(nodes[b].at,[x,z])?a:b);
        // Lanterns a pet walking straight from the nearest path cannot get under.
        const unreachable=()=>LANTERN_PLACES.filter(({x,z})=>{
          const {contact,finish}=probe(nodes[nearestNode(x,z)].at,[x,z]);
          return ![...contact.map(c=>c.at),finish].some(at=>dist([at.x,at.z],[x,z])<REACH-.25);
        });
        const position=()=>this.walk!.position(), go=(x:number,z:number,straight=false)=>{const p=this.walk!.position(),near=nearestNode(x,z);this.cancelRoute();this.target='qa';this.queued=this.realm||straight?[[x,z]]:[...route([p.x,p.z],near),[x,z]];};
        const realmAudit=(run=true)=>{
          const realm=this.realm!;
          // Every place from every other: a route can be clear one way round and not the other.
          return realm.places.flatMap(from=>realm.places.filter(to=>to!==from).map(place=>{
            const walker=this.makeWalk!(realm,from.at,.44); // the broadest pet
            try {
              const queue=realm.route(from.at,place.id);let stalled=0;
              const length=queue.reduce((sum,at,i)=>sum+dist(at,queue[i-1]??from.at),0),limit=length/(run?runSpeed:walkSpeed)*60*1.35+120;
              for(let i=0;i<limit&&queue.length;i++){
                const here=walker.position(),aim=queue[0];
                if(dist([here.x,here.z],aim)<.31)queue.shift();
                else if(walker.step(1/60,unit(aim[0]-here.x,aim[1]-here.z),{run})>.001)stalled=0;
                else if(++stalled>85)break;
              }
              return {id:from.id+' to '+place.id,arrived:!queue.length,position:walker.position(),blockedAt:queue[0]};
            } finally {walker.release();}
          }));
        };
        // Tests may start from a given spot, as if the pet had walked or flown there.
        const put=async(to:RealmId|null,x:number,z:number,y?:number,fall=0)=>{
          if(to)await this.openLayer(to);
          const floor=(to?this.layers[to]!.realm.ground:this.floorAt)(x,z);
          this.enter(to,{x,y:y??floor+.05,z},{fall});
        };
        const realmState=()=>({id:this.realm?.id??null,...this.walk!.motion(),open:Object.keys(this.layers),balloon:!!this.balloon,near:this.nearRide?.kind==='balloon',balloonAt:this.links.balloons.map(b=>({place:b.place,at:b.at})),ride:this.ride?.id??null,nearRide:this.nearRide?.id??null,
          rides:this.fleet!.rides.map(r=>({id:r.id,rider:r.rider,name:r.riderName,at:[r.at[0],r.rest,r.at[1]],yaw:r.yaw,home:r.isHome,drawn:r.object?.position.toArray()??null})),calls:renderer.info.render.calls,triangles:renderer.info.render.triangles});
        // What one picture costs the graphics card, free of the screen's own pace (scripts/measure-pet-coast-gpu.mjs).
        const cost=(times=60,trim=true)=>{
          const gl=renderer.getContext(),pixel=new Uint8Array(4),camera=this.camera.camera;
          const settle=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
          if(trim&&!this.realm)island.limitScenery(camera,this.deeds?.town.parts.town,renderer.shadowMap.needsUpdate);
          try{
            for(let i=0;i<Math.min(20,times);i++)this.present(this.scene,camera);
            settle();
            const from=performance.now();
            for(let i=0;i<times;i++)this.present(this.scene,camera);
            settle();
            const {calls,triangles}=renderer.info.render;
            return {ms:(performance.now()-from)/times,calls,triangles,size:`${renderer.domElement.width}x${renderer.domElement.height}`,graphics:this.root.dataset.graphics};
          }finally{if(trim)island.restoreScenery();}
        };
        Object.assign(window,{__moonbay3dCost:cost,__moonbay3dView:this,__moonbay3dThree:T,__moonbay3dFades:FADES});
        Object.assign(window,{__moonbay3dClassmates:()=>this.classmates?.seen()??[],__moonbay3dCamera:()=>this.camera.camera.position.clone(),__moonbay3dFloat:()=>this.walk!.float(),__moonbay3dRealmAudit:realmAudit,__moonbay3dPut:put,__moonbay3dRealm:realmState,__moonbay3dPosition:position,__moonbay3dGo:go,__moonbay3dMoving:()=>!!this.target,__moonbay3dUnreachable:unreachable,__moonbay3dAudit:run,__moonbay3dTrialPlacements:trialPlacements,__moonbay3dCaptureArt:captureArt,
          __moonbay3dPhysicsProbe:probe,__moonbay3dFountainFrame:fountainFrame,__moonbay3dDrawBreakdown:drawBreakdown,
          __moonbay3dInteractNpc:interactNpc,__moonbay3dQuestDebug:questDebug,
          __moonbay3dClassDeed:(deed:string,deeds:Record<string,number>)=>this.quests.classDeed({deed,deeds})});
        signal.addEventListener('abort',()=>{
          for(const name of ['Cost','View','Three','Classmates','Moving','RealmAudit','Put','Realm','Float','Camera'])Reflect.deleteProperty(window,'__moonbay3d'+name);
          Reflect.deleteProperty(window,'__moonbay3dPosition');
          Reflect.deleteProperty(window,'__moonbay3dGo');
          Reflect.deleteProperty(window,'__moonbay3dUnreachable');
          Reflect.deleteProperty(window,'__moonbay3dAudit');
          Reflect.deleteProperty(window,'__moonbay3dTrialPlacements');
          Reflect.deleteProperty(window,'__moonbay3dCaptureArt');
          Reflect.deleteProperty(window,'__moonbay3dPhysicsProbe');
          Reflect.deleteProperty(window,'__moonbay3dFountainFrame');
          Reflect.deleteProperty(window,'__moonbay3dDrawBreakdown');
          Reflect.deleteProperty(window,'__moonbay3dInteractNpc');
          Reflect.deleteProperty(window,'__moonbay3dQuestDebug');Reflect.deleteProperty(window,'__moonbay3dClassDeed');
        },{once:true});
      }
      this.scene.add(this.weave=doorPattern(),walker.value.pivot);
      if(this.upscaler)this.upscaler.sharpPet=walker.value.pivot;
      this.petShadow=contactShadow();
      this.petShadow.scale.setScalar(.24);
      this.scene.add(this.petShadow);
      this.sun=lighting(this.scene);
      this.waterline=new Waterline(this.scene,this.sun);
      if(coarsePointer){
        this.sun.shadow.mapSize.setScalar(this.software?256:512);
        // Coarser shadow squares need a wider berth, or steps and slopes shade themselves in saw teeth.
        this.sun.shadow.normalBias=.15;
        Object.assign(this.sun.shadow.camera,{left:-54,right:54,top:54,bottom:-54,near:1,far:132});
        this.sun.shadow.camera.updateProjectionMatrix();
      }
      this.shadowFade=new ShadowFade(this.scene,this.sun);
      this.shadowPass=new ShadowPass(renderer,this.scene,this.sun,SHADOW_BUDGET[coarsePointer?'compact':'desktop']);
      if(walker.value.companion) {
        const guide=this.root.querySelector<HTMLElement>('.coast3d-guide')!;
        guide.textContent=this.t('同行嚮導・金毛幼犬','Trail guide · Golden Pup');guide.hidden=false;
      }
      this.resize=new ResizeObserver(()=>{
        this.fit();
        // Resizing clears the WebGL drawing buffer. Redraw before the browser
        // presents the new layout, including during a touch menu transition.
        if(this.root.dataset.ready&&!this.failed&&this.renderer){
          this.present(this.scene,this.overview?this.mapCamera:this.camera.camera);
        }
      });
      this.resize.observe(this.root);this.fit();
      const [sx,sz]=SPAWN, sy=ground(sx,sz);
      walker.value.pivot.position.set(sx,sy+.006,sz);
      this.camera.follow(1,{x:sx,y:sy,z:sz},this.walk.visibility,true,this.island.moonBounds);
      this.updateShadowBox(sx,sy,sz,true);
      await nextFrame(signal);
      if(signal.aborted)return;
      this.island.showChunks(sx,sz,allArt&&!coarsePointer,true);
      renderer.domElement.style.visibility='hidden';
      await this.loadTheRest(sx,sz);
      if(signal.aborted||this.failed)return;
      if(!coarsePointer){
        this.setProgress(98,this.t('正在預熱噴泉倒影…','Warming fountain reflection…'));
        await nextFrame(signal);
        if(signal.aborted||this.failed)return;
        this.island.fountain.warm(renderer,this.scene);
      }
      if(this.island.showChunks(sx,sz,false,true))renderer.shadowMap.needsUpdate=true;
      if(signal.aborted)return;
      this.openedAt=performance.now();
      this.lastStreamShadowAt=this.openedAt;
      this.perfEl=this.root.querySelector<HTMLElement>('.coast3d-perf')!;
      if(this.perfOn)this.perfEl.hidden=false;
      // The first pictures send everything to the graphics card; let that happen behind the loading card.
      this.draw(performance.now());
      for(let i=0;i<3;i++)await nextFrame(signal);
      if(signal.aborted||this.failed)return;
      if(this.tier!=='desktop')this.setProgress(99,this.t('正在按裝置調校畫質…','Tuning sharpness for this device…'));
      this.probing=true;
      try{await this.chooseSharpness(signal);}finally{this.probing=false;}
      if(signal.aborted||this.failed)return;
      if(this.scenery){
        // Submit the chosen scenery once behind the card. Don't count the calibration
        // as time spent moving or ask the first visible frame to prepare new batches.
        this.last=0;
        await nextFrame(signal);
        if(signal.aborted||this.failed)return;
      }
      if(renderer.getContext().isContextLost()){this.contextLost();return;}
      this.last=0;
      this.openedAt=performance.now();
      this.setProgress(100,this.t('載入完成！','Ready!'));
      renderer.domElement.style.visibility='';
      this.status.hidden=true;
      this.root.dataset.ready='true';
      // A hide/show during the final trial can cancel draw before ready is set.
      this.resumeFrames();
      this.life?.start();
      this.listDestinations();
      if(!this.snow||!this.city){
        this.showStatusNote(this.t('部分地區未能下載。可先在小鎮遊玩，稍後重新進入再試。','Some areas could not download. You can play in town and reopen it later.'),6000);
      }
      if(this.costsOn){
        const again=()=>{if(!signal.aborted){if(!document.hidden&&!this.overview)this.measureCosts();setTimeout(again,40000);}};
        setTimeout(again,6000);
      }
      const prepareRig=async(model:T.Object3D)=>{
        model.updateMatrixWorld(true);carryLamp(model);
        if(this.memory>=2)shrinkPictures([model],renderer,this.memory);
        this.buildShaders([model]);this.buildUnderwater([model]);await programsReady(renderer,this.abort.signal);
        if(this.abort.signal.aborted)return;
        model.traverse(node=>{
          if(!(node instanceof T.Mesh))return;
          for(const mat of Array.isArray(node.material)?node.material:[node.material])
            for(const value of Object.values(mat))if(value instanceof T.Texture&&value.image)renderer.initTexture(value);
        });
      };
      this.classmates=new CoastClassmates(this.root,this.scene,this.options.locale,walker.value.peerSource,coarsePointer,prepareRig);
      this.classmates.onLights=detail=>this.quests.classLit(detail);
      this.classmates.onDeed=detail=>this.quests.classDeed(detail);
      this.classmates.onReplaced=()=>{if(!this.abort.signal.aborted)(this.options.replaced??this.options.close)();};
      const mates=this.classmates,fleet=this.fleet;
      mates.onRides=(rows,all)=>{all?fleet.reset(rows,mates.self,this.ride):fleet.apply(rows,mates.self,this.ride);if(all)void this.keepRide();};
      mates.onRideEnd=()=>{if(this.ride)this.leaveRide('home');};
      mates.onGone=id=>{fleet.orphan(id);this.mateSeats.delete(id);};
      mates.onSnowmen=(rows,all)=>{
        const crowd=this.play?.crowd;if(!crowd)return;
        if(all)crowd.reset(rows,this.play!.ownKey);else for(const row of rows)if(row.stage)crowd.set(String(row.id),row);else crowd.remove(String(row.id));
      };
      mates.onRace=view=>this.play?.race.apply(view);
      mates.onSkis=(id,at)=>this.play?.skier(id,at.x,at.y,at.z,at.heading,at.speed,performance.now())??0;
      mates.aboard=(id,at)=>this.seatMate(id,at);
      this.classmates.floor=(x,y,z)=>y>SKY_FLOOR&&this.layers.sky&&!overSnow(x,z)?Math.max(-100,this.layers.sky.realm.ground(x,z)):y<-.5&&this.layers.sea?this.layers.sea.realm.ground(x,z):x>262?Math.max(this.snow?.ground(x,z)??0,.02):Math.max(fastGround(x,z),this.deckAt(x,z),.02);
      this.classmates.place=(x,y,z)=>y<-.5?'sea':SnowCountry.here(x,z)?'snow':y>SKY_FLOOR?'sky':null;
      this.classmates.setLocked(this.locked);
      this.classmates.start();
    }catch(error){
      if(!signal.aborted&&!this.failed){
        // A shader the graphics card refuses mid-load ("must be an instance of WebGLShader") is the 3D lost under it.
        const lost=!!this.renderer?.getContext().isContextLost()||/WebGL(Shader|Program)|context lost/i.test(String((error as Error)?.message??error));
        if(lost){this.contextLost(error);return;}
        if((!(error instanceof PetWebGLUnavailableError)||this.memory>=2)&&this.reopen('error',error))return;
        this.report(error instanceof PetWebGLUnavailableError?'unavailable':'error',error);
        if(error instanceof PetWebGLUnavailableError){
          this.fail(this.t('這部裝置暫時無法開啟海岸小鎮的 3D 畫面。','3D graphics for Moonbay Coast are unavailable on this device.'));
        }else{console.error('[moonbay 3d]',error);this.fail();}
      }
    }finally{window.clearTimeout(downloadDeadline);}
  }
  private resumeFrames() {
    if(document.hidden||this.frame||!this.root.dataset.ready||this.failed||this.abort.signal.aborted)return;
    this.last=0;
    this.mapNeedsRender=true;
    this.frame=requestAnimationFrame(this.draw);
  }
  private contextLost(error?:unknown) {
    if(!this.reopen('lost',error))
      this.fail(this.t('這部裝置暫時無法顯示海岸小鎮。請關閉其他分頁或 App，再按「再試一次」。','Graphics temporarily unavailable. Close other tabs or apps, then try again.'));
  }
  private cameBack=-Infinity;
  private beenAway(){return document.hidden||performance.now()-this.cameBack<5000;}
  private retryTimer=0;
  private reopen(kind:'lost'|'error',error?:unknown) {
    if(this.failed||this.abort.signal.aborted)return true;
    this.report(kind,error);
    // Safari takes the 3D from a page left behind another app, however little it uses: that calls for no sparing.
    if(kind==='lost'&&this.tier!=='desktop'&&!this.beenAway())this.memory=spareMore(this.memory);
    if(!this.options.retry||!mayReopen())return false;
    this.failed=true;
    this.life?.score?.stop();
    audio.jet(0);audio.sled(0);audio.glide(0);audio.car(0);
    this.classmates?.destroy();this.classmates=undefined;
    this.modelAbort.abort();this.residentAbort.abort();
    cancelAnimationFrame(this.frame);this.frame=0;
    delete this.root.dataset.ready;
    const status=this.status;
    delete status.dataset.mode;
    status.querySelector('.coast3d-status-text')!.textContent=this.t('正在準備畫面…','Getting the picture ready…');
    status.querySelector<HTMLButtonElement>('[data-coast="retry"]')!.hidden=true;
    status.hidden=false;
    const retry=this.options.retry;
    const signal=this.abort.signal;
    const reopenVisible=()=>{
      if(signal.aborted)return;
      if(document.hidden)document.addEventListener('visibilitychange',reopenVisible,{once:true,signal});
      else retry();
    };
    this.retryTimer=window.setTimeout(reopenVisible,this.memory>=2?Math.min(2400,500*this.memory):350);
    return true;
  }
  /**
   * Level 2 shrinks pictures not yet on the graphics card; level 1 and above let go of the decoded copies of those
   * that are. Run before each batch is sent, and during play at most every 1.5 s once the card has taken new ones.
   */
  private sweepPictures(now=0) {
    const renderer=this.renderer;
    if(!this.memory||!renderer)return;
    const count=renderer.info.memory.textures;
    if(now&&(now-this.sweptAt<1500||count===this.sweptTextures))return;
    this.sweptAt=now||performance.now();this.sweptTextures=count;
    if(this.memory>=2)shrinkPictures([this.scene],renderer,this.memory);
    releasePictures(this.scene,renderer);
  }
  /** Tell the server why the coast stopped on this device, so a failure seen only on pupils' iPads can be read later. */
  private reported=0;
  private report(kind:'lost'|'error'|'unavailable',error?:unknown) {
    if(this.reported++>=3)return;
    try{
      const r=this.renderer,info=r?.info,gl=r?.getContext();
      const detail={
        kind,ready:this.root.dataset.ready==='true',progress:this.highestProgress,
        seconds:Math.round((performance.now()-this.startedAt)/100)/10,
        message:error instanceof Error?(error.name+': '+error.message).slice(0,300):error?String(error).slice(0,300):undefined,
        where:error instanceof Error?error.stack?.split('\n').slice(0,4).join(' | ').slice(0,400):undefined,
        tier:this.tier,screen:[screen.width,screen.height,devicePixelRatio],canvas:r?[r.domElement.width,r.domElement.height]:undefined,
        shaded:this.upscaler?[this.upscaler.target.width,this.upscaler.target.height]:undefined,
        programs:info?.programs?.length,geometries:info?.memory.geometries,textures:info?.memory.textures,
        memory:(navigator as Navigator&{deviceMemory?:number}).deviceMemory,
        gpu:gl?.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL??gl.RENDERER),
        agent:navigator.userAgent.slice(0,200),realm:this.realm?.id??null,level:this.memory,away:this.beenAway(),
      };
      void fetch('/api/pet/coast/incident',{method:'POST',credentials:'same-origin',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify(detail)}).catch(()=>{});
    }catch{/* A report must never stop the coast from showing its message. */}
  }
  private fail(message=this.t('海岸小鎮未能載入。','The coast could not load.')) {
    if(this.failed||this.abort.signal.aborted)return;
    this.failed=true;
    this.life?.score?.stop();
    audio.jet(0);audio.sled(0);audio.glide(0);audio.car(0);
    this.classmates?.destroy();this.classmates=undefined;
    this.modelAbort.abort();
    this.residentAbort.abort();
    cancelAnimationFrame(this.frame);this.frame=0;
    delete this.root.dataset.ready;
    this.showStatusNote(message);
    const button=this.status.querySelector<HTMLButtonElement>('[data-coast="retry"]')!;
    button.hidden=false;
    button.textContent=this.options.retry?this.t('再試一次','Try again'):this.t('回房間','My room');
  }
  setLocked(value:boolean) {
    this.locked=value;
    this.classmates?.setLocked(value);
    if(value)this.clearInput();
    if(value)this.cancelRoute();
  }
  private clearInput(){this.held.clear();this.sprintKey=false;this.spaceHeld=false;this.jumpButtonHeld=false;this.syncRunButton();this.analog=STILL;this.releasePointers?.();}
  private isRunning(){return this.runToggle||this.sprintKey;}
  private get floats(){return !this.driver&&!this.play?.mover&&(this.canFly||!!this.realm?.water||!!this.balloon);}
  private isFlyHeld(){return (this.floats||isRobot(this.ride))&&(this.spaceHeld||this.jumpButtonHeld);}
  private syncRunButton(){
    const btn=this.root.querySelector<HTMLButtonElement>('[data-coast="run"]');
    if(btn)btn.setAttribute('aria-pressed',String(this.isRunning()));
  }
  private syncFlyButton(flying:boolean,floating:boolean){
    const btn=this.root.querySelector<HTMLButtonElement>('[data-coast="jump"]');
    if(!btn)return;
    const jets=isRobot(this.ride)&&!!this.driver?.aloft;
    const text=isRobot(this.ride)?jets?this.t('上升','Rise'):this.t('起飛','Take off'):this.balloon?this.t('升起','Rise'):this.realm?.water?this.t('上游','Swim'):floating?this.t('潛水','Dive')
      :!this.canFly?this.t('跳躍','Jump'):flying?this.t('拍翼','Flap'):this.t('飛翔','Fly');
    if(text===this.jumpLabel)return;
    this.jumpLabel=text;btn.dataset.flying=String(flying&&this.canFly&&!this.driver);btn.dataset.jets=String(isRobot(this.ride));
    btn.querySelector('span')!.textContent=text;btn.setAttribute('aria-label',text);
  }
  private triggerJump(){
    if(this.locked||this.overview||this.dialogueNpc||this.life?.holds||this.quests.isModalOpen()||!this.walk||this.play?.rolling)return;
    if(this.life?.casting){this.life.act();return;}
    const mover=this.play?.mover;
    if(mover){if(mover instanceof Glider)mover.launch();return;}
    if(this.driver){
      if(isRobot(this.ride)&&!this.driver.aloft&&this.driver instanceof Driver){
        this.driver.launch();this.camera.settle(.2);
        this.firstHint('jets',this.t('起飛！按住「上升」可以一直升到天空之城之上，放手就停在半空。「跑步」是全速推進，按「降落」會自動找地方着陸。','Lift-off! Hold Rise to climb, right up above the Sky City, and let go to hover. Run is full thrust, and Land finds a place to set down.'));
      }
      return;
    }
    if(this.walk.motion().floating){this.plunge();return;}
    this.walk.jump();
  }
  private syncInteractButton(npcId:string|null) {
    if(this.nearNpcId===npcId)return;
    this.nearNpcId=npcId;
    const btn=this.root.querySelector<HTMLButtonElement>('[data-coast="interact"]');
    if(!btn)return;
    btn.dataset.available=npcId?'true':'false';
    const label=btn.querySelector('span');
    if(npcId){
      const profile=getNpcStory(npcId);
      const name=this.t(profile.name.zh,profile.name.en);
      btn.setAttribute('aria-label',this.t(`與${name}互動`,`Talk to ${name}`));
      if(label)label.textContent=this.t('互動','Talk');
      this.setData('nearNpc',npcId);
    } else {
      btn.setAttribute('aria-label',this.t('與居民互動','Interact with villager'));
      if(label)label.textContent=this.t('互動','Talk');
      if(this.lastDataset.nearNpc){delete this.lastDataset.nearNpc;delete this.root.dataset.nearNpc;}
    }
  }
  // ---- the hands-on quests
  private async prepareDeeds(load:ModelFetch,signal:AbortSignal) {
    const stage=new Stage(this.scene,(zh,en)=>this.t(zh,en),this.prefersReduced);
    const floor=(place:'sky'|'sea'|null,x:number,z:number)=>place?this.layers[place]?.realm.ground(x,z)??(place==='sky'?SKY_ORIGIN.y+7:-21):this.floorAt(x,z);
    const town=new DeedTown(stage,{ground:floor,dye:this.island!.fountain.dye,pool:this.island!.fountain.pool,reduced:this.prefersReduced,stone:(id,at)=>{const walk=this.townWalk;if(!walk)return;if(at)walk.addStone(id,at.x,at.z,at.r,at.top);else walk.removeStone(id);}});
    await stage.load(load,this.finishes);
    if(signal.aborted){stage.release();return;}
    const blocks=new Map<string,{walk:ReturnType<typeof createMovement>;box:IslandCollider}>();
    stage.solid=(id,at)=>{
      const was=blocks.get(id);if(was){was.walk.removeObstacle(was.box);blocks.delete(id);}
      const walk=this.walk;if(!at||!walk)return;
      const box:IslandCollider={x:at.x,z:at.z,y:at.y+at.h/2,w:at.r*2,d:at.r*2,h:at.h,yaw:0,shape:'round',noCamera:true};walk.addObstacle(box);blocks.set(id,{walk,box});
    };
    this.deedParts={stage,town,load};
  }
  private deedParts?:{stage:Stage;town:DeedTown;load:ModelFetch};
  private placeDeeds(town:DeedTown,id:RealmId|null) {
    const layer=id?this.layers[id]:undefined,walk=id?layer?.walk:this.townWalk;
    if(!walk)return;
    if(id)town.alignRealm(id);
    for(const [place,x,z,r,h] of town.solids()){
      if(place!==id)continue;
      const floor=layer?layer.realm.ground(x,z):ground(x,z);
      walk.addObstacle({x,z,y:floor+h/2,w:r*2,d:r*2,h,yaw:0,shape:'round',noCamera:true});
    }
  }
  // ---- daily life: gathering, fishing, neighbours, pockets
  private life?:TownLife;private lifeTask?:Promise<void>;private skyChosen=false;private npcGap=Infinity;
  private async openLife() {
    if(!this.options.life)return;
    let life:TownLife|undefined;
    try{
      const make=await this.options.life();
      if(this.abort.signal.aborted||this.failed)return;
      life=make(this.lifeWorld());await life.load();
      if(this.abort.signal.aborted||this.failed){life.dispose();return;}
      this.life=life;this.quests.syncMarkers();this.queuePictures([life.object]);
      // On a slow line it follows once the pupil is in.
      if(this.root.dataset.ready){this.buildShaders([life.object]);life.start();}
    }catch(error){life?.dispose();if(!this.abort.signal.aborted)console.warn('[moonbay life]',error);}
  }
  private lifeWorld():TownWorld {
    const eye=this.camera.camera.position;
    return {root:this.root,scene:this.scene,lite:this.memory>0||this.software||this.tier!=='desktop',reduced:this.prefersReduced,
      floor:this.floorAt,
      water:(x,z)=>x<-6||z<-6||x>250||z>280||fastShore(x,z)>-.5||this.floorAt(x,z)>-.1?null:Math.hypot((x-62)/16,(z-134)/12)<1?'pond':LIFE_INLETS.some(([a,b])=>Math.hypot(a-x,b-z)<19)?'river':'sea',
      pet:()=>{const p=this.walker!.pivot.position,m=this.walk!.motion(),floor=this.floorAt(p.x,p.z);return {x:p.x,y:p.y,z:p.z,heading:m.heading,speed:m.speed,height:coastWalkerHeight(this.options.definition.id),standing:m.grounded&&!m.floating||floor>-.3&&Math.abs(p.y-floor)<.3};},
      eye:()=>eye,night:()=>this.deeds?.town.night??(this.lightMode==='night'?1:0),
      turn:at=>this.walk!.turnTo(at.x,at.z),hop:strength=>{if(!this.prefersReduced)this.walk!.hop(strength);},
      frame:(reach,at,share=0,pitch,side)=>this.camera.face(this.lifeWay(at,side),pitch,reach,at,share),
      resident:id=>this.residents?.at(id)??null,talking:id=>this.residents?.setTalking(id),
      story:(id,tell)=>{if(tell)this.openDialogue(id);return true;},favoured:()=>this.quests.syncMarkers(),jobs:id=>{const jobs:Job[]=[],now=this.quests.offers(id);if(this.quests.hasActivePostman()&&id!=='rabbit-mailman')jobs.push('post');if(now)jobs.push(now);return jobs;},job:(id,what)=>{if(what==='post')this.quests.attemptPostmanDelivery(id);else if(!this.quests.handleNpcInteract(id))this.openDialogue(id);},
      map:()=>this.setMap(true),release:()=>{this.clearInput();this.cancelRoute();},sway:(x,z,tilt)=>this.island!.sway(x,z,tilt),mow:spots=>this.island!.mow(spots),
      daylight:mode=>{if(this.skyChosen||this.lightMode===mode)return;this.lightMode=mode;for(const item of this.root.querySelectorAll<HTMLElement>('[data-sky]'))item.setAttribute('aria-pressed',String(item.dataset.sky===mode));this.mapNeedsRender=true;}};
  }
  /** Look at two things from the side, whichever side is open; afterwards, back to the view there was unless the pupil has turned it. */
  private lifeLook?:{before:number;yaw:number};
  private lifeWay(at?:{x:number;z:number},side=0):Point|undefined {
    const look=this.lifeLook,turn=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
    if(!at){this.lifeLook=undefined;return look&&Math.abs(turn(this.camera.yaw-look.yaw))<.25?[-Math.sin(look.before),-Math.cos(look.before)]:undefined;}
    if(!side)return;
    const p=this.walker!.pivot.position,to=Math.atan2(at.x-p.x,at.z-p.z),from=new T.Vector3((p.x+at.x)/2,p.y+1,(p.z+at.z)/2);
    const [yaw]=[side,-side].map(s=>{const yaw=turn(to+s+Math.PI),eye=new T.Vector3(Math.sin(yaw)*5,1.7,Math.cos(yaw)*5).add(from);return [yaw,this.walk!.visibility(from,eye)-.12*Math.abs(turn(yaw-this.camera.yaw))] as const;}).sort((a,b)=>b[1]-a[1])[0];
    this.lifeLook={before:look?.before??this.camera.yaw,yaw};
    return [-Math.sin(yaw),-Math.cos(yaw)];
  }
  /** What the action button does in the pupil's daily life, unless someone or something nearer calls for it. */
  private lifeVerb(free:boolean) {
    const life=this.life,second=this.root.querySelector<HTMLButtonElement>('[data-coast="second"]')!,hint=free&&life&&(life.casting||this.lifeFirst())?life.hint:null,more=hint?.more??'';
    if(second.hidden!==!more){second.hidden=!more;}if(more&&second.dataset.verb!==more){second.dataset.verb=more;second.querySelector('span')!.textContent=say(more,this.options.locale==='zh-HK');}
    this.setData('lifeHot',hint?.hot?'true':'');
    return hint?say(hint.label,this.options.locale==='zh-HK'):'';
  }
  private lifeFirst(){return !!this.life?.hint&&!this.ride&&!this.nearRide&&(!this.nearNpcId||this.life.reach<1&&this.npcGap>2.3);}
  private async openDeeds() {
    if(!this.deedParts||this.deeds)return;
    const {stage,town,load}=this.deedParts;
    await town.build(load);
    if(this.abort.signal.aborted){town.release();stage.release();return;}
    for(const id of [null,'sky','sea'] as const)this.placeDeeds(town,id);
    const floor=(place:'sky'|'sea'|null,x:number,z:number)=>place?this.layers[place]?.realm.ground(x,z)??0:ground(x,z);
    this.deeds=new Deeds(stage,town,floor,{zh:this.options.locale==='zh-HK',reduced:this.prefersReduced,say:(text,ms)=>this.showStatusNote(text,ms??3200),goal:(text,detail,progress)=>this.quests.deedProgress(text,detail,progress),
      way:label=>this.quests.deedWay(label),nudge:on=>this.quests.deedNudge(on),hush:()=>{if(this.status.dataset.mode==='notice')this.status.hidden=true;},
      path:(from,to,place)=>{const points=place||from.y<-.05||from.y>20?[[to.x,to.z] as Point]:this.wayTo([from.x,from.z],[to.x,to.z]);return [from,...points.map(([x,z])=>({x,y:from.y<-.05?from.y:floor(place,x,z),z}))];},
      balloon:place=>{const b=this.balloon??this.links.balloons.find(b=>b.place===place&&!b.riding)??this.links.balloons.find(b=>b.place===place)??this.links.balloons[0];return {x:b.at[0],y:b.rest,z:b.at[1],riding:!!this.balloon};},
      current:on=>this.walk?.setCurrent(on?2.1:1),
      look:(at,pitch,reach,share=0)=>{const p=this.walk!.position();this.camera.face(at&&[at.x-p.x,at.z-p.z],pitch,reach,at&&{x:at.x,y:p.y,z:at.z},share);},
      lean:amount=>{this.leanGoal=amount;},hop:strength=>{if(!this.prefersReduced)this.walk!.hop(strength);},oops:()=>this.quests.deedOops(),
      turn:at=>{if(!this.realm&&!this.manualDirection()[0]&&!this.manualDirection()[1])this.walk!.turnTo(at.x,at.z);}});
    this.quests.attachDeeds(this.deeds);this.quests.syncMarkers();
  }
  /** On foot through the town: along its paths, then straight to the spot. */
  private wayTo(from:Point,to:Point):Point[] {
    const stones=this.deeds&&!this.deeds.town.across(...to).length?this.deeds.town.ashore(...from):[];
    if(stones.length){const last=stones[stones.length-1];return [...stones.map(({x,z}):Point=>[x,z]),...this.wayTo([last.x,last.z],to)];}
    const out=this.deeds?.town.across(...to)??[];
    if(out.length){
      // Already out on the water: on from the nearest stone.
      const near=out.reduce((best,s,i)=>dist([s.x,s.z],from)<dist([out[best].x,out[best].z],from)?i:best,0),rest=out.slice(near).map(({x,z}):Point=>[x,z]);
      return [...(near||dist(rest[0],from)<9?[]:this.wayTo(from,[42.4,124.4])),...rest,to];
    }
    if(dist(from,to)<9)return [to];
    const end=Object.keys(nodes).reduce((a,b)=>dist(nodes[a].at,to)<dist(nodes[b].at,to)?a:b),steps=route(from,end);
    // Do not turn back to the first crossing when the second is already nearer, nor go past the spot to come back to it.
    // A bridge is the exception: it is entered at its head, or the pet runs into the railing.
    const bridged=([ax,az]:Point,[bx,bz]:Point)=>nearestTrail((ax+bx)/2,(az+bz)/2,true).distance<.6&&nearestTrail(...from,true).distance>1.4;
    while(steps.length>1&&dist(from,steps[1])<dist(steps[0],steps[1])&&!bridged(steps[0],steps[1]))steps.shift();
    while(steps.length>1&&dist(steps[steps.length-2],to)<dist(steps[steps.length-2],steps[steps.length-1])&&!bridged(steps[steps.length-2],steps[steps.length-1]))steps.pop();
    // Coming from beside a bridge, go round the post at its head first, and enter between the railings.
    if(steps.length>1&&bridged(steps[0],steps[1])){
      const [ax,az]=steps[0],[bx,bz]=steps[1],long=dist(steps[0],steps[1]),ux=(ax-bx)/long,uz=(az-bz)/long,x=from[0]-ax,z=from[1]-az;
      if(x*ux+z*uz<.8*Math.hypot(x,z)&&Math.hypot(x,z)>1)steps.unshift([ax+ux*2.6,az+uz*2.6]);
    }
    return [...steps,to];
  }
  /** Runs the pet to where the quest goes next. */
  private followDeed() {
    const g=this.deeds?.guide;if(!g?.walk||!this.walk||this.locked||this.ride)return;
    const p=this.walk.position(),here:Point=[p.x,p.z];this.cancelRoute();this.target='deed';
    const card=this.deeds?.active?.card;
    const stop=card&&isLesson(card.id)?card.district:'plaza';
    this.queued=this.realm?.id==='sky'?[...this.realm.route(here,stop),[g.at.x,g.at.z]]:this.realm||this.walk.motion().floating?[[g.at.x,g.at.z]]:this.wayTo(here,[g.at.x,g.at.z]);
  }
  private syncDeeds(time:number,dt:number,p:{x:number;y:number;z:number},camera:T.PerspectiveCamera,free:boolean) {
    const deeds=this.deeds;if(!deeds)return;
    deeds.update(time,dt,{...p,heading:this.walk!.motion().heading,height:coastWalkerHeight(this.options.definition.id),crown:this.crown,place:this.realm?.id??null},camera,this.viewSize(),this.overview,free);
    // Putting a thing down can wait while there is someone to talk to.
    const near=deeds.near?.quiet&&this.nearNpcId||this.life?.casting?undefined:deeds.near,lively=this.lifeVerb(!near&&!this.overview&&(free||!!this.life?.casting)),verb=near?(near.icon?near.icon+' ':'')+this.t(near.verb.zh,near.verb.en):lively,btn=this.root.querySelector<HTMLButtonElement>('[data-coast="interact"]')!;
    if(verb){if(btn.dataset.deed!==verb||btn.dataset.available!=='true'||btn.querySelector('span')!.textContent!==verb){btn.dataset.deed=verb;btn.dataset.available='true';btn.querySelector('span')!.textContent=verb;btn.setAttribute('aria-label',verb);}}
    else if(this.deedButton){delete btn.dataset.deed;btn.dataset.ride='';this.nearNpcId=null;btn.dataset.available='false';btn.querySelector('span')!.textContent=this.t('互動','Talk');btn.setAttribute('aria-label',this.t('與居民互動','Interact with villager'));}
    this.deedButton=verb;
  }
  // ---- what one can ride: balloons, robots, cars
  private async openCity(compact:boolean,signal:AbortSignal) {
    const city=this.city!,fleet=this.fleet!;
    try{
      // Their pictures are already made in two sizes, so the models are fetched as they are.
      const load=createModelFetch(this.farAbort,compact?2:4,{failFast:false}),trees=createModelFetch(this.farAbort,2,{compact,failFast:false}),mirror=()=>this.finishes?.mirror;
      await city.load(this.scene,load,trees,signal,mirror);
      if(signal.aborted)return;
      fleet.onChange=ride=>{this.parkRide(ride);if(this.root.dataset.ready)this.redrawShadows();};
      // Two robots and three cars, six megabytes of them, at the far end of the bay: nobody waits for those at the gate.
      this.openGarage=async()=>{
        const before=new Set(fleet.rides);
        try{
          await fleet.load(this.scene,load,{compact,spare:this.memory>=3,mirror:mirror()},city,signal);
          if(signal.aborted||this.failed)return;
          const come=fleet.rides.filter(ride=>!before.has(ride));
          for(const ride of come)this.parkRide(ride);
          const objects=come.flatMap(ride=>ride.object?[ride.object]:[]);
          // The last seven 2K vehicle maps can each block a frame even
          // after image.decode(). Use the time while the rest of the town
          // downloads, before the final shader pass can exhaust the budget.
          if (!this.memory && this.preloading) {
            for (const root of objects) for (const tex of texturesOf(root)) {
              if (signal.aborted || this.failed) return;
              if (!this.preloading || this.timeLeft() < 7000) break;
              const image = tex.image as HTMLImageElement | undefined;
              if (!image || image.width * image.height < 512 * 512 || !tex.source.dataReady ||
                  tex.isRenderTargetTexture || this.warmed.has(tex)) continue;
              this.renderer!.initTexture(tex);
              this.warmed.add(tex);
              await nextFrame(signal);
            }
          }
          this.queuePictures(objects);
          if(!this.root.dataset.ready)return;
          this.buildShaders(objects);this.mapNeedsRender=true;this.redrawShadows();
        }catch(error){if(!signal.aborted&&!this.failed)console.warn('[moonbay future]',error);}
      };
    }catch(error){
      if(signal.aborted||this.failed)return;
      if(!(error instanceof ModelDownloadError))throw error;
      console.warn('[moonbay future]',error);
      city.release();this.city=undefined;
    }
  }
  private openGarage?:()=>Promise<void>;
  private deedTask?:Promise<void>;
  private async openSnow(compact:boolean,signal:AbortSignal) {
    const snow=this.snow!;
    try{
      await snow.load(this.scene,createModelFetch(this.farAbort,compact?2:4,{failFast:false}),signal,()=>this.finishes?.maps,()=>this.finishes?.mirror);
      if(signal.aborted)return;
      this.island!.registerVista(snow.far,'snow');
      this.fleet!.join(this.scene,SLED_IDS.map((id,i)=>new Sled(id,snow.sleds[i],snow).build()));
    }catch(error){
      if(signal.aborted||this.failed)return;
      if(!(error instanceof ModelDownloadError))throw error;
      console.warn('[moonbay snow]',error);
      snow.release();this.snow=undefined;
    }
  }
  /** Skis, the chair lift and snowmen, once there is a floor to do it on. */
  private openPlay(radius:number) {
    const snow=this.snow!,sleds=this.fleet!.rides.filter(isSled),parked=sleds.map(s=>({get at(){return s.at;},get busy(){return s.riding;}}));
    this.play=new SnowPlay(this.root,snow,{
      // How far the pet reaches behind its middle as it stands just now, tail and all, so that it sits clear of the lift's backrest.
      back:()=>{const pivot=this.walker!.pivot,facing=pivot.rotation.y;pivot.rotation.y=0;pivot.updateMatrixWorld(true);const extent=new T.Box3().setFromObject(pivot,true),reach=pivot.getWorldPosition(new T.Vector3()).z-extent.min.z;pivot.rotation.y=facing;return Math.min(1.8,Math.max(.2,reach));},
      t:(zh,en)=>this.t(zh,en),say:(text,ms)=>this.showStatusNote(text,ms??2600),hint:(id,text)=>this.firstHint(id,text),
      walk:()=>this.townWalk!,radius,height:coastWalkerHeight(this.options.definition.id),reduced:this.prefersReduced,ownName:'',
      look:(at,pitch,reach,share=0,way=0)=>this.camera.face(at&&[Math.sin(way),Math.cos(way)],pitch,reach,at,share),
      camera:reach=>{this.camera.reach=reach;},
      set:(x,y,z)=>{const p=(this.play?.mover??this.walk!).position();this.townWalk!.place(x,y,z,{});this.footY=undefined;this.camera.shift(x-p.x,y-p.y,z-p.z);this.updateShadowBox(x,y,z,true);},
      tell:row=>this.classmates?.snowman(row)??Promise.resolve(undefined),
      stopped:()=>{this.footY=undefined;},shadows:()=>{if(this.root.dataset.ready)this.redrawShadows();},pop:level=>audio.snow(level),built:()=>this.life?.snowman(),
    },new Blocks(snow.boxes.filter(b=>!b.walkable)),()=>parked,{
      t:(zh,en)=>this.t(zh,en),say:(text,ms)=>this.showStatusNote(text,ms??2600),ask:value=>this.classmates?.race(value)??Promise.resolve(undefined),self:()=>this.classmates?.self,
      sled:()=>isSled(this.ride)&&this.driver instanceof Glider?this.driver:undefined,
      place:(x,y,z,yaw)=>{const sled=this.driver as Glider,p=sled.position();sled.stand(x,y,z,yaw);this.footY=undefined;this.camera.shift(x-p.x,y-p.y,z-p.z);this.camera.rotate(yaw+Math.PI-this.camera.yaw);this.updateShadowBox(x,y,z,true);},
      beep:high=>audio.beep(high),pop:level=>audio.snow(level),chime:step=>audio.chime(step),reduced:this.prefersReduced,
    });
  }
  /** A ride left standing is in the way like any other thing; one driven off is not. */
  private parkRide(ride:Ride) {
    for(const {walk,box} of this.parked.get(ride)??[])walk.removeObstacle(box);
    this.parked.delete(ride);this.unparked.delete(ride);
    const walk=this.townWalk,blocks=ride.place===null?ride.blocks():[];
    if(!walk||!blocks.length)return;
    const p=this.walk!.position();
    // Never shut in whoever has just stepped out of it: it stands firm once they are clear.
    if(!this.realm&&blocks.some(b=>Math.hypot(b.x-p.x,b.z-p.z)<Math.max(b.w,b.d)/2+.55&&Math.abs(p.y-ride.rest)<b.h+1)){this.unparked.add(ride);return;}
    this.parked.set(ride,blocks.map(b=>{
      const box:IslandCollider={x:b.x,z:b.z,y:ride.rest+b.h/2,w:b.w,d:b.d,h:b.h,yaw:ride.yaw,...(b.round?{shape:'round' as const}:{noCamera:true})};
      walk.addObstacle(box);return {walk,box};
    }));
  }
  private rideWords(ride:Ride){const balloon=ride.kind==='balloon',car=ride.kind==='car'||ride.kind==='sled';return {on:balloon?this.t('上球','Get in'):car?this.t('上車','Get in'):this.t('登上','Climb in'),off:balloon?this.t('下球','Get out'):car?this.t('下車','Get out'):this.t('離開','Climb out')};}
  private syncRide(here:Point,y:number,grounded:boolean) {
    const place=this.realm?.id??null,fleet=this.fleet!,near=this.ride??fleet.near(place,here[0],y,here[1]);
    const jets=isRobot(this.ride)&&!!this.driver?.aloft;
    const ready=!!near&&(this.ride?grounded||jets&&!this.driver!.landing:!near.riding),btn=this.root.querySelector<HTMLButtonElement>('[data-coast="interact"]')!;
    const words=near&&this.rideWords(near),text=!words?this.t('互動','Talk'):jets?this.driver!.landing?this.t('降落中','Landing'):this.t('降落','Land'):this.ride?words.off:near!.riding?this.t('使用中','In use'):words.on;
    if(btn.dataset.ride!==String(ready)||near!==this.nearRide||near&&btn.getAttribute('aria-label')!==text){
      btn.dataset.available=ready||this.nearNpcId?'true':'false';btn.dataset.ride=String(ready);
      btn.querySelector('span')!.textContent=text;
      btn.setAttribute('aria-label',near?text:this.t('與居民互動','Interact with villager'));
    }
    this.nearRide=near;
    // A sign over the nearest one: what it is, or who has it.
    const label=this.ridePrompt!;let seen:Ride|undefined,least=Infinity;
    if(!this.ride)for(const r of fleet.rides){
      if(!r.object?.visible||r.place!==place)continue;
      const far=dist(r.at,here);
      if(far<(r.kind==='robot'?34:24)&&far<least&&typeof r.rider!=='number'||r===near){least=r===near?-1:far;seen=r;}
    }
    let hide=!seen||this.overview||!!this.dialogueNpc;
    if(seen?.object&&!hide){
      const p=this.framing.copy(seen.object.position);p.y+=seen.kind==='robot'?6.5:2.6;p.project(this.camera.camera);
      hide=p.z>1||Math.abs(p.x)>.96||Math.abs(p.y)>.9;
      if(!hide){
        const {zh,en,icon}=seen.title,name=icon+' '+this.t(zh,en);
        label.style.left=(50+p.x*50).toFixed(2)+'%';label.style.top=(50-p.y*50).toFixed(2)+'%';
        label.textContent=seen.riding?this.t(`${name}・${seen.riderName||'同學'}使用中`,`${name} · ${seen.riderName||'A classmate'} has it`):name;
      }
    }
    if(label.hidden!==hide)label.hidden=hide;
  }
  /** Get in, if nobody else has it: the server says, as two may ask at once. */
  private async takeRide() {
    const ride=this.nearRide,mates=this.classmates;
    if(!ride||this.ride||this.claiming)return;
    // Hands full with a snowball, or halfway up the mountain on the lift.
    if(this.play?.busy&&!this.play.onSkis)return;
    const {zh,en}=ride.title,busy=(by?:string)=>this.showStatusNote(this.t(`${by||'有同學'}正在使用${zh}，等一等吧！`,`${by||'A classmate'} has the ${en.toLowerCase()} just now.`),2600);
    if(ride.riding){busy(ride.riderName);return;}
    this.claiming=true;
    const answer=await (mates?.claim(ride.id,[ride.at[0],ride.rest,ride.at[1],ride.yaw])??Promise.resolve({ok:true} as {ok:boolean;by?:string}));
    this.claiming=false;
    if(this.abort.signal.aborted||this.failed)return;
    if(!answer.ok){busy(answer.by);return;}
    const p=this.walk!.position();
    // Walked off, or went under, while the answer was on its way.
    if(this.ride||ride.riding||ride.place!==(this.realm?.id??null)||Math.hypot(ride.at[0]-p.x,ride.at[1]-p.z)>ride.reach+4){mates?.giveBack([ride.at[0],ride.rest,ride.at[1],ride.yaw]);return;}
    if(this.play?.onSkis)this.play.takeOff();
    this.cancelRoute();audio.sfx('decorate');this.ride=ride;this.rideSpeed=0;
    this.fleet!.hold(ride,'me');
    const walk=this.walk!,[x,z]=ride.at;
    if(ride.kind==='balloon'){
      walk.teleport(x,z);walk.setBalloon(true);this.camera.reach=1.75;
      this.showStatusNote(this.t('按住「升起」飛上天空，放手慢慢降下，方向鍵或搖桿控制方向。一直升就會到天空之城！','Hold Rise to climb, let go to sink, and steer as you walk. Keep climbing to reach the Sky City!'),6500);
    } else if(isSled(ride)){
      const snow=this.snow!;
      this.driver=new Glider(walk,{x,y:ride.rest,z,yaw:ride.yaw},this.play!.world,SLED,(px,pz)=>px>287&&snowEdge(px,pz)>.8);
      this.camera.settle(.26);
      // Out of the bay by itself, the camera swinging round behind: from there one sees where to go.
      if(ride.isHome)(this.driver as Glider).leaving=1.35;this.boarded=performance.now()+1900;
      this.showStatusNote(this.t('方向鍵或搖桿駕駛，「跑步」全速，拉後煞車。駛到起點座，就可以和同學比賽！','Steer with the arrows or joystick, Run for full speed, pull back to brake. A starting seat lets you race your classmates!'),4200);
    } else {
      this.driver=new Driver(walk,ride as Robot|Car,this.country());
      this.camera.reach=isRobot(ride)?3.7:1.4;this.camera.settle(isRobot(ride)?.16:.24);
      this.showStatusNote(isRobot(ride)?this.t('用方向鍵或搖桿行走，按「跑步」大步走。按「起飛」就會噴火升空，飛去全島任何地方！','Steer with the arrows or joystick; Run takes longer strides. Press Take off to light the jets and fly anywhere on the island!')
        :this.t('用方向鍵或搖桿駕駛，按「跑步」加速，拉後倒車。','Drive with the arrows or joystick, Run to speed up, pull back to reverse.'),6000);
    }
    this.root.dataset.riding=ride.kind;
  }
  private country():Country {
    const layers=this.layers,city=this.city!;
    return {get sky(){const s=layers.sky;return s&&{ground:s.realm.ground,boxes:s.realm.boxes,walk:s.walk};},ground:this.floorAt,shore:fastShore,built:(x,z)=>this.deckAt(x,z)>-100||Math.hypot(x-FUTURE_CITY[0],z-FUTURE_CITY[1])<100,boxes:this.island!.boxes,solid:city.solid,rail:city.rail,
      others:()=>this.fleet!.rides.filter(r=>r!==this.ride&&r.place===null&&!!r.object).map(r=>[...r.at,r.kind==='robot'?6:3.5] as const)};
  }
  /** Step out; `sent` when the server has already taken the ride home, or given it to somebody else. */
  private leaveRide(sent:false|'home'|'taken'=false) {
    const ride=this.ride;if(!ride)return;
    if(this.driver?.aloft&&!sent){this.landRobot();return;}
    if(isSled(ride)){if(this.play?.race.seated&&!sent){this.play.race.leave();return;}this.play?.race.leave(!sent);}
    const walk=this.walk!,p=(this.driver??walk).position(),high=!!this.driver?.aloft,out=this.driver?.stepOff();
    if(this.driver&&!out&&!sent){this.showStatusNote(this.t('這裡沒有落腳的地方，先駛回陸地吧！','Nowhere to stand here. Head back to dry land first!'),2800);return;}
    this.cancelRoute();
    if(!sent)audio.sfx('step');
    this.ride=undefined;this.driver=undefined;delete this.root.dataset.riding;
    ride.put(p.x,p.y,p.z,ride.yaw);
    if(ride.kind==='balloon'){
      // Out towards the camera, or to whichever side has ground.
      const yaw=this.camera.yaw,floor=this.realm?.ground??this.floorAt;
      const spot=[0,1.2,-1.2,2.2,-2.2,Math.PI].map(a=>[p.x+Math.sin(yaw+a)*1.9,p.z+Math.cos(yaw+a)*1.9] as const).find(([x,z])=>Math.abs(floor(x,z)-p.y)<.6);
      walk.setBalloon(false);if(spot&&!sent)walk.teleport(...spot);
    } else {
      const [x,z]=out??[p.x,p.z];
      // Taken out of it in mid-air, the pet falls from there; its robot stays where the others were told it is.
      walk.place(x,high?p.y:Math.max(this.floorAt(x,z)+.06,-.2),z,{});this.camera.settle();this.footY=undefined;
      this.camera.shift(x-p.x,0,z-p.z);
    }
    this.walker!.pivot.scale.setScalar(1);
    this.camera.reach=1;
    if(!sent)this.classmates?.giveBack([p.x,p.y,p.z,ride.yaw]);
    if(sent==='home'){this.fleet!.goHome(ride);this.showStatusNote(this.t(`${ride.title.zh}閒置了五分鐘，已經返回原位。`,`The ${ride.title.en.toLowerCase()} stood still for five minutes and has gone home.`),4200);}
    else this.fleet!.hold(ride,null);
  }
  private landRobot() {
    if(this.driver&&!this.driver.landing&&!this.driver.land())this.showStatusNote(this.t('附近沒有可以降落的空地，飛近陸地或開闊的地方吧！','No room to set down near here. Fly to land or somewhere more open!'),2800);
  }
  /** Back after a lost connection, still sitting in it: ask for it again, and step out if somebody has it now. */
  private async keepRide() {
    const ride=this.ride;if(!ride)return;
    const p=(this.driver??this.walk!).position(),answer=await this.classmates!.claim(ride.id,[p.x,p.y,p.z,ride.yaw,...(this.driver?.aloft?[1]:[])] as [number,number,number,number]);
    if(answer.ok||this.ride!==ride||!answer.by)return;
    this.leaveRide('taken');
    // Whatever was told of this ride while the pet still sat in it was passed over: hear it again.
    this.classmates!.resync();
    this.showStatusNote(this.t(`連線中斷時，${answer.by}已經接手${ride.title.zh}了。`,`While you were offline, ${answer.by} took over the ${ride.title.en.toLowerCase()}.`),4200);
  }
  /** A classmate's ride follows them, and says where they sit. */
  private seatMate(id:number,at:{x:number;y:number;z:number;heading:number;speed:number;aloft:boolean}) {
    const ride=this.fleet?.ridden(id);
    if(!ride?.object){this.mateSeats.delete(id);return undefined;}
    let mate=this.mateSeats.get(id);
    if(!mate)this.mateSeats.set(id,mate={seat:{x:0,y:0,z:0,scale:1,label:0},heading:0,speed:0});
    if(ride.kind==='car'&&at.speed>.15){
      const turned=Math.abs(Math.atan2(Math.sin(Math.atan2(at.x-ride.at[0],at.z-ride.at[1])-at.heading),Math.cos(Math.atan2(at.x-ride.at[0],at.z-ride.at[1])-at.heading)));
      (ride as Car).backwards=turned>1.8;
    }
    ride.put(at.x,at.y,at.z,ride.kind==='balloon'?ride.yaw:at.heading);ride.place=at.y>SKY_FLOOR&&!overSnow(at.x,at.z)?'sky':null;
    if(isRobot(ride)){
      const isle=at.y>60?this.layers.sky?.realm.ground(at.x,at.z)??-200:-200,floor=isle>0&&at.y>isle-3?isle:this.floorAt(at.x,at.z);
      if(ride.aloft&&!at.aloft)ride.landed=true;
      ride.aloft=at.aloft;ride.wet=floor<0;ride.drop=at.aloft?Math.max(0,at.y-Math.max(0,floor)):0;
    }
    mate.heading=at.heading;mate.speed=at.speed;
    ride.seat(mate.seat,1);
    return mate;
  }
  private onMap(id:string) {return id==='snow'?!!this.snow:id==='future'?!!this.city:true;}
  private listDestinations() {
    const realm=this.realm;
    const snowy=!realm&&this.snowHere;
    this.root.querySelector('.coast3d-destinations')!.innerHTML=(snowy?SNOW_PLACES:realm?.places??DISTRICTS.filter(d=>this.onMap(d.id))).map(d=>`<button type="button" data-coast-place="${d.id}"><i style="--district:${d.tint}"></i>${this.t(d.zh,d.en)}</button>`).join('')
      +(snowy?`<button type="button" class="coast3d-trip" data-coast-place="square">${this.t('走回海岸小鎮','Walk back to town')}</button>`:realm?`<button type="button" class="coast3d-trip" data-coast-home>${this.t('回海岸小鎮','Back to town')}</button>`:'');
    this.root.querySelector('[data-coast="map"] span')!.textContent=realm||snowy?this.t('地圖','Map'):this.t('全島地圖','Island map');
  }
  /** Over the Snow Kingdom the map is the isle's own, and so are the names of its places. */
  private syncSnow(p:{x:number;z:number}) {
    const here=!!this.snow&&!this.realm&&SnowCountry.here(p.x,p.z);
    if(here===this.snowHere)return;
    this.snowHere=here;this.listDestinations();this.aimMap();this.mapNeedsRender=true;
    if(here){this.root.dataset.country='snow';this.firstHint('snow',this.t('歡迎來到雪之國度！在雪地上可以滑雪、堆雪人；坐吊椅上山頂，那裡有雪地電單車和四人比賽的起點座。','Welcome to the Snow Kingdom! Ski and build snowmen anywhere on the snow. The lift goes to the summit, where snowmobiles and the starting seats of the race are waiting.'));}
    else delete this.root.dataset.country;
  }
  private aimMap() {
    const aspect=this.root.clientWidth/Math.max(1,this.root.clientHeight);
    this.mapCamera=this.realm?.mapCamera(aspect)??(this.snowHere?this.snow!.mapCamera(aspect):overviewCamera(aspect));
    this.mapCamera.layers.enable(CLUTTER_LAYER);this.mapCamera.layers.enable(SHARP_LAYER);
  }
  // ---- sky, town and sea
  /**
   * Everything there is, fetched and handed to the graphics card behind the loading card: a longer wait at the door,
   * and nothing left to stutter over once inside. A tablet or phone takes it one part after another, letting go of each
   * picture's decoded copy as it goes: all at once is what cost iPads the 3D at 97%.
   */
  private async loadTheRest(x:number,z:number) {
    const signal=this.abort.signal,renderer=this.renderer!,limit=this.startedAt+Coast3dView.ENTER_BY*.66;
    const areas=this.residentLoader?[...new Set(Object.values(TRIAL_MODELS).flatMap(p=>'wander' in p&&!residentRealm(p.area)&&!this.residentAreas.has(p.area)?[p.area]:[]))]:[];
    // Only an iPad that has already lost the 3D, or one of the 2 GB ones, fetches the sky and the sea on the way there.
    const realms:RealmId[]=this.memory>=3?[]:['sky','sea'];
    const label=realms.length?this.t('正在佈置全島、天空和海底…','Setting out the island, sky and sea…'):this.t('正在佈置小鎮…','Setting out the town…');
    const models=()=>Number(this.root.dataset.models), first=models(), whole=Math.max(1,Object.keys(ASSETS).length-first)+areas.length+realms.length*5+(this.openGarage?3:0);
    let extra=0,seen=-1,moved=performance.now();
    this.preloading=true;PACE.budget=this.memory?12:40;
    try {
      const jobs=[
        this.island!.ready,
        ...this.openGarage?[this.openGarage().then(()=>{extra+=3;})]:[],
        ...areas.map(area=>this.residentLoader!(area).then(()=>{this.residentAreas.add(area);extra++;})),
        ...this.memory
          ? [realms.reduce((done,id)=>done.then(()=>this.openLayer(id)).then(()=>{extra+=5;}),Promise.resolve())]
          : realms.map(id=>this.openLayer(id).then(()=>{extra+=5;})),
      ];
      let settled=false;void Promise.allSettled(jobs).then(()=>{settled=true;});
      while(!signal.aborted&&!this.failed&&performance.now()<limit){
        this.loadNearbyArt?.(performance.now(),x,z);
        const done=models()-first+extra;
        if(done!==seen){seen=done;moved=performance.now();this.setProgress(84+12*Math.min(1,done/whole),label);}
        // Something that will not come is left for later rather than kept waiting for.
        if(settled&&(this.allArtLoaded||performance.now()-moved>15000))break;
        await new Promise(resolve=>setTimeout(resolve,12));
      }
      if(signal.aborted||this.failed)return;
      // On a slow line the quests follow once the pupil is in.
      await Promise.race([Promise.resolve(this.deedTask).then(()=>this.openDeeds()),new Promise(resolve=>setTimeout(resolve,Math.max(1200,this.timeLeft()-9500)))]);
      if(signal.aborted||this.failed)return;
      await Promise.race([this.lifeTask,new Promise(resolve=>setTimeout(resolve,Math.max(1200,this.timeLeft()-9000)))]);
      if(signal.aborted||this.failed)return;
      if(this.allArtLoaded)this.island!.joinFoundations();
      this.setProgress(97,this.t('正在準備畫面…','Getting the picture ready…'));
      await nextFrame(signal);
      if(signal.aborted||this.failed)return;
      const ghosts=this.island!.ghosts();this.scene.add(ghosts);
      this.buildShaders([this.scene]);await nextFrame(signal);
      if(signal.aborted||this.failed)return;
      this.buildUnderwater();await programsReady(renderer,signal,Math.min(15000,Math.max(800,this.timeLeft()-8000)));
      if(signal.aborted||this.failed)return;
      if(this.memory>=2)shrinkPictures([this.scene],renderer,this.memory);
      const pictures=texturesOf(this.scene);
      this.picturesCollected=true;
      let since=performance.now();
      for(const picture of pictures){
        if(!picture.image||this.warmed.has(picture)||!picture.source.dataReady)continue;
        if(this.timeLeft()<7000){this.warmQueue.add(picture);continue;}
        renderer.initTexture(picture);this.warmed.add(picture);
        if(performance.now()-since>(this.memory?10:32)){await nextFrame(signal);since=performance.now();if(signal.aborted||this.failed)return;}
      }
      if(this.memory)releasePictures(this.scene,renderer);
      try{await this.drawEachOnce(signal);}finally{ghosts.removeFromParent();}
      renderer.shadowMap.needsUpdate=true;
    } finally {this.preloading=false;PACE.budget=5;}
  }
  /**
   * Draw each thing once, wherever it is, a few dozen to a frame and waiting for the graphics card in between, so that
   * no shape has to be sent across and no shader finished during play. Everything in one picture held the page for
   * seconds and needed all its memory at the same moment.
   */
  private async drawEachOnce(signal:AbortSignal) {
    const renderer=this.renderer!,camera=this.camera.camera,gl=renderer.getContext() as WebGL2RenderingContext,ONCE=30;
    const things:T.Object3D[]=[],lights:T.Light[]=[],hidden:T.Object3D[]=[],culled:T.Object3D[]=[],mask=camera.layers.mask,sharp=this.upscaler?.sharp;
    this.scene.traverse(node=>{
      if(!node.visible){hidden.push(node);node.visible=true;}
      if(node instanceof T.Light){lights.push(node);node.layers.enable(ONCE);}
      else if((node as T.Mesh).material){things.push(node);if(node.frustumCulled){culled.push(node);node.frustumCulled=false;}}
    });
    const size=(node:T.Object3D)=>{
      const shape=(node as T.Mesh).geometry;let bytes=shape?.index?.array.byteLength??0;
      for(const part of Object.values(shape?.attributes??{}))bytes+='array' in part?part.array.byteLength:0;
      return bytes;
    };
    // Desktop drivers can defer the first real draw until after a program is
    // linked. Warm those draws in batches too, including the distinct underwater
    // pipeline. Skip that second pass for batches with no underwater objects.
    const away=!this.memory&&this.post&&this.layers.sea?this.notUnderwater():[];
    const above=new Set<T.Object3D>();
    for(const root of away)root.traverse(node=>above.add(node));
    const limit=this.memory?56:192, byteLimit=this.memory?5e6:14e6;
    if(this.upscaler)this.upscaler.sharp=false;
    camera.layers.set(ONCE);
    try{
      let since=performance.now();
      for(let next=0;next<things.length;){
        const batch:[T.Object3D,number][]=[];
        for(let bytes=0;next<things.length&&batch.length<limit&&bytes<byteLimit;next++){
          const node=things[next];batch.push([node,node.layers.mask]);node.layers.set(ONCE);bytes+=size(node);
        }
        renderer.shadowMap.needsUpdate=true;
        try{
          this.present(this.scene,camera);
          if(away.length&&batch.some(([node])=>!above.has(node))){
            for(const root of away)root.visible=false;
            try{this.post!.drawPlain(this.scene,camera);}finally{for(const root of away)root.visible=true;}
          }
        }finally{for(const [node,own] of batch)node.layers.mask=own;}
        if(!this.memory&&next<things.length&&performance.now()-since<10)continue;
        const sent=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
        if(sent&&!this.memory)gl.flush();
        await nextFrame(signal);
        if(sent){
          for(const until=performance.now()+3000;!signal.aborted&&!this.failed&&performance.now()<until&&gl.clientWaitSync(sent,0,0)===gl.TIMEOUT_EXPIRED;)await nextFrame(signal);
          gl.deleteSync(sent);
        }
        if(signal.aborted||this.failed||this.timeLeft()<5000)return;
        since=performance.now();
      }
    }finally{
      camera.layers.mask=mask;
      for(const light of lights)light.layers.disable(ONCE);
      for(const node of hidden)node.visible=false;
      for(const node of culled)node.frustumCulled=true;
      if(this.upscaler)this.upscaler.sharp=sharp!;
    }
  }
  /** Fetch a layer in the background, so that the pet can pass into it without a pause. */
  private async openLayer(id:RealmId) {
    if(this.layers[id]||this.failed||this.abort.signal.aborted)return;
    const pending=this.opening.get(id);
    if(pending)return pending;
    const job=this.loadLayer(id).finally(()=>this.opening.delete(id));
    this.opening.set(id,job);
    return job;
  }
  private async buildLayerFloor(realm:Realm,walk:ReturnType<typeof createMovement>,pause:YieldWork) {
    for(const surface of realm.surfaces){
      const positions=surface.getAttribute('position').array as Float32Array;
      const indices=surface.index!.array as Uint16Array|Uint32Array;
      // Only the large, row-major open seabed needs partitioning. Keep the
      // small island and garden meshes intact (their index order is arbitrary).
      if(realm.id==='sea'&&surface===realm.surfaces[0]){
        for(const piece of floorStrips(positions,indices)){
          await pause();
          walk.addSurface(piece.vertices,piece.indices);
        }
      }else{
        await pause();
        walk.addSurface(positions,new Uint32Array(indices));
      }
    }
    for(let i=0;i<realm.boxes.length;i++){
      if(i%16===0)await pause();
      walk.addObstacle(realm.boxes[i]);
    }
  }
  private async prepareLayerArt(group:T.Group,signal:AbortSignal,pause?:YieldWork) {
    if(!this.renderer)return;
    await this.prepareLayerShaders(group,pause);
    if(signal.aborted||this.failed)return;
    await programsReady(this.renderer,signal);
    if(signal.aborted||this.failed)return;
    if(pause)await pause();
    let uploads=0,since=performance.now();
    for(const picture of texturesOf(group)){
      if(signal.aborted||this.failed)return;
      if(picture.image&&!picture.isRenderTargetTexture&&!this.warmed.has(picture)){
        if(pause)await pause(!this.preloading&&uploads>0&&uploads%(this.memory>=3?1:2)===0);
        if(this.memory>=2)shrinkPicture(picture,this.renderer,this.memory);
        this.renderer.initTexture(picture);this.warmed.add(picture);
        uploads++;
        if(!pause&&performance.now()-since>12){await nextFrame(signal);since=performance.now();}
      }
    }
    if(this.memory)releasePictures(group,this.renderer);
    if(pause)await pause(true);
  }
  /** On compact devices, let the pet swim or fly while the residents are still
   * downloading. Publish their visuals, markers and colliders together. */
  private async addLayerResidents(realm:Realm,npcs:NpcWanderSystem,load:ModelFetch,walk?:ReturnType<typeof createMovement>,pause?:YieldWork) {
    if(!(import.meta.env.DEV||import.meta.env.VITE_COAST3D_PREVIEW==='1')||this.options.requireFinal)return;
    const signal=this.residentAbort.signal,id=realm.id;
    const group=new T.Group();
    let attached=false;
    try{
      const module=await import('./trial-models');
      if(signal.aborted)return;
      const models=await module.loadTrialModels(undefined,load,p=>p.area===id,realm.ground);
      for(const {object} of models)group.add(object);
      if(signal.aborted)return;
      for(const {object} of models){
        if(pause)await pause();
        applyGenshinNPR(object,'actor');
      }
      if(pause)await this.prepareLayerArt(group,signal,pause);
      if(signal.aborted||this.failed)return;
      realm.group.add(group);attached=true;
      npcs.addResidents(models);
      for(const a of npcs.agents){
        const h=models.find(m=>m.id===a.id)!.size.y;
        const box={x:a.x,y:a.y+h/2,z:a.z,w:a.radius*2,d:a.radius*2,h,yaw:0,shape:'round' as const,noCamera:true,dynamic:a.id};
        realm.boxes.push(box);
        walk?.addObstacle(box);
      }
      if(walk){this.quests.syncMarkers();this.mapNeedsRender=true;this.pendingShadowRefresh=true;}
    }catch(error){if(!signal.aborted)console.warn('[moonbay residents]',id,error);}
    finally{if(!attached)disposeGroup(group);}
  }
  private async loadLayer(id:RealmId) {
    if(!this.makeWalk||!this.renderer)return;
    const signal=this.residentAbort.signal;
    // Behind the loading card in large slices; should play begin before it is done, in small ones from then on.
    const slices=this.preloading&&!this.memory?undefined:frameSlices(signal,()=>this.preloading?40:streamBudget(this.frameWorkMs,this.streamGap,this.governor?.held??!!this.frameCap,this.memory,this.pendingDive));
    // While the chip is being timed (chooseSharpness) nothing else is sent to it.
    const pause:YieldWork|undefined=slices&&(async force=>{while(this.probing&&!signal.aborted)await nextFrame(signal);return slices(force);});
    let cleanup:(()=>void)|undefined;
    try {
      const load=createModelFetch(this.residentAbort,this.preloading&&(!this.memory||wideScreen())?3:1,{failFast:false,compact:this.tier!=='desktop'});
      if(!this.finishes){
        this.stones??=await loadStones(this.tier!=='desktop');
        if(signal.aborted||this.failed)return;
        this.finishes=createFinishes(this.stones,this.renderer,this.ground!.meadow[0]);this.links.wear(this.finishes.kinds);
      }
      const realm=id==='sky'?await (await import('./realms/olympus')).openOlympus(load,this.finishes!,this.prefersReduced,pause)
        :await (await import('./realms/undersea')).openUndersea(load,this.finishes!,this.prefersReduced,pause,signal);
      if(signal.aborted||this.failed){realm.release();return;}
      const npcs=createNpcWanderSystem([],realm.boxes,realm.ground);
      cleanup=()=>{npcs.release();realm.release();};
      if(!pause)await this.addLayerResidents(realm,npcs,load);
      if(pause)await pause(true);
      if(signal.aborted||this.failed)return;
      const walk=this.makeWalk(pause?{...realm,surfaces:[],boxes:[]}:realm);
      cleanup=()=>{npcs.release();walk.release();realm.release();};
      if(pause)await this.buildLayerFloor(realm,walk,pause);
      // Keep the unfinished realm out of scene-wide traversals and texture sweeps.
      realm.group.visible=false;
      await this.prepareLayerArt(realm.group,signal,pause);
      if(signal.aborted||this.failed)return;
      if(id==='sea'&&this.city)walk.addObstacle(this.city.foot);
      this.scene.add(realm.group);
      if(id==='sky'&&realm.detail)this.island!.registerVista(realm.detail,'sky');
      this.layers[id]={realm,walk,npcs};
      cleanup=undefined;
      this.retryLayer.delete(id);
      if(this.deeds)this.placeDeeds(this.deeds.town,id);
      this.quests.syncMarkers();
      if(id==='sea'){SEA_VIEW.ready.value=1;if(this.tier!=='desktop')this.island!.trimShelf();}
      this.mapNeedsRender=true;
      if(pause)await this.addLayerResidents(realm,npcs,load,walk,pause);
    } catch(error) {
      if(!signal.aborted&&!this.failed){this.retryLayer.set(id,performance.now()+8000);console.warn('[moonbay layer]',error);}
    } finally {cleanup?.();}
  }
  private wantLayers(time:number,preferred?:RealmId) {
    if(this.opening.size||this.root.dataset.ready!=='true'||this.failed||document.hidden)return;
    const eligible=(id:RealmId)=>!this.layers[id]&&time>=(this.retryLayer.get(id)??0);
    if(preferred&&eligible(preferred))void this.openLayer(preferred);
    else if(this.memory<3&&this.allArtLoaded&&time-this.openedAt>5000){
      if(eligible('sea'))void this.openLayer('sea');
      else if(eligible('sky'))void this.openLayer('sky');
    }
  }
  /** Stand on the floors of another part of the world. Nothing is seen of this: the place is the same. */
  private enter(id:RealmId|null,at:{x:number;y:number;z:number},state:{fall?:number;flying?:boolean;floating?:boolean}={}) {
    const layer=id?this.layers[id]:undefined;
    if(id&&!layer)return false;
    const before=this.walk!.position(),moved=Math.hypot(at.x-before.x,at.y-before.y,at.z-before.z)>3;
    this.pendingDive=false;
    if(!this.realm&&before.y<30&&before.y>.2&&!this.ride)this.townSpot=[before.x,before.z];
    if(this.balloon)this.walk!.setBalloon(false);
    this.cancelRoute();
    this.realm=layer?.realm;this.walk=layer?.walk??this.townWalk!;
    const walk=this.walk,realm=this.realm;
    walk.place(at.x,at.y,at.z,state);
    if(this.balloon){walk.setBalloon(true);this.balloon.place=id;}
    if(realm)this.root.dataset.realm=realm.id;else delete this.root.dataset.realm;
    if(!realm&&this.status?.dataset.mode==='notice'){this.status.hidden=true;if(this.noticeTimer){window.clearTimeout(this.noticeTimer);this.noticeTimer=0;}}
    this.camera.settle(realm?.3:undefined);
    this.listDestinations();this.fit();
    if(moved){this.governor?.pause();this.pausePerf();this.footY=undefined;this.camera.shift(at.x-before.x,at.y-before.y,at.z-before.z);this.updateShadowBox(at.x,at.y,at.z,true);}
    return true;
  }
  private readonly hinted=new Set<string>();
  private firstHint(id:string,text:string){if(this.hinted.has(id))return;this.hinted.add(id);this.showStatusNote(text,5200);}
  private pendingDive=false;
  private plunge() {
    const p=this.walk!.position();
    if(!this.walk!.deep())return;
    if(this.enter('sea',{x:p.x,y:Math.min(p.y,-.62),z:p.z},{fall:Math.min(-3.2,this.walk!.motion().verticalSpeed*.75),flying:true}))
      this.firstHint('sea',this.t('潛入海中！按住「上游」向上游。西面的海床深處，有一座發光的海底世界。','Under the sea! Hold Swim to rise. Out to the west, deep down, something is glowing.'));
    else {
      // The first dive can beat a deferred sea download. Stay on the surface,
      // then honour the input only if the pet is still in deep water.
      this.walk!.float();
      this.pendingDive=true;
    }
  }
  /** Whose floors are underfoot: the town's, the sky's or the sea's. */
  private chooseFloor(time:number) {
    const walk=this.walk!,p=walk.position(),motion=walk.motion(),state={fall:motion.verticalSpeed,flying:motion.flying};
    // A robot flies among the Sky City's islands and a car keeps to the road, but their floors stay the town's.
    if(this.driver||this.play?.mover){this.wantLayers(time,!this.snowHere&&p.y>9?'sky':undefined);return;}
    if(!this.realm){
      // High on its mountain one is still in the Snow Kingdom, not in the Sky City's air.
      const snowy=overSnow(p.x,p.z,52);
      if((!this.layers.sky||!this.layers.sea)&&!this.opening.size){
        this.wantLayers(time,predictLayer(p.x,p.z,p.y,motion.speed,motion.heading,motion.floating,
          motion.flying&&motion.verticalSpeed>0,!!this.balloon,BALLOON_STAND,snowy?snowEdge:fastShore,snowy,this.memory));
      }
      walk.setCeiling(snowy?SNOW_SKY-4:this.layers.sky?SKY_ORIGIN.y+42:SKY_FLOOR-1);
      if(p.y>SKY_FLOOR+1&&!snowy){if(this.enter('sky',p,state))this.firstHint('sky',this.t('天空之城就在上面！從島邊跳下去，就會一直掉回小鎮。','The Sky City is just above! Jump off an island and you fall all the way back to the town.'));}
      else if(walk.submerged()){if(walk.deep())this.plunge();else walk.float();}
      else if(this.pendingDive){
        if(!motion.floating||!walk.deep()||this.overview||this.locked)this.pendingDive=false;
        else if(this.layers.sea){this.pendingDive=false;this.plunge();}
      }
    } else if(this.realm.id==='sky'){
      if(p.y<SKY_FLOOR-1||overSnow(p.x,p.z))this.enter(null,p,state);
    } else if(p.y>SURFACE-.08&&motion.verticalSpeed>0){
      this.enter(null,{x:p.x,y:Math.min(p.y,SURFACE+.1),z:p.z},{floating:true,fall:1});
      this.firstHint('surface',this.t('浮上水面了！游向岸邊就能上岸，按「潛水」可以再潛下去。','Back at the surface! Swim to the shore to climb out, or press Dive to go under again.'));
    }
  }
  /** Draw what can be seen from here: the same world, from above the clouds to under the waves. */
  private compose(p:{x:number;y:number;z:number},camera:T.Camera,time:number,dt:number) {
    const eye=camera.position,sky=this.layers.sky?.realm,sea=this.layers.sea?.realm,overview=this.overview,here=this.realm?.id;
    const under=!overview&&!!sea&&eye.y<-.02;
    const night=this.lightMode==='night'?1:0;
    if(this.deeds)this.deeds.town.ambientNight=night;
    else SEA_VIEW.dark.value=night;
    this.waterline!.night=this.deeds?.town.night??night;
    const weight=this.prefersReduced?1:Math.min(1,dt*4);
    const blend=(from:number,to:number)=>Math.abs(from-to)<.002?to:from+(to-from)*weight;
    const day=1-this.waterline!.night;
    SEA_VIEW.dusk.value=blend(SEA_VIEW.dusk.value,this.lightMode==='dusk'?day:0);
    SEA_VIEW.rain.value=blend(SEA_VIEW.rain.value,this.lightMode==='rain'&&!here?day:0);
    this.waterline!.set(under,SEA_VIEW.dusk.value,SEA_VIEW.rain.value);
    FADES.update(dt);
    // The city hangs over the town for everyone to see, from the ground up: its light likeness until close enough for
    // the city itself, with room either side of the height so that hovering there does not swap them back and forth.
    // Only the light likeness goes through a door: the city itself stays opaque, so its million triangles never pay
    // for a dissolve (a tablet's GPU loses its hidden-surface savings on anything that can discard). Going up, the
    // city is there at once behind the likeness, which melts away; coming down, the likeness forms over the city,
    // which goes once it is whole. The map and the water's surface change at once.
    const near=this.tier==='desktop'?22:30,rise=Math.max(eye.y,p.y);
    const close=this.skyClose=!!sky&&(overview?here==='sky':rise>(this.skyClose?near-3:near+1)&&eye.x<(this.skyClose?292:284));
    const was=this.skyComposed,now=!was||was.overview!==overview||was.under!==under;
    if(sky){
      sky.group.visible=!under&&(overview?here==='sky':true);
      sky.detail!.visible=close||!now&&FADES.share(this.links.city)<1;
      if(sky.group.visible)sky.update({time,dt,...p,camera,overview,view:this.viewSize()});
      // Its own shadows come and go with it; the town below never takes them (SKY_SPLIT).
      if(was&&was.detail!==sky.detail!.visible)this.redrawShadows();
      this.skyComposed={overview,under,detail:sky.detail!.visible};
    }
    FADES.set(this.links.city,!close&&!under&&!overview,0,now);
    if(this.deeds)this.deeds.town.skyShown=!!sky?.detail?.visible;
    // From the Snow Kingdom's slopes it is as far off as from the town's streets, however high one stands.
    this.links.haze.value=.4+.6*T.MathUtils.smoothstep(rise,8,near)*(1-T.MathUtils.smoothstep(eye.x,262,330));
    const sights=this.fleet!.rides;
    for(const ride of sights)if(ride.object&&!this.fleet!.leaving(ride))ride.object.visible=!under&&!(overview&&here==='sky'&&ride.place!=='sky')&&(!overview||ride.id!=='balloon-sky'||here==='sky');
    this.fleet!.clearAir(!under&&!overview);
    if(this.city?.update({time,eye,pet:p,overview,under,level:this.scenery}))this.redrawShadows();
    if(this.snow?.update({time,eye,pet:p,overview,own:this.snowHere,under,height:this.renderer!.domElement.height}))this.redrawShadows();
    const snowShown=!!this.snow?.group.visible;for(const ride of sights)if(isSled(ride)&&ride.object&&!snowShown&&!this.fleet!.leaving(ride))ride.object.visible=false;
    if(overview&&here){if(this.city)this.city.group.visible=this.city.far.visible=false;if(this.snow)this.snow.group.visible=this.snow.far.visible=false;}
    const diving=here==='sea'||!this.realm&&this.walk!.motion().floating;
    if(sea){
      sea.group.visible=overview?here==='sea':under||diving||p.y<.6&&fastShore(p.x,p.z)<4;
      if(sea.group.visible)sea.update({time,dt,...p,camera,overview,view:this.viewSize()});
    }
    const clear=SEA_VIEW.clear;clear.value+=((here==='sea'&&!overview?1:0)-clear.value)*(overview?1:1-Math.exp(-dt*5));
    SEA_VIEW.diver.value.set(p.x,p.y,p.z);
    this.island!.group.visible=overview?here!=='sea':!under;
  }
  private viewSize(){const height=this.renderer!.domElement.height;return {height,ratio:height/this.viewportHeight};}
  private renderDialoguePage() {
    const profile=this.dialogueNpc;
    const panel=this.root.querySelector<HTMLElement>('.coast3d-dialogue')!;
    if(!profile){panel.hidden=true;return;}
    const lines=profile.chapters[this.dialogueChapter]??profile.chapters[0];
    const line=lines[this.dialoguePage]??lines[0];
    this.dialogueFullText=this.t(line.zh,line.en);
    this.dialogueShownChars=this.prefersReduced?this.dialogueFullText.length:0;
    this.dialogueCharAccum=0;
    panel.style.setProperty('--npc-accent',profile.accent);
    panel.querySelector('.coast3d-dialogue-badge')!.textContent=profile.badge;
    panel.querySelector('.coast3d-dialogue-name')!.textContent=this.t(profile.name.zh,profile.name.en);
    panel.querySelector('.coast3d-dialogue-role')!.textContent=this.t(profile.title.zh,profile.title.en);
    panel.querySelector('.coast3d-dialogue-text')!.textContent=this.dialogueFullText.slice(0,this.dialogueShownChars);
    const deliverBox=panel.querySelector<HTMLElement>('.coast3d-dialogue-deliver');
    if(deliverBox){
      const canDeliver=this.quests.hasActivePostman() && profile.id!=='rabbit-mailman';
      deliverBox.hidden=!canDeliver;
      const btn=deliverBox.querySelector('button');
      if(btn && canDeliver){
        const name=this.t(profile.name.zh,profile.name.en);
        btn.textContent=`✉️ ${this.t(`遞交明信片給${name}`,`Deliver postcard to ${name}`)}`;
      }
    }
    panel.hidden=false;
  }
  private openDialogue(npcId:string) {
    const profile=getNpcStory(npcId);
    const cursor=this.npcStoryCursor.get(npcId)??0;
    audio.sfx('tap');
    this.dialogueNpc=profile;
    this.dialogueChapter=cursor%profile.chapters.length;
    this.dialoguePage=0;
    this.clearInput();
    this.cancelRoute();
    this.residents?.setTalking(npcId);
    this.root.dataset.dialogue=npcId;
    this.renderDialoguePage();
  }
  private advanceDialogue() {
    const profile=this.dialogueNpc;
    if(!profile)return;
    if(this.dialogueShownChars<this.dialogueFullText.length){
      this.dialogueShownChars=this.dialogueFullText.length;
      this.root.querySelector('.coast3d-dialogue-text')!.textContent=this.dialogueFullText;
      return;
    }
    const lines=profile.chapters[this.dialogueChapter]??profile.chapters[0];
    if(this.dialoguePage+1<lines.length){
      this.dialoguePage++;
      this.renderDialoguePage();
    } else {
      this.npcStoryCursor.set(profile.id,(this.npcStoryCursor.get(profile.id)??0)+1);
      this.closeDialogue();
    }
  }
  private closeDialogue() {
    if(!this.dialogueNpc)return;
    this.dialogueNpc=null;
    this.dialogueFullText='';
    this.dialogueShownChars=0;
    this.residents?.setTalking(null);
    delete this.root.dataset.dialogue;
    this.root.querySelector<HTMLElement>('.coast3d-dialogue')!.hidden=true;
  }
  private triggerInteract() {
    if(this.locked||this.overview||!this.walk||!this.island)return;
    if(this.quests.isModalOpen())return;
    if(this.dialogueNpc){this.advanceDialogue();return;}
    if(this.life?.holds)return;
    if(this.life?.casting){this.life.act();return;}
    if(!this.ride&&!(this.deeds?.near?.quiet&&this.nearNpcId)&&this.deeds?.act())return;
    if(this.ride){if(this.driver||this.walk.motion().grounded)this.leaveRide();return;}
    if(this.nearRide&&!(this.nearRide.riding&&this.nearNpcId)){void this.takeRide();return;}
    const p=this.walk.position();
    const near=this.residents?.findNearest(p.x,p.z,3.8,p.y);
    if(this.lifeFirst()&&this.life!.act())return;
    if(near){
      // A step of a quest under way comes first; otherwise one is met as a neighbour, who may have a quest to offer or a postcard to take.
      // The shop and the museum stay open whatever quest is under way.
      if((this.quests.offers(near.id)!=='now'||this.quests.hasActivePostman()||near.id==='cat-grocer'||near.id==='owl-astronomer')&&this.life?.meet(near.id))return;
      if(this.quests.handleNpcInteract(near.id))return;
      this.openDialogue(near.id);
    } else {
      this.showStatusNote(this.t('走近小鎮居民，就能按「互動」聽他們的故事喔！','Walk closer to a villager to chat and hear their story!'),2200);
    }
  }
  private cancelRoute() {this.target='';this.queued=[];this.stall=0;delete this.root.dataset.arrived;}
  private bind() {
    const {signal}=this.abort;
    const clearNativeSelection=()=>{const s=window.getSelection();if(s?.rangeCount)s.removeAllRanges();};
    this.root.addEventListener('selectstart',e=>{e.preventDefault();clearNativeSelection();},{signal});
    this.root.addEventListener('dragstart',e=>e.preventDefault(),{signal});
    this.root.addEventListener('contextmenu',e=>e.preventDefault(),{signal});
    window.addEventListener('keydown',e=>{
      if(this.locked||e.defaultPrevented)return;
      if(!this.overview&&!this.dialogueNpc&&!this.quests.isModalOpen()&&this.life?.key(e))return;
      if(e.code==='ShiftLeft'||e.code==='ShiftRight'){this.sprintKey=true;this.syncRunButton();return;}
      if(!e.repeat&&!this.overview&&!this.dialogueNpc&&!this.quests.isModalOpen()&&(!this.ride||isSled(this.ride))&&this.play?.key(e.code)){e.preventDefault();return;}
      if(e.code==='Escape') {
        if(this.quests.isModalOpen())this.quests.closeModal();
        else if(this.dialogueNpc)this.closeDialogue();
        else if(this.overview)this.setMap(false);
        else if(this.root.querySelector('[data-coast="menu"][aria-expanded="true"]'))this.root.querySelector('[data-coast="menu"]')!.setAttribute('aria-expanded','false');
        else this.options.close();
      } else if(this.quests.isModalOpen()) {
        return;
      } else if(this.dialogueNpc && (e.code==='Space'||e.code==='Enter'||e.code==='KeyF')) {
        e.preventDefault();
        if(!e.repeat)this.advanceDialogue();
      } else if(!this.overview && !this.dialogueNpc && e.code==='KeyF') {
        e.preventDefault();
        if(!e.repeat)this.triggerInteract();
      } else if(!this.overview && !this.dialogueNpc && e.code==='KeyG' && !this.root.querySelector<HTMLElement>('[data-coast="second"]')!.hidden) {
        e.preventDefault();
        if(!e.repeat)this.life?.act(true);
      } else if(!this.overview && !this.dialogueNpc && e.code==='Space') {
        const active=document.activeElement;
        if(active instanceof HTMLElement && active.matches('input,textarea,select,[data-coast="home"],[data-coast="menu"],[data-sky],[data-coast="map"],[data-coast-place]'))return;
        e.preventDefault();
        this.spaceHeld=true;
        if(!e.repeat)this.triggerJump();
      } else if(!this.overview && !this.dialogueNpc && moves[e.code]) {
        e.preventDefault();
        if(!this.held.has(e.code)){this.cancelRoute();this.held.add(e.code);}
      } else if(!this.overview && !this.dialogueNpc && cameraKeys[e.code]){
        e.preventDefault();this.camera.rotate(...cameraKeys[e.code]);
      }
    },{signal});
    window.addEventListener('keyup',e=>{
      if(e.code==='ShiftLeft'||e.code==='ShiftRight'){this.sprintKey=false;this.syncRunButton();}
      if(e.code==='Space')this.spaceHeld=false;
      this.held.delete(e.code);
    },{signal});
    const stop=()=>{this.clearInput();this.last=0;this.governor?.pause();this.pausePerf();};
    window.addEventListener('blur',stop,{signal});
    document.addEventListener('visibilitychange',()=>{
      stop();
      if(document.hidden){
        if(this.frame){cancelAnimationFrame(this.frame);this.frame=0;}
      } else {this.cameBack=performance.now();this.resumeFrames();}
    },{signal});
    let areaTaps=0, areaTapAt=0;
    this.root.querySelector('.moonbay-area')?.addEventListener('click',()=>{
      const now=performance.now();
      areaTaps=now-areaTapAt<1200?areaTaps+1:1;
      areaTapAt=now;
      if(areaTaps>=3){
        areaTaps=0;
        this.perfOn=!this.perfOn;
        if(this.perfEl){this.perfEl.hidden=!this.perfOn;if(!this.perfOn)this.perfEl.textContent='';}
        this.frameHistory=undefined;this.pausePerf();
      }
    },{signal});
    const jumpButton=this.root.querySelector<HTMLButtonElement>('[data-coast="jump"]')!;
    let jumpPointer=-1;
    jumpButton.addEventListener('pointerdown',e=>{
      if(this.locked||this.overview||(e.pointerType==='mouse'&&e.button!==0))return;
      e.preventDefault();
      jumpPointer=e.pointerId;
      this.jumpButtonHeld=true;
      if(jumpButton.setPointerCapture){try{jumpButton.setPointerCapture(e.pointerId);}catch{}}
      this.lastPointerJumpAt=performance.now();
      this.triggerJump();
    },{signal});
    for(const name of ['pointerup','pointercancel','lostpointercapture'])jumpButton.addEventListener(name,e=>{
      if((e as PointerEvent).pointerId===jumpPointer){jumpPointer=-1;this.jumpButtonHeld=false;}
    },{signal});
    this.root.addEventListener('click',e=>{
      if(this.locked)return;
      const button=(e.target as HTMLElement).closest<HTMLButtonElement>('button');
      if(button?.dataset.sky){
        this.lightMode=button.dataset.sky;this.skyChosen=true;
        for(const item of this.root.querySelectorAll<HTMLElement>('[data-sky]'))
          item.setAttribute('aria-pressed',String(item===button));
        this.root.querySelector('[data-coast="menu"]')!.setAttribute('aria-expanded','false');
        this.mapNeedsRender=true;
        return;
      }
      if(button?.dataset.coast==='menu'){
        if(this.overview)this.setMap(false);
        button.setAttribute('aria-expanded',String(button.getAttribute('aria-expanded')!=='true'));
        if(e.detail>0)button.blur();
        return;
      }
      if(button?.dataset.coast==='home'){this.options.close();return;}
      if(button?.dataset.coast==='retry'&&this.failed){(this.options.retry??this.options.close)();return;}
      if(!this.walk||this.failed)return;
      if(button?.dataset.coast==='dialogue-close'){this.closeDialogue();if(e.detail>0)button.blur();return;}
      if(button?.dataset.coast==='dialogue-deliver-postman'){
        const npcId=this.dialogueNpc?.id;
        this.closeDialogue();
        if(npcId)this.quests.attemptPostmanDelivery(npcId);
        if(e.detail>0)button.blur();
        return;
      }
      if(button?.dataset.coast==='second'){this.life?.act(true);if(e.detail>0)button.blur();return;}
      if(button?.dataset.coast==='interact'){this.triggerInteract();if(e.detail>0)button.blur();return;}
      if(this.dialogueNpc && (e.target as HTMLElement).closest('.coast3d-dialogue') && !button){
        this.advanceDialogue();
        return;
      }
      if(button?.dataset.coast==='run'){this.runToggle=!this.runToggle;this.syncRunButton();if(e.detail>0)button.blur();return;}
      if(button?.dataset.coast==='jump'){
        if(performance.now()-this.lastPointerJumpAt>250)this.triggerJump();
        if(e.detail>0)button.blur();
        return;
      }
      if(button?.dataset.mapDistrict){const id=button.dataset.mapDistrict;this.mapDistrict=this.mapDistrict===id?'':id;this.syncMapQuestPins();this.root.querySelector<HTMLElement>(`[data-map-district="${id}"]`)?.focus();return;}
      if(button?.dataset.coast==='map')this.setMap(!this.overview);
      if(button?.dataset.coast==='turn'){this.camera.reset();if(e.detail>0)button.blur();}
      if(button?.dataset.coastHome!==undefined){
        if(this.ride)this.leaveRide();
        this.setMap(false);const [x,z]=this.townSpot;
        this.enter(null,{x,y:this.floorAt(x,z)+.1,z});return;
      }
      const destination=button?.dataset.coastPlace||button?.dataset.coastQuestPlace;
      if(destination && this.overview){
        if(this.ride&&(this.driver||this.walk.motion().grounded))this.leaveRide();
        if(this.ride){this.setMap(false);return;}
        if(this.play?.onLift){this.setMap(false);return;}
        this.play?.leave();
        const p=this.walk.position();
        this.cancelRoute();this.target=destination;
        const card=deedOf(button?.dataset.mapNpc??'');
        const home=card&&isLesson(card.id)?TRIAL_MODELS[card.npc as TrialModelId]:undefined;
        if(this.realm){
          this.queued=this.realm.route([p.x,p.z],destination);
          if(home)this.queued.push([home.x,home.z]);
        }else this.queued=home?this.wayTo([p.x,p.z],[home.x,home.z]):route([p.x,p.z],destination);
        this.setMap(false);
      }
    },{signal});
    const joystick=this.root.querySelector<HTMLElement>('.coast3d-joystick')!;
    const knob=joystick.querySelector('span')!;
    const drag=this.root.querySelector<HTMLElement>('.moonbay-world')!;
    const JOYSTICK_RADIUS=38,JOYSTICK_DEADZONE=6;
    let finger=-1,dragged=-1,originX=0,originY=0,previousX=0,previousY=0;
    function setKnob(x:number,z:number){knob.style.translate=`${x}px ${z}px`;}
    function hideStick(){delete joystick.dataset.active;joystick.setAttribute('aria-hidden','true');setKnob(0,0);}
    this.releasePointers=()=>{
      const stickId=finger,dragId=dragged;
      finger=dragged=-1;this.analog=STILL;hideStick();
      if(stickId!==-1 && drag.hasPointerCapture(stickId))drag.releasePointerCapture(stickId);
      if(dragId!==-1){
        if(drag.hasPointerCapture(dragId))drag.releasePointerCapture(dragId);
        this.camera.endManual();
      }
    };
    const moveStick=(e:PointerEvent)=>{
      if(e.pointerId!==finger)return;
      const rect=drag.getBoundingClientRect();
      const x=e.clientX-rect.left-originX,z=e.clientY-rect.top-originY;
      const length=Math.hypot(x,z), scale=length>JOYSTICK_RADIUS?JOYSTICK_RADIUS/length:1;
      setKnob(x*scale,z*scale);
      const strength=length>JOYSTICK_DEADZONE
        ? Math.min(1,(length-JOYSTICK_DEADZONE)/(JOYSTICK_RADIUS-JOYSTICK_DEADZONE))/length
        : 0;
      this.analog=[x*strength,z*strength];
    };
    drag.addEventListener('contextmenu',e=>{
      e.preventDefault();
    },{signal});
    drag.addEventListener('touchstart',e=>{
      if(this.locked||this.overview||this.dialogueNpc||this.quests.isModalOpen())return;
      if(e.cancelable)e.preventDefault();
    },{signal,passive:false});
    drag.addEventListener('pointerdown',e=>{
      if(this.locked||this.overview||this.dialogueNpc||this.quests.isModalOpen())return;
      if(e.pointerType==='mouse'&&e.button!==0)return;
      const rect=drag.getBoundingClientRect();
      const localX=e.clientX-rect.left,localY=e.clientY-rect.top;
      const touchControl=e.pointerType!=='mouse'||matchMedia('(pointer: coarse)').matches;
      if(touchControl)this.root.dataset.touched='true';
      if(touchControl&&localX<rect.width*.5){
        if(finger!==-1)return;
        this.cancelRoute();
        finger=e.pointerId;originX=localX;originY=localY;
        joystick.style.left=`${originX}px`;joystick.style.top=`${originY}px`;
        joystick.dataset.active='true';joystick.setAttribute('aria-hidden','false');
        this.analog=STILL;setKnob(0,0);
        drag.setPointerCapture(finger);
        return;
      }
      if(dragged!==-1)return;
      dragged=e.pointerId;previousX=e.clientX;previousY=e.clientY;
      drag.setPointerCapture(dragged);this.camera.beginManual();
    },{signal});
    drag.addEventListener('pointermove',e=>{
      if(e.pointerId===finger){moveStick(e);return;}
      if(e.pointerId!==dragged)return;
      this.camera.rotate((previousX-e.clientX)*.009,(e.clientY-previousY)*.0082);
      previousX=e.clientX;previousY=e.clientY;
    },{signal});
    for(const name of ['pointerup','lostpointercapture','pointercancel'])drag.addEventListener(name,e=>{
      const id=(e as PointerEvent).pointerId;
      if(id===finger){finger=-1;this.analog=STILL;hideStick();}
      if(id===dragged){dragged=-1;this.camera.endManual();}
    },{signal});
  }
  private setMap(active:boolean) {
    this.governor?.pause();
    this.pausePerf();
    if(active){
      this.root.querySelector('[data-coast="menu"]')!.setAttribute('aria-expanded','false');
      this.closeDialogue();this.quests.closeModal();
      if(this.status.dataset.mode==='notice')this.status.hidden=true;
    }
    if(this.overview!==active)audio.sfx('tap');
    this.overview=active;this.mapNeedsRender=true;this.clearInput();this.mapDistrict='';
    this.root.dataset.overview=String(active);
    this.root.querySelector('[data-coast="map"]')!.setAttribute('aria-pressed',String(active));
    this.root.querySelector<HTMLElement>('.coast3d-destinations')!.hidden=!active;
    this.root.querySelector<HTMLElement>('.coast3d-map-marker')!.hidden=!active;
    this.root.querySelector<HTMLElement>('.coast3d-map-quests')!.hidden=!active;
    this.root.querySelector<HTMLElement>('.coast3d-map-north')!.hidden=!active;
    if(active)this.syncMapQuestPins();
  }
  private syncMapQuestPins() {
    const layer=this.root.querySelector<HTMLElement>('.coast3d-map-quests');
    if(!layer)return;
    const all=this.snowHere?[]:this.quests.getMapPins().filter(pin=>residentRealm(TRIAL_MODELS[pin.npcId as TrialModelId]?.area)===(this.realm?.id??null));
    // Over the whole town each district is one sign. A quest already under way always keeps its own.
    const town=!this.realm&&!this.snowHere,under=(p:typeof all[number])=>p.kind!=='available'&&p.glyph!=='✓';
    const areas=town?DISTRICTS.filter(d=>this.onMap(d.id)):[];
    const pins=town?all.filter(p=>under(p)||p.districtId===this.mapDistrict):all;
    const key=areas.map(d=>d.id).join()+this.mapDistrict+all.map(p=>`${p.npcId}:${p.kind}:${p.glyph}`).join('|');
    if(key!==this.mapQuestKey){
      this.mapQuestKey=key;this.mapPinSizes.clear();
      layer.innerHTML=areas.map(d=>{
        const quests=all.filter(p=>p.districtId===d.id&&!under(p)),left=quests.filter(p=>p.kind==='available').length,name=this.t(d.zh,d.en);
        const label=`<i style="--district:${d.tint}"></i>${name}`;
        return quests.length?`<button type="button" class="coast3d-map-area" data-map-district="${d.id}" aria-expanded="${this.mapDistrict===d.id}" aria-label="${name}${this.t(`，${quests.length} 個任務`,`, ${quests.length} quests`)}">${label}<b data-left="${left}">${left||'✓'}</b></button>`
          :`<span class="coast3d-map-area" data-map-district="${d.id}">${label}</span>`;
      }).join('')+pins.map(p=>`
        <button type="button" class="coast3d-map-qpin coast3d-map-qpin-${p.kind}" data-coast-quest-place="${p.districtId}" data-map-npc="${p.npcId}">
          <span class="coast3d-map-qbadge">${p.glyph}</span>
          <span class="coast3d-map-qlabel">${this.t(p.label.zh,p.label.en).replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u,'')}</span>
        </button>
      `).join('');
    }
    if(!this.island)return;
    // Nothing goes under the row of buttons along the top.
    const top=(this.root.querySelector('.moonbay-actions')?.getBoundingClientRect().bottom??60)-this.root.getBoundingClientRect().top+4;
    const wide=layer.clientWidth,tall=layer.clientHeight,set:{el:HTMLElement|null;x:number;y:number;w:number;h:number}[]=[];
    for(const el of layer.querySelectorAll<HTMLElement>('[data-map-npc],[data-map-district]')){
      const npcId=el.dataset.mapNpc??'',area=areas.find(d=>d.id===el.dataset.mapDistrict);
      const agent=this.residents?.agents.find(a=>a.id===npcId);
      const placement=TRIAL_MODELS[npcId as TrialModelId];
      if(area)this.framing.set(area.at[0],ground(area.at[0],area.at[1])+1.2,area.at[1]);
      else if(agent)this.framing.set(agent.x,agent.y+1.2,agent.z);
      else if(placement)this.framing.set(placement.x,(this.realm?.ground??ground)(placement.x,placement.z)+1.2,placement.z);
      else continue;
      this.framing.project(this.mapCamera);
      let size=this.mapPinSizes.get(el);if(!size){size=[el.offsetWidth+6,el.offsetHeight+5];if(el.offsetWidth)this.mapPinSizes.set(el,size);}
      const half=size[0]/2;
      set.push({el,x:T.MathUtils.clamp((.5+this.framing.x*.5)*wide,half,wide-half),y:Math.max((.5-this.framing.y*.5)*tall,size[1]+top),w:size[0],h:size[1]});
    }
    // Residents who live close together would cover each other's labels: a later one moves up above what it would cover.
    set.sort((a,b)=>b.y-a.y||a.x-b.x);
    // Nor do they cover the mark that says where one stands.
    if(this.walk){const p=this.walk.position();this.framing.set(p.x,p.y,p.z).project(this.mapCamera);set.unshift({el:null,x:(.5+this.framing.x*.5)*wide,y:(.5-this.framing.y*.5)*tall+17,w:30,h:34});}
    set.forEach((pin,i)=>{
      for(let again=true;again;){again=false;for(const other of set.slice(0,i))if(Math.abs(pin.x-other.x)<(pin.w+other.w)/2&&Math.abs(pin.y-other.y)<other.h-.5){pin.y=other.y-other.h;again=true;}}
      if(pin.el){pin.el.style.left=pin.x+'px';pin.el.style.top=pin.y+'px';}
    });
  }
  private scanResidents(time:number,x:number,z:number) {
    const load=this.residentLoader;
    if(!load||this.loadingResidents||this.locked||this.overview||time<this.nextResidentScan)return;
    this.nextResidentScan=time+450;
    const backgroundReady=this.allArtLoaded && this.openedAt>0 && time-this.openedAt>2800;
    let area='', nearest=backgroundReady?Infinity:65;
    for(const placement of Object.values(TRIAL_MODELS)){
      if(!('wander' in placement)||residentRealm(placement.area)||this.residentAreas.has(placement.area)||time<(this.residentRetryAt.get(placement.area)??0))continue;
      const distance=this.target===placement.area?0:Math.hypot(x-placement.x,z-placement.z);
      if(distance<nearest){nearest=distance;area=placement.area;}
    }
    if(!area)return;
    this.loadingResidents=true;
    void load(area).then(()=>{
      this.residentAreas.add(area);
      this.nextResidentScan=0;
    }).catch(()=>{
      if(!this.residentAbort.signal.aborted)this.residentRetryAt.set(area,performance.now()+6000);
    }).finally(()=>{this.loadingResidents=false;});
  }
  private updateCompass() {
    if(!this.compassDialEl||!this.compassLabelEl)return;
    const deg=Math.round((this.camera.yaw*180/Math.PI)*2)/2;
    if(deg!==this.lastCompassDeg){
      this.lastCompassDeg=deg;
      this.compassDialEl.style.transform=`rotate(${deg}deg)`;
    }
    // World -Z is North (yaw = 0); turning right (negative yaw) faces East (+X).
    const headingDeg=(((-this.camera.yaw*180/Math.PI)%360)+360)%360;
    const idx=Math.round(headingDeg/45)%8;
    if(idx!==this.lastCompassDir){
      this.lastCompassDir=idx;
      const [zh,en]=COMPASS_DIRS[idx];
      this.compassLabelEl.textContent=this.t(zh,en);
    }
  }
  /** Where a device begins that has not been here before: what its weaker kin keep up when warm. Good visits raise it. */
  private firstPixels(){return wideScreen()?1000000:this.memory>=4?420000:this.phoneViewport||this.memory===3?520000:640000;}
  /** The fewest and the most pixels worth shading the town at, by what the device is and how careful its memory asks it to be. */
  private pixelLimits() {
    const [least,most]=wideScreen()?[600000,2073600]:this.memory>=4?[330000,900000]:this.phoneViewport?[260000,1600000]:this.memory===3?[300000,1200000]:[300000,1900000];
    const canvas=this.renderer!.domElement,shown=Math.max(1,canvas.width*canvas.height);
    return {least:Math.min(least,shown),most:Math.min(most,shown)};
  }
  /**
   * How sharp the picture begins, settled behind the loading card: what this device held the last time, or a modest
   * start on its first visit. The chip is timed as well, at two sizes over the busiest views, but only to begin lower:
   * cool and at full speed it says little about sustained play. Recovery respects both this measurement
   * and the safe starting budget, even after a previous visit ended in a heavier district.
   */
  private async chooseSharpness(signal:AbortSignal) {
    if(!this.renderer||!this.island)return;
    if(this.tier==='desktop'){
      const initial=desktopStartingLevel(this.hiddenDrawMs);
      this.governor=new SceneryGovernor({pixels:0,least:0,initial});
      if(initial)this.startScenery(initial);
      return;
    }
    if(this.software){this.root.dataset.sharpness='software';return;}
    const began=performance.now(),{least,most}=this.pixelLimits();
    // Low Power Mode holds Safari at 30 frames a second whatever the page costs; count a few empty frames.
    const gaps:number[]=[];
    for(let i=0,prev=0;i<14&&!signal.aborted&&!document.hidden;i++){
      const t=await new Promise<number>(r=>{requestAnimationFrame(r);setTimeout(()=>r(-1),250);});
      if(t<0)break;
      if(prev)gaps.push(t-prev);prev=t;
    }
    gaps.sort((a,b)=>a-b);
    const fast=gaps[Math.floor(gaps.length/4)];
    this.frameCap=gaps.length>=8&&fast>26&&fast<39?30:0;
    const frame=this.frameCap?33.3:16.7;
    let pixels=most,note='unmeasured',base=0,initial=0;
    if(!document.hidden&&new URLSearchParams(location.search).get('graphics')!=='lite'){
      const low=Math.max(250000,Math.min(least,most*.5)),high=Math.min(most,Math.max(low*2.4,900000));
      const trial=await this.timeViews([low,high],signal);
      if(signal.aborted||this.failed)return;
      if(trial){
        pixels=affordable({low:{pixels:low,ms:trial.ms[0]},high:{pixels:high,ms:trial.ms[1]},js:trial.js,frame,least,most});
        base=startingLevel(trial.js,frame);
        // When submission alone already exceeds a frame, start one step lighter.
        // A calm spell can still bring it back to the normal CPU baseline.
        initial=trial.js>frame?SPAREST:base;
        note=trial.ms.map((ms,i)=>Math.round([low,high][i]/1000)+'k:'+ms.toFixed(1)).join(' ')+' js'+trial.js.toFixed(1);
      }
    }
    if(signal.aborted||this.failed)return;
    const kept=this.keptPixels(),first=this.firstPixels();
    this.governor=new SceneryGovernor({pixels:Math.round(Math.min(pixels,kept??first)),least,capped:!!this.frameCap,base,initial,
      recoverTo:Math.round(Math.min(pixels,Math.max(first,kept??0)))});
    this.pixelBudget=this.governor.pixels;
    this.startScenery(initial);
    this.root.dataset.sharpness=note+(kept?' kept '+Math.round(kept/1000)+'k':'')+' in '+Math.round(performance.now()-began)+'ms';
  }
  private startScenery(initial:number) {
    this.scenery=initial;this.reducedGraphics=initial>0;
    this.fit();
    if(initial){
      this.root.dataset.graphics=this.tier==='desktop'?'reduced':'eased-'+initial;
      this.hazeEase=1;this.glowEase=0;
      this.island!.frameScenery(this.camera.camera,this.walker!.pivot.position,false,initial,this.prefersReduced,true,true);
    }
  }
  /** The chip's time for a frame at each size: the mean of the dearer half of twelve views. Null when there was no time to look. */
  private async timeViews(sizes:readonly number[],signal:AbortSignal) {
    const island=this.island!,camera=this.camera.camera,gl=this.renderer!.getContext(),done=new Uint8Array(4);
    const eye=camera.position.clone(),facing=camera.quaternion.clone(),yaw=this.camera.yaw,home=this.walker!.pivot.position.clone();
    const turn=new T.Quaternion(),up=new T.Vector3(0,1,0),offset=new T.Vector3(),at=new T.Vector3(),from=eye.clone().sub(home);
    // The square, the harbour front and the market: the most to draw there is.
    const places=[[home.x,home.z],[146,252],[72,62]] as const,costs:number[][]=sizes.map(()=>[]);
    const began=performance.now();let js=0,sent=0;
    try{
      for(const [x,z] of places){
        at.set(x,ground(x,z)+.006,z);
        island.showChunks(x,z,false,true,at.y);
        for(let k=0;k<4;k++){
          // However late it is, half a circle is always looked at: a wrong guess would last the whole visit.
          const seen=costs[sizes.length-1].length;
          if(document.hidden||seen>=3&&(this.timeLeft()<600||performance.now()-began>3000)||seen>=1&&costs[0][seen-1]>200)return seen?answer():null;
          const angle=k/4*Math.PI*2;
          turn.setFromAxisAngle(up,angle);
          camera.position.copy(at).add(offset.copy(from).applyQuaternion(turn));
          camera.quaternion.copy(facing).premultiply(turn);camera.updateMatrixWorld();
          island.aim(yaw+angle);
          island.frameScenery(camera,at,false,0,this.prefersReduced);
          island.limitScenery(camera,this.deeds?.town.parts.town,this.renderer!.shadowMap.needsUpdate);
          try{
            // Alternate the order so consecutive views reuse the last render target. This also
            // shares first-draw allocation cost between the sizes instead of charging the larger one.
            for(let pass=0;pass<sizes.length;pass++){
              const i=seen%2?sizes.length-1-pass:pass;
              if(this.pixelBudget!==sizes[i]){this.pixelBudget=sizes[i];this.fit();}
              if(!pass){
                this.present(this.scene,camera);
                gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,done);
              }
              // The previous pass already drained the queue. Sync once after each timed pair.
              const a=performance.now();
              this.present(this.scene,camera);
              const b=performance.now();
              this.present(this.scene,camera);
              gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,done);
              costs[i].push((performance.now()-a)/2);js+=b-a;sent++;
            }
          }finally{island.restoreScenery();}
          await nextFrame(signal);
          if(signal.aborted||this.failed)return null;
        }
      }
      return answer();
    }finally{
      camera.position.copy(eye);camera.quaternion.copy(facing);camera.updateMatrixWorld();
      island.showChunks(home.x,home.z,false,true,home.y);island.aim(yaw);
    }
    function answer(){return {js:js/Math.max(1,sent),ms:costs.map(list=>{const dear=[...list].sort((a,b)=>b-a).slice(0,Math.ceil(list.length/2));return dear.reduce((a,b)=>a+b,0)/dear.length;})};}
  }
  /**
   * Every pupil is to be playing within 45 s of opening the coast, however slow the device or the line. The steps are
   * planned for 40, since on a slow device each runs over by a second or so; what is not ready by then follows behind.
   */
  private static readonly ENTER_BY=40000;
  private timeLeft(){return this.startedAt+Coast3dView.ENTER_BY-2500-performance.now();}
  /**
   * ?perf=cost: what each material costs on this very device, where the pet stands. A phone's graphics chip hides
   * surfaces behind others for free and pays dearly for cut-out leaves; a desktop card is the other way about, so only
   * the device itself can say. Each material is drawn flat in turn and the time it saves is its cost.
   */
  private measureCosts() {
    if(!this.renderer||!this.island)return;
    const renderer=this.renderer,island=this.island,camera=this.camera.camera;
    const gl=renderer.getContext(),pixel=new Uint8Array(4),plain=new T.MeshBasicMaterial({color:0x8a8a8a});
    const time=()=>{
      this.present(this.scene,camera);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      const from=performance.now();
      for(let i=0;i<3;i++)this.present(this.scene,camera);
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      return (performance.now()-from)/3;
    };
    const steady=()=>{const a=[time(),time(),time()].sort((x,y)=>x-y);return a[1];};
    const began=performance.now();
    island.limitScenery(camera,this.deeds?.town.parts.town,this.renderer!.shadowMap.needsUpdate);
    try{
      const groups=new Map<string,T.Mesh[]>();
      this.scene.traverse(o=>{
        if(!(o instanceof T.Mesh)||!o.visible||Array.isArray(o.material)||!o.layers.test(camera.layers))return;
        for(let p=o.parent;p;p=p.parent)if(!p.visible)return;
        const m=o.material as T.Material,key=(m.name||o.name||o.parent?.name||m.type).slice(0,16);
        const list=groups.get(key);if(list)list.push(o);else groups.set(key,[o]);
      });
      const base=steady(),rows:[string,number][]=[];
      for(const [key,list] of groups){
        const saved=list.map(o=>o.material);
        for(const o of list)o.material=plain;
        try{rows.push([key,base-steady()]);}finally{list.forEach((o,i)=>{o.material=saved[i];});}
      }
      rows.sort((a,b)=>b[1]-a[1]);
      this.root.dataset.costs=`all ${base.toFixed(1)}ms (${groups.size} kinds, ${((performance.now()-began)/1000).toFixed(0)}s): `
        +rows.slice(0,9).map(([k,ms])=>k+' '+ms.toFixed(1)).join(' · ');
    }finally{island.restoreScenery();plain.dispose();}
  }
  private fit() {
    const {clientWidth:w,clientHeight:h}=this.root;
    if(!w||!h)return;
    this.mapNeedsRender=true;
    this.mapPinSizes.clear();
    this.viewportHeight=h;
    this.classmates?.resize(w,h);
    if(this.renderer){
      const baseDpr=Math.min(devicePixelRatio||1,1.5)*(this.reducedGraphics?.83:1);
      // What the town is shaded at. On a tablet or phone with an upscaler the screen itself is drawn at its own
      // sharpness and the upscaler fills the difference.
      const shaded=this.tier==='desktop'
        ? (this.reducedGraphics?1150000:2073600)
        : (this.pixelBudget||650000);
      const area=w*h;
      // Keep the drawing buffer stable. In particular, never shrink the WebKit
      // canvas and change render targets in response to frame pressure.
      const cap=this.software?384000:this.memory>=4?900000:this.memory===3?1200000:this.memory===2?1900000:wideScreen()?2073600:this.phoneViewport?1500000:SHOW_MOST;
      // A phone's third pixel to the point cannot be told from two and a half at arm's length, and costs a third more
      // screen to fill, keep and cool.
      const dpr=this.upscaler
        ?Math.min(devicePixelRatio||1,wideScreen()?3:this.tier==='tablet'?1.5:2.5,Math.sqrt(cap/area))
        :Math.min(baseDpr,Math.sqrt(shaded/area));
      const size=this.renderer.getSize(this.displaySize);
      // An iPad or iPhone keeps its canvas through small changes (Safari's bars coming and going). Turned round, or
      // beside another app, it needs one of the new shape: the old one stretched to fit left a phone turned sideways
      // 1.4 pixels to the point across and 5 down. (Playwright's WebKit on Windows shows nothing after any such
      // change, whatever is done about it; Safari on these devices has always taken it.)
      const turned=!this.canvasShape||Math.abs(Math.log(w/h/this.canvasShape))>.12;
      if(turned||!appleTouchDevice()){
        if(size.x!==w||size.y!==h||this.renderer.getPixelRatio()!==dpr)this.renderer.setDrawingBufferSize(w,h,dpr);
        this.canvasShape=w/h;
      }
      if(this.upscaler){
        const cw=this.renderer.domElement.width,ch=this.renderer.domElement.height;
        const sw=Math.max(1,Math.floor(w*dpr)),sh=Math.max(1,Math.floor(h*dpr));
        const pixels=Math.min(cw*ch,sw*sh);
        const scale=Math.sqrt(Math.min(pixels,shaded)/(sw*sh));
        this.upscaler.setSize(Math.max(1,Math.round(sw*scale)),Math.max(1,Math.round(sh*scale)),cw,ch);
      }
    }
    this.camera.resize(w/h);this.aimMap();
  }
  private manualDirection():Point {
    let x=0,z=0;
    for(const e of this.held){x+=moves[e][0];z+=moves[e][1];}
    return this.held.size?unit(x,z):this.analog;
  }
  private routeDirection(here:Point):Point {
    while(this.queued.length && (dist(here,this.queued[0])<.31||this.occupied(here,this.queued[0])))this.queued.shift();
    const target=this.queued[0];
    if(target)return this.roundResidents(here,unit(target[0]-here[0],target[1]-here[1]),dist(here,target));
    if(this.target){this.root.dataset.arrived=this.target;this.target='';}
    return STILL;
  }
  /** A resident stopping to say hello may be standing on the very spot: near enough will do. */
  private occupied(here:Point,spot:Point) {
    return dist(here,spot)<1.7&&!!this.residents?.agents.some(a=>dist([a.x,a.z],spot)<a.radius+.75&&dist([a.x,a.z],here)<a.radius+.95);
  }
  /** Residents stop for a pet that comes near, so on a chosen route it is the pet that walks round them. */
  private roundResidents(here:Point,way:Point,far:number):Point {
    for(const a of this.residents?.agents??[]){
      const dx=a.x-here[0],dz=a.z-here[1],room=a.radius+.72,ahead=dx*way[0]+dz*way[1],aside=dx*way[1]-dz*way[0];
      if(ahead<-.1||ahead>room+1.1||ahead>far+room||Math.abs(aside)>room)continue;
      // Keep to whichever side is already nearer, more sharply the closer it gets.
      const side=aside>0?-1:1,lean=(1-Math.abs(aside)/room+.35)*(ahead<room+.25?2.4:1);
      return unit(way[0]+way[1]*side*lean,way[1]-way[0]*side*lean);
    }
    return way;
  }
  private roadDirection([x,z]:Point,direction:Point):Point {
    if(!direction[0]&&!direction[1])return STILL;
    if(this.realm)return direction;
    const road=nearestTrail(x,z);
    if(road.distance>=road.trail.width/2+1.6)return STILL;
    const a=road.trail.a.at,b=road.trail.b.at,heading=unit(b[0]-a[0],b[1]-a[1]);
    const overlap=heading[0]*direction[0]+heading[1]*direction[1];
    if(Math.abs(overlap)<.62*Math.hypot(...direction))return STILL;
    return overlap<0?[-heading[0],-heading[1]]:heading;
  }
  private setData(key:string,value:string) {
    if(this.lastDataset[key]===value)return;
    this.lastDataset[key]=value;
    this.root.dataset[key]=value;
  }
  private updateShadowBox(x:number,y:number,z:number,force=false) {
    // Genshin-style continuous shadow tracking: update in small texel-snapped steps
    // around the player so camera turns never trigger a shadow pass and static shadow
    // edges never swim, shimmer, or pop in across a sudden 14m jump.
    const coarse=this.tier!=='desktop';
    const dusk=SEA_VIEW.dusk.value;
    // The fade circle follows the pet every frame (genshin-npr.ts). Between redraws the pet may stray this far from
    // the map's centre, and the fade must still end inside the map: 4 m + 3 m of climb against 64 m and a .92 fade
    // on a computer, 6 m + 3 m against 54 m and .87 on a tablet.
    const threshold=coarse?6:4;
    let travel=Math.max(Math.hypot(x-this.shadowX,z-this.shadowZ)/threshold,Math.abs(y-this.shadowY)/3,Math.abs(dusk-this.shadowDusk)/.03);
    const pass=this.shadowPass!;
    if(force||travel>=2){
      // Somewhere else altogether: at once, and nothing to fade from.
      pass.cancel();
      this.moveShadowBox(x,y,z,coarse,dusk,travel>=2);
      this.shadowDirty=false;
      travel=0;
    }else if(pass.done){
      this.shadowFade!.take(pass.light);
      this.shadowX=this.passAt[0];this.shadowY=this.passAt[1];this.shadowZ=this.passAt[2];this.shadowDusk=this.passAt[3];
      setShadowLift(this.sun!.shadow.matrix,this.snowHere?1000:0);
      travel=Math.max(Math.hypot(x-this.shadowX,z-this.shadowZ)/threshold,Math.abs(y-this.shadowY)/3,Math.abs(dusk-this.shadowDusk)/.03);
      pass.cancel();
    }else if(!pass.busy&&!this.overview&&!this.shadowFade?.blending&&(travel>=SHADOW_AHEAD||this.shadowDirty)){
      // Refreshes requested by scenery and vehicles share a single pass, begun once the last blend is over: the map it
      // is drawn into is the one that has just faded out.
      this.beginShadowPass(x,y,z,coarse,dusk);
      this.shadowDirty=false;
    }
    const focus=this.shadowPoint.set(x,y,z).applyMatrix4(this.sun!.shadow.matrix);
    shadowFocus[0]=focus.x;shadowFocus[1]=focus.y;shadowFocus[2]=1;
    this.shadowFade?.step(performance.now(),x,y,z,travel/SHADOW_AHEAD);
  }
  /** Where the map being drawn out of sight has its middle, and the light it is drawn by. */
  private readonly passAt:[number,number,number,number]=[0,0,0,0];
  private beginShadowPass(x:number,y:number,z:number,coarse:boolean,dusk:number) {
    const pass=this.shadowPass!,island=this.island!,camera=this.camera.camera,layers=this.passLayers;
    this.passAt[0]=x;this.passAt[1]=y;this.passAt[2]=z;this.passAt[3]=dusk;
    this.poseSun(pass.light,x,y,z,coarse,dusk);
    // The sharp pet is drawn apart from the town and has a soft shadow of its own (view.ts, contactShadow).
    layers.mask=camera.layers.mask;if(this.upscaler)layers.disable(SHARP_LAYER);
    // The circle in which shadows show, drawn in while the scenery is thinned, and as far as the pet may stray from the
    // middle of this map before it has faded out under the next.
    const half=pass.light.shadow.camera.right,reach=Math.max(this.shadowReach,SHADOW_REACH[this.scenery]);
    this.passReach=reach;
    // Things left out for this camera alone still stand in the sun.
    const limited=!this.waterline!.under;
    if(limited)island.limitScenery(camera,this.deeds?.town.parts.town,true);
    try{pass.begin(this.shadowFade!.previous.shadow.map,layers,SHADOW_FADE[coarse?'compact':'desktop'][1]*half*reach+(coarse?16:12));}
    finally{if(limited)island.restoreScenery();}
    if(this.perfOn)this.perfShd++;
  }
  private readonly passLayers=new T.Layers();
  private passReach=1;
  private readonly shadowPoint=new T.Vector3();
  /** Draw the sun's shadows anew during play: the map they replace fades out under them (shadow-fade.ts). */
  private shadowDirty=false;
  private redrawShadows() {this.shadowDirty=true;}
  private moveShadowBox(x:number,y:number,z:number,coarse:boolean,dusk:number,jump:boolean) {
    // Kept before the box moves: the old map must keep the matrix it was drawn with.
    if(jump)this.shadowFade?.reset();
    else this.shadowFade?.hold(this.renderer!);
    this.shadowX=x;this.shadowY=y;this.shadowZ=z;this.shadowDusk=dusk;this.passReach=1;
    const sun=this.sun!;
    this.poseSun(sun,x,y,z,coarse,dusk);
    // three.js would refresh this matrix only while drawing the map; the fade needs it now, in the same frame.
    sun.shadow.updateMatrices(sun);
    setShadowLift(sun.shadow.matrix,this.snowHere?1000:0);
    this.renderer!.shadowMap.needsUpdate=true;
    if(this.perfOn)this.perfShd++;
  }
  private poseSun(sun:T.DirectionalLight,x:number,y:number,z:number,coarse:boolean,dusk:number) {
    const ox=coarse?44:56, oy=coarse?51:65, oz=coarse?21:26;
    // Lower sun elevation during golden-hour dusk for dramatic long sunset shadows.
    const lx=-ox*(1+.28*dusk), ly=oy*(1-.54*dusk), lz=oz*(1+.16*dusk);
    const sunDist=Math.hypot(lx,ly,lz);
    const dx=lx/sunDist, dy=ly/sunDist, dz=lz/sunDist;
    // Orthonormal light basis for exact shadow-map texel snapping (zero shadow crawl!).
    const rx=dz, rz=-dx, rLen=Math.hypot(rx,rz)||1;
    const rightX=rx/rLen, rightZ=rz/rLen;
    const upX=-dy*rightZ, upY=dx*rightZ-dz*rightX, upZ=dy*rightX;
    const cam=sun.shadow.camera;
    const texelWorld=(cam.right-cam.left)/Math.max(1,sun.shadow.mapSize.x);
    const u=Math.round((x*rightX+z*rightZ)/texelWorld)*texelWorld;
    const v=Math.round((x*upX+y*upY+z*upZ)/texelWorld)*texelWorld;
    const w=x*dx+y*dy+z*dz;
    const sx=rightX*u+upX*v+dx*w;
    const sy=upY*v+dy*w;
    const sz=rightZ*u+upZ*v+dz*w;
    sun.target.position.set(sx,sy,sz);
    sun.position.set(sx+lx,sy+ly,sz+lz);
    sun.target.updateMatrixWorld();
    sun.updateMatrixWorld();
  }
  // After the loading card's single collection, only examine newly added models.
  // Scanning the whole town again cost an extra frame even when nothing was left.
  private queuePictures(roots:T.Object3D[]) {
    if(!this.picturesCollected||this.abort.signal.aborted)return;
    for(const root of roots)for(const texture of texturesOf(root))this.warmQueue.add(texture);
  }
  private warmTextures(time:number,dt:number) {
    if(!this.allArtLoaded||time-this.openedAt<4000||dt>.025)return;
    this.warmQueue.step(this.renderer!);
  }
  /**
   * Judge every hardware path by actual frame intervals. The desktop post-process has two output sizes,
   * while compact devices change only their off-screen town target, keeping the WebKit canvas stable.
   */
  private govern(gapMs:number,now:number) {
    const governor=this.governor;
    if(!governor)return;
    const desktop=this.tier==='desktop',settled=!this.opening.size&&this.allArtLoaded&&!!this.deeds;
    const active=this.visualSpeed>.1&&!this.locked;
    if(governor.tick(gapMs,now,settled,this.frameWorkMs,active)){
      const resize=desktop?this.reducedGraphics!==(governor.level>0):this.pixelBudget!==governor.pixels;
      if(!desktop&&resize)this.pixelBudget=governor.pixels;
      this.scenery=governor.level;
      this.reducedGraphics=governor.level>0;
      this.root.dataset.graphics=desktop?(this.reducedGraphics?'reduced':'full'):(governor.level?'eased-'+governor.level:'compact');
      if(resize)this.fit();
    }
    const next=governor.takeRecommendation();
    if(next!==undefined)this.keepPixels(Math.min(this.pixelLimits().most,next));
  }
  private governor?:SceneryGovernor;
  private capProbe?:FrameCapProbe;
  /** Only the initial, off-screen sharpness trial needs exclusive access to the canvas. */
  private probing=false;
  /** 30 when the display itself is held to 30 frames a second (Low Power Mode); 0 otherwise. */
  private frameCap=0;
  /** How much of the scenery gives way for now: 0 nothing, 3 the most (governor.ts). */
  private scenery=0;
  private shadowReach=1;
  /** What earlier visits taught: the pixels this device keeps smooth once it is warm. */
  private pixelKey(){return 'moonbay-pixels-v1:'+this.tier+':'+screen.width+'x'+screen.height;}
  private keptPixels():number|undefined{try{const v=Number(localStorage.getItem(this.pixelKey()));return v>100000&&Number.isFinite(v)?v:undefined;}catch{return undefined;}}
  private keepPixels(pixels:number){try{localStorage.setItem(this.pixelKey(),String(Math.round(pixels)));}catch{/* private browsing: learnt anew each time */}}
  // Back pressure for drivers that accept many frames before blocking a draw.
  // Never wait on the CPU. Leave the simulation timestamp untouched on a retry.
  private readonly pendingFrames:WebGLSync[]=[];
  private gpuBusy(){
    if(!this.pendingFrames.length||!this.renderer)return false;
    const gl=this.renderer.getContext() as WebGL2RenderingContext;
    while(this.pendingFrames.length){
      const fence=this.pendingFrames[0];
      if(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)break;
      gl.deleteSync(fence);
      this.pendingFrames.shift();
    }
    return this.pendingFrames.length>=2;
  }
  private draw=(time:number)=>{
    try{this.renderFrame(time);}
    catch(error){
      if(this.abort.signal.aborted||this.failed)return;
      if(this.renderer?.getContext().isContextLost()){this.contextLost(error);return;}
      console.error('[moonbay frame]',error);
      if(!this.reopen('error',error))this.fail();
    }
  };
  private renderFrame(time:number){
    if(document.hidden||this.failed||this.abort.signal.aborted){audio.jet(0);audio.sled(0);audio.glide(0);audio.car(0);this.frame=0;return;}
    if(this.renderer?.getContext().isContextLost()){this.contextLost();return;}
    // The sharpness trial draws its own frames; one picture a frame, not two.
    if(this.probing){this.frame=requestAnimationFrame(this.draw);return;}
    if(this.capProbe&&!this.governor?.wantsProbe){this.capProbe.dispose();this.capProbe=undefined;}
    if((this.minFrameMs && this.last && time-this.last<this.minFrameMs)||(!this.overview&&this.gpuBusy())){
      this.frame=requestAnimationFrame(this.draw);
      return;
    }
    const perf=this.perfOn&&!this.overview&&this.root.dataset.ready==='true';
    const t0=performance.now();
    const gapMs=this.last?time-this.last:0;
    this.streamGap=gapMs;
    const dt=this.last?Math.max(0,Math.min(.10,gapMs/1000)):0;this.last=time;
    if(this.memory)this.sweepPictures(time);
    if(!this.overview&&dt>0&&time-this.openedAt>1200){
      this.govern(gapMs,time);
    }
    {
      this.chooseFloor(time);
      const realm=this.realm,driver=this.driver,play=this.play,mover=play?.mover,travel=driver??mover??this.walk!,start=travel.position(),canMove=!this.locked&&!this.overview&&!this.dialogueNpc&&!this.life?.holds&&!this.quests.isModalOpen();
      this.syncSnow(start);
      play?.update(time,dt,start,travel.motion(),canMove&&!this.ride,this.snowHere,canMove&&isSled(this.ride));
      // Getting on or off something leaves this frame's way of going to the next.
      if(play&&play.mover!==mover){this.frame=requestAnimationFrame(this.draw);return;}
      if(!realm)this.scanResidents(time,start.x,start.z);
      this.loadNearbyArt?.(time,start.x,start.z);
      const input=canMove?this.manualDirection():STILL;
      const manual=!!(input[0]||input[1]);
      const here:Point=[start.x,start.z];
      const course=manual?this.camera.groundDirection(input):canMove?this.routeDirection(here):STILL;
      // Recentring while deliberately walking backwards or strafing would turn
      // the input back towards itself. Follow roads on forward input or routes.
      const followRoad=travel.motion().speed>.20 && (!manual || input[1]<-.15&&-input[1]>=Math.abs(input[0])*.85);
      if(this.snowHere&&!isRobot(this.ride)){
        // With the hill rising behind it the camera looks down over it, or the slope would push it into the pet's back.
        const yaw=this.camera.yaw,far=7,rise=(this.floorAt(start.x+Math.sin(yaw)*far,start.z+Math.cos(yaw)*far)-start.y)/far;
        this.behind+=(Math.max(-.12,Math.min(.8,rise))-this.behind)*(1-Math.exp(-dt*3.2));
        // On the lift, from beside the cable and nearly level, rather than down along it.
        this.camera.settle(play?.onLift?.17:CAMERA.travelPitch+Math.atan(this.behind)*.82-(mover||driver?.04:0));
      } else if(!realm&&!this.ride)this.camera.frameTown(start.x,start.z,SPAWN);
      this.camera.turn(dt,followRoad&&!driver&&!mover?this.roadDirection(here,course):STILL,followRoad&&!driver&&!mover,this.prefersReduced);
      const gliding=driver instanceof Glider?driver:mover instanceof Glider?mover:undefined;
      // Just seated on a snowmobile, or rolling into a starting seat: round to behind it, looking where it will go.
      const settling=driver instanceof Glider&&isSled(this.ride)&&(play?.race.seated||time<this.boarded);
      if(driver instanceof Glider)this.camera.reach=settling?.84:1.32;
      if(settling)this.camera.chase(dt,driver.yaw,.34);
      else if((driver||mover)&&travel.motion().speed>.4&&!(gliding?gliding.backwards:(this.ride as Car|undefined)?.backwards))this.camera.chase(dt,travel.motion().heading+(play?.onLift?-.95-Math.PI:0),isRobot(this.ride)?1.1:play?.onLift?1.4:.62);
      // A place chosen on the map can be two minutes' stroll away: run until it is close.
      const farToGo=!manual&&!!this.target&&this.queued.length>0&&dist(here,this.queued[this.queued.length-1])>14;
      const wantRun=canMove&&!play?.rolling&&(this.isRunning()||farToGo)&&!!(manual||this.target);
      this.residents?.update(dt,{x:start.x,z:start.z},(id,nx,ny,nz)=>travel.moveDynamic(id,nx,ny,nz),this.prefersReduced);
      const nearNpc=this.overview||this.ride?null:this.residents?.findNearest(start.x,start.z,3.8,start.y);
      this.npcGap=nearNpc?.distance??Infinity;this.syncInteractButton(nearNpc?.id??null);
      this.syncRide(here,start.y,travel.motion().grounded);
      if(this.unparked.size)for(const ride of [...this.unparked])this.parkRide(ride);
      if(this.dialogueNpc && this.dialogueShownChars<this.dialogueFullText.length){
        this.dialogueCharAccum+=dt*44;
        const step=Math.floor(this.dialogueCharAccum);
        if(step>0){
          this.dialogueCharAccum-=step;
          this.dialogueShownChars=Math.min(this.dialogueFullText.length,this.dialogueShownChars+step);
          this.root.querySelector('.coast3d-dialogue-text')!.textContent=this.dialogueFullText.slice(0,this.dialogueShownChars);
        }
      }
      const flew=!!driver?.aloft;
      travel.step(dt,manual?this.camera.groundDirection(input):course,{run:wantRun,flyHold:canMove&&!play?.rolling&&this.isFlyHeld()});
      if(flew&&!driver!.aloft){if(!this.prefersReduced)this.quake=1.5;this.camera.settle(.16);}
      audio.jet(isRobot(this.ride)?this.ride.roar:0);if(driver&&isRobot(this.ride))this.camera.reach=driver.aloft?4.2:3.7;
      audio.sled(isSled(this.ride)?this.ride.riding?.12+gliding!.speed/17:0:0);audio.glide(mover instanceof Glider&&!mover.airborne?Math.min(1,mover.speed/15+mover.carve*.5):0);
      if(isSled(this.ride)&&gliding){
        const sled=this.ride;sled.lean=gliding.lean;sled.carve=gliding.carve;sled.airborne=gliding.airborne;
        if(gliding.landed>2.5){const at=gliding.position();this.snow!.spray?.throw(at.x,at.y,at.z,0,2,0,.26,Math.min(18,Math.round(gliding.landed*2.4)));audio.snow(.7);if(!this.prefersReduced)this.quake=Math.min(.8,gliding.landed*.1);}
        if(gliding.bumped>2)audio.snow(.9);
        gliding.landed=gliding.bumped=0;
      }
      const p=travel.sample(),{speed,heading,running,grounded,verticalSpeed,flying,flapping,floating}=travel.motion();
      this.syncFlyButton(flying,floating);
      const rawMoved=speed>.06;
      if(rawMoved)this.moveHold=.10;else this.moveHold=Math.max(0,this.moveHold-dt);
      const moved=rawMoved||(canMove&&(manual||!!this.target)&&this.moveHold>0);
      this.visualSpeed=!moved?0:this.visualSpeed?this.visualSpeed+(speed-this.visualSpeed)*(1-Math.exp(-dt*16)):speed;
      if(this.target && !this.overview && dt) {
        this.stall=moved?0:this.stall+dt;
        if(this.stall>1.5){
          this.cancelRoute();
          this.showStatusNote(this.t('路線受阻，請沿步道移動。','The route is blocked. Move along the path.'));
          setTimeout(()=>{if(!this.abort.signal.aborted)this.status.hidden=true;},1600);
        }
      }
      const support=travel.support(p);
      const rawGround=grounded?support.y:travel.groundUnder(p,realm||p.y>9?60:this.canFly?24:4.5);
      const groundFloor=realm?rawGround:this.island!.gazeboTread(p.x,visibleFoot(p.x,rawGround,p.z),p.z);
      const stepped=!realm&&onStairTread(p.x,rawGround,p.z)||Math.abs(groundFloor-rawGround)>.001;
      const level=grounded?(stepped?this.up:support.normal):this.up;
      this.leaning+=(this.leanGoal-this.leaning)*(1-Math.exp(-dt*9));
      // Leaning into a task: the pet tips its weight the way it faces.
      const targetNormal=Math.abs(this.leaning)<.01?level:{x:level.x+Math.sin(heading)*this.leaning,y:level.y,z:level.z+Math.cos(heading)*this.leaning};
      if(grounded && !this.wasGrounded)this.landSquash=1;
      this.wasGrounded=grounded;
      if(this.landSquash>0)this.landSquash=Math.max(0,this.landSquash-dt*5.4);
      const groundY=grounded?groundFloor:Math.min(p.y,groundFloor);
      const targetY=(grounded?groundFloor:Math.max(p.y,groundY))+.006;
      this.footY=this.footY===undefined||this.prefersReduced||gliding||mover||Math.abs(targetY-this.footY)>1.2
        ? targetY
        : this.footY+(targetY-this.footY)*(1-Math.exp(-dt*(grounded?18:42)));
      const shadowGroundY=realm?groundY:Math.max(groundY,.02);
      const airHeight=Math.max(0,(this.footY-.006)-shadowGroundY);
      this.floorNormal.set(targetNormal.x,targetNormal.y,targetNormal.z);
      if(this.prefersReduced)this.visualNormal.copy(this.floorNormal);
      else this.visualNormal.lerp(this.floorNormal,1-Math.exp(-dt*(grounded?9:14))).normalize();
      this.walker!.pivot.position.set(p.x,this.footY,p.z);
      const ride=this.ride;
      audio.car(ride?.kind==='car' && canMove ? Math.min(1,Math.abs(speed)/11) : 0);
      if(ride){
        ride.put(p.x,this.footY-(driver?.006:0),p.z,driver?heading:ride.yaw);ride.usedAt=time;
        this.rideSpeed=speed;
      }
      this.links.part(dt,this.camera.camera.position,p,this.camera.showing);
      this.petShadow!.visible=groundFloor>-100&&!floating&&!driver;
      this.petShadow!.position.set(p.x,shadowGroundY+.012,p.z).addScaledVector(this.visualNormal,.006);
      this.petShadow!.quaternion.setFromUnitVectors(this.up,this.visualNormal);
      const shadowShrink=flying?Math.max(.34,1-airHeight*.055):Math.max(.38,1-airHeight*.48);
      const shadowAlpha=flying?Math.max(.16,.85-airHeight*.055):Math.max(.22,1-airHeight*.65);
      this.petShadow!.scale.setScalar(.24*shadowShrink);
      (this.petShadow!.material as T.MeshBasicMaterial).opacity=shadowAlpha;
      const gait=ride||mover?'idle':flying||floating||realm?.water&&!grounded?'fly':!grounded?'jump':moved?(running?'run':'walk'):'idle';
      const walker=this.walker!;walker.pivot.rotation.z=0;
      const pace=walker.coastPace;
      const walkRate=gait==='walk'&&pace
        ? Math.min(walker.walkMax,speed/walker.strideSpeed)
        : Math.max(.45,Math.min(walker.walkMax,this.visualSpeed/walker.strideSpeed));
      const runRate=gait==='run'&&pace?.run ? Math.min(walker.runMax,speed/pace.run.strideSpeed) : gait==='run' ? Math.max(.9,Math.min(1.7,speed/3.8)) : undefined;
      walker.update(dt,moved,heading,walkRate,this.visualNormal,
        {gait,runRate,verticalSpeed,airHeight,landSquash:this.landSquash,flapping,horizontalSpeed:speed});
      const lift=driver&&isRobot(ride)?12.4:driver?.35:0;
      this.lift+=(lift-this.lift)*(this.prefersReduced?1:1-Math.exp(-dt*3.2));
      this.camera.follow(dt,{x:p.x,y:this.footY-.006+this.lift,z:p.z},travel.visibility,this.prefersReduced,this.island!.moonBounds);
      if(this.quake>.01){
        // Each footfall is felt: a short dip, soon over.
        this.quake*=Math.exp(-dt*7);this.camera.camera.position.y-=.20*this.quake*Math.abs(Math.sin(this.quake*9));this.camera.camera.updateMatrixWorld();
      }
      if(!ride)walker.pivot.scale.setScalar(mover&&'scale' in mover?mover.scale:1);
      if(mover)play!.draw(time,walker.pivot,{x:p.x,y:this.footY,z:p.z});else play?.draw(time,undefined,p);
      // Classmates first: their rides are put where they are now, then everything moves on by one frame.
      const maxClassmates=this.reducedGraphics||this.tier==='phone'?6:this.tier==='tablet'?8:12;
      this.classmates?.tick(time,dt,{x:p.x,y:this.footY,z:p.z,...(ride?{heading:driver?heading:ride.yaw,mode:driver?.aloft?1:0}:mover?{heading,mode:play!.onLift?3:2}:{})},this.overview?this.mapCamera:this.camera.camera,this.overview,maxClassmates,this.realm?.id??(this.snowHere?'snow':null));
      this.fleet!.update({dt,seconds:this.prefersReduced?0:time/1000,eye:this.overview?this.mapCamera.position:this.camera.camera.position,weak:this.reducedGraphics,reduced:this.prefersReduced},
        r=>r===ride?this.rideSpeed:typeof r.rider==='number'?this.mateSeats.get(r.rider)?.speed??0:0,!this.classmates?.online);
      if(ride){
        ride.seat(this.seat,coastWalkerHeight(this.options.definition.id));
        this.walker!.pivot.position.set(this.seat.x,this.seat.y,this.seat.z);this.walker!.pivot.scale.setScalar(this.seat.scale);
        if(isRobot(ride)&&ride.steps!==this.footfalls){this.footfalls=ride.steps;if(!this.prefersReduced)this.quake=1;}
      }
      const tPhys=perf?performance.now():0;
      this.snow?.step(dt);
      this.setData('snow',mover?play!.onLift?'lift':'skis':play?.race.active?'race':play?.race.seated?'seat':'');
      const area=realm??(driver&&p.y>SKY_FLOOR+1&&!overSnow(p.x,p.z)?this.layers.sky?.realm:undefined);
      const region=area?area.places.reduce((a,b)=>dist(a.at,here)<dist(b.at,here)?a:b):this.snowHere?this.snow!.nearest(p.x,p.z):district(here);
      if(this.root.dataset.district!==region.id||this.areaOf!==area){this.areaOf=area;this.root.dataset.district=region.id;this.root.querySelector('.moonbay-area strong')!.textContent=this.t(region.zh,region.en);}
      if(import.meta.env.DEV||import.meta.env.VITE_COAST3D_PREVIEW==='1') {
        this.setData('x',p.x.toFixed(2));
        this.setData('z',p.z.toFixed(2));
        this.setData('height',p.y.toFixed(2));
        this.setData('groundY',groundY.toFixed(2));
        this.setData('yaw',this.camera.yaw.toFixed(4));
        this.setData('pitch',this.camera.pitch.toFixed(4));
        this.setData('gait',flying?'Fly':!grounded?'Jump':moved?(running?'Run':'Walk'):'Idle');
        this.setData('walkRate',(runRate??walkRate).toFixed(2));
        const feet=(1-this.framing.set(p.x,p.y,p.z).project(this.camera.camera).y)/2;
        const top=(1-this.framing.set(p.x,p.y+1,p.z).project(this.camera.camera).y)/2;
        this.setData('projectedFeet',feet.toFixed(3));
        this.setData('projectedMetre',(feet-top).toFixed(3));
        this.setData('speed',speed.toFixed(2));
      }
      {
        this.island!.water.material.uniforms.clock.value=this.prefersReduced?0:time/1000;
        this.island!.fountain.clock.value=this.island!.water.material.uniforms.clock.value;
        this.island!.waterfall.clock.value=this.island!.water.material.uniforms.clock.value;
        this.island!.sky.clock.value=this.island!.water.material.uniforms.clock.value;
        for(const sails of this.island!.spinners)sails.rotation.z=.6-this.island!.water.material.uniforms.clock.value*.42;
      }
      const shouldRender=!this.overview||this.mapNeedsRender;
      if(shouldRender){
        this.compose(p,this.overview?this.mapCamera:this.camera.camera,time,dt);
        if(this.island!.group.visible){
          this.island!.showChunks(p.x,p.z,this.overview,false,p.y);
          this.island!.aim(this.camera.yaw);
        }
        this.updateShadowBox(p.x,p.y,p.z);
      }
      if(this.overview){
        const marker=this.root.querySelector<HTMLElement>('.coast3d-map-marker')!;
        this.framing.set(p.x,p.y,p.z).project(this.mapCamera);
        marker.style.left=50+this.framing.x*50+'%';
        marker.style.top=50-this.framing.y*50+'%';
        this.syncMapQuestPins();
      }
      else {
        if(!realm)this.island!.softenCanopies(this.camera.camera.position,this.walker!.pivot.position);
        this.updateCompass();
      }
      const activeCamera=this.overview?this.mapCamera:this.camera.camera;
      if(!realm&&!this.overview&&!this.quests.isModalOpen())this.lanterns?.update(time,dt,p,activeCamera);
      this.life?.score?.update(dt,{
        x:p.x,y:p.y,z:p.z,speed,gait,stepped,swimming:floating,flying:flying||!!driver?.aloft,
        district:region.id,special:area?.id??(this.snowHere?'snow':undefined),
        light:this.lightMode,focused:!canMove||!!play?.busy,fishing:this.life.casting
      });
      this.life?.update(dt,time,canMove&&!this.ride&&!play?.busy&&!realm&&!this.snowHere&&!floating);
      if(this.life)this.life.object.visible=!this.overview&&!realm&&!this.waterline!.under;
      this.syncDeeds(time,dt,p,activeCamera,canMove&&!this.ride&&!play?.busy);
      play?.name(p,activeCamera,this.overview||!this.snowHere);
      const tRen=perf?performance.now():0;
      if(shouldRender){
        const scene=this.scene,fog=scene.fog as T.FogExp2,haze=fog.density,wet=this.waterline!.under;
        this.island!.sky.mesh.visible=!this.overview&&!wet;
        this.island!.frameScenery(activeCamera,p,this.overview,this.software?1:this.scenery,this.prefersReduced,false,this.frameWorkMs>=12);
        // The circle of shadow round the pet draws in as the scenery thins, and out again: a tenth of it a second.
        const reach=SHADOW_REACH[this.scenery];
        // Wider than what the map now in use was drawn for: things further off must cast again.
        if(reach>this.passReach){this.passReach=reach;this.redrawShadows();}
        if(this.shadowReach!==reach){this.shadowReach+=Math.max(-dt*.1,Math.min(dt*.1,reach-this.shadowReach));setShadowReach(this.shadowReach);}
        // Haze thinned to nothing, not taken away: without any, every shader would have to be built anew.
        if(this.overview)fog.density=0;
        else if(!wet){
          this.island!.sky.mesh.position.set(activeCamera.position.x,activeCamera.position.y*.82,activeCamera.position.z);
          if(p.y<30&&!this.renderer!.shadowMap.needsUpdate)this.island!.fountain.update(this.renderer!,this.scene,activeCamera);
        }
        const island=this.island!;
        // A weak device thins the town with a little more haze near the ground. It comes and goes over a second or two
        // and gives way with the height, so that no height and no change of quality shows as a jump.
        this.hazeEase+=Math.max(-dt/1.6,Math.min(dt/1.6,(this.reducedGraphics?1:0)-this.hazeEase));
        // Afloat with the camera above the water the town is in full view, whichever floors are the pet's.
        if(!this.overview&&!wet){
          island.limitScenery(activeCamera,this.deeds?.town.parts.town,this.renderer!.shadowMap.needsUpdate);
          fog.density=haze+Math.max(0,.012-haze)*this.hazeEase*(1-T.MathUtils.smoothstep(activeCamera.position.y,22,40));
        }
        // The pet at the screen's own sharpness over the enlarged picture: in town and up in the sky, never under water
        // or on the map. In the sky the clouds, falls and flames are laid over it again, so they still veil it.
        if(this.upscaler){
          const sharp=this.sharpenPet(!this.overview&&!wet&&realm?.id!=='sea');
          const sheer=sharp&&realm?.id==='sky'&&this.upscaler.active&&this.marksPet;
          this.sharpenSheer(this.layers.sky?.realm.group,sheer);
          // The clouds laid over the pet are kept to the pet's own patch of the screen, so that a device which shades
          // before it tests the marks still shades only that patch.
          this.upscaler.sharpBox=sheer?this.petPatch(activeCamera):null;
          this.upscaler.sharpSky=sheer?this.layers.sky?.realm.group:undefined;
          this.upscaler.sharp=sharp;
        }
        try{
          // A computer's glow and grading come and go over a second or two when quality changes, never in one frame.
          this.glowEase+=Math.max(-dt/1.6,Math.min(dt/1.6,(this.reducedGraphics?0:1)-this.glowEase));
          if(!this.overview)this.shadowPass?.arm();
          this.present(scene,activeCamera);
        }
        finally{this.shadowPass?.disarm();island.restoreScenery();fog.density=haze;this.snow?.afterDraw();}
        if(this.governor?.wantsProbe&&!this.overview){
          const probe=this.capProbe??=new FrameCapProbe();
          const held=probe.afterFrame(this.renderer!.getContext() as WebGL2RenderingContext,gapMs,t0);
          if(held!==undefined){this.governor.settleCap(held);this.capProbe=undefined;}
        }
        if((this.post||this.software)&&!this.overview){
          const gl=this.renderer!.getContext() as WebGL2RenderingContext;
          const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
          if(fence)this.pendingFrames.push(fence);
        }
        // The overview camera is fixed. Its live markers are separate DOM elements.
        this.mapNeedsRender=false;
      }
      if(shouldRender&&!this.overview)this.warmTextures(time,dt);
      const tEnd=performance.now();
      if(shouldRender&&!this.overview){
        const work=tEnd-t0;
        if(this.tier==='desktop'&&!this.governor&&this.hiddenDrawMs.length<4)this.hiddenDrawMs.push(work);
        this.frameWorkMs+=.08*(work-this.frameWorkMs);
        this.governor?.submitted(work);
      }
      if(perf&&shouldRender){
        const history=this.frameHistory??=new FrameHistory();
        const submitted=this.renderer!.info.render;
        history.frame(time,this.root.dataset.district??'',p,submitted.calls,tEnd-t0,submitted.triangles);
        if(!this.perfLastReport)this.perfLastReport=time;
        else{
          this.perfRafMax=Math.max(this.perfRafMax,gapMs);
          this.perfFrames++;
          this.perfJsSum+=tEnd-t0;
          this.perfPhysSum+=tPhys-t0;
          this.perfRenSum+=tEnd-tRen;
        }
        const span=time-this.perfLastReport;
        if(span>=500 && this.perfEl){
          const fps=Math.round(this.perfFrames*1000/span);
          const js=(this.perfJsSum/this.perfFrames).toFixed(1);
          const ph=(this.perfPhysSum/this.perfFrames).toFixed(1);
          const rn=(this.perfRenSum/this.perfFrames).toFixed(1);
          const info=this.renderer!.info;
          const sec=Math.floor((tEnd-this.openedAt)/1000);
          const tag=(this.tier==='phone'?'ph':this.tier==='tablet'?'tb':'dk')+(this.reducedGraphics&&this.tier!=='desktop'?'r':'');
          const cw=this.renderer!.domElement.width, ch=this.renderer!.domElement.height;
          const up=this.upscaler?.active?` from ${this.upscaler.target.width}x${this.upscaler.target.height}`:'';
          const low=history.worst;
          const worst=low?` | low ${low.frames}fps ${low.district}@${low.x},${low.z} y${low.y} c${low.calls} ${Math.round(low.triangles/1000)}k js${low.work.toFixed(1)} gap${Math.round(low.maxGap)}ms`:'';
          const state=`ease ${this.scenery}/${this.governor?.worst??0}${this.governor?.held?' cap30':''}`;
          const sharp=this.root.dataset.sharpness?` | px ${Math.round(this.pixelBudget/1000)}k cuts ${this.governor?.cuts??0} | sharp ${this.root.dataset.sharpness}`:'';
          this.perfEl.textContent=`${tag} ${cw}x${ch}${up} ${sec}s ${fps}fps max${Math.round(this.perfRafMax)}ms${worst} | js${js}(p${ph} r${rn}) | c${info.render.calls} ${Math.round(info.render.triangles/1000)}k t${info.memory.textures} s${this.perfShd} ${state}${sharp}${this.root.dataset.costs?'\n'+this.root.dataset.costs:''}`;
          if(this.root.dataset.costs)this.perfEl.style.whiteSpace='pre';
          this.perfFrames=0;this.perfJsSum=0;this.perfPhysSum=0;this.perfRenSum=0;this.perfShd=0;this.perfRafMax=0;this.perfLastReport=time;
        }
      }
    }
    this.frame=requestAnimationFrame(this.draw);
  }
  destroy() {
    window.clearTimeout(this.retryTimer);
    this.warmQueue.clear();
    FADES.settle();
    Reflect.deleteProperty(window,'__moonbay3dFades');
    audio.jet(0);audio.sled(0);audio.glide(0);audio.car(0);
    if(this.noticeTimer){window.clearTimeout(this.noticeTimer);this.noticeTimer=0;}
    this.closeDialogue();
    this.quests.destroy();
    this.life?.dispose();this.life=undefined;
    this.deeds?.release();this.deeds=undefined;
    this.lanterns?.destroy();this.lanterns=undefined;
    this.classmates?.destroy();this.classmates=undefined;
    this.releaseBrowserLock?.();this.releaseBrowserLock=undefined;
    this.abort.abort();this.modelAbort.abort();this.residentAbort.abort();cancelAnimationFrame(this.frame);this.resize?.disconnect();
    for(const layer of Object.values(this.layers)){layer.npcs.release();layer.walk.release();layer.realm.release();}
    this.realm=undefined;this.walk=this.townWalk;
    this.play?.release();this.play=undefined;this.fleet?.release();this.city?.release();this.snow?.release();this.snow=undefined;this.links?.release();this.finishes?.release();this.finishes=undefined;if(this.ground)releaseGround(this.ground);this.ground=undefined;SEA_VIEW.ready.value=SEA_VIEW.clear.value=SEA_VIEW.dusk.value=SEA_VIEW.rain.value=SEA_VIEW.dark.value=0;
    this.walk?.release();this.island?.finish();releaseWalker(this.walker);
    if(this.petShadow)disposeGroup(this.petShadow);
    this.shadowPass?.dispose();this.shadowPass=undefined;this.sun?.shadow.dispose();this.shadowFade?.dispose();this.shadowFade=undefined;
    this.capProbe?.dispose();this.capProbe=undefined;
    if(this.renderer)for(const fence of this.pendingFrames)(this.renderer.getContext() as WebGL2RenderingContext).deleteSync(fence);
    this.pendingFrames.length=0;
    this.post?.dispose();this.post=undefined;
    this.upscaler?.dispose();this.upscaler=undefined;
    this.renderer?.dispose();
    if(this.renderer&&!this.renderer.getContext().isContextLost())this.renderer.forceContextLoss();
    this.scene.clear();this.root.replaceChildren();
    for(const key of Object.keys(this.root.dataset))delete this.root.dataset[key];
  }
}
