import * as T from 'three';
import { SEA_VIEW } from '../terrain';

const NOISE=`float h21(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
  float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+1.),f.x),f.y);}`;
/** Light that is added, over a picture it first dims a little: a flame laid on a bright sky by adding alone turns white. */
const LAID={transparent:true,depthWrite:false,blending:T.CustomBlending,blendEquation:T.AddEquation,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,premultipliedAlpha:true} as const;
export type FlameColours={core:T.ColorRepresentation;hot:T.ColorRepresentation;warm:T.ColorRepresentation;end:T.ColorRepresentation};

/** Two skins of a jet, the hot heart in the flame: how far along, how far round, and which of the two. One draw each. */
function jetShape(seed:number) {
  const along=14, round=16, way:number[]=[], index:number[]=[];
  for(const skin of [0,1]){
    const first=way.length/3;
    for(let i=0;i<=along;i++)for(let j=0;j<round;j++)way.push(i/along,j/round*Math.PI*2,skin+seed*2);
    for(let i=0;i<along;i++)for(let j=0;j<round;j++){const a=first+i*round+j,b=first+i*round+(j+1)%round;index.push(a,a+round,b,b,a+round,b+round);}
  }
  const g=new T.BufferGeometry();
  // Where a corner is comes from `way`; the positions only tell three.js how many there are.
  g.setAttribute('position',new T.Float32BufferAttribute(way,3));g.setIndex(index);
  g.boundingSphere=new T.Sphere(new T.Vector3(0,-.5,0),1.3);
  return g;
}

/** The jets of one robot: `power` from nothing to all it has, the same clock for every one of them. */
export class Jets {
  private static readonly shapes:T.BufferGeometry[]=[];
  readonly power={value:0};
  private readonly material:T.ShaderMaterial;
  private readonly jets:{mesh:T.Mesh;wide:number;long:number;share:number}[]=[];
  constructor(colours:FlameColours,private readonly clock:{value:number}) {
    const c=(v:T.ColorRepresentation)=>({value:new T.Color(v)});
    this.material=new T.ShaderMaterial({...LAID,side:T.DoubleSide,forceSinglePass:true,name:'ride-jet',
      uniforms:{clock:this.clock,power:this.power,core:c(colours.core),hot:c(colours.hot),warm:c(colours.warm),end:c(colours.end)},
      vertexShader:`uniform float clock,power;varying vec3 vWay;varying vec2 vRound;varying float vSeed,vFace;
        void main(){
          float t=position.x,a=position.y,skin=mod(position.z,2.);vWay=vec3(t,a,skin);vRound=vec2(cos(a),sin(a));
          vSeed=floor(position.z*.5)*2.3+skin*4.;
          float swell=1.+.34*sin(3.1416*clamp(t*2.6,0.,1.)),wide=mix(mix(1.,.10,pow(t,1.25))*swell,.56*mix(1.,.04,t),skin);
          // The tail is thrown about more than the root.
          vec2 lick=vec2(sin(clock*17.+t*9.+vSeed),cos(clock*14.-t*8.+vSeed*1.7))*.16*t*t*(1.-.6*skin);
          float flick=1.+.07*sin(clock*31.+vSeed*3.)+.05*sin(clock*47.+vSeed);
          vec3 p=vec3(vRound.x*wide+lick.x,-t*mix(1.,.60,skin)*flick,vRound.y*wide+lick.y);
          vec4 eye=modelViewMatrix*vec4(p,1.);
          vec3 n=normalize(normalMatrix*vec3(vRound.x,.12,vRound.y));
          vFace=abs(dot(n,normalize(-eye.xyz)));
          gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:`uniform float clock,power;uniform vec3 core,hot,warm,end;varying vec3 vWay;varying vec2 vRound;varying float vSeed,vFace;
        #include <common>
        ${NOISE}
        void main(){
          // At the very edge the value is guessed from outside the triangle and may fall below nothing.
          float t=clamp(vWay.x,0.,1.),skin=vWay.z,face=clamp(vFace,0.,1.),n=noise(vRound*1.7+vec2(vSeed,t*6.-clock*11.))*.62+noise(vRound*3.4+vec2(vSeed*2.,t*13.-clock*19.))*.38;
          vec3 c;float a;
          if(skin<.5){
            // Torn into tongues towards its end, soft where one looks along its side.
            float body=1.-smoothstep(.18+.62*n,.52+.55*n,t);
            a=pow(face,1.35)*body*smoothstep(0.,.05,t);
            c=mix(hot,warm,smoothstep(.02,.38,t+(.5-n)*.3));c=mix(c,end,smoothstep(.34,.86,t+(.5-n)*.36));
            a*=.88;c*=1.55+.5*n;
          }else{
            // The bright knots that stand in a strong jet.
            float knots=.72+.28*cos(t*21.-clock*2.);
            a=pow(face,.9)*(1.-smoothstep(.45,1.,t+(.5-n)*.2))*knots;
            c=mix(core,hot,smoothstep(.25,.9,t))*2.5;
          }
          a*=smoothstep(.02,.22,power);
          if(a<.004)discard;
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor=vec4(gl_FragColor.rgb*a,a*.62);
        }`});
  }
  /** A jet out of `nozzle`, along its own downward axis. `wide` across the mouth, `long` at full power; `share` of the power it gets. */
  add(nozzle:T.Object3D,wide:number,long:number,share=1) {
    const mesh=new T.Mesh(Jets.shapes[this.jets.length]??=jetShape(this.jets.length),this.material);
    mesh.renderOrder=6;mesh.name='ride-jet';mesh.visible=false;mesh.castShadow=mesh.receiveShadow=false;nozzle.add(mesh);
    this.jets.push({mesh,wide,long,share});
  }
  update(power:number) {
    this.power.value=power;
    for(const {mesh,wide,long,share} of this.jets){
      const k=power*share;mesh.visible=k>.02;
      if(mesh.visible)mesh.scale.set(wide*(.62+.38*k),long*k,wide*(.62+.38*k));
    }
  }
  release(){this.material.dispose();}
}

export type Puff={x:number;y:number;z:number;vx?:number;vy?:number;vz?:number;life:number;from:number;to:number;colour:T.Color;alpha:number;
  /** 0: light only, as of a spark; 1: covers what is behind it, as smoke does. */
  body:number;drag?:number;rise?:number};

/** Smoke, spray and sparks of every robot in the air, in one draw. */
export class Exhaust {
  readonly mesh:T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>;
  private readonly live:(Required<Puff>&{age:number;turn:number})[]=[];
  private readonly place:T.InstancedBufferAttribute;
  private readonly tone:T.InstancedBufferAttribute;
  private readonly kind:T.InstancedBufferAttribute;
  /** Lights at the nozzles' mouths, given anew every frame. */
  private readonly lights:{x:number;y:number;z:number;size:number;colour:T.Color;alpha:number}[]=[];
  constructor(readonly most:number) {
    const g=new T.InstancedBufferGeometry(), room=most+8;
    g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));g.setIndex([0,1,2,0,2,3]);
    const made=(n:number)=>{const a=new T.InstancedBufferAttribute(new Float32Array(room*n),n);a.setUsage(T.DynamicDrawUsage);return a;};
    this.place=made(4);this.tone=made(4);this.kind=made(2);
    g.setAttribute('place',this.place);g.setAttribute('tone',this.tone);g.setAttribute('kind',this.kind);g.instanceCount=0;
    this.mesh=new T.Mesh(g,new T.ShaderMaterial({...LAID,name:'ride-exhaust',uniforms:{dark:SEA_VIEW.dark,dusk:SEA_VIEW.dusk},
      vertexShader:`attribute vec4 place,tone;attribute vec2 kind;varying vec2 vAt;varying vec4 vTone;varying vec2 vKind;
        void main(){vAt=position.xy;vTone=tone;vKind=kind;vec4 eye=viewMatrix*vec4(place.xyz,1.);
          // Let go of the last few metres before the eye: a puff is never a wall across the picture.
          vTone.a*=smoothstep(3.,11.,-eye.z);
          eye.xy+=position.xy*place.w;gl_Position=projectionMatrix*eye;}`,
      fragmentShader:`uniform float dark,dusk;varying vec2 vAt;varying vec4 vTone;varying vec2 vKind;
        #include <common>
        ${NOISE}
        void main(){
          float r=length(vAt),a,body=vKind.x;vec3 c=vTone.rgb;
          if(r>1.)discard;
          if(body<.5)a=pow(max(0.,1.-r),2.2)*vTone.a;
          else{
            float s=sin(vKind.y),k=cos(vKind.y);vec2 q=mat2(k,s,-s,k)*vAt;
            float n=noise(q*2.1+vKind.y*3.)*.6+noise(q*4.6-vKind.y)*.4;
            a=smoothstep(1.,.25,r+(.5-n)*.75)*vTone.a;
            c*=(.80+.26*vAt.y+.22*(n-.5))*mix(1.,.40,dark)*mix(vec3(1.),vec3(1.,.84,.74),dusk);
          }
          if(a<.004)discard;
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor=vec4(gl_FragColor.rgb*a,a*body);
        }`}));
    this.mesh.frustumCulled=false;this.mesh.renderOrder=5;this.mesh.name='ride-exhaust';this.mesh.visible=false;
  }
  puff(p:Puff) {
    if(this.live.length>=this.most)return;
    this.live.push({vx:0,vy:0,vz:0,drag:1.4,rise:0,...p,age:0,turn:Math.random()*6.28});
  }
  light(x:number,y:number,z:number,size:number,colour:T.Color,alpha:number){if(this.lights.length<8)this.lights.push({x,y,z,size,colour,alpha});}
  update(dt:number) {
    const {live,place,tone,kind}=this;let n=0;
    for(let i=live.length;i--;){
      const p=live[i];p.age+=dt;
      if(p.age>=p.life){live[i]=live[live.length-1];live.pop();continue;}
      const slow=Math.exp(-dt*p.drag);p.vx*=slow;p.vz*=slow;p.vy=p.vy*slow+p.rise*dt;
      p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;
    }
    for(const p of live){
      const t=p.age/p.life, size=p.from+(p.to-p.from)*(1-(1-t)**2), show=p.alpha*Math.min(1,t*9)*(1-t)**1.25;
      place.setXYZW(n,p.x,p.y,p.z,size);tone.setXYZW(n,p.colour.r,p.colour.g,p.colour.b,show);kind.setXY(n,p.body,p.turn+t*.8);n++;
    }
    for(const l of this.lights){place.setXYZW(n,l.x,l.y,l.z,l.size);tone.setXYZW(n,l.colour.r,l.colour.g,l.colour.b,l.alpha);kind.setXY(n,0,0);n++;}
    this.lights.length=0;
    this.mesh.geometry.instanceCount=n;this.mesh.visible=n>0;
    if(n)for(const a of [place,tone,kind]){a.clearUpdateRanges();a.addUpdateRange(0,n*a.itemSize);a.needsUpdate=true;}
  }
  release(){this.mesh.removeFromParent();this.mesh.geometry.dispose();this.mesh.material.dispose();}
}
