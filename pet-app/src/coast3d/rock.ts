import * as T from 'three';
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { SEA_VIEW } from './terrain';

/**
 * The island's bare rock: the boulders along the shore, the ledges under the observatory and the banks behind the
 * beaches, all in one material. It wears the cliff's own photographed stone (already loaded for the ground and the sky
 * city), laid on from outside in world metres, so the beds run level through neighbouring rocks and nothing stretches.
 *
 * What makes it rock rather than paper: the beds and cracks of the stone, dark in the hollows and worn pale along the
 * edges (worked out once for each corner, rockWear), a wet foot with weed where the tide reaches, and moss only where
 * rain can lie. A weak card (COAST_LITE) reads the picture twice and takes its relief from what it has just read; a
 * computer reads the relief picture as well.
 */
export function rockMaterial(stone:readonly T.Texture[]) {
  const material=new T.MeshStandardMaterial({name:'Weathered coastal rock',roughness:.94});
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{rockC:{value:stone[0]},rockN:{value:stone[1]},rockDusk:SEA_VIEW.dusk,rockDark:SEA_VIEW.dark,rockRain:SEA_VIEW.rain});
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>',`#include <common>
        attribute vec2 rockWear; varying vec3 rkWorld, rkNormal; varying vec4 rkOwn;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        #ifdef USE_INSTANCING
          mat4 rkPose=modelMatrix*instanceMatrix;
        #else
          mat4 rkPose=modelMatrix;
        #endif
        rkWorld=(rkPose*vec4(transformed,1.)).xyz;
        rkNormal=normalize(mat3(rkPose)*objectNormal);
        // Each rock was broken from another part of the bed: its own place in the picture, its own tone.
        float rkSeed=fract(sin(dot(rkPose[3].xz,vec2(12.9898,78.233)))*43758.5453);
        rkOwn=vec4(rockWear,rkSeed,fract(rkSeed*7.31));`);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
        varying vec3 rkWorld, rkNormal; varying vec4 rkOwn;
        uniform sampler2D rockC, rockN; uniform float rockDusk, rockDark, rockRain;`)
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec3 rN=normalize(rkNormal), rDx=dFdx(rkWorld), rDy=dFdy(rkWorld);
        // Laid on from whichever side the face looks to. The change of side falls on an edge of the rock; the sizes are
        // taken from the place itself, so that no line shows along it.
        bool rTop=rN.y>.72, rAcross=abs(rN.x)>abs(rN.z);
        #define RK(v) (rTop?(v).xz:rAcross?vec2((v).z,-(v).y):vec2((v).x,-(v).y))
        vec2 rAt=RK(rkWorld)+vec2(rkOwn.z*5.7,rTop?rkOwn.w*5.7:0.), rGx=RK(rDx), rGy=RK(rDy);
        vec3 rBeds=textureGrad(rockC,rAt*.21,rGx*.21,rGy*.21).rgb;
        float rFine=dot(textureGrad(rockC,rAt*.93+.37,rGx*.93,rGy*.93).rgb,vec3(.8,1.5,.35));
        float rLum=dot(rBeds,vec3(.3,.59,.11)), rHeight=rLum*1.5+rFine*.45;
        vec3 rStone=mix(vec3(rLum)*vec3(1.02,1.,.95),rBeds,.66+.30*rkOwn.w)*(.34+1.06*rFine)*1.16;
        rStone*=mix(vec3(.88,.94,1.02),vec3(1.12,1.02,.90),rkOwn.z);
        // Hollows keep their dark, edges are worn to fresh stone, and the foot sits in its own shade.
        rStone*=1.-.62*smoothstep(.05,.75,rkOwn.x)+.30*smoothstep(.08,.65,-rkOwn.x);
        rStone*=mix(.50,1.,smoothstep(-.05,.55,rkOwn.y+.35*(rFine-.5)));
        // Moss and lichen lie where rain does, out of the sea's reach.
        float rDry=smoothstep(1.1,2.6,rkWorld.y), rPatch=rLum*1.3+rFine*.55;
        // Its edge follows the stone's own patches, not the shape's faces.
        float rMoss=smoothstep(.62,.98,rN.y*.62+(rPatch-.50)*.92)*rDry*smoothstep(.15,.55,rN.y);
        rStone=mix(rStone,vec3(.115,.150,.050)*(.45+1.05*rFine),rMoss*.80);
        // The tide: black and wet at the water, weed above it, then a pale line of dried salt.
        float rTide=rkWorld.y+(rFine-.5)*.30+.06*sin(rkWorld.x*1.7+rkWorld.z*2.3);
        float rWet=1.-smoothstep(.12,.66,rTide), rWeed=smoothstep(-.05,.16,rTide)*(1.-smoothstep(.38,.86,rTide));
        rStone=mix(rStone,vec3(.085,.105,.030)*(.5+rFine),rWeed*smoothstep(.40,.72,rPatch)*.80);
        rStone*=mix(1.,.40,rWet)*(1.+.16*smoothstep(.62,.88,rTide)*(1.-smoothstep(.95,1.5,rTide)));
        rWet=max(rWet,rockRain*.75);
        rStone*=mix(1.,.74,rockRain*(1.-rMoss));
        diffuseColor.rgb*=rStone;`)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(.95,.38,rWet);')
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        {
          float rNear=1.-smoothstep(26.,90.,length(vViewPosition));
          #ifdef COAST_LITE
            // Relief from the stone just read: how its height changes across the screen.
            vec3 rSx=dFdx(-vViewPosition), rSy=dFdy(-vViewPosition), rR1=cross(rSy,normal), rR2=cross(normal,rSx);
            float rDet=dot(rSx,rR1);
            vec2 rSlope=vec2(dFdx(rHeight),dFdy(rHeight))*.062*rNear;
            normal=normalize(abs(rDet)*normal-sign(rDet)*(rSlope.x*rR1+rSlope.y*rR2)+1e-9*normal);
          #else
            vec2 rLean=(textureGrad(rockN,rAt*.21,rGx*.21,rGy*.21).rg*2.-1.)*.95+(textureGrad(rockN,rAt*.93+.37,rGx*.93,rGy*.93).rg*2.-1.)*.40;
            vec3 rTilt=rTop?vec3(rLean.x,0.,rLean.y):rAcross?vec3(0.,-rLean.y,rLean.x):vec3(rLean.x,-rLean.y,0.);
            normal=normalize(normal+(viewMatrix*vec4(rTilt,0.)).xyz*(.25+.75*rNear));
          #endif
        }`)
      .replace('#include <opaque_fragment>',`
        // The town's light: cool in the shade, warm in the sun, and a little of the sky in every hollow.
        float rSun=smoothstep(-.15,.40,dot(rN,normalize(vec3(-.63,mix(.73,.24,rockDusk),.295))));
        outgoingLight*=mix(mix(vec3(.90,.97,1.12),vec3(.92,.86,1.10),rockDusk),mix(vec3(1.06,1.02,.95),vec3(1.12,.97,.84),rockDusk),rSun);
        outgoingLight+=diffuseColor.rgb*vec3(.07,.10,.15)*(1.-rSun)*(1.-rockDark*.7)*(.5+.5*max(0.,rN.y));
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=>'coastal-rock';
  return material;
}

/** Smooth steady noise of a place, -1 to 1: the same for every triangle that meets there, so shared edges stay shut. */
function bumps(x:number,y:number,z:number) {
  const hash=(i:number,j:number,k:number)=>{const s=Math.sin(i*127.1+j*311.7+k*74.7)*43758.5453;return s-Math.floor(s);};
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),ease=(t:number)=>t*t*(3-2*t),u=ease(x-i),v=ease(y-j),w=ease(z-k),mix=(a:number,b:number,t:number)=>a+(b-a)*t;
  return mix(mix(mix(hash(i,j,k),hash(i+1,j,k),u),mix(hash(i,j+1,k),hash(i+1,j+1,k),u),v),mix(mix(hash(i,j,k+1),hash(i+1,j,k+1),u),mix(hash(i,j+1,k+1),hash(i+1,j+1,k+1),u),v),w)*2-1;
}

/**
 * A modelled rock made ready for rockMaterial: faces roughened so that none is a flat sheet, beds set in and out, edges
 * kept sharp only where the stone really turns, and each corner told whether it is a hollow or an edge and how far it
 * stands above the rock's foot. `split` halves the long edges first, for a computer: a tablet keeps the modelled count.
 */
export function weatherRock(source:T.BufferGeometry, split:boolean) {
  const from=source.index?source.toNonIndexed():source, at=from.getAttribute('position');
  let points:number[]=Array.from(at.array as ArrayLike<number>).slice(0,at.count*3);
  if(from!==source)from.dispose();
  if(split){
    const out:number[]=[];
    for(let i=0;i<points.length;i+=9){
      const a=points.slice(i,i+3),b=points.slice(i+3,i+6),c=points.slice(i+6,i+9),mid=(p:number[],q:number[])=>p.map((v,n)=>(v+q[n])/2);
      const long=Math.max(Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]),Math.hypot(b[0]-c[0],b[1]-c[1],b[2]-c[2]),Math.hypot(c[0]-a[0],c[1]-a[1],c[2]-a[2]));
      if(long<=.72){out.push(...a,...b,...c);continue;}
      const ab=mid(a,b),bc=mid(b,c),ca=mid(c,a);
      out.push(...a,...ab,...ca, ...ab,...b,...bc, ...ca,...bc,...c, ...ab,...bc,...ca);
    }
    points=out;
  }
  for(let i=0;i<points.length;i+=3){
    const [x,y,z]=[points[i],points[i+1],points[i+2]],r=Math.hypot(x,z);
    const bed=Math.sin(y*4.3+Math.sin(x*1.3+z*1.1)*.8)*.045+Math.sin(y*9.1-x*1.1+z*.9)*.018;
    const rough=bumps(x*1.15+7,y*1.5,z*1.15)*.10+bumps(x*2.9,y*3.4+3,z*2.9)*.042;
    const out=(bed+rough)*Math.min(1,Math.max(0,y)*1.6)/Math.max(r,.35);
    points[i]=x+x*out;points[i+1]=y+rough*.42*Math.min(1,Math.max(0,y)*1.2);points[i+2]=z+z*out;
  }
  const loose=new T.BufferGeometry();
  loose.setAttribute('position',new T.Float32BufferAttribute(points,3));
  const creased=toCreasedNormals(loose,.82), normal=creased.getAttribute('normal'), place=creased.getAttribute('position');
  // Hollow or edge: whether the corners round a place stand, on the whole, in front of its surface or behind it.
  const key=(i:number)=>Math.round(place.getX(i)*500)+','+Math.round(place.getY(i)*500)+','+Math.round(place.getZ(i)*500);
  type Corner={x:number;y:number;z:number;nx:number;ny:number;nz:number;sx:number;sy:number;sz:number;d:number};
  const corners=new Map<string,Corner>(), keys:string[]=[];
  for(let i=0;i<place.count;i++){
    const k=key(i);keys.push(k);
    let c=corners.get(k);if(!c)corners.set(k,c={x:place.getX(i),y:place.getY(i),z:place.getZ(i),nx:0,ny:0,nz:0,sx:0,sy:0,sz:0,d:0});
    c.nx+=normal.getX(i);c.ny+=normal.getY(i);c.nz+=normal.getZ(i);
  }
  for(let i=0;i<keys.length;i+=3)for(let a=0;a<3;a++){
    const c=corners.get(keys[i+a])!;
    for(const b of [1,2]){const o=corners.get(keys[i+(a+b)%3])!,dx=o.x-c.x,dy=o.y-c.y,dz=o.z-c.z,l=Math.hypot(dx,dy,dz)||1;c.sx+=dx/l;c.sy+=dy/l;c.sz+=dz/l;c.d++;}
  }
  const wear=new Float32Array(place.count*2);
  for(let i=0;i<place.count;i++){
    const c=corners.get(keys[i])!,l=Math.hypot(c.nx,c.ny,c.nz)||1;
    wear[i*2]=Math.max(-1,Math.min(1,(c.sx*c.nx+c.sy*c.ny+c.sz*c.nz)/l/Math.max(1,c.d)*2.4));wear[i*2+1]=c.y;
  }
  creased.setAttribute('rockWear',new T.Float32BufferAttribute(wear,2));
  const ready=mergeVertices(creased,1e-4);
  if(creased!==loose)creased.dispose();loose.dispose();
  ready.computeBoundingBox();ready.computeBoundingSphere();
  return ready;
}
