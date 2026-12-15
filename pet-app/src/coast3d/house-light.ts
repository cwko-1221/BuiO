import * as T from 'three';
import volumes from './house-volume.json';
import volumeUrl from './house-volume.webp?url';
import pigmentUrl from './house-pigment.webp?url';
import type { AssetId } from './assets';

type Light={dark:{value:number},dusk:{value:number},rain:{value:number}};
type Bounds=typeof volumes[keyof typeof volumes];

// Baked volumes are 64³, packed as 32 x 22 slices. Only interpolate within
// each slice; ordinary atlas mipmaps would mix unrelated parts of a building.
const header=`
  varying vec3 wallPoint, wallNormal, wallEye;
  varying float housePhase;
  uniform vec3 boxBase, boxStep;
  uniform vec2 attic;
  uniform float sliceIndex, nightMix, sunsetMix, rainMix, washReady;
  uniform sampler2D skyVolume, pigment;
  vec3 inSlice(vec2 xy,float z) {
    vec2 tile=vec2(mod(z,32.),floor(z/32.));
    return texture2D(skyVolume,(tile+(xy+.5)/64.)/vec2(32.,22.)).rgb;
  }
  vec3 incoming(vec3 pos) {
    vec3 q=clamp((pos-boxBase)/boxStep,vec3(0.),vec3(62.999));
    float z=sliceIndex+floor(q.z);
    #ifdef COAST_LITE
      return inSlice(q.xy,floor(z+fract(q.z)+.5));
    #else
      return mix(inSlice(q.xy,z),inSlice(q.xy,z+1.),fract(q.z));
    #endif
  }
  float cellHash(vec2 cell) {
    vec3 a=fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
`;

const finish=`
  #ifdef FAR_HOUSE
    float finishType=floor(finishOver+.5);
  #endif
  vec3 n=normalize(wallNormal);
  vec3 eye=normalize(wallEye);
  vec3 p=wallPoint;
  vec3 axis=abs(n);
  float side=step(axis.z,axis.x);
  vec2 uv=vec2(mix(p.x,p.z,side),p.y);
  vec2 face=axis.y>.81?p.xz:uv;
  vec3 wash=mix(vec3(.5),texture2D(pigment,face*.39).rgb,washReady);
  vec3 lightField=incoming(p+n*boxStep*1.42);
  float shade=smoothstep(.065,.76,lightField.r);
  float crevice=smoothstep(.04,.46,lightField.b);
  float daylight=1.-nightMix;
  float litRoom=clamp(nightMix+sunsetMix*.86+rainMix*.22,0.,1.);
  float stroke=wash.g-.5, pool=wash.r-.5;
  float patina=.17*pool+.085*stroke;
  vec3 paint=vec3(1.);
  vec3 accent=vec3(0.);
  float joinery=1.-step(.5,abs(finishType-1.));
  bool timber=finishType==2.||finishType==3.||
    (joinery>.5&&diffuseColor.r>1.3*diffuseColor.g&&diffuseColor.r<.65);
  if(timber){
    vec2 woodUV=finishType==3.?face.yx:face;
    vec3 ring=texture2D(pigment,woodUV*vec2(.6,1.12)).rgb;
    float grain=(ring.b-.53)*washReady;
    paint=vec3(1.19,1.09,1.04)+vec3(.96,.78,.52)*grain;
    if(finishType==3.){
      float plank=uv.x*5.35;
      float t=fract(plank+.008*pool);
      float width=min(.28,fwidth(plank));
      float groove=1.-smoothstep(.012,.023+width,min(t,1.-t));
      float lip=1.-smoothstep(.006,.019+width,abs(t-.047));
      paint*=1.-.44*groove+.19*lip+.13*(cellHash(vec2(floor(plank),2.))-.5);
    }
    accent+=vec3(.017,.009,.008)*(1.+grain);
  }else if(finishType==4.){
    // Tapered tile courses follow the slope, with a raised sun-facing lip.
    float row=p.y*5.34;
    float col=mix(p.z,p.x,step(axis.x,axis.z))*3.8+floor(row)*.5;
    vec2 tile=vec2(col,row);
    vec2 st=fract(tile);
    float shift=cellHash(floor(tile));
    float gap=min(st.x,1.-st.x);
    float ridge=smoothstep(.07,.15,abs(st.x-.5));
    float seam=1.-smoothstep(.01,.04+fwidth(col),gap);
    float under=1.-smoothstep(.0,.18+fwidth(row),1.-st.y);
    float detail=(1.-smoothstep(.18,.61,max(fwidth(col),fwidth(row))))*smoothstep(.28,.7,n.y);
    paint*=1.+detail*(.23*(shift-.5)+.12*ridge-.30*seam-.37*under+.14*(1.-st.y));
    accent+=daylight*vec3(.044,.018,.011)*detail*(1.-smoothstep(.0,.10,st.y));
  }else if(finishType==5.||finishType==6.||finishType==8.){
    float base=smoothstep(.24,1.35,p.y+.34*pool);
    paint*=mix(vec3(.68,.74,.82),vec3(1.04,1.015,.99),base);
    float scumble=smoothstep(.58,.64,wash.r+.18*stroke)-.32;
    paint+=vec3(.071,.054,.033)*scumble+vec3(.13,.07,-.085)*pool;
    if(finishType==5.){
      vec2 block=vec2(face.x*1.74,face.y*3.82);
      block.x+=.50*floor(block.y);
      float tint=cellHash(floor(block))-.5;
      paint+=vec3(.23,.20,.135)*tint;
    }
  }
  // The scene's shadow map supplies the key light. Keep coloured sky bounce
  // separate, so the sunlit wall, cast shadow and recess read as three values.
  if(finishType==6.&&attic.y>0.&&p.z>1.9&&n.z>.9){
    // Painted compass edging follows the four cottages’ offset attic lights.
    vec2 delta=p.xy-attic;
    float r=length(delta),a=atan(delta.y,delta.x);
    float w=max(.004,fwidth(r));
    float band=1.-smoothstep(.032,.033+w,abs(r-.575));
    float border=1.-smoothstep(.008,.009+w,abs(r-.648));
    float facet=abs(fract(a*2.546479+.5)-.5);
    float ray=1.-smoothstep(.047,.048+w,abs(r-.697)+facet*.24);
    float tips=1.-smoothstep(.068,.069+w,abs(r-.754)+abs(fract(a*1.27324+.5)-.5)*.55);
    float wear=clamp(.81+.54*pool+.36*stroke,.28,1.);
    paint*=mix(vec3(1.),vec3(.15,.51,.65),band*wear);
    paint*=mix(vec3(1.),vec3(1.18,.62,.19),max(border,max(ray,tips))*wear);
  }
  vec3 direct=reflectedLight.directDiffuse;
  vec3 bounce=reflectedLight.indirectDiffuse;
  float key=clamp(dot(direct,vec3(.32,.56,.12))/(.018+dot(diffuseColor.rgb,vec3(.32,.56,.12))),0.,1.);
  float sun=smoothstep(.043,.24,key);
  float clearDay=daylight*(1.-rainMix*.80);
  vec3 cool=mix(vec3(.72,.84,1.23),vec3(.9,.95,1.07),sun);
  cool=mix(cool,vec3(.68,.70,1.08),sunsetMix);
  bounce*=mix(vec3(.84,.94,1.08),cool,clearDay);
  bounce*=mix(vec3(1.),vec3(.65,.73,.88),shade);
  direct*=mix(vec3(1.),vec3(1.39,1.245,1.08),clearDay);
  float contact=1.-.25*crevice;
  vec3 skyBounce=mix(vec3(.145,.123,.146),vec3(.042,.064,.144),nightMix);
  vec3 fill=diffuseColor.rgb*skyBounce*(1.-.57*sun-.21*crevice);
  vec3 surface=(bounce+direct+fill)*paint*(1.+patina)*contact;
  surface+=accent*(.25+.75*daylight)+totalSpecular*(.76+rainMix*.76);
  surface+=totalEmissiveRadiance;
  surface+=mix(vec3(.016,.014,.022),vec3(.008,.016,.039),nightMix)*(1.-.56*crevice);
  // Terrace highlights stay cool in moonlight. Unified Genshin warm-sun / cool-shadow rim & terminator bounce.
  surface+=nightMix*max(0.,n.y)*vec3(.042,.082,.165)*(1.-shade);
  {
    vec3 gSun=normalize(vec3(-.63,mix(.73,.24,sunsetMix),.295));
    float gNdl=dot(n,gSun);
    float term=exp(-pow((gNdl-.05)*4.2,2.))*clearDay*(1.-shade*.5);
    surface+=diffuseColor.rgb*mix(vec3(1.,.58,.24),vec3(1.32,.48,.18),sunsetMix)*term*.11;
    float edgeRim=pow(1.-clamp(abs(dot(eye,n)),0.,1.),2.6)*smoothstep(-.25,.58,gNdl+n.y*.38)*(1.-shade*.55);
    vec3 rimTint=mix(vec3(1.02,.95,.78),vec3(1.42,.66,.22),sunsetMix);
    rimTint=mix(rimTint,vec3(.34,.60,1.05),nightMix);
    surface+=rimTint*edgeRim*mix(.18,.44,sunsetMix)*(1.-rainMix*.7);
  }
  if(finishType==9.){
    float edge=pow(1.-clamp(abs(dot(eye,n)),0.,1.),2.);
    surface+=vec3(.46,.22,.044)*(.28+.69*edge+.28*max(n.y,0.))*(.42+.58*daylight);
  }
  if(finishType==10.)surface+=vec3(1.8,.81,.25)*litRoom;
  // Harbour rows share an atlas. Keep each window on one light circuit
  // through camera motion, and switch off selected upper rooms.
  bool rowHouse=sliceIndex>=448.&&sliceIndex<640.;
  float storey=step(3.02,p.y)+step(5.87,p.y);
  float wing=abs(p.z)>2.97?sign(p.x)*2.:sign(p.z);
  float phase=housePhase+storey*1.71+wing*1.35;
  float warmth=.5+.5*cos(phase);
  float occupied=1.;
  if(rowHouse){
    float dim=1.-smoothstep(.04,.25,warmth);
    float shutter=storey==1.&&wing==1.?.035:1.;
    float falloff=smoothstep(.08,.36,abs(p.z))*smoothstep(.1,.47,abs(p.y-3.02));
    occupied=mix(1.,shutter*(1.-dim*.81),falloff);
  }
  // Local bounce from illuminated panes and door lights follows the actual
  // geometry, including the flower boxes, dormers and projecting bay frames.
  float heat=smoothstep(.038,.70,lightField.g)*occupied;
  surface+=litRoom*heat*(.78+.22*contact)*vec3(.46,.164,.042)*(.18+.82*diffuseColor.rgb);
  bool pane=finishType==7.;
  #ifdef USE_MAP
    bool harbourPane=finishType==8.&&vMapUv.x>.25&&vMapUv.x<.5&&vMapUv.y<.5;
    pane=pane||harbourPane;
  #endif
  if(pane){
    // A recessed curtain and mullion silhouette shift behind the reflected sky.
    float incidence=max(.24,abs(dot(eye,n)));
    float pan=mix(eye.x,eye.z,side)/incidence;
    vec2 room=uv-vec2(pan,eye.y/incidence)*.142;
    float roomSeed=rowHouse?warmth:.5+.45*cos(uv.x*1.75+.44*uv.y);
    float folds=.5+.5*cos(room.x*35.+sin(room.y*3.)*.58);
    float curtain=smoothstep(.42,.73,cos(room.x*(rowHouse?5.5+2.*warmth:6.9)+1.1*sin(room.y*2.7)+(rowHouse?phase:0.)));
    float crossbar=1.-smoothstep(.012,.025+fwidth(room.y),abs(fract(room.y*1.09+.08)-.5));
    vec3 dir=reflect(-eye,n);
    float clouds=smoothstep(.49,.58,texture2D(pigment,vec2(dir.x+dir.z,dir.y)*.66+uv*.074).r);
    float horizon=smoothstep(-.12,.47,dir.y+.064*clouds);
    vec3 sky=mix(vec3(.055,.18,.23),vec3(.18,.51,.79),horizon);
    sky+=horizon*clouds*vec3(.23,.24,.19);
    sky=mix(sky,vec3(.51,.26,.22)+.43*horizon,sunsetMix*.75);
    float rim=pow(clamp(1.-incidence,0.,1.),2.);
    vec3 glass=sky*(.66+.47*rim)+vec3(.014,.044,.068);
    glass+=vec3(.11,.098,.066)*curtain*(.42+.58*folds);
    glass*=1.-.48*shade-.12*crossbar;
    glass+=vec3(.035,.073,.093)*smoothstep(.46,.58,dir.y+.41*dir.x);
    float glow=.72+.30*roomSeed;
    if(rowHouse){
      vec3 blueGlass=glass*vec3(.17,.24,.34)+vec3(.012,.023,.041);
      glass=mix(glass,blueGlass,nightMix);
    }
    #ifdef USE_MAP
      if(harbourPane)glow*=.58+.42*smoothstep(.21,.52,roomSeed);
    #endif
    vec3 lantern=mix(vec3(1.64,.63,.129),vec3(.64,.169,.045),curtain*(.76+.24*folds));
    lantern*=glow*(.76+.24*wash.r-.25*crossbar);
    if(rowHouse)lantern*=mix(vec3(1.06,.74,.63),vec3(.89,1.15,1.64),warmth);
    surface=mix(glass,lantern,clamp(litRoom*occupied,0.,1.))+.065*rim;
  }
  outgoingLight=max(vec3(.0001),surface);
`;

export function finishType(name:string){
  if(name==='SeafrontJoinery')return 1;
  if(/door|oakvert/i.test(name))return 3;
  if(/timber|clapboard|oakhoriz|navygable|shutter/i.test(name))return 2;
  if(/roof|terracotta/i.test(name))return 4;
  if(/stone/i.test(name))return 5;
  if(/stucco|cream/i.test(name))return 6;
  if(/glass$/i.test(name))return 7;
  if(name==='HarbourAtlas')return 8;
  if(/brass|bronze/i.test(name))return 9;
  if(/lanternglow/i.test(name))return 10;
  return 0;
}

export function houseLighting(light:Light){
  const attic:Partial<Record<AssetId,number[]>>={
    'cottage-clay-annex':[0,3.38],'cottage-teal':[0,3.30],'cottage-moss':[.64,3.60],'cottage-clay':[0,3.88]
  };
  const loader=new T.TextureLoader(),washReady={value:0};
  let resolveSky!:()=>void, resolvePaper!:()=>void;
  const ready=Promise.all([
    new Promise<void>(r=>{resolveSky=r;}),
    new Promise<void>(r=>{resolvePaper=r;}),
  ]).then(()=>{});
  const sky=loader.load(volumeUrl,()=>resolveSky(),undefined,()=>resolveSky());
  sky.flipY=false;sky.generateMipmaps=false;sky.minFilter=T.LinearFilter;
  const paper=loader.load(pigmentUrl,()=>{washReady.value=1;resolvePaper();},undefined,()=>resolvePaper());
  paper.wrapS=paper.wrapT=T.RepeatWrapping;paper.anisotropy=8;
  function dress(model:T.Object3D,id:AssetId){
    const info:Bounds|undefined=volumes[id as keyof typeof volumes];
    if(!info)return;
    // Only houses get a private material. Lanterns, benches and other props
    // continue to use the unmodified harbour atlas and share the same maps.
    let facade:T.MeshStandardMaterial|undefined;
    model.traverse(node=>{
      if(!(node instanceof T.Mesh))return;
      if(node.material.name==='HarbourAtlas')node.material=facade??=node.material.clone();
      for(const mat of Array.isArray(node.material)?node.material:[node.material]){
        if(!(mat instanceof T.MeshStandardMaterial)||mat.userData.houseLight)continue;
        mat.userData.houseLight=true;
        const far=!!mat.userData.farHouse,kind=far?'far':finishType(mat.name).toFixed(1),prior=mat.onBeforeCompile,key=mat.customProgramCacheKey();
        mat.onBeforeCompile=(shader,renderer)=>{
          prior.call(mat,shader,renderer);
          Object.assign(shader.uniforms,{
            attic:{value:new T.Vector2().fromArray(attic[id]??[0,0])},
            skyVolume:{value:sky},pigment:{value:paper},washReady,
            boxBase:{value:new T.Vector3().fromArray(info.base)},boxStep:{value:new T.Vector3().fromArray(info.step)},
            sliceIndex:{value:64*info.index},
            nightMix:light.dark,sunsetMix:light.dusk,rainMix:light.rain
          });
          shader.vertexShader=shader.vertexShader
            .replace('#include <common>','#include <common>\nvarying vec3 wallPoint, wallNormal, wallEye; varying float housePhase;'+(far?'\nattribute float finishAt; varying float finishOver;':''))
            .replace('#include <begin_vertex>',`
              #include <begin_vertex>${far?'\nfinishOver=finishAt;':''}
              wallPoint=position;
              wallNormal=normal;
              mat4 houseMatrix=modelMatrix;
              #ifdef USE_INSTANCING
                houseMatrix*=instanceMatrix;
              #endif
              housePhase=dot(houseMatrix[3].xz,vec2(.48,.37));
              // Placement transforms are rotation and nonuniform scale only.
              mat3 basis=mat3(houseMatrix);
              vec3 scaleSq=vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));
              wallEye=transpose(basis)*(cameraPosition-houseMatrix[3].xyz)/scaleSq-position;
            `);
          shader.fragmentShader=shader.fragmentShader
            .replace('#include <common>',// The finish is known when the program is built, so a card never works through the other ten.
              '#include <common>\n'+(far?'#define FAR_HOUSE\nvarying float finishOver;\n':'const float finishType='+kind+';\n')+header)
            .replace('#include <opaque_fragment>',finish+'\n#include <opaque_fragment>');
        };
        mat.customProgramCacheKey=()=>key+'-moonbay-painted-'+kind;
      }
    });
  }
  return {dress,ready,dispose(){sky.dispose();paper.dispose();}};
}
