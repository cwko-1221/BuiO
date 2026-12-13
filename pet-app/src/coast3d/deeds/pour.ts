import * as T from 'three';
import type { Spot } from './stage';

const GRAVITY=8.5,WHITE=new T.Color(1,1,1),UP=new T.Vector3(0,1,0);
interface Throw{up:number;out:number;size:number;floor:number;tones:readonly T.Color[];/** Mostly this way, rather than all round. */ towards?:number;spread?:number}
/** Small things thrown into the air: drops that stretch as they fly, clods of earth that tumble, coins that bounce and lie still. */
export class Bits {
  readonly mesh:T.InstancedMesh<T.BufferGeometry,T.Material>;
  private readonly at:Float32Array;private readonly speed:Float32Array;private readonly size:Float32Array;private readonly floor:Float32Array;private readonly spin:Float32Array;private readonly age:Float32Array;private next=0;private busy=false;
  private readonly pose=new T.Object3D();private readonly way=new T.Vector3();private readonly axis=new T.Vector3();
  constructor(shape:T.BufferGeometry,paint:T.Material,private readonly count:number,private readonly kind:'drop'|'clod'|'coin') {
    this.mesh=new T.InstancedMesh(shape,paint,count);this.mesh.frustumCulled=false;this.mesh.visible=false;this.mesh.castShadow=kind!=='drop';
    this.at=new Float32Array(count*3);this.speed=new Float32Array(count*3);this.spin=new Float32Array(count*3);this.size=new Float32Array(count);this.floor=new Float32Array(count);this.age=new Float32Array(count);
    for(let i=0;i<count;i++)this.mesh.setColorAt(i,WHITE);
  }
  throw(at:Spot,count:number,{up,out,size,floor,tones,towards,spread=.6}:Throw) {
    for(let k=0;k<count;k++){
      const i=this.next++%this.count,a=towards===undefined?Math.random()*Math.PI*2:Math.PI/2-towards+(Math.random()-.5)*2*spread,v=out*(.35+.8*Math.random());
      this.at.set([at.x+Math.cos(a)*.06,at.y+.02,at.z+Math.sin(a)*.06],i*3);this.speed.set([Math.cos(a)*v,up*(.45+.75*Math.random()),Math.sin(a)*v],i*3);
      this.spin.set([Math.random()*6.28,Math.random()*6.28,5+Math.random()*9],i*3);this.size[i]=size*(this.kind==='coin'?.85+.3*Math.random():.4+Math.random()**2);this.floor[i]=floor;this.age[i]=0;
      this.mesh.setColorAt(i,tones[k%tones.length]);
    }
    this.mesh.instanceColor!.needsUpdate=true;this.busy=true;
  }
  update(dt:number) {
    if(!this.busy)return;
    let any=false;const o=this.pose;
    for(let i=0;i<this.count;i++){
      const k=i*3,size=this.size[i];
      if(size>0){
        this.age[i]+=dt;this.speed[k+1]-=GRAVITY*dt;for(let j=0;j<3;j++)this.at[k+j]+=this.speed[k+j]*dt;
        if(this.at[k+1]<this.floor[i]&&this.speed[k+1]<0){
          if(this.kind==='drop')this.size[i]=0;
          else {this.at[k+1]=this.floor[i];const lively=this.kind==='coin'?.42:.18;this.speed[k]*=.55;this.speed[k+2]*=.55;this.speed[k+1]=-this.speed[k+1]*lively;this.spin[k+2]*=.5;if(this.speed[k+1]<.5){this.speed[k+1]=0;this.speed[k]=this.speed[k+2]=0;this.spin[k+2]=0;}}
        }
      }
      const left=this.kind==='drop'?1:Math.min(1,Math.max(0,((this.kind==='coin'?6:3.2)-this.age[i])*2.5));if(!left)this.size[i]=0;
      if(this.size[i]>0){
        any=true;o.position.fromArray(this.at,k);
        if(this.kind==='drop'){this.way.fromArray(this.speed,k);const v=this.way.length(),long=1+Math.min(2.2,v*.55);o.quaternion.setFromUnitVectors(UP,this.way.normalize());o.scale.set(size/Math.sqrt(long),size*long,size/Math.sqrt(long));}
        else {const still=this.spin[k+2]===0;this.axis.set(Math.cos(this.spin[k]),0,Math.sin(this.spin[k]));o.quaternion.setFromAxisAngle(this.axis,still&&this.kind==='coin'?.08:this.spin[k+1]+this.age[i]*this.spin[k+2]);o.scale.setScalar(size*left);}
      } else {o.position.set(0,-500,0);o.scale.setScalar(.0001);}
      o.updateMatrix();this.mesh.setMatrixAt(i,o.matrix);
    }
    this.mesh.visible=this.busy=any;this.mesh.instanceMatrix.needsUpdate=true;
  }
  clear(){this.size.fill(0);this.busy=true;this.update(0);}
  release(){this.mesh.removeFromParent();this.mesh.geometry.dispose();this.mesh.material.dispose();this.mesh.dispose();}
}
/** Paint on its way out of a bucket: the stream itself, and the drops it throws up where it lands. */
export class Liquid {
  readonly group=new T.Group();
  private readonly stream:T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
  private readonly drops=new Bits(new T.IcosahedronGeometry(1,2),new T.MeshStandardMaterial({roughness:.10,metalness:0,transparent:true,opacity:.86}),110,'drop');
  private readonly crown:T.Mesh<T.BufferGeometry,T.ShaderMaterial>;private crownAge=1;
  constructor(clock:{value:number}) {
    // A tube described only by how far along it one is and how far round; the shader bends it to the fall.
    const rows=34,round=14,point:number[]=[],index:number[]=[];
    for(let i=0;i<=rows;i++)for(let k=0;k<=round;k++){
      point.push(i/rows,k/round*Math.PI*2,0);
      if(i<rows&&k<round){const a=i*(round+1)+k,b=a+round+1;index.push(a,b,a+1,a+1,b,b+1);}
    }
    const tube=new T.BufferGeometry();tube.setAttribute('position',new T.Float32BufferAttribute(point,3));tube.setIndex(index);
    this.stream=new T.Mesh(tube,new T.ShaderMaterial({side:T.DoubleSide,
      uniforms:{clock,from:{value:new T.Vector3()},push:{value:new T.Vector3()},fall:{value:1},head:{value:0},tail:{value:0},full:{value:1},tone:{value:new T.Color()}},
      vertexShader:`uniform vec3 from,push;uniform float clock,fall,head,tail,full;varying vec3 vNormal2,vEye;varying vec2 vRun;
        vec3 path(float s){float t=s*fall;return from+push*t-vec3(0.,${(GRAVITY/2).toFixed(2)}*t*t,0.);}
        void main(){
          float s=mix(tail,max(head,tail),position.x),a=position.y,e=.012;
          vec3 p=path(s),along=normalize(path(s+e)-path(s-e)),side=normalize(vec3(push.z,0.,-push.x)),over=cross(side,along);
          // A broad lip of paint that gathers itself as it falls, with a heavy drop at its head and a thread at its tail.
          float width=mix(.20,.115,smoothstep(0.,.6,s)),thick=mix(.085,.112,smoothstep(0.,.35,s));
          float wob=.5*sin(s*13.-clock*15.)+.5*sin(s*23.-clock*24.+1.7);width*=1.+.16*wob;thick*=1.+.13*wob;
          float ahead=(head-s)*fall,behind=(s-tail)*fall;
          float cap=head<1.?sqrt(clamp(ahead/.055,0.,1.))*(1.+.75*exp(-ahead*ahead*260.)):1.,thread=tail>0.?mix(.12,1.,smoothstep(0.,.30,behind))*sqrt(clamp(behind/.02,0.,1.)):1.;
          float k=cap*thread*full;p+=side*cos(a)*width*k+over*sin(a)*thick*k;
          vNormal2=normalize(side*cos(a)/max(width,.01)+over*sin(a)/max(thick,.01));vEye=cameraPosition-p;vRun=vec2(a,s);
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader:`uniform float clock,fall;uniform vec3 tone;varying vec3 vNormal2,vEye;varying vec2 vRun;
        void main(){
          vec3 n=normalize(vNormal2),e=normalize(vEye);if(dot(n,e)<0.)n=-n;
          n=normalize(n+.16*vec3(sin(vRun.x*3.+vRun.y*30.-clock*17.),0.,cos(vRun.x*5.-vRun.y*22.+clock*13.)));
          vec3 sun=normalize(vec3(-.45,.78,.43)),h=normalize(sun+e);
          float lit=.46+.62*max(0.,dot(n,sun)),rim=pow(1.-max(0.,dot(n,e)),3.);
          vec3 c=tone*lit+mix(tone,vec3(1.),.45)*rim*.22+vec3(1.,.97,.9)*(pow(max(0.,dot(n,h)),90.)*1.1+pow(max(0.,dot(n,h)),14.)*.10);
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`}));
    this.stream.frustumCulled=false;this.stream.visible=false;
    // Where it lands the water leaps up in a ragged crown and falls back.
    this.crown=new T.Mesh(new T.CylinderGeometry(1,1,1,56,8,true).translate(0,.5,0),new T.ShaderMaterial({transparent:true,side:T.DoubleSide,depthWrite:false,uniforms:{age:{value:1},tone:{value:new T.Color()}},
      vertexShader:`uniform float age;varying float h;varying vec3 n,e;varying float a;void main(){
        a=atan(position.z,position.x);h=position.y;float rise=sin(3.14159*pow(age,.62)),teeth=.62+.38*abs(sin(a*5.5+.6*sin(a*3.)));
        float r=.16+.62*age+h*h*.26*rise;vec3 p=vec3(cos(a)*r,h*.46*rise*teeth,sin(a)*r);
        vec4 w=modelMatrix*vec4(p,1.);n=normalize(vec3(cos(a),.35,sin(a)));e=cameraPosition-w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader:`uniform float age;uniform vec3 tone;varying float h;varying vec3 n,e;varying float a;void main(){
        vec3 m=normalize(n),v=normalize(e);if(dot(m,v)<0.)m=-m;vec3 s=normalize(vec3(-.45,.78,.43));
        vec3 c=tone*(.55+.5*max(0.,dot(m,s)))+vec3(1.)*(pow(max(0.,dot(m,normalize(s+v))),40.)*.7+.10*h);
        gl_FragColor=vec4(c,(1.-smoothstep(.55,1.,age))*(.92-.45*h));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}));
    this.crown.visible=false;this.crown.frustumCulled=false;this.crown.renderOrder=4;
    this.group.add(this.stream,this.drops.mesh,this.crown);
  }
  /** How long paint takes to fall from the lip to the water. */
  static fallTime(drop:number){return Math.sqrt(2*Math.max(.05,drop)/GRAVITY);}
  /** The stream from `from`, thrown towards (x, z). `head` and `tail` run from 0 at the lip to 1 at the water. */
  show(from:Spot,push:{x:number;z:number},drop:number,tone:T.Color,head:number,tail:number,full=1) {
    const u=this.stream.material.uniforms;this.stream.visible=head>.01&&tail<.995;
    u.from.value.set(from.x,from.y,from.z);u.push.value.set(push.x,0,push.z);u.fall.value=Liquid.fallTime(drop);u.tone.value.copy(tone);u.head.value=Math.min(1,head);u.tail.value=Math.max(0,tail);u.full.value=full;
  }
  hide(){this.stream.visible=false;}
  leap(at:Spot,tone:T.Color,size=1){this.crown.position.set(at.x,at.y-.02,at.z);this.crown.scale.setScalar(size);this.crown.material.uniforms.tone.value.copy(tone);this.crownAge=0;}
  /** Drops of paint flung up and out; they are gone when they reach `floor` again. */
  splash(at:Spot,tone:T.Color,count:number,{up=2.6,out=1.3,size=.05,floor=at.y,pale=.05}:{up?:number;out?:number;size?:number;floor?:number;pale?:number}={}) {
    const a=tone.clone().lerp(WHITE,pale),b=tone.clone().multiplyScalar(1.18).lerp(WHITE,pale+.08);
    this.drops.throw(at,count,{up,out,size,floor:floor-.06,tones:[a,a,b]});
  }
  update(dt:number) {
    if(this.crownAge<1){this.crownAge=Math.min(1,this.crownAge+dt*1.9);this.crown.material.uniforms.age.value=this.crownAge;}this.crown.visible=this.crownAge<1;
    this.drops.update(dt);
  }
  release(){this.crown.geometry.dispose();this.crown.material.dispose();this.group.removeFromParent();this.stream.geometry.dispose();this.stream.material.dispose();this.drops.release();}
}
