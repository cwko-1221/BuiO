import * as T from 'three';

/**
 * One look giving way to another without a jump, the way open worlds hide their changes of detail: for a moment both
 * are drawn, each through a screen door of the pixels the other leaves out, and the share of pixels moves from one
 * to the other.
 *
 * The door of a whole thing (a house, a tile of houses, the sky city) is a stencil test, not a shader. While anything
 * is part way, four small passes write a 4x4 Bayer weave into the stencil (doorPattern), and what is fading is drawn
 * only where the weave lies under its share. The stencil is no part of a shader, so every fade works with the shaders
 * the town already has: a second copy of each, only to cut holes in it, was 276 of a computer's 902 shaders and 125
 * of an iPad's 448. A weak iPad also keeps its hidden-surface savings throughout (a shader that can discard loses them).
 */
export const SWAP_SECONDS=.7;

// A 4x4 Bayer screen door, the fine even weave the town's other dissolves use: a half-open door reads as a soft blend,
// and enlarged on a tablet it stays a weave rather than turning into streaks.
const NOISE='float doorB2(vec2 a){return fract(dot(a,vec2(.5,a.y*.75)));}float doorNoise(vec2 p){vec2 a=mod(floor(p),4.);return doorB2(floor(a*.5))*.25+doorB2(a);}';

/** The stencil's lower five bits hold the weave (0 to 15); the top one marks the sharp pet's pixels (view.ts). */
const WEAVE=0x1f;
export const PET_MARK=0x80;

/**
 * Writes the weave before anything else in the picture is drawn, one bit of its sixteen steps at a time, and only while
 * something is fading. It belongs to the scene, so every way the scene is drawn (straight to the screen, into the
 * smaller picture of a tablet, into the glow pass's) has it.
 */
export function doorPattern() {
  const group=new T.Group(),geometry=new T.BufferGeometry();
  group.name='door-weave';
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  for(let bit=0;bit<4;bit++){
    const material=new T.ShaderMaterial({
      uniforms:{step_:{value:1<<bit}},depthTest:false,depthWrite:false,colorWrite:false,toneMapped:false,fog:false,
      vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:'uniform float step_;'+NOISE+'void main(){if(mod(floor(floor(doorNoise(gl_FragCoord.xy)*16.+.5)/step_),2.)<.5)discard;gl_FragColor=vec4(1.);}',
    });
    material.stencilWrite=true;material.stencilFunc=T.AlwaysStencilFunc;material.stencilZPass=T.ReplaceStencilOp;
    material.stencilRef=material.stencilWriteMask=1<<bit;
    const mesh=new T.Mesh(geometry,material);
    mesh.name='door-weave';mesh.frustumCulled=false;mesh.matrixAutoUpdate=false;mesh.renderOrder=-1000;
    group.add(mesh);
  }
  group.matrixAutoUpdate=false;
  return group;
}

/**
 * Trees fade one by one inside a batch, each by its own share, which a stencil test (one for the whole draw) cannot
 * do: those few materials keep a shader door. Each instance carries a `door` attribute: x the share shown, y the side.
 * Side 0 keeps the pixels whose noise lies below the share, side 1 the ones above one less the share: two looks on
 * opposite sides with shares adding to one never meet and leave no hole.
 */
const CUT='{float doorN=doorNoise(gl_FragCoord.xy);if(vDoor.y>.5?doorN<1.-vDoor.x:doorN>=vDoor.x)discard;}';
const instanced=new WeakMap<T.Material,T.Material>();
/** The material for instances drawn through their own doors: each instance carries a `door` (share, side) attribute. */
export function instanceDoor(source:T.Material) {
  let door=instanced.get(source);
  if(!door){
    door=source.clone();
    const defines=(source as T.Material&{defines?:Record<string,unknown>}).defines;
    if(defines)(door as T.Material&{defines?:Record<string,unknown>}).defines={...defines};
    const base=source.onBeforeCompile,baseKey=source.customProgramCacheKey(),own=door;
    door.onBeforeCompile=(shader,renderer)=>{
      base.call(own,shader,renderer);
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 door; varying vec2 vDoor;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvDoor=door;');
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vDoor;\n'+NOISE)
        .replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n'+CUT);
    };
    door.customProgramCacheKey=()=>baseKey+'|door-i';
    instanced.set(source,door);
  }
  return door;
}

type Drawn=T.Object3D&{material?:T.Material|T.Material[]};
type Hook=T.Object3D['onBeforeRender'];
type Run={object:T.Object3D;share:number;shown:number;side:0|1;to:0|1;seconds:number;over?:boolean;undo:(()=>void)[]};

/** Whole things (a house, a tile of houses, the sky city) shown and hidden through a door over SWAP_SECONDS. */
export class Fades {
  private readonly runs=new Map<T.Object3D,Run>();
  /** Whether anything is part way: the weave (doorPattern) is needed only then. */
  get busy(){return this.runs.size>0;}
  changing(object:T.Object3D){return this.runs.has(object);}
  /** Shown, or on the way to being shown. */
  shows(object:T.Object3D){const run=this.runs.get(object);return run?run.to===1:object.visible;}
  /** How much of it shows, 0 to 1, as drawn. */
  share(object:T.Object3D){const run=this.runs.get(object);return run?run.shown:object.visible?1:0;}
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
    const made:Run={object,share:show?0:1,shown:show?0:1,side,to:show?1:0,seconds,undo:[]};
    object.traverse(node=>{if((node as Drawn).material)made.undo.push(this.hang(node,made));});
    object.visible=true;
    this.runs.set(object,made);
  }
  /**
   * A thing's materials are shared with things that are not fading, so its door is set just before three.js draws it
   * and taken off just after.
   */
  private hang(node:T.Object3D,run:Run) {
    const before=node.onBeforeRender,after=node.onAfterRender;
    const on:Hook=function(this:T.Object3D,...args){
      before.apply(this,args);
      const material=args[4];
      if(run.over)return;
      // Something that marks or reads the stencil for itself (the sharp pet, the clouds laid over it) keeps its own test.
      if(material.stencilWrite)return;
      material.stencilWrite=true;material.stencilWriteMask=0;material.stencilFuncMask=WEAVE;
      if(run.side){material.stencilFunc=T.LessEqualStencilFunc;material.stencilRef=Math.ceil(16*(1-run.shown)-1e-4);}
      else{material.stencilFunc=T.GreaterStencilFunc;material.stencilRef=Math.ceil(16*run.shown-1e-4);}
      material.userData.door=true;
    };
    const off:Hook=function(this:T.Object3D,...args){
      const material=args[4];
      if(material.userData.door){
        material.userData.door=false;material.stencilWrite=false;material.stencilWriteMask=0xff;material.stencilFuncMask=0xff;
        material.stencilFunc=T.AlwaysStencilFunc;material.stencilRef=0;
      }
      after.apply(this,args);
    };
    node.onBeforeRender=on;node.onAfterRender=off;
    return ()=>{if(node.onBeforeRender===on)node.onBeforeRender=before;if(node.onAfterRender===off)node.onAfterRender=after;};
  }
  update(dt:number) {
    if(!this.runs.size)return;
    const time=Math.min(1,Math.max(0,dt));
    for(const run of [...this.runs.values()]){
      const step=time/run.seconds;
      run.share=run.to?Math.min(1,run.share+step):Math.max(0,run.share-step);
      const s=run.share;run.shown=s*s*(3-2*s);
      if(s===run.to)this.end(run,run.to===1);
    }
  }
  /** Finish every fade at once. */
  settle(){for(const run of [...this.runs.values()])this.end(run,run.to===1);}
  private end(run:Run,show:boolean) {
    run.over=true;
    for(const undo of run.undo)undo();
    run.object.visible=show;
    this.runs.delete(run.object);
  }
}

/** The one set of fades the whole world shares, moved on once a frame by the view. */
export const FADES=new Fades();
