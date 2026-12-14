import * as T from 'three';
import { SEA_VIEW } from './terrain';
import { moonPlacement, cottagePlots, cottageLocation, ASSETS, objects } from './assets';
import { terrain } from './island';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Clock={value:number};
function sequence(seed:number){return ()=> (seed=seed*16807%2147483647)/2147483647;}

/** Receding windward ridges, outside the navigable islands. The sky carries
 * them horizontally. Keep the waterline fixed when the pet takes flight. */
export function distantIsles(){
  const vertices:number[]=[], shades:number[]=[], indices:number[]=[];
  const random=sequence(512);
  for(let band=0;band<2;band++){
    const count=1536, radius=band?292:364;
    for(let i=0;i<=count;i++){
      const a=i/count*Math.PI*2, s=Math.sin(a),c=Math.cos(a);
      const peaks=.45*Math.sin(a*7+band*3)+.29*Math.cos(a*13-2*band)+.17*Math.sin(a*23)+.09*Math.cos(a*42+band);
      const high=Math.max(0,(band?7:26)+peaks*(band?25:39)+Math.sin(a*103)*1.7+(random()-.5)*2.1);
      // Open the northern saddle behind the crescent. Offset the distant summits.
      const gap=T.MathUtils.smoothstep(1-c,.003,.043);
      const crags=5*Math.sin(a*35+band)+2.8*Math.cos(a*85)+1.4*Math.sin(a*177);
      const top=Math.max(0,(high+crags)*(.95+.08*Math.sin(a*56))*(.11+.89*gap));
      for(let j=0;j<4;j++){
        const t=[0,.38,.73,1][j], r=radius-(1-t)*(14+8*Math.cos(a*17));
        const twist=(1-t)*(.054*Math.sin(a*19)+.028*Math.cos(a*6));
        const x=(s+c*twist)*r,y=j===0?-4:top*t,z=(-c+s*twist)*r;
        vertices.push(x,y,z);
        const fold=a+(1-t)*(.057*Math.sin(a*18)+.076);
        const shade=(.056*Math.sin(fold*75+band)+.12*Math.cos(fold*26)+.045*Math.sin(fold*152))*(.3+t);
        const light=1/(1+Math.exp(-(shade-.018)*45));
        const base=new T.Color(band?0x427fa2:0x779bd1);
        base.lerp(new T.Color(band?0xc4ebdf:0xe3f3ff),T.MathUtils.clamp((1-t)*.85+.21*light+shade*.45,0,1));
        if(!band&&y>40+Math.sin(a*73)*6)base.lerp(new T.Color(0xeaf5ff),.19+.55*light);
        shades.push(base.r,base.g,base.b);
        const n=vertices.length/3-1;
        if(i&&j)indices.push(n-5,n-4,n,n-5,n,n-1);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new T.Float32BufferAttribute(shades,3));g.setIndex(indices);
  const m=new T.ShaderMaterial({vertexColors:true,side:T.DoubleSide,uniforms:{dark:SEA_VIEW.dark,dusk:SEA_VIEW.dusk,rain:SEA_VIEW.rain},
    vertexShader:`varying vec3 tint;
      void main(){
        tint=color;
        vec3 p=position+vec3(cameraPosition.x,0.,cameraPosition.z);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying vec3 tint; uniform float dark,dusk,rain;
      void main(){
        vec3 mist=mix(tint,tint*vec3(.94,.54,.56)+vec3(.108,.043,.064),dusk);
        mist=mix(mist,vec3(.19,.28,.38)+.12*tint,rain);
        gl_FragColor=vec4(mist*mix(vec3(1.),vec3(.055,.093,.21),dark),1.);
        #include <colorspace_fragment>
      }`});
  const mesh=new T.Mesh(g,m);mesh.name='misty-isles';mesh.frustumCulled=false;
  return mesh;
}

/** Batch meadow strokes per existing terrain tile. Match the height interpolation
 * of the actual ground triangles and leave all roads, paving and beaches free. */
export function wildflowers(pieces:T.Mesh[],clock:Clock,compact:boolean){
  const meadow=new T.Group(), random=sequence(1601);
  const mat=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.breeze=clock;
    shader.vertexShader=shader.vertexShader.replace('#include <common>',
      '#include <common>\nattribute float bend; uniform float breeze;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        float wind=sin(position.x*.87+position.z*.52+breeze*1.8);
        float fade=1.-smoothstep(${compact?'16.,26.':'23.,39.'},distance(cameraPosition,position));
        transformed.y-=bend*(1.-fade)*1.35;
        transformed.x+=wind*bend*.19;
      `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
        normal=normalize(mat3(viewMatrix)*vec3(0.,1.,0.));`);
  };
  mat.customProgramCacheKey=()=>'coast-blossoms-'+compact;
  const colours=[0xfffaf1,0xffc342,0xcab0ff,0xff91b0,0x91e6ff].map(c=>new T.Color(c));
  const base=new T.Color(0x368053), tip=new T.Color(0xb1d85b),cool=new T.Color(0x70bc8b);
  for(const tile of pieces){
    if(!tile.visible)continue;
    const pos=tile.geometry.getAttribute('position'), blend=tile.geometry.getAttribute('blend');
    let stride=1;while(stride<pos.count&&pos.getZ(stride)===pos.getZ(0))stride++;
    const xyz:number[]=[], tint:number[]=[], bend:number[]=[];
    function vertex(x:number,y:number,z:number,h:number,c:T.Color){
      xyz.push(x,y+h,z);tint.push(c.r,c.g,c.b);bend.push(h);
    }
    for(let i=0;i<pos.count-stride;i++){
      if((i+1)%stride===0||pos.getY(i)<.8||random()>(compact?.38:.68))continue;
      if([i,i+1,i+stride,i+stride+1].some(k=>Math.max(blend.getX(k),blend.getY(k),blend.getZ(k),blend.getW(k))>.32))continue;
      const x=pos.getX(i),z=pos.getZ(i), patch=Math.sin(x*.7+Math.sin(z*.8))+Math.cos(z*.51+x*.23);
      const bloom=patch>1.05, petal=colours[Math.floor(random()*colours.length)];
      const count=bloom?10:patch>-.2?6:3;
      const leaf=tip.clone().lerp(cool,.47-.23*patch);
      const left=pos.getY(i),right=pos.getY(i+1),rear=pos.getY(i+stride),corner=pos.getY(i+stride+1);
      for(let j=0;j<count;j++){
        const u=random(),v=random(),a=random()*6.283,h=(.10+random()*.16)*(bloom?1.3:1);
        const y=(u+v<1?left+(right-left)*u+(rear-left)*v:corner+(rear-corner)*(1-u)+(right-corner)*(1-v))-.025;
        const px=x+u,pz=z+v;
        for(let k=0;k<(compact?4:6);k++){
          const turn=a+k*2.4, dx=Math.cos(turn),dz=Math.sin(turn),w=.018+random()*.018;
          const spread=.024+random()*.068,reach=.06+random()*.099;
          vertex(px+dx*spread-dz*w,y,pz+dz*spread+dx*w,0,base);
          vertex(px+dx*spread+dz*w,y,pz+dz*spread-dx*w,0,base);
          vertex(px+dx*reach,y,pz+dz*reach,h*(.46+.52*random()),leaf);
        }
        if(bloom&&j%2===0){
          vertex(px-.009,y,pz,0,base);vertex(px+.009,y,pz,0,base);vertex(px,y,pz,h,leaf);
          for(let l=0;l<5;l++){
            const theta=a+l*1.256637;
            vertex(px,y,pz,h-.02,colours[1]);
            for(const side of [-.54,.54])vertex(px+.054*Math.cos(theta+side),y,pz+.054*Math.sin(theta+side),h+.014+.031*Math.sin(theta+side),petal);
          }
        }
      }
    }
    if(!xyz.length)continue;
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    g.setAttribute('color',new T.Float32BufferAttribute(tint,3));
    g.setAttribute('bend',new T.Float32BufferAttribute(bend,1));
    const normals=new Float32Array(xyz.length);for(let i=1;i<normals.length;i+=3)normals[i]=1;
    g.setAttribute('normal',new T.BufferAttribute(normals,3));
    const mesh=new T.Mesh(g,mat);mesh.receiveShadow=true;mesh.name='coastal-meadow';
    g.computeBoundingBox();meadow.add(mesh);
  }
  return meadow;
}

/** Rain sheets wrap around the moving camera in world space. One batch,
 * with depth testing so the drops disappear behind houses and trees. */
export function drizzle(clock:Clock,compact:boolean){
  const g=new T.BufferGeometry(),random=sequence(233),pos:number[]=[],tail:number[]=[];
  for(let i=0;i<(compact?650:1700);i++){
    const x=random()*24,y=random()*13,z=random()*24;
    for(const t of [0,1,2]){pos.push(x,y,z);tail.push(t);}
  }
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('tail',new T.Float32BufferAttribute(tail,1));
  const m=new T.ShaderMaterial({uniforms:{clock,rain:SEA_VIEW.rain},transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`uniform float clock;attribute float tail;varying float opacity;
      void main(){
        vec3 span=vec3(24.,13.,24.);
        vec3 p=mod(position+vec3(clock*1.2,-clock*10.,0.)-cameraPosition,span)-span*.5;
        float d=length(p);
        vec4 eye=viewMatrix*vec4(p+cameraPosition,1.);
        eye.xy+=tail>1.5?vec2(-.034,.26):vec2((tail-.5)*.012,0.);
        opacity= smoothstep(1.,4.,d)*(1.-smoothstep(9.,12.,d))*(tail>1.5?0.:.58);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`uniform float rain;varying float opacity;
      void main(){gl_FragColor=vec4(.82,.93,1.,rain*opacity);}`});
  const mesh=new T.Mesh(g,m);mesh.name='passing-shower';mesh.frustumCulled=false;
  mesh.renderOrder=5;mesh.visible=false;
  return mesh;
}

/** Tiny letter boxes on the existing gateposts and produce crates tucked
 * against stall fronts. Bake all colours and transforms into a single draw. */
export function streetDetails(){
  const geos:T.BufferGeometry[]=[],place=new T.Object3D(),random=sequence(347);
  function add(shape:T.BufferGeometry,c:number,x:number,y:number,z:number,tilt=0){
    const g=shape.index?shape.toNonIndexed():shape;
    if(g!==shape)shape.dispose();
    g.rotateZ(tilt).translate(x,y,z).applyMatrix4(place.matrix);
    const col=new T.Color(c),rgb=new Float32Array(g.getAttribute('position').count*3);
    for(let i=0;i<rgb.length;i+=3)col.toArray(rgb,i);
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    geos.push(g);
  }
  // Copper-edged limestone troughs. Their long axes follow the two diagonal flower banks.
  for(const side of [-1,1]){
    place.position.set(121+side*3.36,4.32-side*.061,117.95+side*.075);
    place.rotation.y=side*.715;place.updateMatrix();
    add(new T.BoxGeometry(3.31,.46,1.09),0xc79c74,0,-.17,0);
    add(new T.BoxGeometry(3.37,.05,1.15),0x99714a,0,.034,0);
    add(new T.BoxGeometry(3.41,.108,1.19),0xf4d4a3,0,.103,0);
    add(new T.BoxGeometry(3.18,.035,.96),0x4f6438,0,.158,0);
    for(const sign of [-1,1]){
      add(new T.BoxGeometry(3.24,.11,.026),0x236572,0,-.055,.55*sign);
      for(const x of [-1.47,-.72,0,.72,1.47])add(new T.BoxGeometry(.103,.103,.023),0xfcd483,x,-.056,.564*sign,Math.PI/4);
    }
  }
  for(const [n,plot] of cottagePlots.entries()){
    // Individual gable mouldings and hanging inn signs outside the plaster line.
    const [width,,height]=ASSETS[plot.id].size;
    place.position.set(plot.x,terrain(plot.x,plot.z).y,plot.z);
    place.rotation.y=plot.yaw;place.scale.fromArray(plot.stretch).multiplyScalar(plot.scale);place.updateMatrix();
    const front=[2.02,2.05,2.01,2.08][n],fascia=[2.38,2.38,2.41,2.82][n];
    const accent=[0x157b83,0x537744,0x1b6677,0xa54830][n];
    if(plot.id!=='cottage-moss')for(const side of [-1,1]){
      const span=width*.47,rise=height*.421,tilt=-side*Math.atan2(rise,span);
      add(new T.BoxGeometry(Math.hypot(span,rise),.156,.46),0x6a3924,side*span*.5,height*.932-rise*.5,fascia-.224,tilt);
      add(new T.BoxGeometry(Math.hypot(span,rise),.022,.11),0xe4ae62,side*span*.5,height*.931-rise*.5,fascia-.03,tilt);
      for(const t of [.31,.57,.86]){
        add(new T.BoxGeometry(.125,.125,.135),0xd8a358,side*span*t,height*.932-rise*t,fascia-.01,Math.PI*.25);
      }
    }
    if(n===2){
      place.scale.multiplyScalar(.64);place.updateMatrix();
      const x=1.69/.64, y=height*.48/.64;
      const mount=front/.64;
      add(new T.BoxGeometry(.14,.66,.17),0x563622,x,y-.21,mount+.05);
      add(new T.BoxGeometry(.11,.115,.8),0x583321,x,y,mount+.38);
      add(new T.SphereGeometry(.088,8,6),0xf9ba4a,x,y,mount+.806);
      const signZ=mount+.712;
      add(new T.BoxGeometry(.96,.067,.082),0x68402b,x,y-.04,signZ);
      for(const side of [-1,1]){
        add(new T.BoxGeometry(.036,.3,.037),0xd99a4e,x+side*.29,y-.17,signZ);
        add(new T.BoxGeometry(.076,.076,.10),0xf6c570,x+side*.455,y-.04,signZ,Math.PI/4);
      }
      add(new T.BoxGeometry(.85,.9,.095),0x573628,x,y-.685,signZ);
      add(new T.BoxGeometry(.802,.85,.108),0xefbd6e,x,y-.685,signZ);
      add(new T.BoxGeometry(.744,.79,.12),accent,x,y-.685,signZ);
      for(const side of [-1,1]){
        add(new T.BoxGeometry(.07,.07,.16),0xffd678,x+side*.262,y-.69,signZ,Math.PI/4);
        add(new T.BoxGeometry(.48,.022,.15),0xffca75,x,y-.69+side*.307,signZ);
      }
      add(new T.BoxGeometry(.275,.275,.145),0xffde91,x,y-.69,signZ,Math.PI/4);
      add(new T.BoxGeometry(.14,.14,.151),accent,x,y-.69,signZ,Math.PI/4);
    }
    place.scale.setScalar(1);
    const gate=ASSETS[plot.id].size[1]*plot.scale*plot.stretch[2]*.5;
    const [mx,mz]=cottageLocation(plot,-2.62,gate+1.33);
    place.position.set(mx,terrain(mx,mz).y,mz);place.rotation.y=plot.yaw;place.updateMatrix();
    const colour=[0x167d8a,0x358656,0xc75233,0x2d698d][n];
    add(new T.BoxGeometry(.15,1.15,.16),0x89522c,0,.49,0);
    add(new T.BoxGeometry(.68,.46,.50),colour,0,1.12,0);
    for(const side of [-1,1])add(new T.BoxGeometry(.51,.075,.62),0x583e33,side*.205,1.40,0,-side*.36);
    add(new T.BoxGeometry(.48,.105,.028),0xffcd68,0,1.24,.26);
    add(new T.BoxGeometry(.405,.054,.04),0x34243c,0,1.24,.267);
    add(new T.BoxGeometry(.13,.13,.04),0xffdf85,0,1.03,.26,Math.PI/4);
  }
  for(const [n,o] of objects.filter(p=>p.id==='market-stall').entries()){
    const side=n%2?1:-1,x=o.x+side*1.04*Math.cos(o.yaw)+1.12*Math.sin(o.yaw),z=o.z-side*1.04*Math.sin(o.yaw)+1.12*Math.cos(o.yaw);
    place.position.set(x,terrain(x,z).y,z);place.rotation.y=o.yaw+.09*side;place.updateMatrix();
    add(new T.BoxGeometry(.82,.34,.53),0x7d482c,0,.175,0);
    for(const y of [.12,.29])add(new T.BoxGeometry(.87,.13,.56),0xbf7942,0,y,0);
    for(const s of [-1,1])add(new T.BoxGeometry(.065,.42,.61),0x754328,s*.395,.21,0);
    for(let i=0;i<12;i++){
      const fruit=[0xe54420,0xffad24,0x99c93e][n%3];
      add(new T.IcosahedronGeometry(.111),fruit,(i%4-1.5)*.18,.37+random()*.09,(Math.floor(i/4)-1)*.17);
    }
  }
  const g=mergeGeometries(geos,false)!;
  for(const geo of geos)geo.dispose();
  const mesh=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true}));
  mesh.name='mail-and-market';mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}

/** An illuminated brass orrery and floating stars around the town's moon. */
export function moonLight(clock:Clock){
  const group=new T.Group(),random=sequence(723);
  group.position.set(moonPlacement.x,moonPlacement.y+3.02,moonPlacement.z);
  const orbit=new T.Mesh(new T.PlaneGeometry(11.5,11.5),new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{clock},
    vertexShader:`varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;uniform float clock;
      void main(){
        float r=length(p),angle=atan(p.y,p.x);
        float arc=1.-smoothstep(.003,.011,abs(r-.796));
        float inner=1.-smoothstep(.002,.007,abs(r-.752));
        float ticks=smoothstep(.982,.996,cos(angle*36.+clock*.23));
        float stars=smoothstep(.994,.999,cos(angle*8.))*(1.-smoothstep(.02,.069,abs(r-.796)));
        float line=stars+(arc*.56+inner*.31+ticks*.7*(1.-smoothstep(.01,.047,abs(r-.778))))*smoothstep(-.18,.24,cos(angle*4.+.5));
        float aura=(1.-smoothstep(.20,.96,r))*.33;
        gl_FragColor=vec4(1.,.83,.35,min(1.,line+aura));
        #include <colorspace_fragment>
      }`}));
  orbit.position.z=-.92;group.add(orbit);
  const g=new T.BufferGeometry(),points:number[]=[];
  for(let i=0;i<52;i++){
    const a=random()*6.283,r=2.55+random()*2.6;
    points.push(Math.cos(a)*r,Math.sin(a)*r*.85,random()*3-1.5);
  }
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  const sparks=new T.Points(g,new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{clock},
    vertexShader:`uniform float clock;varying float pulse;
      void main(){
        float phase=position.x*8.+clock*1.4;
        pulse=pow(.5+.5*sin(phase),3.);
        vec4 mv=modelViewMatrix*vec4(position+vec3(.11*cos(phase),.24*sin(phase*.7),0.),1.);
        gl_Position=projectionMatrix*mv;gl_PointSize=clamp((65.+310.*pulse)/max(1.,-mv.z),1.,28.);
      }`,
    fragmentShader:`varying float pulse; void main(){
      vec2 p=abs(gl_PointCoord-.5);
      float r=sqrt(p.x)+sqrt(p.y);
      gl_FragColor=vec4(1.,.93,.55,(1.-smoothstep(.25,.74,r))*(.34+.66*pulse));
      #include <colorspace_fragment>
    }`}));
  group.add(sparks);return group;
}
