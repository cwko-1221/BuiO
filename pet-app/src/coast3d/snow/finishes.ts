import * as T from 'three';
import { painted, parted } from '../realms/paint';
import { SEA_VIEW } from '../terrain';
import { FLATS, SNOW_HALF, SNOW_MIDDLE } from './lie';

const files=import.meta.glob<string>('./surfaces/*.webp',{eager:true,query:'?url',import:'default'});
const METRES={snow:3,ice:4} as const;
/** The firs' boughs (fir.py): places in the picture are packed in 1/256ths of a sixty-fourth. */
const BOUGH=1/256/64;

export async function loadSnowSurfaces(compact:boolean) {
  const loader=new T.TextureLoader();
  const one=async(name:'snow'|'ice',kind:'color'|'normal'|'orm')=>{
    const path='./surfaces/'+name+'-'+kind,map=await loader.loadAsync((compact?files[path+'-512.webp']:undefined)??files[path+'.webp']);
    map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=compact?4:8;map.repeat.setScalar(1/256/METRES[name]);
    if(kind==='color')map.colorSpace=T.SRGBColorSpace;
    return map;
  };
  // The land's own maps are numbers: kept whole on every device, never flipped.
  const land=async(kind:'shape'|'cover')=>{const map=await loader.loadAsync(files['./surfaces/land-'+kind+'.webp']);map.flipY=false;map.anisotropy=compact?2:4;map.userData.keepSize=true;return map;};
  const fir=async(kind:'color'|'normal')=>{const path='./surfaces/fir-'+kind,map=await loader.loadAsync((compact?files[path+'-512.webp']:undefined)??files[path+'.webp']);map.repeat.setScalar(BOUGH);map.wrapS=map.wrapT=T.ClampToEdgeWrapping;map.anisotropy=compact?2:6;map.userData.keepSize=true;if(kind==='color')map.colorSpace=T.SRGBColorSpace;return map;};
  const [snow,ice,shape,cover,firColour,firRelief]=await Promise.all([
    Promise.all([one('snow','color'),one('snow','normal'),one('snow','orm')]),Promise.all([one('ice','color'),one('ice','normal'),one('ice','orm')]),land('shape'),land('cover'),fir('color'),fir('normal')]);
  return {snow,ice,shape,cover,fir:[firColour,firRelief] as const};
}
export type SnowSurfaces=Awaited<ReturnType<typeof loadSnowSurfaces>>;

/**
 * The town's haze hides anything 250 m off; over the Snow Kingdom it lies thinner, so that its mountain stands on the
 * horizon of the whole town, and from its own summit the village below can still be made out.
 */
export const SNOW_HAZE={value:.42};
function hazed<M extends T.Material>(material:M,key:string) {
  const base=material.onBeforeCompile,baseKey=material.customProgramCacheKey();
  material.onBeforeCompile=(shader,renderer)=>{
    base.call(material,shader,renderer);shader.uniforms.snowHaze=SNOW_HAZE;
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float snowHaze;').replace('#include <fog_fragment>',`#ifdef USE_FOG
      gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,snowHaze*(1.-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth)));
    #endif`);
  };
  material.customProgramCacheKey=()=>baseKey+'|snow-'+key;
  return material;
}

/** Snow keeps its blue in the shade, glows where the low sun reaches it, and glitters close by. */
const GLITTER=`
  float flake(vec3 at,vec3 toEye,vec3 sun,float far){
    if(far>15.)return 0.;
    vec3 cell=floor(at*58.); vec3 h=fract(sin(vec3(dot(cell,vec3(127.1,311.7,74.7)),dot(cell,vec3(269.5,183.3,246.1)),dot(cell,vec3(113.5,271.9,124.6))))*43758.5453);
    return pow(max(0.,dot(normalize(h*2.-1.),normalize(toEye+sun))),110.)*step(.55,h.x)*(1.-smoothstep(5.,15.,far));
  }`;
/** White ground throws light back up under eaves, boughs and snowballs: in the shade of a snowfield nothing is dark. */
const BOUNCE=`{ vec3 up=inverseTransformDirection(normal,viewMatrix); float day=1.-.78*snowDark;
  outgoingLight+=diffuseColor.rgb*day*(mix(vec3(.17,.23,.34),vec3(.26,.16,.22),snowDusk)*(1.-smoothstep(-.1,.6,dot(up,normalize(vec3(-.63,mix(.73,.24,snowDusk),.295)))))+vec3(.30,.33,.38)*(.5-.5*up.y)); }`;
const SUN='normalize(vec3(-.63,mix(.73,.24,snowDusk),.295))';

export class SnowFinishes {
  readonly kinds=new Map<string,T.Material>();
  /** The same shaders, a hair nearer: while one look melts over the other they never fight for a pixel. */
  readonly far=new Map<string,T.Material>();
  /** The boughs close by: whatever comes between the camera and the pet thins out. */
  readonly boughs:T.MeshStandardMaterial;
  /** The same for the isle's likeness from out at sea. */
  readonly farBoughs:T.MeshStandardMaterial;
  readonly pet={value:new T.Vector3(1e5,0,0)};
  readonly ground:T.MeshStandardMaterial;
  readonly farGround:T.MeshStandardMaterial;
  private readonly own:T.Material[]=[];
  private readonly textures:T.Texture[];
  constructor({snow,ice,shape,cover,fir}:SnowSurfaces,borrowed:ReadonlyMap<string,readonly T.Texture[]>,mirror:T.Texture|undefined,readonly clock:{value:number},compact:boolean) {
    this.textures=[...snow,...ice,shape,cover,...fir];
    const light={snowDusk:SEA_VIEW.dusk,snowDark:SEA_VIEW.dark,clock},head='uniform float snowDusk,snowDark,clock;';
    const glow='.8+.25*snowDusk+.75*snowDark';
    const standard=(map:readonly T.Texture[],relief:number,more:T.MeshStandardMaterialParameters={})=>new T.MeshStandardMaterial({map:map[0],normalMap:map[1],roughnessMap:map[2],normalScale:new T.Vector2(relief,relief),roughness:1,...more});
    const add=(kind:string,material:T.MeshStandardMaterial)=>{
      this.kinds.set(kind,material);
      const away=material.clone();away.onBeforeCompile=material.onBeforeCompile;away.customProgramCacheKey=material.customProgramCacheKey;
      away.polygonOffset=true;away.polygonOffsetFactor=-2;away.polygonOffsetUnits=-8;
      this.far.set(kind,away);this.own.push(material,away);
    };
    add('',hazed(painted(new T.MeshStandardMaterial({roughness:.72}),light,{head,glow,surface:BOUNCE},'snow-plain'),'plain'));
    // Needles and the snow on them, cut out of one picture. Seen from beneath, the load of snow is out of sight: the shade of the bough is there instead.
    const wood=()=>{const made=hazed(painted(new T.MeshStandardMaterial({map:fir[0],normalMap:fir[1],normalScale:new T.Vector2(.55,.55),roughness:.86,alphaTest:.42,side:T.DoubleSide}),light,{head,glow:'0.',albedo:
      'if(!gl_FrontFacing)diffuseColor.rgb=mix(diffuseColor.rgb*.8,vec3(.045,.11,.095),smoothstep(.22,.55,diffuseColor.b));',surface:BOUNCE+'outgoingLight+=diffuseColor.rgb*vec3(.05,.08,.15)*snowDark;'},'snow-fir'),'fir');parted(made,this.pet,3.2);this.own.push(made);return made;};
    this.boughs=wood();this.farBoughs=wood();this.farBoughs.polygonOffset=true;this.farBoughs.polygonOffsetFactor=-2;this.farBoughs.polygonOffsetUnits=-8;
    // Lacquer and bare metal take the sky; smoked glass lets the cabin's lamps through.
    const sheen=(metalness:number,roughness:number,envMapIntensity:number,more:T.MeshStandardMaterialParameters={})=>hazed(painted(new T.MeshStandardMaterial({metalness,roughness,envMap:mirror??null,envMapIntensity,...more}),light,{head,glow,surface:BOUNCE},'snow-plain'),'plain');
    add('gloss',sheen(.12,.26,compact?.55:.85));add('chrome',sheen(.86,.30,compact?.9:1.15));
    add('glass',sheen(.25,.08,1.2,{transparent:true,opacity:.40,depthWrite:false}));
    add('snow',hazed(painted(standard(snow,.5),light,{head:head+GLITTER,glow,surface:BOUNCE+`
      { float far=length(vViewPosition);
        outgoingLight+=flake(vWorld,normalize(cameraPosition-vWorld),${SUN},far)*(.9-.5*snowDark); }`},'snow-cover'),'cover'));
    // Ice lets the light in: its edges shine, its depths are blue, and flaws catch the sun.
    add('ice',hazed(painted(standard(ice,.6,{envMap:mirror??null,envMapIntensity:compact?.55:.8}),light,{head:head+`
      float facet(vec3 p){return abs(sin(p.x*2.1+sin(p.y*1.3))+sin(p.y*1.7+sin(p.z*1.9))+sin(p.z*2.3+sin(p.x*1.1)));}`,glow:glow+'+.35',surface:`
      { float facing=clamp(abs(dot(normalize(normal),normalize(vViewPosition))),0.,1.),rim=pow(1.-facing,2.2);
        vec3 deep=mix(vec3(.10,.34,.58),vec3(.40,.22,.46),snowDusk*.6)*(1.-.72*snowDark);
        // Planes and flaws seen through the surface, at a depth of their own.
        vec3 ray=normalize(vWorld-cameraPosition),inner=vWorld+refract(ray,inverseTransformDirection(normal,viewMatrix),.76)*.8;
        float flaw=exp(-facet(inner*1.15)*5.)*(1.-smoothstep(16.,60.,length(vViewPosition)));
        outgoingLight=outgoingLight*.80+diffuseColor.rgb*deep*.50+vec3(.55,.78,.95)*flaw*(.34-.2*snowDark)+mix(vec3(.62,.86,1.),vec3(1.,.70,.52),snowDusk)*rim*(.42-.16*snowDark);
        outgoingLight+=vColor.rgb*vec3(.10,.28,.46)*snowDark*(.35+.65*rim); }`},'snow-ice'),'ice'));
    // The castle's ice is cut and polished: clear at its edges, deep blue where one looks into it, with light caught in its flaws.
    add('crystal',hazed(painted(new T.MeshStandardMaterial({...(compact?{}:{normalMap:ice[1],normalScale:new T.Vector2(.14,.14)}),roughness:.15,metalness:.04,envMap:mirror??null,envMapIntensity:compact?.9:1.25}),light,{head:head+GLITTER+(compact?'':`
      float plane(vec3 p){ vec3 c=floor(p),f=fract(p); float a=8.,b=8.; for(int i=0;i<8;i++){ vec3 g=vec3(float(i&1),float((i>>1)&1),float(i>>2)),q=c+g,h=fract(sin(vec3(dot(q,vec3(127.1,311.7,74.7)),dot(q,vec3(269.5,183.3,246.1)),dot(q,vec3(113.5,271.9,124.6))))*43758.5453); float d=length(g+h*.8-.4-f); if(d<a){b=a;a=d;}else b=min(b,d);} return b-a; }`),glow:glow+'+.35',surface:`
      { vec3 toEye=normalize(cameraPosition-vWorld),up=inverseTransformDirection(normal,viewMatrix); float facing=clamp(dot(up,toEye),0.,1.),rim=pow(1.-facing,2.6),far=length(vViewPosition),day=1.-.80*snowDark;
        float close=1.-smoothstep(14.,52.,far),pale=smoothstep(.45,1.,min(diffuseColor.r,diffuseColor.g));
        vec3 inner=vWorld-refract(toEye,-up,.76)*.9,body=mix(vec3(.16,.50,.86),vec3(.60,.84,1.),pale);
        body=mix(body,mix(vec3(.62,.46,.80),vec3(1.,.84,.80),pale),snowDusk*.55);
        outgoingLight=mix(outgoingLight,body*(outgoingLight*.75+vec3(.30,.40,.50)*day),.50*facing*(1.-.25*pale));
        ${compact?'':'{ float seam=plane(inner*.52); outgoingLight+=vec3(.75,.92,1.)*day*close*(1.-pale*.6)*(.09*exp(-seam*30.)+.05*smoothstep(.25,.7,seam)); }'}
        outgoingLight+=mix(vec3(.66,.88,1.),vec3(1.,.72,.56),snowDusk)*rim*(.40-.22*snowDark)*(1.-.45*pale)+flake(vWorld,toEye,${SUN},far)*.6*day;
        outgoingLight+=vColor.rgb*vec3(.10,.30,.52)*snowDark*(.30+.70*rim); }`},'snow-crystal'),'crystal'));
    for(const [kind,relief,more] of [['shipwood',.9,{}],['ashlar',.9,{}],['cliff',1.1,{}],['gold',.7,{metalness:1,envMap:mirror??null,envMapIntensity:1}]] as const){
      const maps=borrowed.get(kind);
      add(kind,maps?hazed(painted(standard(maps,relief,{...more,...(kind==='gold'?{metalnessMap:maps[2]}:{})}),light,{head,glow,surface:BOUNCE},'snow-'+kind),kind):this.kinds.get('') as T.MeshStandardMaterial);
    }
    const rock=borrowed.get('cliff');
    const land=()=>{
      const material=new T.MeshStandardMaterial({roughness:.9});
      material.onBeforeCompile=shader=>{
        const {x,z,y}=FLATS.lake;
        Object.assign(shader.uniforms,light,{shapeMap:{value:shape},coverMap:{value:cover},snowMap:{value:snow[0]},snowRelief:{value:snow[1]},iceMap:{value:ice[0]},rockMap:{value:rock?.[0]??snow[0]},
          isle:{value:new T.Vector4(SNOW_MIDDLE[0],SNOW_MIDDLE[1],SNOW_HALF[0],SNOW_HALF[1])},lake:{value:new T.Vector4(x,z,17,y-.3)}});
        shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>','#include <begin_vertex>\nvAt=(modelMatrix*vec4(position,1.)).xyz;');
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
          varying vec3 vAt; ${head} uniform sampler2D shapeMap,coverMap,snowMap,snowRelief,iceMap,rockMap; uniform vec4 isle,lake;
          float landShade,landIce; vec3 landUp;${GLITTER}`)
          .replace('#include <map_fragment>',`
          { vec2 uv=((vAt.xz-isle.xy+isle.zw)*2.+.5)/(isle.zw*4.+1.);
            vec3 shape=texture2D(shapeMap,uv).rgb,cover=texture2D(coverMap,uv).rgb;
            float far=length(vViewPosition),near=1.-smoothstep(18.,62.,far),rock=smoothstep(.35,.62,cover.r),groomed=smoothstep(.30,.75,cover.b)*(1.-rock),trod=smoothstep(.12,.45,cover.b)*(1.-groomed)*(1.-rock);
            vec3 n=vec3(shape.r*2.-1.,0.,shape.g*2.-1.); n.y=sqrt(max(.02,1.-dot(n,n))); landShade=shape.b;
            vec2 fine=texture2D(snowRelief,vAt.xz/3.).xy*2.-1.,wide=texture2D(snowRelief,vAt.zx/13.7).xy*2.-1.;
            landIce=(1.-smoothstep(lake.z-1.,lake.z,distance(vAt.xz,lake.xy)))*(1.-smoothstep(.03,.14,abs(vAt.y-lake.w)));
            vec3 drift=texture2D(snowMap,vAt.xz/7.3).rgb;
            vec3 snowy=mix(vec3(.80,.86,.95),vec3(.97,.98,1.),drift.r*drift.r);
            // Combed by the snowcat: fine ridges running down the hill.
            float across=(cover.g-.5)*20.,comb=sin(across*20.),show=groomed*(1.-smoothstep(5.,26.,far));
            snowy=mix(snowy,vec3(.86,.92,.99),groomed*.75); snowy*=1.-.075*show*(.5-.5*comb);
            snowy*=mix(vec3(1.),vec3(.80,.86,.94),trod*(.55+.45*fine.x));
            vec3 side=abs(n); vec2 face=side.x>side.z?vAt.zy:vAt.xy;
            vec3 stone=texture2D(rockMap,face/7.).rgb*.62+texture2D(rockMap,face/23.+.37).rgb*.42;
            stone=mix(vec3(dot(stone,vec3(.34))),stone,.35)*vec3(.50,.54,.64);
            // Snow lies on whatever is flat enough to hold it.
            float ledge=smoothstep(.50,.72,n.y+.22*(wide.x+fine.y*.6))*rock; rock*=1.-ledge*.9;
            diffuseColor.rgb=mix(snowy,stone,rock);
            vec3 frozen=texture2D(iceMap,vAt.xz/9.).rgb; diffuseColor.rgb=mix(diffuseColor.rgb,frozen*vec3(.52,.72,.84),landIce);
            n.xz+=(fine*.19*near+wide*.17)*(1.-.7*groomed)*(1.-landIce)*mix(1.,1.9,rock); landUp=normalize(n);
          }`)
          .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(roughness,.14,landIce);')
          .replace('#include <normal_fragment_maps>','normal=normalize((viewMatrix*vec4(landUp,0.)).xyz);')
          .replace('#include <aomap_fragment>','reflectedLight.indirectDiffuse*=mix(.42,1.,landShade);')
          .replace('#include <opaque_fragment>',`
          { vec3 toEye=normalize(cameraPosition-vAt),sun=${SUN}; float far=length(vViewPosition),lit=clamp(dot(landUp,sun),0.,1.);
            outgoingLight+=diffuseColor.rgb*vec3(.05,.085,.15)*(1.-lit)*(1.-snowDark);
            outgoingLight+=diffuseColor.rgb*vec3(.04,.07,.13)*snowDark;
            outgoingLight+=flake(vAt,toEye,sun,far)*(.9-.5*snowDark)*(1.-landIce);
            float graze=pow(1.-clamp(dot(landUp,toEye),0.,1.),3.); vec3 sky=mix(vec3(.62,.84,1.06),vec3(1.1,.66,.52),snowDusk); sky=mix(sky,vec3(.07,.12,.28),snowDark);
            outgoingLight=mix(outgoingLight,sky,landIce*(.16+.6*graze));
          }
          #include <opaque_fragment>`);
      };
      material.customProgramCacheKey=()=>'snow-land';
      return hazed(material,'land');
    };
    this.ground=land();this.farGround=land();this.farGround.polygonOffset=true;this.farGround.polygonOffsetFactor=-2;this.farGround.polygonOffsetUnits=-8;
    this.own.push(this.ground,this.farGround);
  }
  /** Painted parts in somebody's own colour: the same shader with another number in it. */
  tinted(colour:T.ColorRepresentation,kind:string) {
    const plain=(this.kinds.get(kind)??this.kinds.get('')) as T.MeshStandardMaterial,own=plain.clone();
    own.onBeforeCompile=plain.onBeforeCompile;own.customProgramCacheKey=plain.customProgramCacheKey;own.color.set(colour);
    this.own.push(own);return own;
  }
  release(){for(const t of this.textures)t.dispose();for(const m of this.own)m.dispose();}
}
