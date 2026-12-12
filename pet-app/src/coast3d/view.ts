import * as T from 'three';
import type { Locale, PetDefinition } from '../types';
import { canFlyPet, coastWalkerHeight, loadWalker } from '../coast/pet-model';
import { contactShadow, disposeGroup } from '../coast/scenery';
import { lockGameBrowserInteractions } from '../game/GameBrowserInteractions';
import { createPetWebGLRenderer, PetWebGLUnavailableError } from '../game/pet-webgl';
import { ASSETS, type AssetId } from './assets';
import { CoastClassmates } from './classmates';
import { CLASSMATE_LAYER } from './classmate-models';
import { detectDeviceTier, type DeviceTier } from './device';
import { BRIDGE_CHECKPOINTS, DISTRICTS, SPAWN, district, dist, ground, nearestTrail, nodes, onStairTread, route, visibleFoot, type Point } from './island';
import { CAMERA, FollowCamera } from './follow-camera';
import { createMovement, RUN_SPEED, WALK_SPEED } from './movement';
import { createModelFetch } from './model-fetch';
import { TRIAL_MODELS, type TrialModelId } from './trial-placements';
import { getNpcStory, type NpcStoryProfile } from './npc-stories';
import { CoastQuestController } from './quest-ui';
import { HarbourLanterns, LANTERN_PLACES, REACH } from './harbour-lanterns';
import type { ArtMaterials } from './terrain';
import { capArtTextures, capModelTextures, CLUTTER_LAYER, createIsland, DEFERRED_ISLAND_ASSETS, islandAssetDistance,
  lighting, OFFICIAL_ASSET_IDS, officialModels, overviewCamera, releaseTextureScratch, type Appearance, type LoadProgress } from './world';
import '../coast/coast.css';
import './view.css';

const moves:Record<string,Point>={KeyW:[0,-1],ArrowUp:[0,-1],KeyS:[0,1],ArrowDown:[0,1],
  KeyA:[-1,0],ArrowLeft:[-1,0],KeyD:[1,0],ArrowRight:[1,0]};
const cameraKeys:Record<string,readonly [yaw:number,pitch:number]>={KeyQ:[-.10,0],KeyE:[.10,0],PageUp:[0,-.09],PageDown:[0,.09]};
const COMPASS_DIRS:readonly [zh:string,en:string][]=[
  ['北','N'],['東北','NE'],['東','E'],['東南','SE'],['南','S'],['西南','SW'],['西','W'],['西北','NW'],
];
const STILL:Point=[0,0];
function unit(x:number,z:number):Point {const l=Math.hypot(x,z);return l>0?[x/l,z/l]:[0,0];}
const nextFrame=(signal:AbortSignal)=>new Promise<void>(resolve=>{
  if(signal.aborted||document.hidden){resolve();return;}
  let settled=false;
  const finish=()=>{if(!settled){settled=true;resolve();}};
  requestAnimationFrame(finish);
  setTimeout(finish,40);
});
const releaseWalker = (walker:Awaited<ReturnType<typeof loadWalker>>|undefined)=>{
  walker?.pivot.removeFromParent();walker?.release();
};

export class Coast3dView {
  private readonly scene=new T.Scene();
  private readonly camera=new FollowCamera();
  private readonly abort=new AbortController();
  private readonly modelAbort=new AbortController();
  private readonly residentAbort=new AbortController();
  private loadNearbyArt?: (time: number, x: number, z: number) => void;
  private residentLoader?:(area:string)=>Promise<void>;
  private readonly residentAreas=new Set<string>(['square']);
  private readonly residentRetryAt=new Map<string,number>();
  private loadingResidents=false;
  private nextResidentScan=0;
  private allArtLoaded=false;
  private pendingShadowRefresh=false;
  private readonly warmed=new WeakSet<T.Texture>();
  private readonly forgetTexture=(event:{target:T.Texture})=>{this.warmed.add(event.target);};
  private warmQueue:T.Texture[]=[];
  private warmDirty=true;
  private warmScanAt=0;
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
  private moveHold=0;
  private renderer?:T.WebGLRenderer;
  private sun?:T.DirectionalLight;
  private petShadow?:ReturnType<typeof contactShadow>;
  private island?: ReturnType<typeof createIsland>;
  private lanterns?: HarbourLanterns;
  private walker?: Awaited<ReturnType<typeof loadWalker>>;
  private walk?: ReturnType<typeof createMovement>;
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
  private shadowY=Infinity;
  private shadowZ=Infinity;
  private shadowLead=24;
  private tier:DeviceTier='desktop';
  private phoneViewport=false;
  private minFrameMs=0;
  private slowFrames=0;
  private reducedGraphics=false;
  private lastDataset:Record<string,string>={};
  private openedAt=0;
  private perfOn=new URLSearchParams(location.search).get('perf')==='1';
  private perfEl?:HTMLElement;
  private perfFrames=0;
  private perfLastReport=0;
  private perfJsSum=0;
  private perfPhysSum=0;
  private perfRenSum=0;
  private perfShd=0;
  private perfRafMax=0;
  private perfLastRaf=0;
  private runToggle=false;
  private sprintKey=false;
  private spaceHeld=false;
  private jumpButtonHeld=false;
  private readonly canFly:boolean;
  private wasFlying=false;
  private wasGrounded=true;
  private landSquash=0;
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
  private mapQuestKey='';

  constructor(
    private readonly root:HTMLElement,
    private readonly options:{
      locale:Locale;
      definition:PetDefinition;
      close:()=>void;
      retry?:()=>void;
      requireFinal?:boolean;
      className?:string;
      petId?:string;
      onQuestReward?:(reward:{coins:number;xp:number;evolved:boolean;balance:number})=>void;
    },
  ) {
    const t=(zh:string,en:string)=>this.t(zh,en);
    this.canFly=canFlyPet(options.definition.id);
    this.releaseBrowserLock=lockGameBrowserInteractions('coast-input-locked');
    root.className='moonbay moonbay-3d';
    if(this.canFly)root.dataset.canFly='true';
    root.innerHTML=`
      <div class="moonbay-world"></div>
      <div class="coast3d-classmate-labels" aria-hidden="true"></div>
      <div class="coast3d-classmate-map" aria-hidden="true" hidden></div>
      <div class="moonbay-hud">
        <div class="moonbay-area" aria-live="polite"><strong>${t('月灣廣場','Crescent Square')}</strong><small class="coast3d-classmate-count" hidden></small><small class="coast3d-guide" hidden></small><small class="coast3d-perf" hidden></small></div>
        <div class="moonbay-actions">
          <button type="button" data-coast="turn">${t('鏡頭回正','Reset camera')}</button>
          <button type="button" data-coast="map" aria-pressed="false">${t('全島地圖','Island map')}</button>
          <button type="button" data-coast="home">${t('回房間','My room')}</button>
        </div>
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
      <div class="coast3d-destinations" aria-label="${t('選擇目的地','Choose a destination')}" hidden>
        ${DISTRICTS.map(d=>`<button type="button" data-coast-place="${d.id}"><i style="--district:${d.tint}"></i>${this.t(d.zh,d.en)}</button>`).join('')}
      </div>
      <div class="coast3d-joystick" aria-label="${t('移動搖桿','Movement joystick')}" role="group" aria-hidden="true"><span></span></div>
      <div class="coast3d-controls" role="group" aria-label="${t('動作控制','Action controls')}">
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
      <p class="moonbay-hint"><span class="coast3d-hint-desktop">${this.canFly?t('方向鍵移動 · Shift 加速 · 空白鍵起飛／長按或連按拍翼滑翔 · F 與居民互動 · 拖曳轉鏡頭','Arrow keys to move · Shift boost · Hold/tap Space to flap & glide · F talk · Drag to look'):t('方向鍵移動 · Shift 跑步 · 空白鍵跳躍 · F 與居民互動 · 拖曳轉鏡頭','Arrow keys to move · Shift run · Space jump · F talk · Drag to look')}</span><span class="coast3d-hint-touch">${this.canFly?t('左邊滑動移動 · 右邊轉視角 · 長按或連按「飛翔」拍翼滑翔','Hold left to move · Drag right to look · Hold or tap Fly to flap & glide'):t('按住左邊滑動移動 · 右邊滑動控制視角 · 右下互動跑步跳躍','Hold left side to move · Drag right to look · Talk, Run & Jump on bottom right')}</span></p>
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
    this.compassDialEl=root.querySelector<HTMLElement>('.coast3d-compass-dial')??undefined;
    this.compassLabelEl=root.querySelector<HTMLElement>('.coast3d-compass-readout')??undefined;
    this.quests=new CoastQuestController(root,{
      locale:options.locale,
      className:options.className,
      petId:options.petId,
      onMarkersChange:markers=>this.island?.npcs.setQuestMarkers(markers),
      onModalToggle:(open,npcId)=>{
        if(open){this.closeDialogue();this.clearInput();this.cancelRoute();}
        this.island?.npcs.setTalking(open?npcId:null);
      },
      onOpenStory:npcId=>this.openDialogue(npcId),
      onRewardClaimed:reward=>this.options.onQuestReward?.(reward),
      onNotice:(text,ms)=>this.showStatusNote(text,ms??2600),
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
      this.phoneViewport=this.tier==='phone';
      this.minFrameMs=this.phoneViewport?11:0;
      const renderer=createPetWebGLRenderer(T.WebGLRenderer, {
        antialias:!this.phoneViewport && !(coarsePointer && (devicePixelRatio||1)>=2),
        alpha:false,
        powerPreference:coarsePointer?'default':'high-performance',
      });
      this.renderer=renderer;
      this.root.dataset.graphics=coarsePointer?'compact':'full';
      renderer.setPixelRatio(Math.min(devicePixelRatio||1,this.phoneViewport?1.75:coarsePointer?1.5:1.5));
      renderer.outputColorSpace=T.SRGBColorSpace;
      renderer.toneMapping=T.ACESFilmicToneMapping;
      renderer.toneMappingExposure=1.02;
      renderer.shadowMap.enabled=true;
      renderer.shadowMap.type=coarsePointer?T.PCFShadowMap:T.PCFSoftShadowMap;
      renderer.shadowMap.autoUpdate=false;
      this.camera.camera.layers.enable(CLUTTER_LAYER);
      this.camera.camera.layers.enable(CLASSMATE_LAYER);
      this.mapCamera.layers.enable(CLUTTER_LAYER);
      renderer.domElement.setAttribute('aria-label',this.t('完整 3D 海岸小鎮','Full 3D Moonbay Coast'));
      this.root.querySelector('.moonbay-world')!.append(renderer.domElement);
      renderer.domElement.addEventListener('webglcontextlost', e=>{
        e.preventDefault();
        this.fail(this.t('3D 畫面已中斷。','3D graphics were interrupted.'));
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
      const load=createModelFetch(this.modelAbort,coarsePointer?4:6,{compact:coarsePointer});
      const walkerTask=loadWalker(this.options.definition.id,coastWalkerHeight(this.options.definition.id),load,'CoastWalk').finally(()=>progress.step());
      const trials=sources?.then(module=>module.loadTrialModels(progress,load,
        placement=>eagerResidents||!placement.wander||placement.area==='square'))??Promise.resolve([]);
      const drafts=sources?.then(module=>module.loadSculptedModels(OFFICIAL_ASSET_IDS,progress,load))??Promise.resolve(new Map());
      const materials:Promise<ArtMaterials>=sources?.then(module=>module.loadArtMaterials(progress))??Promise.resolve({});
      const initialArt = officialModels(progress, load, id => !deferredArt.has(id));
      const [walker,assets,additions,sculpted,surfaces]=await Promise.allSettled([walkerTask,initialArt,trials,drafts,materials] as const);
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
      const maxAniso=Math.min(4,renderer.capabilities.getMaxAnisotropy());
      walker.value.pivot.traverse(node=>{
        if(!(node instanceof T.Mesh))return;
        for(const mat of Array.isArray(node.material)?node.material:[node.material]){
          if(!mat)continue;
          for(const val of Object.values(mat))if(val instanceof T.Texture){val.anisotropy=maxAniso;val.needsUpdate=true;}
        }
      });
      const maxTextureDim=this.phoneViewport?256:coarsePointer?384:1024;
      const stripSecondary=coarsePointer;
      for(const item of assets.value.values())capModelTextures(item.model,maxTextureDim,stripSecondary);
      for(const item of sculpted.value.values())capModelTextures(item.model,maxTextureDim,stripSecondary);
      for(const item of additions.value)capModelTextures(item.object,maxTextureDim,stripSecondary);
      if(coarsePointer)capArtTextures(surfaces.value,384);
      releaseTextureScratch();
      this.setProgress(75,this.t('正在建立島嶼地形與場景…','Building island & terrain…'));
      await nextFrame(signal);
      if(signal.aborted)return;
      this.island=createIsland(this.scene,assets.value,additions.value,sculpted.value,surfaces.value,deferredArt);
      this.lanterns=new HarbourLanterns(this.scene,this.prefersReduced);
      this.quests.attachLanterns(this.lanterns);
      this.quests.syncMarkers();
      const collisionSurfaces=[...this.island.pieces.map(p=>p.geometry),...this.island.structures];
      const radius=walker.value.radius;
      this.setProgress(82,this.t('正在建立移動與物理碰撞…','Building terrain physics…'));
      await nextFrame(signal);
      if(signal.aborted)return;
      // Match travel to the slower cadence so the planted paws still hold their position.
      const pace=walker.value.coastPace;
      const walkSpeed=pace ? Math.min(WALK_SPEED,walker.value.strideSpeed*pace.walkRate) : WALK_SPEED;
      const runSpeed=pace?.run ? Math.min(RUN_SPEED,pace.run.strideSpeed*pace.run.rate) : RUN_SPEED;
      this.walk=createMovement(collisionSurfaces,this.island.boxes,{radius,walkSpeed,runSpeed,canFly:this.canFly});
      const island = this.island, walk = this.walk;
      const bgConcurrency = coarsePointer ? 1 : 2;
      const loadBackground = createModelFetch(this.residentAbort,bgConcurrency,{failFast:false,compact:coarsePointer});
      const inFlightArt = new Set<AssetId>();
      let nextArtScan = 0;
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
          renderer.shadowMap.needsUpdate = true;
        }
        if (time < nextArtScan || this.locked || document.hidden || (!deferredArt.size && !downloadedArt.size)) {
          if (!deferredArt.size && !downloadedArt.size && !inFlightArt.size) this.allArtLoaded = true;
          return;
        }
        nextArtScan = time + (downloadedArt.size ? 220 : 180);
        const actors = [{x,z,radius}, ...island.npcs.agents];
        for (const [id,appearance] of downloadedArt) {
          if (!island.canDressAsset(id,actors)) continue;
          downloadedArt.delete(id);
          try {
            island.dressAsset(id,appearance,walk);
            this.root.dataset.models = String(Number(this.root.dataset.models) + 1);
            this.root.dataset.blenderModels = String(Number(this.root.dataset.blenderModels) + 1);
            island.showChunks(x,z,this.overview,true);
            this.warmDirty = true;
            if (!this.pendingShadowRefresh) this.lastStreamShadowAt = time;
            this.pendingShadowRefresh = true;
            this.mapNeedsRender = true;
          } catch (error) {
            disposeGroup(appearance.model);
            console.warn('[moonbay art]',error);
          }
          break;
        }
        if (!deferredArt.size && !downloadedArt.size && !inFlightArt.size) this.allArtLoaded = true;
        const streamAll = this.overview || (this.openedAt > 0 && time - this.openedAt >= fullStreamDelayMs);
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
            capModelTextures(appearance.model,maxTextureDim,stripSecondary);
            releaseTextureScratch();
            // Pre-upload textures in tiny 2-texture batches across frames so dressAsset never stalls WebGL.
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
              renderer.initTexture(tex);
              if (++uploaded % 2 === 0) await nextFrame(this.residentAbort.signal);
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
          for(const model of models)capModelTextures(model.object,maxTextureDim,stripSecondary);
          releaseTextureScratch();
          island.addResidents(models,walk.addObstacle);
          this.warmDirty=true;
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
          sun.position.copy(sun.target.position).add(focus?new T.Vector3(-28,63,38.5):new T.Vector3(-77,172,105));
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
          const simulated=createMovement(collisionSurfaces,island.boxes,{start,radius:.42});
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
        const run=(ends=['garden','market','observatory','marina','village','harbour','lighthouse-yard','windmill-yard','isle-quay-end','square'])=> {
          const walker=createMovement(collisionSurfaces,island.boxes,{radius});
          const report:Record<string,unknown>={};
          try {
            for(const end of ends) {
              const p=walker.position(), queue=route([p.x,p.z],end);
              let stalled=0,crossedWest=false,crossedEast=false;
              for(let i=0;i<6600 && queue.length;i++) {
                const here=walker.position(),aim=queue[0];
                const inside=([x0,x1,z0,z1]:readonly number[])=>here.x>x0&&here.x<x1&&here.z>z0&&here.z<z1;
                crossedWest=crossedWest||inside(BRIDGE_CHECKPOINTS.west);
                crossedEast=crossedEast||inside(BRIDGE_CHECKPOINTS.east);
                if(dist([here.x,here.z],aim)<.31)queue.shift();
                else if(walker.step(1/60,unit(aim[0]-here.x,aim[1]-here.z))>.001)stalled=0;
                else if(++stalled>85)break;
              }
              report[end]={arrived:!queue.length,position:walker.position(),blockedAt:queue[0],crossedWest,crossedEast};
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
        const questDebug=()=>({...this.quests.debugState(),lanterns:this.lanterns?.debug()});
        const nearestNode=(x:number,z:number)=>Object.keys(nodes).reduce((a,b)=>dist(nodes[a].at,[x,z])<dist(nodes[b].at,[x,z])?a:b);
        // Lanterns a pet walking straight from the nearest path cannot get under.
        const unreachable=()=>LANTERN_PLACES.filter(({x,z})=>{
          const {contact,finish}=probe(nodes[nearestNode(x,z)].at,[x,z]);
          return ![...contact.map(c=>c.at),finish].some(at=>dist([at.x,at.z],[x,z])<REACH-.25);
        });
        const position=()=>this.walk!.position(), go=(x:number,z:number)=>{const p=this.walk!.position(),near=nearestNode(x,z);this.cancelRoute();this.target='qa';this.queued=[...route([p.x,p.z],near),[x,z]];};
        Object.assign(window,{__moonbay3dPosition:position,__moonbay3dGo:go,__moonbay3dUnreachable:unreachable,__moonbay3dAudit:run,__moonbay3dTrialPlacements:trialPlacements,__moonbay3dCaptureArt:captureArt,
          __moonbay3dPhysicsProbe:probe,__moonbay3dFountainFrame:fountainFrame,__moonbay3dDrawBreakdown:drawBreakdown,
          __moonbay3dInteractNpc:interactNpc,__moonbay3dQuestDebug:questDebug});
        signal.addEventListener('abort',()=>{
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
          Reflect.deleteProperty(window,'__moonbay3dQuestDebug');
        },{once:true});
      }
      this.scene.add(walker.value.pivot);
      this.petShadow=contactShadow();
      this.petShadow.scale.setScalar(.24);
      this.scene.add(this.petShadow);
      this.sun=lighting(this.scene);
      this.shadowLead=coarsePointer?0:24;
      if(coarsePointer){
        this.sun.shadow.mapSize.set(512,512);
        Object.assign(this.sun.shadow.camera,{left:-44,right:44,top:44,bottom:-44,near:1,far:108});
        this.sun.shadow.camera.updateProjectionMatrix();
      }
      if(walker.value.companion) {
        const guide=this.root.querySelector<HTMLElement>('.coast3d-guide')!;
        guide.textContent=this.t('同行嚮導・金毛幼犬','Trail guide · Golden Pup');guide.hidden=false;
      }
      this.resize=new ResizeObserver(()=>this.fit());
      this.resize.observe(this.root);this.fit();
      const [sx,sz]=SPAWN, sy=ground(sx,sz);
      walker.value.pivot.position.set(sx,sy+.006,sz);
      this.camera.follow(1,{x:sx,y:sy,z:sz},this.walk.visibility,true,this.island.moonBounds);
      this.updateShadowBox(sx,sy,sz,true);
      this.setProgress(88,this.t('正在準備光影與水面著色…','Preparing lighting & water shaders…'));
      await nextFrame(signal);
      if(signal.aborted)return;
      this.island.showChunks(sx,sz,allArt&&!coarsePointer,true);
      await renderer.compileAsync(this.scene,this.camera.camera);
      if(signal.aborted||this.failed)return;
      if(!coarsePointer){
        this.setProgress(95,this.t('正在預熱噴泉倒影…','Warming fountain reflection…'));
        await nextFrame(signal);
        if(signal.aborted||this.failed)return;
        this.island.fountain.warm(renderer,this.scene);
      }
      if(this.island.showChunks(sx,sz,false,true))renderer.shadowMap.needsUpdate=true;
      if(signal.aborted)return;
      this.setProgress(100,this.t('載入完成！','Ready!'));
      this.status.hidden=true;
      this.root.dataset.ready='true';
      this.openedAt=performance.now();
      this.lastStreamShadowAt=this.openedAt;
      this.perfEl=this.root.querySelector<HTMLElement>('.coast3d-perf')!;
      if(this.perfOn)this.perfEl.hidden=false;
      this.draw(performance.now());
      const prepareRig=async(model:T.Object3D)=>{
        model.updateMatrixWorld(true);
        await renderer.compileAsync(model,this.camera.camera,this.scene);
        if(this.abort.signal.aborted)return;
        model.traverse(node=>{
          if(!(node instanceof T.Mesh))return;
          for(const mat of Array.isArray(node.material)?node.material:[node.material])
            for(const value of Object.values(mat))if(value instanceof T.Texture&&value.image)renderer.initTexture(value);
        });
      };
      this.classmates=new CoastClassmates(this.root,this.scene,this.options.locale,walker.value.peerSource,coarsePointer,prepareRig);
      this.classmates.onLights=detail=>this.quests.classLit(detail);
      this.classmates.setLocked(this.locked);
      this.classmates.start();
    }catch(error){
      if(!signal.aborted&&!this.failed){
        if(error instanceof PetWebGLUnavailableError){
          this.fail(this.t('這部裝置暫時無法開啟海岸小鎮的 3D 畫面。','3D graphics for Moonbay Coast are unavailable on this device.'));
        }else{console.error('[moonbay 3d]',error);this.fail();}
      }
    }finally{window.clearTimeout(downloadDeadline);}
  }
  private fail(message=this.t('海岸小鎮未能載入。','The coast could not load.')) {
    if(this.failed||this.abort.signal.aborted)return;
    this.failed=true;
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
  private isFlyHeld(){return this.canFly&&(this.spaceHeld||this.jumpButtonHeld);}
  private syncRunButton(){
    const btn=this.root.querySelector<HTMLButtonElement>('[data-coast="run"]');
    if(btn)btn.setAttribute('aria-pressed',String(this.isRunning()));
  }
  private syncFlyButton(flying:boolean){
    if(!this.canFly||this.wasFlying===flying)return;
    this.wasFlying=flying;
    const btn=this.root.querySelector<HTMLButtonElement>('[data-coast="jump"]');
    if(!btn)return;
    btn.dataset.flying=flying?'true':'false';
    const label=btn.querySelector('span');
    if(label)label.textContent=flying?this.t('拍翼','Flap'):this.t('飛翔','Fly');
  }
  private triggerJump(){
    if(this.locked||this.overview||this.dialogueNpc||this.quests.isModalOpen()||!this.walk)return;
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
    this.dialogueNpc=profile;
    this.dialogueChapter=cursor%profile.chapters.length;
    this.dialoguePage=0;
    this.clearInput();
    this.cancelRoute();
    this.island?.npcs.setTalking(npcId);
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
    this.island?.npcs.setTalking(null);
    delete this.root.dataset.dialogue;
    this.root.querySelector<HTMLElement>('.coast3d-dialogue')!.hidden=true;
  }
  private triggerInteract() {
    if(this.locked||this.overview||!this.walk||!this.island)return;
    if(this.quests.isModalOpen())return;
    if(this.dialogueNpc){this.advanceDialogue();return;}
    const p=this.walk.position();
    const near=this.island.npcs.findNearest(p.x,p.z,3.8);
    if(near){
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
      if(e.code==='ShiftLeft'||e.code==='ShiftRight'){this.sprintKey=true;this.syncRunButton();return;}
      if(e.code==='Escape') {
        if(this.quests.isModalOpen())this.quests.closeModal();
        else if(this.dialogueNpc)this.closeDialogue();
        else if(this.overview)this.setMap(false);
        else this.options.close();
      } else if(this.quests.isModalOpen()) {
        return;
      } else if(this.dialogueNpc && (e.code==='Space'||e.code==='Enter'||e.code==='KeyF')) {
        e.preventDefault();
        if(!e.repeat)this.advanceDialogue();
      } else if(!this.overview && !this.dialogueNpc && e.code==='KeyF') {
        e.preventDefault();
        if(!e.repeat)this.triggerInteract();
      } else if(!this.overview && !this.dialogueNpc && e.code==='Space') {
        const active=document.activeElement;
        if(active instanceof HTMLElement && active.matches('input,textarea,select,[data-coast="home"],[data-coast="map"],[data-coast-place]'))return;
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
    const stop=()=>{this.clearInput();this.last=0;this.slowFrames=0;};
    window.addEventListener('blur',stop,{signal});
    document.addEventListener('visibilitychange',()=>{
      stop();
      if(document.hidden){
        if(this.frame){cancelAnimationFrame(this.frame);this.frame=0;}
      } else if(this.root.dataset.ready && !this.frame && !this.failed && !this.abort.signal.aborted){
        this.mapNeedsRender=true;
        this.frame=requestAnimationFrame(this.draw);
      }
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
        this.perfFrames=0;this.perfLastReport=now;this.perfJsSum=0;this.perfPhysSum=0;this.perfRenSum=0;this.perfShd=0;this.perfRafMax=0;this.perfLastRaf=now;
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
      if(button?.dataset.coast==='map')this.setMap(!this.overview);
      if(button?.dataset.coast==='turn'){this.camera.reset();if(e.detail>0)button.blur();}
      const destination=button?.dataset.coastPlace||button?.dataset.coastQuestPlace;
      if(destination && this.overview){
        const p=this.walk.position();
        this.cancelRoute();this.target=destination;
        this.queued=route([p.x,p.z],destination);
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
    if(active){this.closeDialogue();this.quests.closeModal();}
    this.overview=active;this.mapNeedsRender=true;this.clearInput();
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
    const pins=this.quests.getMapPins();
    const key=pins.map(p=>`${p.npcId}:${p.kind}:${p.glyph}`).join('|');
    if(key!==this.mapQuestKey){
      this.mapQuestKey=key;
      layer.innerHTML=pins.map(p=>`
        <button type="button" class="coast3d-map-qpin coast3d-map-qpin-${p.kind}" data-coast-quest-place="${p.districtId}" data-map-npc="${p.npcId}">
          <span class="coast3d-map-qbadge">${p.glyph}</span>
          <span class="coast3d-map-qlabel">${this.t(p.label.zh,p.label.en)}</span>
        </button>
      `).join('');
    }
    if(!this.island)return;
    for(const el of layer.querySelectorAll<HTMLElement>('[data-map-npc]')){
      const npcId=el.dataset.mapNpc!;
      const agent=this.island.npcs.agents.find(a=>a.id===npcId);
      const placement=TRIAL_MODELS[npcId as TrialModelId];
      if(agent)this.framing.set(agent.x,agent.y+1.2,agent.z);
      else if(this.residentLoader&&placement)this.framing.set(placement.x,ground(placement.x,placement.z)+1.2,placement.z);
      else continue;
      this.framing.project(this.mapCamera);
      el.style.left=50+this.framing.x*50+'%';
      el.style.top=50-this.framing.y*50+'%';
    }
  }
  private scanResidents(time:number,x:number,z:number) {
    const load=this.residentLoader;
    if(!load||this.loadingResidents||this.locked||this.overview||time<this.nextResidentScan)return;
    this.nextResidentScan=time+450;
    const backgroundReady=this.allArtLoaded && this.openedAt>0 && time-this.openedAt>2800;
    let area='', nearest=backgroundReady?Infinity:65;
    for(const placement of Object.values(TRIAL_MODELS)){
      if(!('wander' in placement)||this.residentAreas.has(placement.area)||time<(this.residentRetryAt.get(placement.area)??0))continue;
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
  private fit() {
    const {clientWidth:w,clientHeight:h}=this.root;
    if(!w||!h)return;
    this.mapNeedsRender=true;
    if(this.renderer){
      const baseDpr=Math.min(devicePixelRatio||1,this.phoneViewport?1.65:1.5);
      const maxPixels=this.reducedGraphics
        ? (this.tier==='desktop'?1150000:370000)
        : this.phoneViewport?510000:this.tier==='tablet'?650000:2073600;
      const area=w*h;
      const dpr=area*baseDpr*baseDpr>maxPixels?Math.max(.55,Math.sqrt(maxPixels/area)):baseDpr;
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(w,h,false);
    }
    this.camera.resize(w/h);this.mapCamera=overviewCamera(w/h);
    this.mapCamera.layers.enable(CLUTTER_LAYER);
  }
  private manualDirection():Point {
    let x=0,z=0;
    for(const e of this.held){x+=moves[e][0];z+=moves[e][1];}
    return this.held.size?unit(x,z):this.analog;
  }
  private routeDirection(here:Point):Point {
    while(this.queued.length && dist(here,this.queued[0])<.31)this.queued.shift();
    const target=this.queued[0];
    if(target)return unit(target[0]-here[0],target[1]-here[1]);
    if(this.target){this.root.dataset.arrived=this.target;this.target='';}
    return STILL;
  }
  private roadDirection([x,z]:Point,direction:Point):Point {
    if(!direction[0]&&!direction[1])return STILL;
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
    const yaw=this.camera.yaw;
    const tx=this.shadowLead?x-Math.sin(yaw)*this.shadowLead:x;
    const tz=this.shadowLead?z-Math.cos(yaw)*this.shadowLead:z;
    const threshold=this.shadowLead===0?18:14;
    if(!force && Math.hypot(tx-this.shadowX,tz-this.shadowZ)<threshold && Math.abs(y-this.shadowY)<4)return;
    const sx=Math.round(tx), sy=Math.round(y), sz=Math.round(tz);
    this.shadowX=sx;this.shadowY=sy;this.shadowZ=sz;
    const coarse=this.shadowLead<=14;
    this.sun!.target.position.set(sx,sy,sz);
    this.sun!.position.set(sx-(coarse?24:28),sy+(coarse?54:63),sz+(coarse?33:38.5));
    this.sun!.target.updateMatrixWorld();
    this.sun!.updateMatrixWorld();
    this.renderer!.shadowMap.needsUpdate=true;
    if(this.perfOn)this.perfShd++;
  }
  // Upload every texture that is in the scene but not yet on the GPU, a little per
  // frame, so walking towards distant scenery never stalls on a first-sight upload.
  private warmTextures(time:number,dt:number) {
    // Wait until background streaming has finished, and never stack an upload on a frame that already ran long.
    if(!this.allArtLoaded||time-this.openedAt<4000||dt>.025)return;
    if(this.warmDirty && time>=this.warmScanAt){
      this.warmDirty=false;
      this.warmScanAt=time+1000;
      const queued=new Set(this.warmQueue);
      this.scene.traverse(node=>{
        if(!(node instanceof T.Mesh))return;
        for(const mat of Array.isArray(node.material)?node.material:[node.material]){
          if(!mat)continue;
          for(const value of Object.values(mat))
            if(value instanceof T.Texture && !this.warmed.has(value) && !queued.has(value)){
              queued.add(value);this.warmQueue.push(value);
              // A texture disposed while it waits (a classmate rig trimmed from memory) must not be re-uploaded.
              value.addEventListener('dispose',this.forgetTexture);
            }
        }
      });
    }
    if(!this.warmQueue.length)return;
    const coarse=this.tier!=='desktop';
    const deadline=performance.now()+(coarse?2:4);
    do {
      const texture=this.warmQueue.shift()!;
      texture.removeEventListener('dispose',this.forgetTexture);
      if(this.warmed.has(texture))continue;
      this.warmed.add(texture);
      if(texture.image)this.renderer!.initTexture(texture);
    } while(this.warmQueue.length && !coarse && performance.now()<deadline);
  }
  private draw=(time:number)=>{
    if(document.hidden||this.failed){this.frame=0;return;}
    if(this.minFrameMs && this.last && time-this.last<this.minFrameMs){
      this.frame=requestAnimationFrame(this.draw);
      return;
    }
    const perf=this.perfOn;
    const t0=perf?performance.now():0;
    if(perf){
      if(this.perfLastRaf)this.perfRafMax=Math.max(this.perfRafMax,t0-this.perfLastRaf);
      this.perfLastRaf=t0;
    }
    const dt=this.last?Math.max(0,Math.min(.10,(time-this.last)/1000)):0;this.last=time;
    if(!this.reducedGraphics&&time-this.openedAt>(this.tier==='desktop'?2500:1200)){
      const slowCutoff=this.tier==='desktop'?.036:.043;
      const slowLimit=this.tier==='desktop'?24:12;
      this.slowFrames=dt>slowCutoff?this.slowFrames+1:Math.max(0,this.slowFrames-2);
      if(this.slowFrames>=slowLimit){
        this.reducedGraphics=true;
        this.root.dataset.graphics='reduced';
        if(this.tier==='desktop'){
          this.renderer!.shadowMap.type=T.PCFShadowMap;
          this.renderer!.shadowMap.needsUpdate=true;
        } else {
          this.renderer!.shadowMap.enabled=false;
        }
        this.fit();
      }
    }
    {
      const travel=this.walk!,start=travel.position(),canMove=!this.locked&&!this.overview&&!this.dialogueNpc&&!this.quests.isModalOpen();
      this.scanResidents(time,start.x,start.z);
      this.loadNearbyArt?.(time,start.x,start.z);
      const input=canMove?this.manualDirection():STILL;
      const manual=!!(input[0]||input[1]);
      const here:Point=[start.x,start.z];
      const course=manual?this.camera.groundDirection(input):canMove?this.routeDirection(here):STILL;
      // Recentring while deliberately walking backwards or strafing would turn
      // the input back towards itself. Follow roads on forward input or routes.
      const followRoad=travel.motion().speed>.20 && (!manual || input[1]<-.15&&-input[1]>=Math.abs(input[0])*.85);
      this.camera.turn(dt,followRoad?this.roadDirection(here,course):STILL,followRoad,this.prefersReduced);
      // A place chosen on the map can be two minutes' stroll away: run until it is close.
      const farToGo=!manual&&!!this.target&&this.queued.length>0&&dist(here,this.queued[this.queued.length-1])>14;
      const wantRun=canMove&&(this.isRunning()||farToGo)&&!!(manual||this.target);
      this.island!.npcs.update(dt,{x:start.x,z:start.z},(id,nx,ny,nz)=>travel.moveDynamic(id,nx,ny,nz),this.prefersReduced);
      const nearNpc=this.overview?null:this.island!.npcs.findNearest(start.x,start.z,3.8);
      this.syncInteractButton(nearNpc?.id??null);
      if(this.dialogueNpc && this.dialogueShownChars<this.dialogueFullText.length){
        this.dialogueCharAccum+=dt*44;
        const step=Math.floor(this.dialogueCharAccum);
        if(step>0){
          this.dialogueCharAccum-=step;
          this.dialogueShownChars=Math.min(this.dialogueFullText.length,this.dialogueShownChars+step);
          this.root.querySelector('.coast3d-dialogue-text')!.textContent=this.dialogueFullText.slice(0,this.dialogueShownChars);
        }
      }
      travel.step(dt,manual?this.camera.groundDirection(input):course,{run:wantRun,flyHold:canMove&&this.isFlyHeld()});
      const p=travel.sample(),{speed,heading,running,grounded,verticalSpeed,flying,flapping}=travel.motion();
      this.syncFlyButton(flying);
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
      const rawGround=grounded?support.y:travel.groundUnder(p,this.canFly?24:4.5);
      const groundFloor=this.island!.gazeboTread(p.x,visibleFoot(p.x,rawGround,p.z),p.z);
      const stepped=onStairTread(p.x,rawGround,p.z)||Math.abs(groundFloor-rawGround)>.001;
      const targetNormal=grounded?(stepped?this.up:support.normal):this.up;
      if(grounded && !this.wasGrounded)this.landSquash=1;
      this.wasGrounded=grounded;
      if(this.landSquash>0)this.landSquash=Math.max(0,this.landSquash-dt*5.4);
      const groundY=grounded?groundFloor:Math.min(p.y,groundFloor);
      const targetY=(grounded?groundFloor:Math.max(p.y,groundY))+.006;
      this.footY=this.footY===undefined||this.prefersReduced||Math.abs(targetY-this.footY)>1.2
        ? targetY
        : this.footY+(targetY-this.footY)*(1-Math.exp(-dt*(grounded?18:42)));
      const shadowGroundY=Math.max(groundY,.02);
      const airHeight=Math.max(0,(this.footY-.006)-shadowGroundY);
      this.floorNormal.set(targetNormal.x,targetNormal.y,targetNormal.z);
      if(this.prefersReduced)this.visualNormal.copy(this.floorNormal);
      else this.visualNormal.lerp(this.floorNormal,1-Math.exp(-dt*(grounded?9:14))).normalize();
      this.walker!.pivot.position.set(p.x,this.footY,p.z);
      this.petShadow!.position.set(p.x,shadowGroundY+.012,p.z).addScaledVector(this.visualNormal,.006);
      this.petShadow!.quaternion.setFromUnitVectors(this.up,this.visualNormal);
      const shadowShrink=flying?Math.max(.34,1-airHeight*.055):Math.max(.38,1-airHeight*.48);
      const shadowAlpha=flying?Math.max(.16,.85-airHeight*.055):Math.max(.22,1-airHeight*.65);
      this.petShadow!.scale.setScalar(.24*shadowShrink);
      (this.petShadow!.material as T.MeshBasicMaterial).opacity=shadowAlpha;
      const gait=flying?'fly':!grounded?'jump':moved?(running?'run':'walk'):'idle';
      const walker=this.walker!;
      const pace=walker.coastPace;
      const walkRate=gait==='walk'&&pace
        ? Math.min(pace.walkRate,speed/walker.strideSpeed)
        : Math.max(.45,Math.min(2.0,this.visualSpeed/walker.strideSpeed));
      const runRate=gait==='run'&&pace?.run ? Math.min(pace.run.rate,speed/pace.run.strideSpeed) : undefined;
      walker.update(dt,moved,heading,walkRate,this.visualNormal,
        {gait,runRate,verticalSpeed,airHeight,landSquash:this.landSquash,flapping,horizontalSpeed:speed});
      this.camera.follow(dt,{x:p.x,y:this.footY-.006,z:p.z},travel.visibility,this.prefersReduced,this.island!.moonBounds);
      const tPhys=perf?performance.now():0;
      const region=district(here);
      if(this.root.dataset.district!==region.id){this.root.dataset.district=region.id;this.root.querySelector('.moonbay-area strong')!.textContent=this.t(region.zh,region.en);}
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
      this.island!.water.material.uniforms.clock.value=this.prefersReduced?0:time/1000;
      this.island!.fountain.clock.value=this.island!.water.material.uniforms.clock.value;
      this.island!.waterfall.clock.value=this.island!.water.material.uniforms.clock.value;
      this.island!.sky.clock.value=this.island!.water.material.uniforms.clock.value;
      for(const sails of this.island!.spinners)sails.rotation.z=.6-this.island!.water.material.uniforms.clock.value*.42;
      const shouldRender=!this.overview||this.mapNeedsRender;
      if(shouldRender){
        this.island!.showChunks(p.x,p.z,this.overview);
        this.island!.aim(this.camera.yaw);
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
        this.island!.softenCanopies(this.camera.camera.position,this.walker!.pivot.position);
        this.updateCompass();
      }
      const activeCamera=this.overview?this.mapCamera:this.camera.camera;
      if(!this.overview&&!this.quests.isModalOpen())this.lanterns?.update(time,dt,p,activeCamera);
      const maxClassmates=this.reducedGraphics||this.tier==='phone'?6:this.tier==='tablet'?8:12;
      this.classmates?.tick(time,dt,{x:p.x,y:this.footY,z:p.z},activeCamera,this.overview,maxClassmates);
      const tRen=perf?performance.now():0;
      if(shouldRender){
        const fog=this.scene.fog;
        this.island!.sky.mesh.visible=!this.overview;
        if(this.overview)this.scene.fog=null;
        else {
          this.island!.sky.mesh.position.set(activeCamera.position.x,0,activeCamera.position.z);
          this.island!.fountain.update(this.renderer!,this.scene,activeCamera);
        }
        this.renderer!.render(this.scene,activeCamera);
        this.scene.fog=fog;
        // The overview camera is fixed. Its live markers are separate DOM elements.
        this.mapNeedsRender=false;
      }
      if(shouldRender&&!this.overview)this.warmTextures(time,dt);
      if(perf){
        const tEnd=performance.now();
        this.perfFrames++;
        this.perfJsSum+=tEnd-t0;
        this.perfPhysSum+=tPhys-t0;
        this.perfRenSum+=tEnd-tRen;
        if(!this.perfLastReport)this.perfLastReport=tEnd;
        const span=tEnd-this.perfLastReport;
        if(span>=500 && this.perfEl){
          const fps=Math.round(this.perfFrames*1000/span);
          const js=(this.perfJsSum/this.perfFrames).toFixed(1);
          const ph=(this.perfPhysSum/this.perfFrames).toFixed(1);
          const rn=(this.perfRenSum/this.perfFrames).toFixed(1);
          const info=this.renderer!.info;
          const sec=Math.floor((tEnd-this.openedAt)/1000);
          const tag=this.tier==='phone'?'ph':this.tier==='tablet'?'tb':'dk';
          const cw=this.renderer!.domElement.width, ch=this.renderer!.domElement.height;
          this.perfEl.textContent=`${tag} ${cw}x${ch} ${sec}s ${fps}fps max${Math.round(this.perfRafMax)}ms | js${js}(p${ph} r${rn}) | c${shouldRender?info.render.calls:0} ${shouldRender?Math.round(info.render.triangles/1000):0}k t${info.memory.textures} s${this.perfShd}`;
          this.perfFrames=0;this.perfJsSum=0;this.perfPhysSum=0;this.perfRenSum=0;this.perfShd=0;this.perfRafMax=0;this.perfLastReport=tEnd;
        }
      }
    }
    this.frame=requestAnimationFrame(this.draw);
  };
  destroy() {
    if(this.noticeTimer){window.clearTimeout(this.noticeTimer);this.noticeTimer=0;}
    this.closeDialogue();
    this.quests.destroy();
    this.lanterns?.destroy();this.lanterns=undefined;
    this.classmates?.destroy();this.classmates=undefined;
    this.releaseBrowserLock?.();this.releaseBrowserLock=undefined;
    this.abort.abort();this.modelAbort.abort();this.residentAbort.abort();cancelAnimationFrame(this.frame);this.resize?.disconnect();
    this.walk?.release();this.island?.finish();releaseWalker(this.walker);
    if(this.petShadow)disposeGroup(this.petShadow);
    this.sun?.shadow.dispose();
    this.renderer?.dispose();this.renderer?.forceContextLoss();
    this.scene.clear();this.root.replaceChildren();
    for(const key of Object.keys(this.root.dataset))delete this.root.dataset[key];
  }
}
