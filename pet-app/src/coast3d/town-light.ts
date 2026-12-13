import * as T from 'three';
import { ASSETS, type Placement, type AssetId } from './assets';
import { WIDTH, DEPTH, terrain } from './island';

type Light={dark:{value:number},dusk:{value:number},rain:{value:number}};

/** Ground-space atlas. R is contact occlusion, G is lamplight, B is soft cast shade.
 * Paint once per visit so the cost per fragment is independent of the number of props. */
export function townAtlas(phone:boolean,objects:Placement[]){
  const canvas=document.createElement('canvas'),density=phone?4:7;
  canvas.width=WIDTH*density;canvas.height=DEPTH*density;
  const ctx=canvas.getContext('2d')!;
  ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.scale(density,density);ctx.globalCompositeOperation='lighter';
  function spot(x:number,z:number,w:number,d:number,yaw:number,colour:string,amount:number,core=0){
    ctx.save();ctx.translate(x,z);ctx.rotate(-yaw);ctx.scale(w,d);
    const ramp=ctx.createRadialGradient(0,0,core,0,0,1);
    ramp.addColorStop(0,colour);ramp.addColorStop(.45,colour+'68');ramp.addColorStop(1,colour+'00');
    ctx.fillStyle=ramp;ctx.globalAlpha=amount;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  const shade='#ff0000',glow='#00ff00',cast='#0000ff';
  for(const o of objects){
    const a=ASSETS[o.id],s=o.scale??1,x=o.x,z=o.z,yaw=o.yaw;
    const w=a.size[0]*s*(o.stretch?.[0]??1),d=a.size[1]*s*(o.stretch?.[2]??1),h=a.size[2]*s*(o.stretch?.[1]??1);
    if(['leaf','pine','palm'].includes(a.shape)){
      spot(x,z,1.15*s,s,0,shade,.95,.21);
      spot(x+.38*h,z-.17*h,w*.77,d*.53,.44,cast,.84,.14);
      for(let j=0;j<6;j++)spot(x+.39*h+Math.cos(j)*w*.4,z-.17*h+Math.sin(j)*d*.29,w*.26,d*.25,.44,cast,.37);
    }else if(a.shape==='lamp'){
      spot(x,z,.68*s,.66*s,0,shade,1,.28);spot(x,z,h*1.46,h*1.46,0,glow,.96);
    }else if(a.shape==='cottage'||a.shape==='steps'||a.shape==='stall'||a.shape==='bed'){
      const house=a.shape==='cottage';
      const hw=w*(house?.423:.49),hd=d*(house?.435:.49),c=Math.cos(yaw),sn=Math.sin(yaw);
      for(const side of [-1,1]){
        spot(x+side*hd*sn,z+side*hd*c,hw*1.19,house?1.95:.69,yaw,shade,.87,.28);
        spot(x+side*hw*c,z-side*hw*sn,house?1.7:.68,hd*1.14,yaw,shade,.77,.25);
      }
      if(house){
        spot(x+hd*sn,z+hd*c,3,3.3,yaw,glow,.62);
        spot(x+h*.3,z-h*.16,w*.85,d*.85,yaw,cast,.96,.42);
      }
    }else if(a.shape==='basin'){
      spot(x,z,w*.557,d*.557,0,shade,.92,.87);spot(x,z,w*.76,d*.76,0,glow,.66,.48);
    }else if(['bench','shrub','pot','cart','orrery','post','flowers','sign'].includes(a.shape)){
      spot(x,z,w*.79+.16,d*.83+.14,yaw,shade,.92,.27);
      spot(x+.37*h,z-.15*h,w*.83,d*.84,yaw,cast,.58);
    }
  }
  for(const side of [-1,1]){
    for(const t of [-1,0,1])spot(121+side*(3.36+t*.82),117.95+side*.075-t*.71,1.5,1.05,side*.715,shade,.82,.46);
  }
  const map=new T.CanvasTexture(canvas);
  map.flipY=false;
  return map;
}

/** Local coordinates keep the highlights and shadows attached to rotated instances. */
export function dressArchitecture(model:T.Object3D,id:AssetId,light:Light){
  const shape=ASSETS[id].shape,house=shape==='cottage',steps=id==='plaza-steps';
  if(!house&&!steps&&shape!=='basin')return;
  const [w,,h]=ASSETS[id].size;
  model.traverse(node=>{
    if(!(node instanceof T.Mesh))return;
    for(const mat of Array.isArray(node.material)?node.material:[node.material]){
      if(!(mat instanceof T.MeshStandardMaterial)||mat.userData.coastalStone)continue;
      mat.userData.coastalStone=true;
      const previous=mat.onBeforeCompile, key=mat.customProgramCacheKey();
      const roof=/roof|terracotta|tile/i.test(mat.name);
      const door=/door|glass|lanternglow/i.test(mat.name);
      mat.onBeforeCompile=(shader,renderer)=>{
        previous.call(mat,shader,renderer);
        shader.uniforms.townDark=light.dark;shader.uniforms.townDusk=light.dusk;shader.uniforms.wetStone=light.rain;
        shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 masonry;')
          .replace('#include <begin_vertex>','#include <begin_vertex>\nmasonry=position;');
        shader.fragmentShader=shader.fragmentShader
          .replace('#include <common>','#include <common>\nvarying vec3 masonry; uniform float townDark,townDusk,wetStone;')
          .replace('#include <opaque_fragment>',`
            float lamplight=townDark+townDusk*.52;
            vec3 localStone=masonry;
            float edgeX=abs(localStone.x)/${(w*.5).toFixed(3)};
            float rise=localStone.y/${h.toFixed(3)};
            ${house?`
              float lintel=1.-.49*edgeX-rise;
              float eaves=(1.-smoothstep(.022,.205,lintel))*smoothstep(.23,.44,rise);
              float ankle=1.-smoothstep(.01,.235,rise);
              float grain=sin(localStone.y*9.+sin(localStone.x*4.))*sin(localStone.z*7.+localStone.x*3.);
              float mass=${roof?'0.08+wetStone*.17':'max(.77*eaves,.83*ankle)'};
              outgoingLight*=mix(vec3(1.05,1.,.96),vec3(.27,.38,.59),mass)*(1.+grain*.039);
              ${door?'outgoingLight*=vec3(.75,.76,.84);':''}
              float porch=1.-smoothstep(.3,2.3,length(vec2(localStone.x,localStone.y-1.42)));
              outgoingLight+=lamplight*porch*vec3(.36,.152,.042)*smoothstep(0.,1.,localStone.z);
            `:steps?`
              float distLamp=length(vec2(6.72-abs(localStone.x)*2.08,.90+localStone.z*1.51));
              outgoingLight*=mix(vec3(.50,.58,.71),vec3(1.),smoothstep(.0,.22,rise));
              outgoingLight+=lamplight*vec3(.49,.236,.078)*(1.-smoothstep(.1,5.9,distLamp));
            `:`
              float glint=.77+.23*sin(atan(localStone.z,localStone.x)*19.);
              outgoingLight+=lamplight*glint*vec3(.50,.235,.055)*smoothstep(.15,.67,rise);
            `}
            #include <opaque_fragment>`);
      };
      mat.customProgramCacheKey=()=>key+'-coast-'+id+'-'+roof+'-'+door;
    }
  });
}

/** A single depth-tested draw for the warm scatter in coastal mist. */
export function lampHaze(light:Light,objects:Placement[]){
  const p:number[]=[],coords:number[]=[];
  for(const o of objects)if(o.id==='lamp'){
    const s=o.scale??1,y=(o.y??terrain(o.x,o.z).y)+2.23*s;
    for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){
      p.push(o.x,y,o.z);coords.push(a,b,s);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('corner',new T.Float32BufferAttribute(coords,3));
  const mat=new T.ShaderMaterial({uniforms:{dark:light.dark,dusk:light.dusk,rain:light.rain},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`attribute vec3 corner;varying vec2 v;varying float haze;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        v=corner.xy;haze=1.-smoothstep(19.,68.,-p.z);
        p.xy+=v*corner.z*1.16;p.z+=corner.z*.21;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`uniform float dark,dusk,rain; varying vec2 v;varying float haze;
      void main(){
        float d=dot(v,v);
        float weight=.41*exp(-d*5.)+.43*exp(-d*30.);
        gl_FragColor=vec4(1.,.64,.23,haze*(dark+dusk*.56+rain*.16)*weight);
      }`});
  const mesh=new T.Mesh(g,mat);mesh.name='lantern-haze';mesh.renderOrder=4;return mesh;
}
