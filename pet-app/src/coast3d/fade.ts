import * as T from 'three';

/**
 * One look giving way to another without a jump, the way open worlds hide their changes of detail: for a moment both
 * are drawn, each through a screen door of the pixels the other leaves out, and the share of pixels moves from one
 * to the other. Outside those moments every material is its usual opaque self, so nothing costs more while nothing
 * changes, and a weak iPad keeps its hidden-surface savings (a shader that can discard loses them).
 */
export const SWAP_SECONDS=.7;

// A 4x4 Bayer screen door, the fine even weave the town's other dissolves use: a half-open door reads as a soft blend,
// and enlarged on a tablet it stays a weave rather than turning into streaks.
const NOISE='float doorB2(vec2 a){return fract(dot(a,vec2(.5,a.y*.75)));}float doorNoise(vec2 p){vec2 a=mod(floor(p),4.);return doorB2(floor(a*.5))*.25+doorB2(a);}';
/**
 * doorLink.x is the share shown, doorLink.y the side. Side 0 keeps the pixels whose noise lies below the share, side 1
 * the ones above one less the share: two looks on opposite sides with shares adding to one never meet and leave no hole.
 */
const CUT='{float doorN=doorNoise(gl_FragCoord.xy);if(doorLink.y>.5?doorN<1.-doorLink.x:doorN>=doorLink.x)discard;}';

type Link={value:T.Vector2};
const usable=(m:T.Material)=>!(m as T.ShaderMaterial).isShaderMaterial&&!(m as T.PointsMaterial).isPointsMaterial&&!(m as T.LineBasicMaterial).isLineBasicMaterial&&!(m as T.SpriteMaterial).isSpriteMaterial;

/** A copy of `source` that is drawn only through its door, the door read from `link` or from each instance. */
function withDoor(source:T.Material, link:Link|null):T.Material|null {
  if(!usable(source))return null;
  let material:T.Material;
  try{material=source.clone();}catch{return null;}
  const defines=(source as T.Material&{defines?:Record<string,unknown>}).defines;
  if(defines)(material as T.Material&{defines?:Record<string,unknown>}).defines={...defines};
  const base=source.onBeforeCompile, baseKey=source.customProgramCacheKey();
  material.onBeforeCompile=(shader,renderer)=>{
    base.call(material,shader,renderer);
    if(link){
      shader.uniforms.doorLink=link;
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform vec2 doorLink;\n'+NOISE);
    } else {
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 door; varying vec2 vDoor;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvDoor=door;');
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vDoor;\n#define doorLink vDoor\n'+NOISE);
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n'+CUT);
  };
  material.customProgramCacheKey=()=>baseKey+(link?'|door':'|door-i');
  return material;
}

/** One copy per material that stays for good: it keeps the door's shader built from the loading screen on. */
const standing=new WeakMap<T.Material,T.Material|null>();
function stand(source:T.Material) {
  let door=standing.get(source);
  if(door===undefined){door=withDoor(source,{value:new T.Vector2(1,0)});standing.set(source,door);}
  return door;
}
/** Materials whose door was built behind the loading screen; any other one is left as it is rather than built mid-play. */
const prepared=new WeakSet<T.Material>();
/** Names of materials a fade met unprepared, for the preview build's checks. */
export const unprepared=new Set<string>();

const instanced=new WeakMap<T.Material,T.Material>();
/** The material for instances drawn through their own doors: each instance carries a `door` (share, side) attribute. */
export function instanceDoor(source:T.Material) {
  let door=instanced.get(source);
  if(!door){door=withDoor(source,null)??source;instanced.set(source,door);}
  return door;
}

const meshesOf=(root:T.Object3D)=>{
  const list:T.Mesh[]=[];
  root.traverse(node=>{if((node as T.Mesh).isMesh)list.push(node as T.Mesh);});
  return list;
};

/**
 * Dress everything under `roots` in its door materials until the returned function is called, so that a compile or a
 * drawing behind the loading screen builds those shaders too and no fade has to build one while somebody plays.
 */
export function dressInDoors(roots:Iterable<T.Object3D>) {
  const back:[T.Mesh,T.Material|T.Material[]][]=[];
  for(const root of roots)for(const mesh of meshesOf(root)){
    const list=Array.isArray(mesh.material)?mesh.material:[mesh.material];
    const doors=list.map(m=>{const door=stand(m);if(door)prepared.add(m);return door??m;});
    if(doors.every((d,i)=>d===list[i]))continue;
    back.push([mesh,mesh.material]);
    mesh.material=Array.isArray(mesh.material)?doors:doors[0];
  }
  return ()=>{for(const [mesh,material] of back)mesh.material=material;};
}

type Run={object:T.Object3D;share:number;to:0|1;seconds:number;link:Link;swaps:[T.Mesh,T.Material|T.Material[]][];made:T.Material[]};

/** Whole things (a house, a tile of houses, the sky city) shown and hidden through a door over SWAP_SECONDS. */
export class Fades {
  private readonly runs=new Map<T.Object3D,Run>();
  /** Whether anything is part way, so a caller can skip work when nothing moves. */
  get busy(){return this.runs.size>0;}
  /** Shown, or on the way to being shown. */
  shows(object:T.Object3D){const run=this.runs.get(object);return run?run.to===1:object.visible;}
  /** How much of it shows, 0 to 1, as drawn. */
  share(object:T.Object3D){const run=this.runs.get(object);return run?run.link.value.x:object.visible?1:0;}
  /**
   * Show or hide `object` softly. Two things swapped for one another must use opposite sides and be set in the same
   * frame; `now` changes it at once (the map, a jump to another place).
   */
  set(object:T.Object3D, show:boolean, side:0|1=0, now=false, seconds=SWAP_SECONDS) {
    const run=this.runs.get(object);
    if(run){
      if(now)this.end(run,show);
      else run.to=show?1:0;
      return;
    }
    if(object.visible===show)return;
    if(now){object.visible=show;return;}
    const link={value:new T.Vector2(show?0:1,side)}, made=new Map<T.Material,T.Material>(), swaps:Run['swaps']=[];
    for(const mesh of meshesOf(object)){
      const list=Array.isArray(mesh.material)?mesh.material:[mesh.material];
      const doors=list.map(m=>{
        let door=made.get(m);
        if(door===undefined){
          // Only once its shader is waiting: otherwise the fade would build one in the middle of play.
          door=prepared.has(m)?withDoor(m,link)??m:m;
          if(door===m&&usable(m))unprepared.add(m.name||m.type);
          made.set(m,door);
        }
        return door;
      });
      if(doors.every((d,i)=>d===list[i]))continue;
      swaps.push([mesh,mesh.material]);
      mesh.material=Array.isArray(mesh.material)?doors:doors[0];
    }
    // Nothing of it has a door ready (the sparest devices build none for scenery): change it at once rather than show both.
    if(!swaps.length){object.visible=show;return;}
    object.visible=true;
    this.runs.set(object,{object,share:show?0:1,to:show?1:0,seconds,link,swaps,made:[...made].filter(([m,d])=>m!==d).map(([,d])=>d)});
  }
  update(dt:number) {
    if(!this.runs.size)return;
    const time=Math.min(1,Math.max(0,dt));
    for(const run of [...this.runs.values()]){
      const step=time/run.seconds;
      run.share=run.to?Math.min(1,run.share+step):Math.max(0,run.share-step);
      const s=run.share;run.link.value.x=s*s*(3-2*s);
      if(s===run.to)this.end(run,run.to===1);
    }
  }
  /** Finish every fade at once. */
  settle(){for(const run of [...this.runs.values()])this.end(run,run.to===1);}
  private end(run:Run,show:boolean) {
    for(const [mesh,material] of run.swaps)mesh.material=material;
    for(const m of run.made)m.dispose();
    run.object.visible=show;
    this.runs.delete(run.object);
  }
}

/** The one set of fades the whole world shares, moved on once a frame by the view. */
export const FADES=new Fades();
