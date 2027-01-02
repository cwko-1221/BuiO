import * as T from 'three';
import { SEA_VIEW } from '../terrain';
import { painted } from '../realms/paint';

const files=import.meta.glob<string>('./surfaces/*.webp',{eager:true,query:'?url',import:'default'});
type Surface='panel'|'glass'|'deck'|'road'|'steel';
const SURFACES:readonly Surface[]=['panel','glass','deck','road','steel'];
/** Metres one repeat covers; the model's texture places are in 1/256 m (artifacts/.../realms/pack.mjs). */
const METRES:Record<Surface,number>={panel:6,glass:8,deck:6,road:4,steel:3};
const LOOK:Record<Surface,{relief:number;mirror?:number}>={panel:{relief:.7,mirror:.22},glass:{relief:.5,mirror:1.15},deck:{relief:.55,mirror:.12},road:{relief:.5},steel:{relief:.8,mirror:.55}};

export async function loadFutureSurfaces(compact:boolean) {
  const loader=new T.TextureLoader();
  const one=async(name:Surface,kind:'color'|'normal'|'orm')=>{
    const path='./surfaces/'+name+'-'+kind, map=await loader.loadAsync((compact?files[path+'-512.webp']:undefined)??files[path+'.webp']);
    map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=compact?4:8;map.repeat.setScalar(1/256/METRES[name]);
    if(kind==='color')map.colorSpace=T.SRGBColorSpace;
    return map;
  };
  return Promise.all(SURFACES.map(async name=>({name,maps:await Promise.all([one(name,'color'),one(name,'normal'),one(name,'orm')])})));
}

/**
 * Every window is a room of its own: which are lit, how warmly, and the one or two that change their mind. Worked out
 * from where the window is, so it costs no picture and no lamp.
 */
const WINDOWS=`
  #ifdef USE_MAP
  { vec2 bay=vMapUv*vec2(4.,2.), id=floor(bay), in_=fract(bay);
    float side=floor(vWorld.x*.061+vWorld.z*.047);
    float room=fract(sin(dot(id+side*7.3,vec2(127.1,311.7)))*43758.5453), kind=fract(room*57.31);
    float pane=smoothstep(.02,.05,in_.x)*smoothstep(.02,.05,1.-in_.x)*smoothstep(.02,.04,in_.y)*smoothstep(.02,.04,.81-in_.y);
    float lit=step(.56,room)*(.30+.70*fract(room*13.7));
    vec3 tone=mix(vec3(1.,.58,.22),vec3(.22,.66,1.),step(.60,kind));
    outgoingLight+=tone*pane*lit*(.03+.74*cityNight)*(.55+.45*in_.y);
  }
  #endif`;

export class FutureFinishes {
  readonly kinds=new Map<string,T.Material>();
  readonly far=new Map<string,T.Material>();
  private readonly own:T.Texture[];
  constructor(surfaces:Awaited<ReturnType<typeof loadFutureSurfaces>>, mirror:T.Texture|undefined, readonly clock:{value:number}) {
    this.own=surfaces.flatMap(s=>s.maps);
    const uniforms={cityNight:SEA_VIEW.dark,cityDusk:SEA_VIEW.dusk,clock}, head='uniform float cityNight,cityDusk,clock;';
    // The strips of light: plainly lit by day, the brightest thing in the bay by night.
    const glow='.95+.35*cityDusk+.95*cityNight';
    for(const {name,maps:[map,normalMap,orm]} of surfaces){
      const {relief,mirror:shine}=LOOK[name];
      this.kinds.set(name,painted(new T.MeshStandardMaterial({map,normalMap,normalScale:new T.Vector2(relief,relief),roughnessMap:orm,metalnessMap:orm,roughness:1,metalness:1,
        ...(shine&&mirror?{envMap:mirror,envMapIntensity:shine}:{}),...(name==='panel'||name==='glass'?{side:T.DoubleSide}:{})}),uniforms,{head,glow,surface:name==='glass'?WINDOWS:''},'future-'+name));
      // Polygon offset: where the two coincide while one melts into the other, they never fight for a pixel.
      this.far.set(name,painted(new T.MeshLambertMaterial({map,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-8}),uniforms,{head,glow,surface:name==='glass'?WINDOWS:''},'future-far-'+name));
    }
    this.kinds.set('',painted(new T.MeshStandardMaterial({roughness:.55,side:T.DoubleSide}),uniforms,{head,glow},'future-plain'));
    this.far.set('',painted(new T.MeshLambertMaterial({polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-8}),uniforms,{head,glow},'future-far-plain'));
  }
  release(){for(const t of this.own)t.dispose();for(const m of [...this.kinds.values(),...this.far.values()])m.dispose();}
}
