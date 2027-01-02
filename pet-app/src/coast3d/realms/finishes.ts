import { detectDeviceTier } from '../device';
import * as T from 'three';
import { painted } from './paint';

type Surface='marble'|'ashlar'|'cliff'|'gold'|'bronze'|'roof'|'mosaic'|'key'|'grass';
type Stone=Exclude<Surface,'grass'>;
const files=import.meta.glob<string>('./surfaces/*.webp',{eager:true,query:'?url',import:'default'});
/** What only the sea is made of; its palace borrows its marble, gold and bronze from the city above. */
export type Seaware='sand'|'reefrock'|'coral'|'shell'|'shipwood'|'weed';
const STONES:readonly Stone[]=['marble','ashlar','cliff','gold','bronze','roof','mosaic','key'], SEAWARE:readonly Seaware[]=['sand','reefrock','coral','shell','shipwood','weed'];
/** Metres covered by one repeat of each texture. The key band is already measured in repeats. */
const METRES:Record<Surface|Seaware,number>={sand:4,reefrock:3,coral:1,shell:3,shipwood:3,weed:1,marble:3,ashlar:3,cliff:9,gold:1.5,bronze:1.5,roof:2.4,mosaic:2,key:1,grass:3};
const LOOK:Record<Stone,{relief:number;mirror?:number;both?:boolean}>={marble:{relief:.8,mirror:.30,both:true},ashlar:{relief:1,mirror:.16},cliff:{relief:1.35,both:true},gold:{relief:.7,mirror:1.05},bronze:{relief:1,mirror:.8},roof:{relief:1},mosaic:{relief:.8,mirror:.16},key:{relief:.8,mirror:.16}};

/** Marble, gold and stone under the town's own sun. Models carry contact shade and tint in their vertex colours. */
export interface Finishes {
  kinds:ReadonlyMap<string,T.MeshStandardMaterial>;
  /** Colour, relief and roughness of every surface, for materials made elsewhere. */
  maps:ReadonlyMap<string,readonly T.Texture[]>;
  mirror:T.Texture;
  /** The temple's sun. Worked out in the materials: a lamp that came and went would make every shader in the town start over. */
  lamp:{at:{value:T.Vector3};strength:{value:number}};
  release():void;
}
/** Fetched along with the town, so that the city overhead is never seen without its stone. */
export async function loadStones(compact:boolean) {
  const loader=new T.TextureLoader();
  const one=async(name:Stone|Seaware,kind:'color'|'normal'|'orm')=>{
    const path='./surfaces/'+name+'-'+kind, map=await loader.loadAsync((compact?files[path+'-512.webp']:undefined)??files[path+'.webp']);
    map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=compact?4:8;
    // Texture positions are packed in 1/256 m.
    map.repeat.setScalar(1/256/METRES[name]);
    if(kind==='color')map.colorSpace=T.SRGBColorSpace;
    return map;
  };
  return Promise.all([...STONES,...SEAWARE].map(async name=>({name,maps:await Promise.all([one(name,'color'),one(name,'normal'),one(name,'orm')])})));
}
export function createFinishes(stones:Awaited<ReturnType<typeof loadStones>>, renderer:T.WebGLRenderer, meadow:T.Texture):Finishes {
  const own:T.Texture[]=stones.flatMap(s=>s.maps), mirror=reflections(renderer), lamp={at:{value:new T.Vector3()},strength:{value:0}};
  const kinds=new Map<string,T.MeshStandardMaterial>();
  for(const {name,maps:[map,normalMap,orm]} of stones){
    if(!(name in LOOK))continue;
    const {relief,mirror:faint,both}=LOOK[name as Stone];
    // A tablet or phone does not work out reflections too faint to be seen.
    const shine=faint&&(faint>=.2||detectDeviceTier()==='desktop')?faint:undefined;
    kinds.set(name,painted(new T.MeshStandardMaterial({map,normalMap,normalScale:new T.Vector2(relief,relief),roughnessMap:orm,metalnessMap:orm,roughness:1,metalness:1,
      ...(shine?{envMap:mirror.texture,envMapIntensity:shine}:{}),...(both?{side:T.DoubleSide}:{})}),{lampAt:lamp.at,lampStrength:lamp.strength},{head:'uniform vec3 lampAt; uniform float lampStrength;',surface:`
      vec3 toLamp=lampAt-vWorld; float lampFar=length(toLamp);
      if(lampStrength>0.&&lampFar<15.){
        float reach=1.-pow(lampFar/15.,4.); vec3 lit=normalize((viewMatrix*vec4(toLamp,0.)).xyz);
        outgoingLight+=diffuseColor.rgb*vec3(1.,.55,.144)*lampStrength*.318*reach*reach*pow(max(lampFar,.6),-1.7)*max(dot(normalize(normal),lit),0.);
      }`},'olympus-'+name));
  }
  // The very turf of the town below.
  const grassMap=meadow.clone();grassMap.repeat.setScalar(1/256/METRES.grass);grassMap.needsUpdate=true;own.push(grassMap);
  kinds.set('grass',painted(new T.MeshStandardMaterial({map:grassMap,roughness:.94}),{},{albedo:'diffuseColor.rgb*=vec3(1.55,1.62,1.08);'},'olympus-grass'));
  return {kinds,maps:new Map(stones.map(s=>[s.name,s.maps])),mirror:mirror.texture,lamp,release(){mirror.dispose();own.forEach(t=>t.dispose());kinds.forEach(m=>m.dispose());}};
}

/** A soft sky for the gold and polished marble to reflect. */
function reflections(renderer:T.WebGLRenderer) {
  const scene=new T.Scene();
  const sky=new T.Mesh(new T.SphereGeometry(50,24,16),new T.ShaderMaterial({side:T.BackSide,vertexShader:'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`
    varying vec3 d; void main(){vec3 n=normalize(d); float y=n.y; vec3 c=mix(vec3(.95,.93,.88),vec3(.30,.55,.95),smoothstep(0.,.7,y)); c=mix(c,vec3(.72,.66,.56),smoothstep(.02,-.25,y));
    float s=max(dot(n,normalize(vec3(-.45,.78,.43))),0.); c+=vec3(1.,.85,.6)*(pow(s,24.)*1.6+pow(s,300.)*14.); float cloud=sin(n.x*7.+sin(n.z*5.))*sin(n.z*8.+n.y*6.); c+=.35*smoothstep(.3,.9,cloud)*smoothstep(0.,.3,y); gl_FragColor=vec4(c,1.);}`}));
  scene.add(sky);
  const maker=new T.PMREMGenerator(renderer), target=maker.fromScene(scene,.02);
  maker.dispose();sky.geometry.dispose();(sky.material as T.Material).dispose();
  return target;
}
