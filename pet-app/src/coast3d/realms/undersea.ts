import * as T from 'three';
import { detectDeviceTier } from '../device';
import type { ModelFetch } from '../model-fetch';
import type { Finishes, Seaware } from './finishes';
import { painted, parted } from './paint';
import { FADES } from '../fade';
import { disposeGroup } from '../../coast/scenery';
import { shore, terrain } from '../island';
import { snowEdge } from '../snow/lie';
import { groundGrid, inMetres, inSmallSteps, loadRealmModel, pathFinder, realmMapCamera, SEA_ORIGIN, shiftGraph, tiled, WORLD, worldSurface, type Realm } from './realm';
import modelUrl from './models/undersea.glb?url';

/** Deep water lit by its own inhabitants: soft shade, rippling light and glowing coral. */
/** Light and haze below the surface; the view takes them up while the camera is under water. */
export const UNDER={fog:0x0a4a86,density:.0112,sky:0x9fc4ff,ground:0x6c88c4,hemi:1.95,sun:0xfff0d2,sunlight:2.3} as const;
const MIDDLE=[SEA_ORIGIN.x+80,SEA_ORIGIN.z+80] as const, GARDEN=62, FLOOR=SEA_ORIGIN.y+4.5;

/** The open sea floor: the island's own shelf, then a slope down to the sand that the garden lies in. */
export function seabed(x:number,z:number) {
  const town=shore(x,z),snow=x>250?snowEdge(x,z)*.8:-999,edge=Math.max(town,snow);
  if(snow>=0)return .6;
  if(edge>=0)return Math.min(1.4,terrain(Math.max(0,Math.min(240,x)),Math.max(0,Math.min(288,z))).y);
  const shelf=edge>-9?edge*.3:-2.7+(edge+9)*(.72+.16*Math.sin(x*.07)*Math.cos(z*.06));
  const dunes=1.3*Math.sin(x*.075+Math.sin(z*.05)*1.6)*Math.cos(z*.062+x*.021)+.5*Math.sin(x*.21-z*.17);
  const far=Math.hypot(x-MIDDLE[0],z-MIDDLE[1])-GARDEN, open=Math.max(0,Math.min(1,(far-1.5)/16)), deep=FLOOR+dunes*open*open*(3-2*open);
  // Rounded where the slope meets the sand.
  const gap=shelf-deep, lie=gap>4?shelf:gap<-4?deep:deep+(gap+4)*(gap+4)/16;
  // The garden's edge is level, so the two floors meet without a step.
  const join=Math.max(0,Math.min(1,far/13));
  return FLOOR+(lie-FLOOR)*join*join*(3-2*join);
}

/** Light gathered by the waves overhead into a shifting web of bright threads. */
const caustics=`
  uniform float clock;
  float threads(vec2 q,float t){
    q+=.62*sin(q.yx*1.25+vec2(t*.50,t*.42)); q+=.34*sin(q.yx*2.6-vec2(t*.62,-t*.55)); q+=.16*sin(q.yx*5.3+vec2(-t*.8,t*.7));
    return sin(q.x*1.5)+cos(q.y*1.5);
  }
  float net(vec2 p,float far){
    float a=threads(p*1.15,clock), b=threads(p.yx*1.5+vec2(7.3,2.1),clock*1.15);
    // Thin and crisp underfoot, melting into an even glow before the threads grow finer than a pixel.
    float la=exp(-abs(a)*mix(6.5,2.,far)), lb=exp(-abs(b)*mix(6.5,2.,far));
    return (la*.62+lb*.45+la*lb*1.5)*mix(1.,.45,far);
  }`;

function water(clock:{value:number}) {
  return new T.Mesh(new T.SphereGeometry(300,32,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,fog:false,uniforms:{clock},
    vertexShader:'varying vec3 at; void main(){at=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`
      uniform float clock; varying vec3 at;
      float wave(float a){return .5+.5*sin(a*9.+clock*.21)*sin(a*17.-clock*.17+1.3)+.35*sin(a*41.+clock*.3);}
      void main(){
        vec3 d=normalize(at); float y=d.y;
        vec3 c=mix(vec3(.003,.068,.238),vec3(.006,.135,.40),smoothstep(-.05,.20,y));
        c=mix(c,vec3(.012,.30,.58),smoothstep(.14,.50,y));
        c=mix(c,vec3(.10,.66,.80),smoothstep(.42,.90,y));
        c=mix(c,vec3(.006,.02,.12),smoothstep(0.,-.5,y));
        // Beams fan out from the bright patch of surface overhead.
        vec2 p=d.xz/(max(y,.0)+.35)+vec2(.28,-.32);
        float a=atan(p.x,p.y), beam=smoothstep(.55,1.15,wave(a))*smoothstep(.02,.35,y)*(1.-smoothstep(.75,1.,y));
        c+=vec3(.10,.42,.46)*beam*.55;
        float sheet=smoothstep(.62,.95,y), q=sin(p.x*21.+clock*1.1+sin(p.y*17.))*sin(p.y*23.-clock*.9+sin(p.x*13.));
        c+=vec3(.55,.9,.85)*smoothstep(.35,.9,q)*sheet*.5+vec3(.8,1.,.9)*pow(max(dot(d,normalize(vec3(-.28,.9,.32))),0.),28.)*.8;
        gl_FragColor=linearToOutputTexel(vec4(c,1.));
      }`,
  }));
}

export async function openUndersea(load:ModelFetch, finishes:Finishes, reduced:boolean):Promise<Realm> {
  const model=await loadRealmModel(modelUrl,load,SEA_ORIGIN), tier=detectDeviceTier(), clock={value:0}, pixel={value:1}, high={value:800}, pause=inSmallSteps();
  const group=new T.Group(), scene=new T.Group(), top=SEA_ORIGIN.y;
  group.name='undersea';group.add(scene);
  // What was modelled round the garden keeps the garden's own corner as its origin.
  scene.position.copy(model.root.position);model.root.position.set(0,0,0);

  /** Everything down here: web of light on what faces up, reds swallowed by the water with distance. */
  const light=(more='')=>`
    vec3 up=inverseTransformDirection(normalize(normal),viewMatrix), face=normalize(vViewPosition);
    float away=length(vViewPosition), hush=smoothstep(10.,46.,away), facing=clamp(dot(normalize(normal),face),0.,1.);
    // The web is cast on the shape itself; the fine relief only catches it more or less.
    vec3 lie=inverseTransformDirection(normalize(nonPerturbedNormal),viewMatrix);
    float play=net(vWorld.xz*.80+lie.xz*.9+vWorld.y*.22,hush)*(.12+.88*smoothstep(-.1,.9,up.y))*smoothstep(2.,-12.,vWorld.y);
    outgoingLight+=diffuseColor.rgb*vec3(.84,1.10,1.0)*play*1.05*(1.-.7*vGlow);
    ${more}
    outgoingLight*=mix(vec3(1.),vec3(.52,.90,1.02),(1.-exp(-away*.030))*(1.-vGlow));`;
  const breathe='1.0+.16*sin(clock*1.3+vWorld.x*.35+vWorld.z*.27)';
  const swayBy=(amount:string)=>`
    #ifdef USE_INSTANCING
      float bend=max(0.,position.y); vec2 foot=instanceMatrix[3].xz; bend=${amount};
      transformed.x+=bend*sin(clock*.9+foot.x*.23+foot.y*.17+position.y*.45);
      transformed.z+=bend*.8*cos(clock*.7+foot.y*.21+position.y*.38);
    #endif`;
  const SWAY={kelp:'bend*.085',soft:'bend*bend*.16'} as const;
  type Ware=Seaware|'marble'|'ashlar'|'gold'|'bronze'|'mosaic';
  const made=new Map<string,T.MeshStandardMaterial>();
  const LOOK:Record<Ware,{relief:number;shine?:number;both?:boolean;more?:string}>={
    sand:{relief:.42},reefrock:{relief:.7},coral:{relief:1.2,both:true},weed:{relief:.8,both:true,more:`
      // Blades are thin: light from above comes through them.
      float through=pow(clamp(dot(-face,(viewMatrix*vec4(normalize(vec3(-.35,.85,.40)),0.)).xyz)*.5+.5,0.,1.),2.2);
      outgoingLight+=diffuseColor.rgb*(vec3(.85,1.05,.42)*through*1.15+vec3(.30,.42,.26));`},
    shell:{relief:.9,shine:.5,both:true,more:`
      // Mother-of-pearl: colours that slide over the surface as one moves.
      float rim=1.-facing; vec3 film=.5+.5*cos(6.2832*(vec3(0.,.33,.67)+rim*1.35+.10*sin(vWorld.x*1.3+vWorld.y*1.7)+.08*sin(vWorld.z*2.1)));
      outgoingLight+=film*(.05+.30*rim*rim)*(.45+.55*diffuseColor.rgb);`},
    shipwood:{relief:1},marble:{relief:.8,shine:.22,both:true},ashlar:{relief:1.1},gold:{relief:.7,shine:.95},bronze:{relief:1,shine:.6,both:true},mosaic:{relief:.8,shine:.25},
  };
  const ware=(name:Ware,sway?:keyof typeof SWAY)=>{
    const key=name+(sway?'-'+sway:'');
    let material=made.get(key);if(material)return material;
    const [map,normalMap,orm]=finishes.maps.get(name)!,look=LOOK[name];
    const stones=finishes.maps.get('reefrock')!;
    material=painted(new T.MeshStandardMaterial({map,normalMap,normalScale:new T.Vector2(look.relief,look.relief),roughnessMap:orm,metalnessMap:orm,roughness:1,metalness:1,
      ...(look.shine?{envMap:finishes.mirror,envMapIntensity:look.shine}:{}),...(look.both?{side:T.DoubleSide}:{})}),{clock,...(name==='sand'?{rockMap:{value:stones[0]}}:{})},{
      head:caustics+(name==='sand'?'\nuniform sampler2D rockMap;':''),
      ...(sway?{vertexHead:'uniform float clock;',vertex:swayBy(SWAY[sway])}:{}),
      ...(name==='reefrock'?{albedo:'diffuseColor.rgb*=1.55;'}:name==='marble'||name==='ashlar'?{albedo:'diffuseColor.rgb*=1.14;'}:name==='shipwood'?{albedo:'diffuseColor.rgb*=1.18;'}:{}),
      // The floor: broad drifts so no repeat shows, and bare rock where it is too steep for sand to lie.
      ...(name==='sand'?{albedo:`
        vec3 drift=texture2D(map,vMapUv*.137+.31).rgb; diffuseColor.rgb*=.86+.42*drift.g;
        vec3 floorUp=normalize(cross(dFdx(vWorld),dFdy(vWorld))); float steep=smoothstep(.16,.34,1.-abs(floorUp.y)+(drift.r-.85)*.5);
        if(steep>0.){
          vec3 side=abs(floorUp); side/=side.x+side.y+side.z;
          vec3 crag=texture2D(rockMap,vWorld.zy*.21).rgb*side.x+texture2D(rockMap,vWorld.xz*.21).rgb*side.y+texture2D(rockMap,vWorld.xy*.21).rgb*side.z;
          diffuseColor.rgb=mix(diffuseColor.rgb,crag*vec3(1.0,1.06,1.08),steep);
        }`}:{}),
      surface:light(look.more),glow:breathe},'sea-'+key);
    made.set(key,material);return material;
  };
  /** Pearls, lamps, skins and anything else without a texture of its own. */
  const smoothBy=(key:string,options:T.MeshStandardMaterialParameters={},sway?:keyof typeof SWAY)=>painted(new T.MeshStandardMaterial({roughness:.46,...options}),{clock},
    {head:caustics,...(sway?{vertexHead:'uniform float clock;',vertex:swayBy(SWAY[sway])}:{}),surface:light(`outgoingLight+=mix(vec3(.10,.30,.46),diffuseColor.rgb,.6)*pow(1.-facing,3.)*.35;`),glow:breathe},'sea-'+key);
  const plain=smoothBy('plain'),sheet=smoothBy('sheet',{side:T.DoubleSide}),soft=smoothBy('soft',{},'soft'),frond=smoothBy('frond',{side:T.DoubleSide},'kelp');
  const crystal=painted(new T.MeshStandardMaterial({roughness:.08,metalness:0,envMap:finishes.mirror,envMapIntensity:.9}),{clock},{head:caustics+`
    float facet(vec3 p){return abs(sin(p.x*2.1+sin(p.y*1.3))+sin(p.y*1.7+sin(p.z*1.9))+sin(p.z*2.3+sin(p.x*1.1)));}`,surface:light(`
      // Light bends inside: planes and flaws at two depths, sharper towards the edge.
      vec3 ray=-normalize(cameraPosition-vWorld), inner=vWorld+refract(ray,up,.66)*.9, deep=vWorld+refract(ray,up,.60)*2.2;
      float flaw=exp(-facet(inner*1.6)*5.)+.7*exp(-facet(deep*1.1+4.)*4.), rim=pow(1.-facing,2.4);
      vec3 tint=diffuseColor.rgb;
      outgoingLight=outgoingLight*.55+tint*tint*.55+tint*flaw*.75+mix(tint,vec3(1.),.55)*rim*.75;`),glow:breathe},'sea-crystal');
  const dress=(name:string,kind:string|undefined):T.Material=>{
    const sway=/^(kelp|seagrass)/.test(name)?'kelp':/^(anemone|coral-fan)/.test(name)?'soft':undefined;
    if(kind==='crystal')return crystal;
    if(kind&&kind in LOOK)return ware(kind as Ware,sway);
    return sway==='kelp'?frond:sway?soft:/^clam/.test(name)?sheet:plain;
  };
  // Swimmers bend along their length: `reach` sets where the tail begins.
  const swimmer=(key:string,vertex:string)=>painted(new T.MeshStandardMaterial({roughness:key==='fish'?.30:.55,...(key==='fish'?{side:T.DoubleSide,envMap:finishes.mirror,envMapIntensity:.5}:{})}),{clock},{vertexHead:'uniform float clock;',vertex,head:caustics,surface:light(key==='fish'?`
      vec3 scales=.5+.5*cos(6.2832*(vec3(.05,.35,.62)+(1.-facing)*1.1+vWorld.y*.25)); outgoingLight+=scales*pow(1.-facing,1.5)*.30;`:`
      float skin=sin(vWorld.x*9.+sin(vWorld.z*7.))*sin(vWorld.z*8.+sin(vWorld.y*9.)); outgoingLight*=1.+.05*skin;`),glow:'1.'},'sea-'+key);
  const fish=swimmer('fish',`transformed.x+=sin(clock*9.+instanceMatrix[3].x*.7+float(gl_InstanceID)*1.7-position.z*-4.)*.16*smoothstep(.25,-.95,position.z);`);
  const whale=swimmer('whale',`transformed.y+=sin(clock*1.1+position.z*.28)*.9*pow(smoothstep(2.,-7.5,position.z),1.6)-.06*abs(position.x)*sin(clock*1.1-.8)*smoothstep(1.8,4.6,abs(position.x));`);
  const manta=swimmer('manta',`transformed.y+=pow(abs(position.x)/2.9,1.5)*1.15*sin(clock*1.7-abs(position.x)*.6)+.08*sin(clock*1.7+1.);`);
  const turtle=swimmer('turtle',`transformed.y+=smoothstep(.6,1.8,abs(position.x))*.75*sin(clock*1.9+position.z*.8);`);
  const jelly=painted(new T.MeshLambertMaterial({transparent:true,opacity:.72,side:T.DoubleSide,depthWrite:false}),{clock},{vertexHead:'uniform float clock;',vertex:`
    float id=float(gl_InstanceID), beat=sin(clock*1.9+id*1.3);
    transformed.xz*=1.+.13*beat*smoothstep(1.,.0,position.y); transformed.y*=1.-.10*beat*step(0.,position.y);
    float trail=max(0.,-position.y); transformed.x+=trail*.16*sin(clock*1.4+id+position.y*1.7); transformed.z+=trail*.16*cos(clock*1.2+id*2.+position.y*1.5);`,
    head:'uniform float clock;',glow:'1.35',surface:`
    float rimlight=1.-abs(dot(normalize(normal),normalize(vViewPosition)));
    outgoingLight+=vColor.rgb*rimlight*rimlight*1.1; diffuseColor.a*=.45+.55*rimlight;`},'sea-jelly');

  const dome=water(clock);dome.renderOrder=-10;dome.frustumCulled=false;

  // The great clam stands in the middle of its plaza: it thins out where it would come between the camera and the pet.
  const petAt={value:new T.Vector3()};
  for(const mesh of model.solids){
    const [name,kind]=mesh.parent!.name.split('@');
    mesh.material=name==='whale'||name==='manta'||name==='turtle'?{whale,manta,turtle}[name]:dress(name,kind);
    mesh.receiveShadow=!name.startsWith('clam');
    if(name.startsWith('clam')&&kind!=='mosaic'){const own=mesh.material as T.Material,copy=own.clone();copy.onBeforeCompile=own.onBeforeCompile;copy.customProgramCacheKey=own.customProgramCacheKey;parted(copy,petAt,6.5);mesh.material=copy;}
    mesh.castShadow=!/^(walk|rim|whale|manta|turtle)/.test(name);
    if(name.includes('hidden'))mesh.visible=false;
    if(/^(whale|manta|turtle)$/.test(name))inMetres(mesh);
  }
  const schools:T.InstancedMesh[]=[], statics:T.InstancedMesh[]=[]; let jellies:T.InstancedMesh|undefined;
  for(const prop of model.props){
    if(prop.name.startsWith('fish')){prop.material=fish;prop.frustumCulled=false;schools.push(prop);continue;}
    if(prop.name==='jelly'){prop.material=jelly;prop.frustumCulled=false;jellies=prop;continue;}
    const [name,kind]=prop.name.split('@');
    prop.name=name;prop.userData.lit=!kind;prop.material=dress(name,kind);
    prop.receiveShadow=/^(coral-(table|brain)|rock)/.test(prop.name);
    prop.castShadow=/^(coral|rock)/.test(prop.name)&&tier==='desktop';
    for(const part of tiled(prop,40)){part.userData.lit=!kind;statics.push(part);}
  }
  scene.add(model.root);group.add(dome);
  // ---- the rest of the sea floor, from every shore out to the deep
  const step=tier==='desktop'?2.5:3.2, across=Math.ceil((WORLD[2]-WORLD[0]+48)/step), down=Math.ceil((WORLD[3]-WORLD[1]+48)/step), x0=WORLD[0]-24, z0=WORLD[1]-24;
  const at3=new Float32Array((across+1)*(down+1)*3), lie=new Float32Array((across+1)*(down+1)*2), paint=new Uint8Array((across+1)*(down+1)*4), faces:number[]=[];
  const sand=[new T.Color('#c9cfc4'),new T.Color('#efe3c4'),new T.Color('#a3bfc2'),new T.Color('#a3b1b4'),new T.Color('#d2d4c4')], tone=new T.Color();
  for(let j=0;j<=down;j++)for(let k=0;k<=across;k++){
    if(k%20===0)await pause();
    const x=x0+k*step,z=z0+j*step,y=seabed(x,z),n=j*(across+1)+k, rim=Math.hypot(x-MIDDLE[0],z-MIDDLE[1])-GARDEN;
    // Tucked just under the garden's own floor where the two overlap.
    at3.set([x,y-(rim<-.5?.24:rim<2.6?.14:0),z],n*3);lie.set([(x-SEA_ORIGIN.x)*256,(SEA_ORIGIN.z-z)*256],n*2);
    const t=.5+.5*Math.sin(x*.16+Math.sin(z*.11)*2)*Math.cos(z*.14), steep=Math.min(1,Math.abs(seabed(x+1,z)-y)+Math.abs(seabed(x,z+1)-y));
    tone.copy(sand[0]).lerp(sand[1],t).lerp(sand[2],.4*(.5+.5*Math.sin(x*.05-z*.07))).lerp(sand[3],Math.max(0,steep-.45)*1.4).lerp(sand[4],Math.max(0,1-Math.max(0,rim)/10));
    paint.set([Math.sqrt(tone.r)*255,Math.sqrt(tone.g)*255,Math.sqrt(tone.b)*255,0],n*4);
    if(j<down&&k<across){
      const mid=Math.hypot(x+step/2-MIDDLE[0],z+step/2-MIDDLE[1]);
      if(mid>GARDEN-3.4)faces.push(n,n+across+1,n+1,n+1,n+across+1,n+across+2);
    }
  }
  const floorShape=new T.BufferGeometry();
  floorShape.setAttribute('position',new T.BufferAttribute(at3,3));floorShape.setAttribute('color',new T.BufferAttribute(paint,4,true));floorShape.setAttribute('uv',new T.BufferAttribute(lie,2));floorShape.setIndex(faces);floorShape.computeVertexNormals();
  const floor=new T.Mesh(floorShape,ware('sand'));floor.name='open-seabed';floor.receiveShadow=true;group.add(floor);
  // Reefs, rocks and weed along the shelf, denser near the shore.
  const random=(()=>{let s=4711;return ()=>(s=(s*16807)%2147483647)/2147483647;})(), spot=new T.Object3D(), tint=new T.Color();
  const kinds=new Map<string,T.InstancedMesh[]>();for(const prop of statics){const known=kinds.get(prop.name)??[];if(!known.some(p=>p.geometry===prop.geometry))kinds.set(prop.name,[...known,prop]);}
  const beds=new Map<string,{m:T.Matrix4;c:T.Color}[]>(), hues=['#ff6b94','#ff8f42','#9e6bff','#ffd652','#47e0cc','#ff4d4d','#5c94ff','#ff9ec7'];
  const sow=(kind:string,x:number,z:number,s:number,hue?:string)=>{
    spot.position.set(x,seabed(x,z)-.06*s,z);spot.rotation.set(0,random()*6.28,0);spot.scale.setScalar(s);spot.updateMatrix();
    const j=.86+.22*random();tint.set(hue??'#ffffff').multiplyScalar(j);
    (beds.get(kind)??beds.set(kind,[]).get(kind)!).push({m:spot.matrix.clone(),c:tint.clone()});
  };
  const clumps=tier==='desktop'?150:90;
  for(let made=0,tries=0;made<clumps&&tries<6000;tries++){
    await pause();
    const x=WORLD[0]+12+random()*(262-WORLD[0]-24),z=WORLD[1]+12+random()*(WORLD[3]-WORLD[1]-24),y=seabed(x,z);
    if(y>-3||Math.hypot(x-MIDDLE[0],z-MIDDLE[1])<GARDEN+3||random()<(y<-18?.55:0))continue;
    made++;
    const pair=[hues[Math.floor(random()*8)],hues[Math.floor(random()*8)]], theme=random();
    if(theme<.28)for(let k=0;k<3+random()*4;k++)sow('kelp',x+(random()-.5)*7,z+(random()-.5)*7,.7+random()*Math.min(.6,(-y-3)*.08));
    else for(let k=0;k<5+random()*6;k++){const r=random()*5,a=random()*6.28;sow(['coral-branch','coral-brain','coral-tube','anemone','coral-table','coral-fan'][Math.floor(random()*(r<2.5?6:4))],x+Math.cos(a)*r,z+Math.sin(a)*r,(.6+random()*.9)*(r<2.5?1.35:1),pair[k%2]);}
    if(random()<.6)sow(random()<.5?'rock-0':'rock-1',x+(random()-.5)*6,z+(random()-.5)*6,1+random()*2.2);
    for(let k=0;k<4;k++)sow('seagrass',x+(random()-.5)*11,z+(random()-.5)*11,.8+random()*.9);
  }
  for(const [kind,items] of beds){
    for(const like of kinds.get(kind)??[]){
    const mesh=new T.InstancedMesh(like.geometry,like.material,items.length);mesh.name=kind;mesh.castShadow=like.castShadow;mesh.receiveShadow=like.receiveShadow;
    items.forEach(({m,c},i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c);});
    group.add(mesh);statics.push(...tiled(mesh,40));
    }
  }
  // The surface seen from underneath.
  const roof=new T.Mesh(new T.CircleGeometry(150,40).rotateX(Math.PI/2),new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{clock},
    vertexShader:'varying vec3 at;varying float far;void main(){at=(modelMatrix*vec4(position,1.)).xyz;far=length(position.xz);gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);}',
    fragmentShader:`uniform float clock;varying vec3 at;varying float far;void main(){vec2 p=at.xz;
      float a=sin(p.x*.42+clock*.7+sin(p.y*.31+clock*.4)*1.7),b=sin(p.y*.50-clock*.6+sin(p.x*.36-clock*.3)*1.9),c=sin((p.x+p.y)*1.3+clock*1.3+a*2.)*sin((p.x-p.y)*1.1-clock+b*2.);
      float net=pow(1.-abs(a*b),5.)+.5*pow(max(0.,c),4.); float window=1.-smoothstep(3.,46.,far);
      vec3 col=mix(vec3(.02,.22,.46),vec3(.34,.84,.90),window)+vec3(.55,.80,.78)*net*(.10+.55*window);
      float grazingFade=smoothstep(.04,.18,abs(normalize(cameraPosition-at).y));
      gl_FragColor=linearToOutputTexel(vec4(col,(.35+.55*window)*(1.-smoothstep(60.,140.,far))*grazingFade));}`}));
  roof.position.y=-.03;roof.renderOrder=1;group.add(roof);
  for(const m of [...made.values(),plain,sheet,soft,frond,crystal,fish,whale,manta,turtle,jelly])m.toneMapped=false;

  // ---- light shafts, bubbles and drifting specks
  const shaft=new T.CylinderGeometry(1.4,3.2,25,20,1,true);
  const beams=new T.InstancedMesh(shaft,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms:{clock},
    vertexShader:`uniform float clock; varying vec2 vUv; varying float face,life; void main(){
      vUv=uv; float id=float(gl_InstanceID); life=.55+.45*sin(clock*.35+id*2.3);
      vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.); vec3 n=normalize(normalMatrix*mat3(instanceMatrix)*normal);
      face=abs(dot(n,normalize(p.xyz))); gl_Position=projectionMatrix*p;}`,
    fragmentShader:`varying vec2 vUv; varying float face,life; void main(){
      float a=pow(face,2.2)*smoothstep(0.,.45,vUv.y)*(1.-smoothstep(.85,1.,vUv.y)*.5)*life;
      gl_FragColor=vec4(vec3(.42,.95,.92)*a*.17,1.);}`}),11);
  const pose=new T.Object3D();
  ([[70,102,1.1],[92,84,1.4],[64,70,1.0],[104,72,1.2],[80,46,1.9],[34,92,1.5],[126,92,1.6],[122,50,1.3],[46,60,.9],[84,122,1.2],[58,116,1.0]] as const).forEach(([x,z,s],i)=>{
    pose.position.set(x,11.8,z);pose.rotation.set(.16,0,.14);pose.scale.set(s,1,s);pose.updateMatrix();beams.setMatrixAt(i,pose.matrix);
  });
  // Haloes round everything that shines: the water scatters light.
  const halo:number[]=[], m=new T.Matrix4(), v=new T.Vector3();
  const shine=(at:T.Vector3Like,r:number,g:number,b:number,size:number)=>halo.push(at.x,at.y,at.z,r,g,b,size);
  for(const prop of statics){
    if(prop.name!=='lantern'&&prop.name!=='glowcap'||!prop.userData.lit)continue;
    for(let i=0;i<prop.count;i++){
      prop.getMatrixAt(i,m);const c=new T.Color(1,.80,.45);
      if(prop.name==='glowcap')prop.getColorAt(i,c);
      v.set(...(prop.name==='lantern'?[.72,1.92,0]:[0,1.5,0]) as [number,number,number]).applyMatrix4(m);shine(v,c.r,c.g,c.b,prop.name==='lantern'?2.6:2.8);
    }
  }
  for(const [x,y,z,r,g,b,s] of [[80,4.8,94.4,1,.72,.9,7],[80,20,55,1,.8,.95,7],[80,9.4,62.3,1,.75,.6,4],[38,7,46,.3,.85,1,12],[44,4,49,.8,.4,1,7],[33,4,50,1,.45,.8,7],[33,4,41,.5,.5,1,7],[120.6,3.6,99.2,1,.75,.25,4.5],
    [77,9.8,114,1,.8,.45,3],[79,9.6,114,1,.8,.45,3],[81,9.8,114,1,.8,.45,3],[70.7,20,59,.8,.6,1,3.4],[89.3,20,59,.8,.6,1,3.4],[73.6,26,49.4,.5,.95,1,3.6],[86.4,23.6,49.4,.5,.95,1,3.6],[34,4.2,94,.4,.95,.9,5]] as const)shine({x,y,z},r,g,b,s);
  const fixed=halo.length/7, drifters=jellies?.count??0;
  for(let i=0;i<drifters;i++){const c=new T.Color();jellies!.getColorAt(i,c);shine({x:0,y:-60,z:0},c.r,c.g,c.b,4.2);}
  const haloData=new T.InterleavedBuffer(new Float32Array(halo),7), haloShape=new T.BufferGeometry();
  haloShape.setAttribute('position',new T.InterleavedBufferAttribute(haloData,3,0));haloShape.setAttribute('tone',new T.InterleavedBufferAttribute(haloData,4,3));
  const haloes=new T.Points(haloShape,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{clock,high},
    vertexShader:`uniform float clock,high; attribute vec4 tone; varying vec3 c; void main(){
      vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; float d=-p.z;
      gl_PointSize=min(512.,tone.w*(.94+.06*sin(clock*1.3+position.x))*projectionMatrix[1][1]*high*.5/d);
      c=tone.rgb*exp(-d*d*.00022)*smoothstep(1.,6.,d);}`,
    fragmentShader:'varying vec3 c; void main(){float r=length(gl_PointCoord-.5)*2.,a=max(0.,1.-r);gl_FragColor=vec4(c*(a*a*a*.50+a*a*.10),1.);}'}));
  haloes.frustumCulled=false;haloes.renderOrder=2;scene.add(haloes);
  beams.frustumCulled=false;beams.renderOrder=3;scene.add(beams);
  const dots=(count:number)=>{
    const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(count*3).map((_,i)=>Math.abs(Math.sin(i*127.1+3.3)*43758.5453)%1),3));return g;
  };
  const focus={value:new T.Vector3()};
  const specks=new T.Points(dots(tier==='phone'?260:620),new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{clock,focus,pixel},
    vertexShader:`uniform float clock,pixel; uniform vec3 focus; varying float a; void main(){
      vec3 p=position*vec3(44.,20.,44.)+vec3(sin(clock*.2+position.y*40.)*.8,-clock*.16,cos(clock*.17+position.x*50.)*.8);
      p=mod(p-focus,vec3(44.,20.,44.))+focus-vec3(22.,7.,22.);
      vec4 v=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; float d=-v.z; gl_PointSize=min(7.,(1.+2.*position.z)*16./d)*pixel; a=smoothstep(22.,8.,d)*smoothstep(.4,2.,d)*(.5+.5*sin(clock+position.x*90.));}`,
    fragmentShader:'varying float a; void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(.5,.95,.9)*smoothstep(.5,.0,r)*a*.55,1.);}'}));
  specks.frustumCulled=false;specks.renderOrder=4;scene.add(specks);
  const vents=[[80,91.3],[126,96],[38,41],[31,102],[87,133.6],[108,66],[60,112],[122,44]];
  const bubbles=new T.Points(dots(vents.length*14),new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{clock,pixel,vents:{value:vents.map(([x,z])=>new T.Vector2(x,z))}},
    vertexShader:`uniform float clock,pixel; uniform vec2 vents[${vents.length}]; varying float a; void main(){
      int id=gl_VertexID; float t=fract(position.x+clock*(.05+.03*position.y)); vec2 o=vents[id%${vents.length}]+(position.yz-.5)*1.6;
      vec3 p=vec3(o.x+sin(t*20.+position.z*30.)*.25,4.+t*22.,o.y+cos(t*17.+position.y*30.)*.25);
      vec4 v=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; gl_PointSize=min(40.,(40.+80.*position.z)*(.6+.7*t)/-v.z)*pixel; a=smoothstep(0.,.06,t)*smoothstep(1.,.8,t)*smoothstep(70.,30.,-v.z);}`,
    fragmentShader:`varying float a; void main(){vec2 p=gl_PointCoord-.5; float r=length(p)*2.; if(r>1.)discard;
      float ring=smoothstep(.62,.95,r), spark=smoothstep(.28,.0,length(p-vec2(-.17,-.17))*2.);
      gl_FragColor=vec4(vec3(.72,1.,1.),(ring*.55+spark*.9+.07)*a);
      #include <colorspace_fragment>
    }`}));
  bubbles.frustumCulled=false;bubbles.renderOrder=5;scene.add(bubbles);

  const part=(name:string)=>{
    const pieces=model.parts.filter(p=>p.name.split('@')[0]===name);
    if(pieces.length===1)return pieces[0];
    const whole=new T.Group();whole.position.copy(pieces[0].position);model.root.add(whole);
    for(const piece of pieces){piece.position.set(0,0,0);whole.add(piece);}
    return whole;
  };
  const lid=part('clam-lid'), big=part('whale'), ray=part('manta'), shell=part('turtle');
  const ray2=ray.clone(true), shells=[shell,shell.clone(true),shell.clone(true)], calf=big.clone(true);
  calf.scale.setScalar(.42);scene.add(ray2,shells[1],shells[2],calf);
  for(const s of shells)s.scale.setScalar(.85);
  const circle=(object:T.Object3D,angle:number,x:number,z:number,rx:number,rz:number,y:number,bank:number)=>{
    const px=x+Math.cos(angle)*rx,pz=z+Math.sin(angle)*rz;
    object.position.set(px,y,pz);
    object.rotation.set(0,Math.atan2(-Math.sin(angle)*rx,Math.cos(angle)*rz),bank,'YXZ');
  };
  await pause();group.updateMatrixWorld(true);await pause();
  const open=new T.BufferGeometry();open.setAttribute('position',new T.BufferAttribute(at3,3));open.setIndex(faces);
  const surfaces=[open,...model.walk.map(worldSurface)], graph=shiftGraph(model.graph,SEA_ORIGIN), at=graph.places;
  const grid=await groundGrid(surfaces.slice(1),[MIDDLE[0]-66,MIDDLE[1]-66,MIDDLE[0]+66,MIDDLE[1]+66]);
  const ground=(x:number,z:number)=>{const y=Math.hypot(x-MIDDLE[0],z-MIDDLE[1])<GARDEN+1?grid(x,z):-200;return y>-100?y:seabed(x,z);};
  const homes=[[80,92,7,6.2],[122,52,8,4.2],[120,92,9,6.5],[78,62,15,8],[40,92,9,6],[98,110,8,5],[60,76,9,6.5],[84,118,7,5.5],
    // and along the island: off the pier, in the two coves and by the west shore
    ...([[146,292,7,-5.5],[60,128,6,-2.2],[214,122,7,-4.5],[-8,112,8,-6.5]] as const).map(([a,b,r,h])=>[a-SEA_ORIGIN.x,b-SEA_ORIGIN.z,r,h-SEA_ORIGIN.y-2.2])];
  let lastOverview=false,lastTime=-1e9;
  const outline=([[22,9,80],[138,9,80],[80,9,22],[80,5,140],[80,26,50]] as const).map(([x,y,z])=>[x+SEA_ORIGIN.x,y+SEA_ORIGIN.y,z+SEA_ORIGIN.z] as const);
  return {
    id:'sea',group,surfaces,boxes:graph.boxes,ground,spawn:graph.spawn,water:true,gate:-90,ceiling:2,
    places:[
      {id:'arrival',zh:'潛水鐘灣',en:'Diving Bell Bay',tint:'#f2b04a',at:at.arrival},
      {id:'plaza',zh:'巨貝廣場',en:'Giant Clam Plaza',tint:'#ffb3d4',at:at.plaza},
      {id:'palace',zh:'珍珠螺宮',en:'Pearl Shell Palace',tint:'#bda2f2',at:at.palace},
      {id:'coral',zh:'彩虹珊瑚園',en:'Rainbow Coral Garden',tint:'#ff8a5c',at:at.coral},
      {id:'wreck',zh:'沉船寶藏',en:'Sunken Galleon',tint:'#ffd24a',at:at.wreck},
      {id:'kelp',zh:'海馬遺跡',en:'Seahorse Ruins',tint:'#74d89a',at:at.kelp},
      {id:'crystal',zh:'水晶谷',en:'Crystal Hollow',tint:'#59e8ff',at:at.crystal},
    ],
    route:pathFinder(graph),
    mapCamera:aspect=>realmMapCamera(aspect,outline,.95),
    update({time,camera,overview,x,y,z,view}){
      const t=clock.value=reduced?0:time/1000;
      dome.visible=roof.visible=beams.visible=specks.visible=!overview&&camera.position.y<.05;haloes.visible=!overview;
      roof.position.x=camera.position.x;roof.position.z=camera.position.z;
      dome.position.copy(camera.position);focus.value.set(x-scene.position.x,y-scene.position.y,z-scene.position.z);
      pixel.value=view.ratio;high.value=view.height;petAt.value.set(x,y+.5,z);
      // Past this distance everything has dissolved into the blue. Tiles come and go through a door (fade.ts), with a few
      // metres' grace so that one hovering at the edge does not flicker; at once on the map or on coming back down.
      const jump=overview!==lastOverview||time-lastTime>500;lastOverview=overview;lastTime=time;
      for(const tile of statics){
        if(overview){FADES.set(tile,true,0,true);continue;}
        const s=tile.boundingSphere!;v.copy(s.center).applyMatrix4(tile.matrixWorld);
        const reach=(tile.name==='kelp'?95:tile.name.startsWith('rock')?90:tier==='desktop'?70:54)-(FADES.shows(tile)?0:4);
        FADES.set(tile,Math.hypot(v.x-camera.position.x,v.z-camera.position.z)-s.radius<reach,0,jump);
      }
      lid.rotation.x=-.62-.13*Math.sin(t*.7);
      const a=t*.045+2.2;
      circle(big,a,80,78,44,40,20+Math.sin(t*.12)*2.4,.10);circle(calf,a-.2,80,78,39,35,16.5+Math.sin(t*.3)*1.2,.10);
      circle(ray,-t*.11,104,74,24,20,11.5+Math.sin(t*.4)*1.6,-.2);ray.rotation.y+=Math.PI;circle(ray2,t*.09+2,52,82,21,24,13.5+Math.sin(t*.33+1)*1.5,.2);
      shells.forEach((s,i)=>circle(s,t*(.07+.012*i)+i*2.1,[80,44,112][i],[90,88,58][i],[13,11,12][i],[11,15,12][i],[8.6,9.5,9.8][i]+Math.sin(t*.5+i)*.7,.15));
      let id=0;
      for(const school of schools){
        for(let i=0;i<school.count;i++,id++){
          const flock=Math.floor(i/23),home=homes[(flock*5+schools.indexOf(school)*3)%homes.length];
          const way=flock%2?-1:1,q=way*(t*(.17+.03*(flock%3))+flock*1.9)+((i*.61803)%1-.5)*1.25,spread=((i*.41421)%1-.5)*3.1;
          const rx=home[2]+spread,rz=home[2]*.8+spread;
          const dx=-Math.sin(q)*rx*way,dz=Math.cos(q)*rz*way;
          pose.position.set(home[0]+Math.cos(q)*rx,home[3]+2.2+((i*.73205)%1-.5)*2.4+Math.sin(t*.6+i)*.25,home[1]+Math.sin(q)*rz);
          pose.rotation.set(0,Math.atan2(dx,dz),0);pose.scale.setScalar(.62+.36*((i*.2360679)%1));pose.updateMatrix();school.setMatrixAt(i,pose.matrix);
        }
        school.instanceMatrix.needsUpdate=true;
      }
      if(jellies){
        for(let i=0;i<jellies.count;i++){
          const q=i*2.39996,r=12+i*1.75;
          pose.position.set(80+Math.cos(q)*r+Math.sin(t*.1+i)*1.5,10.5+(i*.618%1)*7+Math.sin(t*.35+i*1.7)*1.3,80+Math.sin(q)*r+Math.cos(t*.09+i)*1.5);
          pose.rotation.set(Math.sin(t*.3+i)*.14,i,Math.cos(t*.25+i)*.14);pose.scale.setScalar(.75+.9*(i*.4142%1));pose.updateMatrix();jellies.setMatrixAt(i,pose.matrix);
          pose.position.toArray(haloData.array as Float32Array,(fixed+i)*7);haloData.array[(fixed+i)*7+1]+=.4;
        }
        jellies.instanceMatrix.needsUpdate=true;haloData.needsUpdate=true;
      }
    },
    release(){surfaces.forEach(f=>f.dispose());group.removeFromParent();disposeGroup(group);for(const m of [...made.values(),plain,sheet,soft,frond,crystal,fish,whale,manta,turtle,jelly])m.dispose();},
  };
}
