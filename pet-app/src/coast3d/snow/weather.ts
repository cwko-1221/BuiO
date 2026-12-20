import * as T from 'three';
import { SNOW_HALF, SNOW_MIDDLE } from './lie';
import { SEA_VIEW } from '../terrain';

const ISLE=new T.Vector4(...SNOW_MIDDLE,...SNOW_HALF);
const dots=(count:number,width:number)=>new T.BufferAttribute(new Float32Array(count*width).map((_,i)=>Math.abs(Math.sin(i*127.1+3.3)*43758.5453)%1),width);

/**
 * Snow falling over the isle and nowhere else: each flake knows where in the world it is, so from the bridge one sees
 * the snowfall begin ahead and walks into it. Every flake is worked out on the graphics card from its number alone.
 */
export function snowfall(clock:{value:number},compact:boolean) {
  const count=compact?3000:5200,geometry=new T.BufferGeometry();
  geometry.setAttribute('position',dots(count,3));geometry.setAttribute('own',dots(count+7,3));
  const size={value:900},material=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{clock,size,isle:{value:ISLE},storm:SEA_VIEW.rain,dark:SEA_VIEW.dark,dusk:SEA_VIEW.dusk},
    vertexShader:`uniform float clock,size,storm; uniform vec4 isle; attribute vec3 own; varying float shown;
      void main(){
        vec3 box=vec3(36.,20.,36.); float fall=mix(1.15,2.3,own.y);
        vec3 p=position*box; p.y-=clock*fall; p.x+=clock*(.55+.35*own.x)+.55*sin(clock*(.6+own.z)+own.x*40.); p.z+=.5*cos(clock*(.5+own.y)+own.z*40.)+clock*.18;
        p=mod(p-cameraPosition,box)-box*.5+cameraPosition;
        vec4 eye=viewMatrix*vec4(p,1.); float d=-eye.z,in_=length((p.xz-isle.xy)/(isle.zw-14.));
        shown=(1.-smoothstep(.92,1.14,in_))*smoothstep(.5,2.2,d)*(1.-smoothstep(12.5,18.,length(p-cameraPosition)))*(1.-smoothstep(212.,230.,p.y))*step(own.z,.62+.38*storm);
        gl_PointSize=clamp((.042+.075*own.x*own.x)*(1.+.7*storm)*projectionMatrix[1][1]*size*.5/d,2.,30.);
        gl_Position=shown>.004?projectionMatrix*eye:vec4(2.,2.,2.,1.);
      }`,
    fragmentShader:`uniform float dark,dusk; varying float shown;
      void main(){ float r=length(gl_PointCoord-.5)*2.,a=smoothstep(1.,.25,r)*shown*.92; if(a<.01)discard;
        vec3 c=mix(mix(vec3(1.),vec3(1.,.86,.78),dusk),vec3(.52,.62,.86),dark); gl_FragColor=vec4(c,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  const mesh=new T.Points(geometry,material);mesh.name='snowfall';mesh.frustumCulled=false;mesh.renderOrder=6;
  return {mesh,size,release(){geometry.dispose();material.dispose();}};
}

/** The soft ring of light round a lantern once the sun is low: a picture, not a lamp. */
export function lanternGlow(lamps:readonly (readonly [number,number,number])[]) {
  const geometry=new T.BufferGeometry(),size={value:900};geometry.setAttribute('position',new T.Float32BufferAttribute(lamps.flat(),3));
  const mesh=new T.Points(geometry,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{size,dark:SEA_VIEW.dark,dusk:SEA_VIEW.dusk},
    vertexShader:'uniform float size;varying float a;void main(){vec4 eye=viewMatrix*vec4(position,1.);eye.z+=.35;float d=-eye.z;a=1.-smoothstep(70.,190.,d);gl_PointSize=min(340.,5.2*projectionMatrix[1][1]*size*.5/max(.5,d));gl_Position=projectionMatrix*eye;}',
    fragmentShader:'uniform float dark,dusk;varying float a;void main(){float r=length(gl_PointCoord-.5)*2.,g=max(0.,1.-r);gl_FragColor=vec4(vec3(1.,.70,.34)*(g*g*g*.30+g*g*.07)*a*max(dark,dusk*.55),1.);}'}));
  mesh.name='snow-lantern-glow';mesh.frustumCulled=false;mesh.renderOrder=4;
  return {mesh,size,release(){geometry.dispose();mesh.material.dispose();}};
}

/** Smoke from the chimneys and the camp fire's flames. */
export function hearths(chimneys:readonly (readonly [number,number,number])[],fire:readonly [number,number,number],clock:{value:number}) {
  const group=new T.Group(),each=7,geometry=new T.BufferGeometry(),at=new Float32Array(chimneys.length*each*3),own=new Float32Array(chimneys.length*each*2);
  chimneys.forEach((c,i)=>{for(let k=0;k<each;k++){at.set(c,(i*each+k)*3);own.set([k/each,(i*.37+k*.61)%1],(i*each+k)*2);}});
  geometry.setAttribute('position',new T.BufferAttribute(at,3));geometry.setAttribute('own',new T.BufferAttribute(own,2));
  const size={value:900},smoke=new T.Points(geometry,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{clock,size,dark:SEA_VIEW.dark},
    vertexShader:`uniform float clock,size; attribute vec2 own; varying float a; void main(){ float t=fract(own.x+clock*.085);
      vec3 p=position+vec3(t*t*2.6+.25*sin(own.y*20.+clock*.6),t*4.6,t*1.1); vec4 eye=viewMatrix*vec4(p,1.);
      a=smoothstep(0.,.12,t)*(1.-t)*.34*(1.-smoothstep(60.,130.,-eye.z)); gl_PointSize=min(160.,(.5+1.9*t)*projectionMatrix[1][1]*size*.5/-eye.z); gl_Position=projectionMatrix*eye; }`,
    fragmentShader:`uniform float dark; varying float a; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(mix(vec3(.90,.92,.96),vec3(.20,.24,.36),dark),a*smoothstep(1.,.1,r));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`}));
  smoke.frustumCulled=false;smoke.renderOrder=5;smoke.name='snow-smoke';group.add(smoke);
  const flame=new T.InstancedMesh(new T.PlaneGeometry(1.5,1.9,1,5).translate(0,.95,0),new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms:{clock},
    vertexShader:'uniform float clock;varying vec2 vUv;varying float id;void main(){vUv=uv;id=float(gl_InstanceID)*2.3;vec3 p=position;float k=uv.y*uv.y;p.x+=k*.20*sin(clock*6.+id+uv.y*4.);gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);}',
    fragmentShader:`uniform float clock;varying vec2 vUv;varying float id;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
      void main(){vec2 p=vec2(vUv.x*2.-1.,vUv.y);float f=n(vec2(p.x*2.4+id,p.y*3.-clock*2.8))*.6+n(vec2(p.x*5.+id,p.y*6.-clock*5.))*.4;
        float a=(1.-smoothstep(.0,.55,abs(p.x)/(1.05-p.y*.92)+p.y*.35-(f-.5)*.95))*smoothstep(0.,.07,p.y)*(1.-p.y);
        vec3 c=mix(vec3(1.,.20,.02),vec3(1.,.72,.22),smoothstep(.1,.7,a));gl_FragColor=vec4(mix(c,vec3(1.,.96,.72),smoothstep(.55,.95,a))*a*1.2,1.);}`}),3);
  const pose=new T.Object3D();
  for(let k=0;k<3;k++){pose.position.set(...(fire as [number,number,number]));pose.position.y+=.12;pose.rotation.y=k*Math.PI/3;pose.updateMatrix();flame.setMatrixAt(k,pose.matrix);}
  flame.frustumCulled=false;flame.renderOrder=4;flame.name='snow-fire';group.add(flame);
  return {group,size,release(){group.traverse(o=>{if(o instanceof T.Mesh||o instanceof T.Points){o.geometry.dispose();(o.material as T.Material).dispose();}});}};
}

/** What leaves a mark in the snow, and how wide each is. */
export const MARK={ski:0,sled:1,paw:2,ball:3} as const;
const WIDTHS=[.62,1.12,.46,1] as const;
type Writer={x:number;z:number;lx:number;lz:number;rx:number;rz:number;along:number;at:number};

/** Trails pressed into the snow: one ring of short strips shared by everybody, the oldest written over. */
export class Trails {
  readonly mesh:T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
  private readonly count:number;
  private next=0;
  private readonly writers=new Map<string,Writer>();
  constructor(private readonly ground:(x:number,z:number)=>number,private readonly clock:{value:number},compact:boolean) {
    const count=this.count=compact?700:1800,geometry=new T.BufferGeometry(),index=new Uint16Array(count*6);
    for(let i=0;i<count;i++)index.set([0,2,1,1,2,3].map(k=>i*4+k),i*6);
    for(const [name,width] of [['position',3],['uv',2],['made',2]] as const){const a=new T.BufferAttribute(new Float32Array(count*4*width).fill(name==='made'?-1e4:0),width);a.setUsage(T.DynamicDrawUsage);geometry.setAttribute(name,a);}
    geometry.setIndex(new T.BufferAttribute(index,1));
    this.mesh=new T.Mesh(geometry,new T.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-6,uniforms:{clock,dark:SEA_VIEW.dark},
      vertexShader:'uniform float clock;attribute vec2 made;varying vec2 vUv;varying float kind,age,far;void main(){vUv=uv;kind=made.y;age=clock-made.x;vec4 eye=viewMatrix*vec4(position,1.);far=-eye.z;gl_Position=age<75.?projectionMatrix*eye:vec4(2.,2.,2.,1.);}',
      fragmentShader:`uniform float dark;varying vec2 vUv;varying float kind,age,far;
        float groove(float u,float at,float w){return 1.-smoothstep(w*.55,w,abs(u-at));}
        void main(){ float u=vUv.x,s=vUv.y,a;
          if(kind<.5)a=groove(u,-.52,.26)+groove(u,.52,.26);
          else if(kind<1.5)a=groove(u,0.,.42)*(.55+.45*step(.5,fract(s*5.5)))+.8*(groove(u,-.88,.12)+groove(u,.88,.12));
          else if(kind<2.5){vec2 q=vec2(abs(u)-.5,fract(s*2.2+step(0.,u)*.5)-.5);a=1.-smoothstep(.16,.36,length(q*vec2(1.,.9)));}
          else a=.75*(1.-smoothstep(.55,1.,abs(u)));
          a*=(1.-smoothstep(48.,74.,age))*(1.-smoothstep(40.,75.,far))*.50; if(a<.01)discard;
          gl_FragColor=vec4(mix(vec3(.40,.52,.74),vec3(.05,.08,.18),dark),a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`}));
    this.mesh.frustumCulled=false;this.mesh.renderOrder=1;this.mesh.name='snow-trails';
  }
  /** Carry somebody's trail on to here; `wide` scales it (a growing snowball). */
  press(who:string,kind:number,x:number,z:number,wide=1) {
    const now=this.clock.value,w=this.writers.get(who),half=WIDTHS[kind]*.5*wide;
    if(!w||now-w.at>1.2||Math.hypot(x-w.x,z-w.z)>4){this.writers.set(who,{x,z,lx:NaN,lz:0,rx:0,rz:0,along:0,at:now});return;}
    w.at=now;
    const dx=x-w.x,dz=z-w.z,far=Math.hypot(dx,dz);
    if(far<.34)return;
    const nx=dz/far*half,nz=-dx/far*half,lx=x-nx,lz=z-nz,rx=x+nx,rz=z+nz;
    if(Number.isNaN(w.lx)){w.lx=w.x-nx;w.lz=w.z-nz;w.rx=w.x+nx;w.rz=w.z+nz;}
    const {position,uv,made}=this.mesh.geometry.attributes as Record<string,T.BufferAttribute>,i=this.next*4,s=w.along%64,e=s+far,h=(a:number,b:number)=>this.ground(a,b)+.022;
    position.setXYZ(i,w.lx,h(w.lx,w.lz),w.lz);position.setXYZ(i+1,w.rx,h(w.rx,w.rz),w.rz);position.setXYZ(i+2,lx,h(lx,lz),lz);position.setXYZ(i+3,rx,h(rx,rz),rz);
    uv.setXY(i,-1,s);uv.setXY(i+1,1,s);uv.setXY(i+2,-1,e);uv.setXY(i+3,1,e);
    for(let k=0;k<4;k++)made.setXY(i+k,now,kind);
    for(const a of [position,uv,made]){a.addUpdateRange(i*a.itemSize,4*a.itemSize);a.needsUpdate=true;}
    w.x=x;w.z=z;w.lx=lx;w.lz=lz;w.rx=rx;w.rz=rz;w.along=e;this.next=(this.next+1)%this.count;
  }
  lift(who:string){this.writers.delete(who);}
  /** Once drawn, what was sent need not be sent again. */
  sent(){for(const a of Object.values(this.mesh.geometry.attributes) as T.BufferAttribute[])a.clearUpdateRanges();}
  release(){this.mesh.geometry.dispose();this.mesh.material.dispose();}
}

/** Snow thrown up by skis, belts and landings: a handful of puffs that fly, fall and are used again. */
export class Spray {
  readonly mesh:T.Points<T.BufferGeometry,T.ShaderMaterial>;
  readonly size={value:900};
  private readonly count:number;
  private next=0;private alive=0;
  private readonly at:Float32Array;private readonly look:Float32Array;private readonly speed:Float32Array;
  constructor(compact:boolean) {
    const n=this.count=compact?120:300;
    this.at=new Float32Array(n*3);this.look=new Float32Array(n*2);this.speed=new Float32Array(n*3);
    const geometry=new T.BufferGeometry();
    for(const [name,array,width] of [['position',this.at,3],['look',this.look,2]] as const){const a=new T.BufferAttribute(array,width);a.setUsage(T.DynamicDrawUsage);geometry.setAttribute(name,a);}
    this.mesh=new T.Points(geometry,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{size:this.size,dark:SEA_VIEW.dark},
      vertexShader:'uniform float size;attribute vec2 look;varying float a;void main(){vec4 eye=viewMatrix*vec4(position,1.);a=look.x;gl_PointSize=min(120.,look.y*projectionMatrix[1][1]*size*.5/max(.3,-eye.z));gl_Position=a>.01?projectionMatrix*eye:vec4(2.,2.,2.,1.);}',
      fragmentShader:`uniform float dark;varying float a;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(mix(vec3(.97,.985,1.),vec3(.34,.42,.62),dark),a*smoothstep(1.,.15,r));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}));
    this.mesh.frustumCulled=false;this.mesh.renderOrder=5;this.mesh.name='snow-spray';this.mesh.visible=false;
  }
  throw(x:number,y:number,z:number,vx:number,vy:number,vz:number,size=.16,many=1) {
    for(let k=0;k<many;k++){
      const i=this.next;this.next=(i+1)%this.count;
      const j=()=>(Math.random()-.5);
      this.at.set([x+j()*.25,y+.05+Math.random()*.1,z+j()*.25],i*3);this.speed.set([vx+j()*1.6,vy*(.5+Math.random()*.8),vz+j()*1.6],i*3);
      this.look[i*2]=.55+Math.random()*.35;this.look[i*2+1]=size*(.6+Math.random());
    }
    this.alive=1.4;this.mesh.visible=true;
  }
  update(dt:number) {
    if(this.alive<=0)return;
    this.alive-=dt;
    const {at,look,speed}=this,slow=Math.exp(-dt*1.9);
    for(let i=0;i<this.count;i++){
      if(look[i*2]<=0)continue;
      speed[i*3]*=slow;speed[i*3+2]*=slow;speed[i*3+1]=speed[i*3+1]*slow-4.2*dt;
      for(let k=0;k<3;k++)at[i*3+k]+=speed[i*3+k]*dt;
      look[i*2]=Math.max(0,look[i*2]-dt*.85);look[i*2+1]+=dt*.35;
    }
    if(this.alive<=0){look.fill(0);this.mesh.visible=false;}
    this.mesh.geometry.attributes.position.needsUpdate=this.mesh.geometry.attributes.look.needsUpdate=true;
  }
  release(){this.mesh.geometry.dispose();this.mesh.material.dispose();}
}
