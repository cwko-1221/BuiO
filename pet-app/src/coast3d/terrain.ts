import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { detectDeviceTier } from './device';
import { ASSETS, objects, type Placement } from './assets';
import { dressGround, type GroundMaps } from './ground';
import { WIDTH, DEPTH, CHUNK, seedFastGrids, terrain, trails, type Surface } from './island';
import { sampleGround, type GroundSamples } from './ground-samples';

const colors: Record<Surface,[number,number,number]> = {
  grass:[110,156,62], soil:[200,148,99], sand:[233,197,142], stone:[197,165,145], wood:[161,111,64], rock:[145,141,143],
};
const palette = Object.keys(colors) as Surface[];
const TILE=128;
/** The town's own ground, and the sand and rock it shares with the sea and the sky. */
export type GroundSet={maps:GroundMaps;sand:readonly T.Texture[];cliff:readonly T.Texture[]};
export type ArtMaterials=Partial<Record<Surface|'water',T.Texture>>;
const hash=(x:number,y:number)=> { const a=Math.sin(x*127.1+y*311.7)*43758.5453;return a-Math.floor(a); };
export function surfacePixels(surface:Surface) {
  const values=new Uint8Array(TILE*TILE*4), rgb=colors[surface];
  for(let y=0;y<TILE;y++) for(let x=0;x<TILE;x++) {
    const u=x/TILE, v=y/TILE;
    const fine=hash(x,y)-.5, mottled=Math.sin(u*2*Math.PI)*Math.sin(v*4*Math.PI+.5)
      +.35*Math.cos((u*3+v*2)*2*Math.PI);
    let delta = mottled*6+fine*12;
    if(surface==='stone') {
      const row=y>>5, sx=(x+(row%2)*32)%64, sy=y%32;
      const rounded = Math.hypot(Math.max(0,3-Math.min(sx,63-sx)),Math.max(0,3-Math.min(sy,31-sy)));
      delta += Math.min(sx,63-sx,sy,31-sy)<1 || rounded>3.25 ? -29 : (sy===1 || sx===1 ? 19 : 10*hash(Math.floor((x+(row%2)*32)/64)%2,row)-5);
    }
    if(surface==='wood') delta += (y%32<2?-38:0)+7*Math.sin((v*19+.08*Math.sin(u*Math.PI*2))*Math.PI*2);
    if(surface==='grass') delta += 8*Math.sin((u*19+v*30)*Math.PI*2)*Math.sin((u*7-v*13)*Math.PI*2);
    if(surface==='rock') delta += 6*Math.cos((u*3+v*7+.19*Math.sin(u*6.28))*6.28);
    const i=(y*TILE+x)*4;
    for(let c=0;c<3;c++) values[i+c]=Math.round(Math.min(255,Math.max(0,rgb[c]+delta)));
    values[i+3]=255;
  }
  return { data:values,width:TILE,height:TILE };
}
function surfaceTexture(key:Surface) {
  const {data,width,height}=surfacePixels(key);
  const t=new T.DataTexture(data,width,height);
  t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;
  t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true;
  return t;
}
/** Shared with the water and the seabed: whether the deep is there, and how clear the surface is round a diver. */
export const SEA_VIEW={dusk:{value:0},rain:{value:0},dark:{value:0},ready:{value:0},clear:{value:0},diver:{value:new T.Vector3()}};
export function groundMaterials(art:ArtMaterials, ground:GroundSet,plots:Placement[],clock:{value:number}) {
  const phone=detectDeviceTier()==='phone';
  const textures=Object.fromEntries((['stone','wood','rock'] as const).map(k=>[k,art[k]??surfaceTexture(k)])) as Record<'stone'|'wood'|'rock',T.Texture>;
  const terrainMaterial=new T.MeshStandardMaterial({roughness:.93});
  const atlas=dressGround(terrainMaterial,ground.maps,ground.sand,ground.cliff,SEA_VIEW.ready,phone,SEA_VIEW,plots,clock);
  return {terrainMaterial,textures,atlas};
}

/** Work alongside model downloads. A blocked or missing worker must never
 * prevent entry. In that case the same calculation runs in createTerrain. */
export function prepareGround(signal: AbortSignal): Promise<GroundSamples | undefined> {
  return new Promise(resolve => {
    if (signal.aborted || typeof Worker === 'undefined') return resolve(undefined);
    let worker: Worker;
    try { worker = new Worker(new URL('./ground-worker.ts', import.meta.url), { type: 'module' }); }
    catch { return resolve(undefined); }
    const stop = (samples?: GroundSamples) => {
      worker.terminate();
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      resolve(samples);
    };
    const cancel = () => stop();
    const timer = setTimeout(cancel, 2500);
    signal.addEventListener('abort', cancel, { once: true });
    worker.onmessage = ({ data }: MessageEvent<GroundSamples>) => stop(data);
    worker.onerror = event => { event.preventDefault(); cancel(); };
    worker.onmessageerror = cancel;
  });
}

export function createTerrain(material:T.Material, samples=sampleGround()) {
  const pieces:T.Mesh<T.BufferGeometry,T.Material>[]=[];
  const { y, edges, blend: weights } = samples;
  seedFastGrids(new Float32Array(y),edges);
  // Normals use the same neighbours on both sides of every chunk boundary.
  // Use 48x48m terrain tiles (20 chunks total vs 48) to halve terrain draw calls while preserving frustum culling.
  const tileStep=CHUNK*3;
  const get=(x:number,z:number)=>y[Math.min(DEPTH,Math.max(0,z))*(WIDTH+1)+Math.min(WIDTH,Math.max(0,x))];
  for(let z0=0;z0<DEPTH;z0+=tileStep) for(let x0=0;x0<WIDTH;x0+=tileStep) {
    const nx=Math.min(tileStep,WIDTH-x0), nz=Math.min(tileStep,DEPTH-z0);
    const xyz:number[]=[], blend:number[]=[], normals:number[]=[], uv:number[]=[], height:number[]=[], indices:number[]=[];
    for(let j=0;j<=nz;j++) for(let i=0;i<=nx;i++) {
      const x=x0+i,z=z0+j, at=z*(WIDTH+1)+x, w=at*4;
      xyz.push(x,y[at],z); blend.push(weights[w],weights[w+1],weights[w+2],weights[w+3]); uv.push(x,z); height.push(y[at]);
      const gx=get(x-1,z)-get(x+1,z),gz=get(x,z-1)-get(x,z+1);
      const len=Math.hypot(gx,2,gz);normals.push(gx/len,2/len,gz/len);
      if(i<nx && j<nz) { const a=j*(nx+1)+i,b=a+nx+1;indices.push(a,b,a+1,a+1,b,b+1); }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    g.setAttribute('blend',new T.Float32BufferAttribute(blend,4));
    g.setAttribute('altitude',new T.Float32BufferAttribute(height,1));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);
    const mesh=new T.Mesh(g,material);
    mesh.name='terrain-'+(x0/tileStep)+'-'+(z0/tileStep);mesh.receiveShadow=true;
    // The sea is opaque, so seabed far from any shore is kept for collision but never drawn.
    let deepest=-Infinity;for(const y of height)deepest=Math.max(deepest,y);
    mesh.visible=deepest>-.2;
    pieces.push(mesh);
  }
  return { pieces, edges };
}

const escarpments=[
  {ridge:[[104,180],[96,178],[88,174],[77,170],[71,164]], depth:2.9, basin:false},
  {ridge:[[183.5,177.2],[174,178.9],[165,177.8],[157,178.7],[150,180]], depth:3.3, basin:false},
  {ridge:[[209.3,53],[205,57.3],[200.6,60.1],[195.3,62],[189.0,62.8],[183.8,61.6]], depth:2.8, basin:true},
];
export function createScarps(material:T.Material) {
  const geos=escarpments.map(({ridge,depth,basin})=>{
    const points:number[]=[],wear:number[]=[],indices:number[]=[];
    const rows=[0,.16,.38,.70,.92,1];
    const horizontal=[0,.08,.17,.39,.80,1];
    const total=ridge.slice(1).reduce((sum,[x,z],i)=>sum+Math.hypot(x-ridge[i][0],z-ridge[i][1]),0);
    let column=0,distance=0;
    for(let i=1;i<ridge.length;i++){
      const [x,z]=ridge[i-1],[u,v]=ridge[i],dx=u-x,dz=v-z,length=Math.hypot(dx,dz);
      const nx=-dz/length,nz=dx/length,count=Math.ceil(length/1.1);
      for(let j=i===1?0:1;j<=count;j++){
        const t=j/count,s=distance+t*length,baseX=x+dx*t,baseZ=z+dz*t;
        const variation=Math.sin(s*.87)+.34*Math.sin(s*2.44);
        const base=terrain(baseX-nx*.18,baseZ-nz*.18).y;
        const width=depth+.26*variation;
        const returnToGrade=1-Math.min(1,Math.min(s,total-s)/3.5);
        const cap=terrain(baseX+nx*width,baseZ+nz*width).y;
        const bottom=basin?Math.min(base-.28,cap-.42):Math.min(.04,base)-.23;
        const height=Math.max(.24,cap+.04-bottom);
        for(let row=0;row<rows.length;row++){
          const bulge=row===0?-.32:row===rows.length-1?0:(.32+Math.sin(s*1.44+row*.93)*.16)*(row%2===0?1:-.5);
          const offset=width*horizontal[row]+bulge+returnToGrade*1.67*(1-horizontal[row]);
          const y=bottom+height*rows[row];
          points.push(baseX+nx*offset,y,baseZ+nz*offset);
          // Alternate beds stand out and hang back: edges and hollows for rock.ts, and the height above the foot.
          wear.push(row===0||row===rows.length-1?0:row%2===0?-.28:.34,height*rows[row]+.12);
          if(column===0||row===rows.length-1)continue;
          const k=column*rows.length+row,p=k-rows.length;
          indices.push(p,k,p+1,p+1,k,k+1);
        }
        column++;
      }
      distance+=length;
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geometry.setAttribute('rockWear',new T.Float32BufferAttribute(wear,2));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    return geometry;
  });
  const merged=mergeGeometries(geos,false);
  if(merged){
    geos.forEach(g=>g.dispose());
    const scarp=new T.Mesh(merged,material);
    scarp.name='island-scarps';
    // The bank lies close over the ground: casting, it striped itself and the sand with its own shadow.
    scarp.receiveShadow=true;scarp.castShadow=false;
    return [scarp];
  }
  return geos.map(geometry=>{
    const scarp=new T.Mesh(geometry,material);
    scarp.receiveShadow=true;scarp.castShadow=false;
    return scarp;
  });
}

export function createWater(detail:T.Texture|undefined, reefs:readonly (readonly [x:number,z:number,r:number])[], cachedEdges?:Float32Array) {
  const phone=detectDeviceTier()!=='desktop';
  const material=new T.ShaderMaterial({
    transparent:true,
    uniforms:{ dusk:SEA_VIEW.dusk,rain:SEA_VIEW.rain,dark:SEA_VIEW.dark, clear:SEA_VIEW.clear, diver:SEA_VIEW.diver, clock:{value:0}, foam:{value:null as T.DataTexture|null}, caustics:{value:detail??null} },
    vertexShader:`varying vec3 world; void main(){ world=(modelMatrix*vec4(position,1.0)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(world,1.0); }`,
    fragmentShader:`
      uniform float clock,clear,dark,dusk,rain;uniform vec3 diver;uniform sampler2D foam;uniform sampler2D caustics; varying vec3 world;
      // Non-repeating multi-octave rotated wave field (zero aerial grid tiling).
      float waveField(vec2 p, float t){
        mat2 r1=mat2(.7986,-.6018,.6018,.7986);
        mat2 r2=mat2(.9205,.3907,-.3907,.9205);
        vec2 a=r1*p*.17+vec2(t*.26,-t*.18);
        vec2 b=r2*p*.29+vec2(-t*.21,t*.31);
        float w1=sin(a.x+sin(a.y*.83+t*.22))*cos(a.y*.91-sin(a.x*.67));
        float w2=sin(b.x*1.17-b.y*.74+w1*.85)*cos(b.y*1.09+b.x*.61-t*.19);
        return w1*.56+w2*.44;
      }
      void main(){
        vec2 p=world.xz;
        vec2 uv=(p+vec2(.5))/vec2(${WIDTH+1}.0,${DEPTH+1}.0);
        // Clamp mask cleanly outside island map so open ocean stays deep & uniform.
        float inMap=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
        vec3 coast=mix(vec3(1.,0.,0.),texture2D(foam,clamp(uv,vec2(.002),vec2(.998))).rgb,inMap);
        float depth=(coast.r-.5)*20.0;
        float cove=inMap*max(1.-smoothstep(8.,30.,length(p-vec2(60.,132.))),.67*(1.-smoothstep(7.,27.,length(p-vec2(163.,120.)))));
        float shallows=smoothstep(-.25,11.5,depth)*(1.-.78*cove);
        float deepBand=smoothstep(6.5,24.,depth)*(1.-.65*cove);

        // Genshin coastal water palette: luminous emerald-turquoise shallows -> vibrant cerulean -> deep jewel sapphire.
        vec3 shallowCol=vec3(.042,.75,.66);
        vec3 midCol=vec3(.018,.30,.67);
        vec3 deepCol=vec3(.009,.125,.42);
        vec3 c=mix(shallowCol,midCol,shallows);
        c=mix(c,deepCol,deepBand);

        vec3 toEye=cameraPosition-world;
        float camDist=length(toEye);
        vec3 eye=toEye/max(camDist,.001);
        float grazing=pow(1.-clamp(abs(eye.y),0.,1.),3.6);
        float nearDetail=1.-smoothstep(38.,175.,camDist);
        float aerialDamp=1.-smoothstep(28.,95.,cameraPosition.y);
        float detailFade=nearDetail*(.35+.65*aerialDamp);

        // Subtle anisotropic directional wind-wave sheen (silky elongated ribbons, ZERO cow-spot camo or polka dots!).
        float swell=waveField(p*.42,clock*.38);
        float midWave=waveField(p*.96,clock*.60);
        float warp=waveField(p*1.65,clock*.75);
        // Elongated horizontal wind-ripples across 2 rotated directions (smooth silky streaks, never round ovals!).
        float streak1=1.-abs(sin(p.y*1.25+p.x*.22+swell*1.4+clock*.55));
        float streak2=1.-abs(sin(p.y*1.78-p.x*.31+midWave*1.2-clock*.44));
        float silkyWave=pow(clamp(streak1*.58+streak2*.42,0.,1.),3.2);
        // Keep aerial sea smooth & rich with delicate directional sheen (no blurry dark/light camo patches).
        c+=vec3(.026,.115,.175)*silkyWave*(.22+.55*detailFade)*(1.-deepBand*.30);
        c+=vec3(.012,.048,.082)*(swell*.5+.5)*.35;

        // Crisp Azure Fresnel sky reflection (never washing out deep jewel ocean into baby-blue!).
        vec3 skyRef=mix(vec3(.14,.52,.88),vec3(.58,.90,1.28),grazing*.60);
        c=mix(c,skyRef,grazing*.36);

        // Crisp stylized 2-3 layered white shoreline surf ribbons hugging beaches & rocky headlands.
        float shoreWobble=.26*sin(p.x*.52-p.y*.41+clock*1.05+swell*1.9)+.14*cos(p.x*1.19+p.y*.87-clock*.82);
        float surge=sin(p.x*.43+p.y*.51+swell*2.1+clock*.68);
        float frontLine=abs(depth-.22-shoreWobble*.85);
        float front=(1.-smoothstep(.04,.30,frontLine))*smoothstep(-.58,.58,surge+warp*.55);
        float secondLine=abs(depth-1.25-shoreWobble*1.35-.28*surge);
        float secondWave=(1.-smoothstep(.05,.32,secondLine))*smoothstep(-.05,.76,surge+warp*.48);
        float thirdLine=abs(depth-2.45-shoreWobble*1.6+.22*surge);
        float thirdWave=(1.-smoothstep(.06,.34,thirdLine))*smoothstep(.22,.88,surge+midWave*.55);
        float lace=smoothstep(.08,.64,warp*.5+.5);
        float crest=inMap*(front*(.62+.38*lace)+.52*secondWave*lace+.30*thirdWave*lace);
        crest=max(crest,inMap*coast.g*(.42+.38*sin(clock*1.85+warp*2.1)));
        // Crisp sunlit shoreline foam lip right where water kisses sand/rocks.
        float beachKiss=inMap*(1.-smoothstep(-.12,.40,depth))*(.32+.28*lace);
        c+=vec3(.84,.96,.98)*(crest*.92+beachKiss*.44);

        // Soft interconnected shallow underwater caustic threads (subtle teal shimmer, NEVER white polka dots!).
        ${detail?'vec3 pattern=texture2D(caustics,p*.076+vec2(clock*.007,clock*.005)+vec2(swell,warp)*.020).rgb; float caustAmt=smoothstep(.42,.74,dot(pattern,vec3(.14,.66,.20)))*(.22+.78*(1.-shallows))*detailFade; c+=vec3(.09,.30,.32)*caustAmt*.72;':''}

        // Boat hull shadows and crisp concentric waterline ripple rings.
        float hull=inMap*coast.b;
        float hullRing1=1.-smoothstep(.02,.10,abs(hull-.58+.04*sin(warp*6.+clock*1.3)));
        float hullRing2=1.-smoothstep(.02,.09,abs(hull-.26+.035*sin(swell*5.-clock*1.1)));
        c*=mix(vec3(1.),vec3(.075,.19,.38),hull*.88);
        c+=vec3(.78,.94,.96)*(hullRing1*.62+hullRing2*.34);

        // Directional sun-path specular shimmer (silky elongated wave reflections, ZERO polka-dot grid!).
        vec3 sunDir=normalize(vec3(-.63,mix(.73,.22,dusk),.295));
        vec3 waveN=normalize(vec3((swell-midWave)*.09*detailFade+.03*swell,1.,(midWave+swell)*.12*detailFade-.04*silkyWave));
        vec3 halfV=normalize(sunDir+eye);
        float specBroad=pow(max(0.,dot(waveN,halfV)),mix(38.,18.,dusk))*(.32+.68*dusk);
        ${phone?'float specFine=0.;':'float ribbonGlint=pow(silkyWave,2.2)*pow(max(0.,dot(waveN,halfV)),16.)*detailFade*.85; float specFine=ribbonGlint;'}
        vec3 sunTint=mix(vec3(1.20,1.12,.92),vec3(1.95,.92,.36),dusk);
        sunTint=mix(sunTint,vec3(.58,.82,1.25),dark);
        c+=sunTint*(specBroad+specFine)*(1.-rain*.85);

        // Weather & mood tinting matching the sky dome.
        if(dusk>.001){
          vec3 duskSea=mix(vec3(.14,.14,.38),vec3(1.38,.56,.34),grazing*.68+pow(max(0.,dot(-eye,sunDir)),2.)*.40);
          c=mix(c,c*vec3(.74,.56,.74)+duskSea*.64,dusk*.82);
        }
        if(rain>.001){
          c=mix(c,vec3(.14,.25,.37)+.10*silkyWave,rain*.65);
        }
        if(dark>.001){
          c=mix(c,c*vec3(.16,.24,.46)+vec3(.032,.070,.18)*grazing,dark);
        }

        // Seamless far horizon haze melt BEFORE the sea edge (zero curved cutoff in aerial panoramas!).
        vec3 horizonCol=vec3(.74,1.06,1.48);
        horizonCol=mix(horizonCol,vec3(1.85,.72,.38),dusk);
        horizonCol=mix(horizonCol,vec3(.30,.40,.54),rain);
        horizonCol=mix(horizonCol,vec3(.036,.072,.175),dark);
        float horizonMelt=smoothstep(175.,445.,camDist);
        c=mix(c,horizonCol,pow(horizonMelt,1.85));

        // Looking down on someone who has gone under, the water clears round them.
        float lens=clear*(1.-smoothstep(5.,24.,distance(p,diver.xz)))*smoothstep(.12,.5,eye.y+.12);
        gl_FragColor=vec4(c,1.-.74*lens);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const w=WIDTH+1,h=DEPTH+1,d=new Uint8Array(w*h*4);
  for(let z=0;z<h;z++) for(let x=0;x<w;x++) {
    const idx=z*w+x, i=idx*4;
    const edge=cachedEdges?cachedEdges[idx]:terrain(x,z).edge;
    d[i]=Math.round(255*Math.max(0,Math.min(1,.5-edge/20)));d[i+3]=255;
  }
  for(const [cx,cz,r] of reefs)for(let z=Math.max(0,Math.floor(cz-r-1));z<Math.min(h,cz+r+1);z++){
    for(let x=Math.max(0,Math.floor(cx-r-1));x<Math.min(w,cx+r+1);x++){
      const i=(z*w+x)*4;
      const distance=Math.abs(Math.hypot(x-cx,z-cz)-r);
      const weight=Math.max(0,1-distance/.82);
      d[i+1]=Math.max(d[i+1],Math.round(187*weight));
    }
  }
  // Store hull shadows in the unused channel of the reef mask.
  for(const o of objects)if(o.id==='sailboat'){
    const [width,length]=ASSETS.sailboat.size,scale=o.scale??1,cs=Math.cos(o.yaw),sn=Math.sin(o.yaw);
    for(let z=Math.ceil(o.z-6);z<=o.z+6;z++)for(let x=Math.ceil(o.x-6);x<=o.x+6;x++){
      if(x<0||z<0||x>=w||z>=h)continue;
      const dx=x-o.x-.24,dz=z-o.z-.19;
      const dist=Math.hypot((dx*cs-dz*sn)/width,(dx*sn+dz*cs)/length)/scale;
      d[(z*w+x)*4+2]=Math.round(255*(1-T.MathUtils.smoothstep(dist,.36,1.08)));
    }
  }
  const foam=new T.DataTexture(d,w,h);
  foam.minFilter=foam.magFilter=T.LinearFilter;foam.needsUpdate=true;material.uniforms.foam.value=foam;
  const span=phone?1000:2400;
  const surface=new T.Mesh(new T.PlaneGeometry(span,span).rotateX(-Math.PI/2),material);
  surface.position.set(WIDTH/2,.018,DEPTH/2);
  return surface;
}

export function deckMiter(trail:typeof trails[number], extra=0) {
  const a=trail.a.at,b=trail.b.at,dx=b[0]-a[0],dz=b[1]-a[1],d=Math.hypot(dx,dz);
  const w=trail.width/2+extra, nx=-dz/d,nz=dx/d;
  function edge(node:typeof trail.a,start:boolean): readonly [number,number] {
    const other=trails.find(t=>t.deck && t!==trail && t.surface===trail.surface && (t.a===node||t.b===node));
    if(!other)return [nx*w,nz*w];
    const p=(other.a===node?other.b:other.a).at, direction=start?-1:1;
    const ox=(p[0]-node.at[0])*direction,oz=(p[1]-node.at[1])*direction;
    const length=Math.hypot(ox,oz), sx=nx-oz/length,sz=nz+ox/length;
    const dot=sx*nx+sz*nz, scale=w/Math.max(.7,dot);
    return [sx*scale,sz*scale];
  }
  return { d, w, tx:dx/d, tz:dz/d, nx, nz, aEdge:edge(trail.a,true), bEdge:edge(trail.b,false) };
}

export function deckGeometry(trail:typeof trails[number], extra=0) {
  const a=trail.a.at,b=trail.b.at;
  const {d,w,aEdge:[ax,az],bEdge:[bx,bz]}=deckMiter(trail,extra);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute([
    a[0]+ax,trail.a.y,a[1]+az,a[0]-ax,trail.a.y,a[1]-az,b[0]+bx,trail.b.y,b[1]+bz,b[0]-bx,trail.b.y,b[1]-bz],3));
  const tile=trail.surface==='wood'?.38:.5;
  geometry.setAttribute('uv',new T.Float32BufferAttribute([0,0,w*tile,0,0,d*tile,w*tile,d*tile],2));
  geometry.setIndex([0,2,1,1,2,3]);geometry.computeVertexNormals();
  return geometry;
}
export function dockEdge(deck:T.BufferGeometry) {
  const top=deck.getAttribute('position'),coords:number[]=[],uv:number[]=[],indices:number[]=[];
  for(const [a,b] of [[0,2],[3,1],[1,0],[2,3]]) {
    const offset=coords.length/3;
    const dx=top.getX(b)-top.getX(a),dz=top.getZ(b)-top.getZ(a),u=Math.hypot(dx,dz)*.38;
    for(const side of [a,b]) {
      coords.push(top.getX(side),top.getY(side),top.getZ(side),top.getX(side),top.getY(side)-.32,top.getZ(side));
    }
    uv.push(0,0,0,.30,u,0,u,.30);
    indices.push(offset,offset+1,offset+2,offset+1,offset+3,offset+2);
  }
  const result=new T.BufferGeometry();
  result.setAttribute('position',new T.Float32BufferAttribute(coords,3));
  result.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  result.setIndex(indices);result.computeVertexNormals();
  return result;
}
