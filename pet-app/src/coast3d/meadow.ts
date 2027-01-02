import * as T from 'three';
import { WIDTH, DEPTH } from './island';
import { ASSETS, cottagePlots, type Asset, type Placement } from './assets';
import { SEA_VIEW } from './terrain';
import { sameFraming } from './instance-view';

// One instance is a square metre. Share the geometry of the blades but move
// their roots independently inside each cell. All layers use the same soil.
type Point={x:number;y:number;z:number};
type Clock={value:number};
const stride=16;
function meadowGrid(pieces:T.Mesh[],plots:Placement[]){
  const grid=new Float32Array(WIDTH*DEPTH*stride);
  const shade=new Float32Array((WIDTH+1)*(DEPTH+1));
  const blocked=new Uint8Array(shade.length);
  function patch(x:number,z:number,r:number,amount:number){
    for(let j=Math.max(0,Math.floor(z-r));j<=Math.min(DEPTH,z+r);j++){
      for(let i=Math.max(0,Math.floor(x-r));i<=Math.min(WIDTH,x+r);i++){
        const k=j*(WIDTH+1)+i;
        shade[k]=Math.max(shade[k],amount*(1-((x-i)**2+(z-j)**2)/(r*r)));
      }
    }
  }
  for(const p of plots){
    if((ASSETS[p.id] as Asset).collision==='trunk')patch(p.x,p.z,3.4,.94);
    else if(p.id==='village-fence'||p.id==='bench'||p.id==='lamp')patch(p.x,p.z,1.9,.6);
  }
  for(const plot of cottagePlots){
    const [w,d]=ASSETS[plot.id].size;
    const side=w*plot.scale*plot.stretch[0]/2,front=d*plot.scale*plot.stretch[2]/2;
    const c=Math.cos(plot.yaw),s=Math.sin(plot.yaw);
    for(let z=Math.floor(plot.z-17);z<=plot.z+17;z++)for(let x=Math.floor(plot.x-17);x<=plot.x+17;x++){
      const a=Math.abs((x-plot.x)*c-(z-plot.z)*s),b=(x-plot.x)*s+(z-plot.z)*c;
      const k=z*(WIDTH+1)+x;
      if(a<side-.45&&Math.abs(b)<front-.45||a<1.05&&b>=0&&b<front+6)blocked[k]=1;
      else if(a<side+1.4&&Math.abs(b)<front+1.45)shade[k]=Math.max(.68,shade[k]);
    }
  }
  for(const tile of pieces){
    if(!tile.visible)continue;
    const pos=tile.geometry.getAttribute('position'),blend=tile.geometry.getAttribute('blend');
    let row=1;
    while(row<pos.count&&pos.getZ(row)===pos.getZ(0))row++;
    for(let i=0;i<pos.count-row;i++){
      if((i+1)%row===0)continue;
      const x=pos.getX(i),z=pos.getZ(i),id=(z*WIDTH+x)*stride;
      const seed=Math.imul(x+z*WIDTH,0x6D2B79F5);
      let open=false;
      for(let j=0;j<4;j++){
        const a=j%2,b=j>>1,k=i+a+b*row,h=pos.getY(k);
        const px=x+a,pz=z+b,index=pz*(WIDTH+1)+px;
        const clear=blocked[index]||h<.76||
          Math.abs(px-71.2)<3.9&&Math.abs(pz-90.4)<2.9||
          Math.hypot(px-121,pz-117.1)<3.1||Math.hypot(px-52,pz-82)<6.7;
        const cover=clear?1:Math.min(1,Math.max(blend.getX(k),blend.getY(k)*1.26,blend.getZ(k)*1.38,blend.getW(k)*.46));
        grid[id+4+j]=h;
        grid[id+8+j]=cover;
        grid[id+12+j]=shade[index];
        if(cover<.72)open=true;
      }
      if(!open)continue;
      grid[id]=x;grid[id+1]=z;
      grid[id+2]=((seed^(seed>>>14))&65535)/65536;
      grid[id+3]=((seed>>>16)+1)/65536;
    }
  }
  return grid;
}

// The long foreground leaves have a bent spine. Broad, simpler strokes remain
// between their roots, so a distant hillside keeps a serrated silhouette.
function tuft(layer:number,compact:boolean){
  let state=9283+137*layer;
  const rng=()=> (state=state*16807%2147483647)/2147483647;
  const geo=new T.InstancedBufferGeometry();
  const pos:number[]=[],roots:number[]=[],index:number[]=[],colors:number[]=[],normals:number[]=[];
  const point=(x:number,y:number,z:number,u:number,v:number,t:number,kind:number,r:number,g:number,b:number)=>{
    pos.push(x,y,z);roots.push(u,v,t,kind);colors.push(r,g,b);normals.push(0,1,0);
  };
  const count=(compact?[11,7,4]:[18,11,6])[layer];
  const leaves=(compact?[4,4,3]:[6,5,3])[layer];
  for(let i=0;i<count;i++){
    const u=rng(),v=rng(),phase=rng()*6.28,size=.64+rng()*.70;
    for(let j=0;j<leaves;j++){
      const a=phase+j*2.4,dx=Math.cos(a),dz=Math.sin(a),w=(.011+rng()*.017)*(1+layer*.34);
      const h=(.15+rng()*.23)*size*(1+layer*.11),lean=.05+rng()*.14;
      const reach=.012+rng()*.049,bright=.69+rng()*.48,n=pos.length/3;
      const edge=(t:number,f:number)=>{
        const dist=reach+lean*(.095*t+.905*t*t);
        point(dx*dist-f*w*dz,h*t,dz*dist+f*w*dx,u,v,t,0,bright,bright,bright);
      };
      edge(0,-1);edge(0,1);
      if(!layer){
        edge(.58,-.59);edge(.58,.59);edge(1,0);
        index.push(n,n+1,n+2,n+2,n+1,n+3,n+2,n+3,n+4);
      }else{
        edge(1,0);index.push(n,n+1,n+2);
      }
    }
  }
  // Fine forked leaves between the larger bent fans. They share the
  // foreground instance and fill gaps in the lighter layout too.
  if(layer===0)for(let i=0;i<(compact?20:25);i++){
    const u=rng(),v=rng(),angle=rng()*6.283;
    for(let k=0;k<3;k++){
      const a=angle+k*2.1,dx=Math.cos(a),dz=Math.sin(a),n=pos.length/3;
      const w=.018+rng()*.011,h=.07+rng()*.10,l=.06+rng()*.085;
      point(.016*dx-dz*w,0,.016*dz+dx*w,u,v,0,0,1,1,1);
      point(.016*dx+dz*w,0,.016*dz-dx*w,u,v,0,0,1,1,1);
      point(dx*l,h,dz*l,u,v,.86,0,1,1,1);
      index.push(n,n+1,n+2);
    }
  }
  if(layer===1){
    for(let i=0;i<(compact?2:4);i++){
      const u=rng(),v=rng(),h=.26+rng()*.18,lean=rng()*.14-.07;
      const stem=pos.length/3;
      point(-.011,0,0,u,v,0,1,1,1,1);
      point(.011,0,0,u,v,0,1,1,1,1);
      point(lean,h,0,u,v,1,1,1,1,1);index.push(stem,stem+1,stem+2);
      // Leafy green rosette grounding every wildflower so petals never float as flat discs.
      for(let l=0;l<3;l++){
        const la=l*2.094+i, ld=pos.length/3, lx=Math.cos(la), lz=Math.sin(la);
        point(-lz*.018,0,lx*.018,u,v,0,0,.78,.92,.72);
        point(lz*.018,0,-lx*.018,u,v,0,0,.78,.92,.72);
        point(lx*.095,.085,lz*.095,u,v,.35,0,.95,1.08,.82);
        index.push(ld,ld+1,ld+2);
      }
      for(let j=0;j<6;j++){
        const n=pos.length/3,a=j*1.0472+i;
        const petal=(d:number,off:number,y:number,gold:boolean)=>{
          point(lean+Math.cos(a+off)*d,h+y+Math.sin(a+off)*d*.58,Math.sin(a+off)*d,u,v,1,gold?2:3,1,1,1);
        };
        petal(0,0,0,true);petal(.056,-.52,.018,false);petal(.056,.52,.018,false);
        index.push(n,n+1,n+2);
      }
    }
  }
  // Pale oat panicles on the tall side of the windrows.
  if(layer===0)for(let i=0;i<(compact?1:3);i++){
    const u=rng(),v=rng(),h=.32+rng()*.17,dx=rng()*.19-.045;
    const n=pos.length/3;
    point(-.006,0,0,u,v,0,4,1,1,1);point(.006,0,0,u,v,0,4,1,1,1);
    point(dx,h,0,u,v,1,4,1,1,1);index.push(n,n+1,n+2);
    for(let k=0;k<6;k++){
      const at=pos.length/3,t=.78+k*.037,x=dx*t,a=k*2.4;
      point(x-.009,t*h,0,u,v,t,5,1,1,1);
      point(x+.009,t*h,0,u,v,t,5,1,1,1);
      point(x+.019*Math.cos(a)+.014,t*h+.05,.022*Math.sin(a),u,v,t+.09,5,1,1,1);
      index.push(at,at+1,at+2);
    }
  }
  geo.setIndex(index);
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('sprig',new T.Float32BufferAttribute(roots,4));
  return geo;
}

const head=`
varying vec2 turfUv;
attribute vec4 sprig,cell,heights,coverage,shelter;
uniform float seaClock,shower;
uniform vec2 span;
uniform vec4 prints[4];
// Match the diagonal of the terrain grid exactly, even on sloping banks.
float soilAt(vec4 corners,vec2 f){
  return f.x+f.y<1.?corners.x+dot(f,corners.yz-corners.xx):
    corners.w+dot(1.-f,corners.zy-corners.ww);
}
`;
const grow=`
vec2 local=fract(sprig.xy+cell.zw);
vec2 p=cell.xy+local;
turfUv=p/vec2(${WIDTH}.,${DEPTH}.);
float y=soilAt(heights,local);
float hedge=soilAt(shelter,local);
float edge=soilAt(coverage,local);
float depth=distance(cameraPosition,vec3(p.x,y,p.y));
float farGrass=smoothstep(span.x,span.y,depth);
float visibleGrass=(1.-farGrass)*smoothstep(.55,1.35,depth);
float brush=sin(p.x*3.72+p.y*1.74)*cos(p.y*4.3-p.x*1.18);
float margin=1.-smoothstep(.28,.74,edge+.095*brush);
float bank=sin(p.x*.62+sin(p.y*.83))*cos(p.y*.79+p.x*.32);
float hill=.45+.42*sin(p.x*.23+sin(p.y*.20))*cos(p.y*.24)+.105*sin(p.x*.84+p.y*.27);
float lightMeadow=sin(p.x*.176+sin(p.y*.18))*cos(p.y*.192);
float sunPool=smoothstep(.04,.90,hill*.54+.24+.32*lightMeadow+.14*bank-.44*hedge);
float vigour=clamp(.85+bank*.30+brush*.19+hedge*.29,.44,1.38);
float lengthScale=vigour*margin*visibleGrass;
if(sprig.w>3.5)lengthScale*=smoothstep(.32,.62,-bank+.24*brush-.24*hedge);
else if(sprig.w>.5)lengthScale*=smoothstep(.34,.65,bank+.23*brush+.18*hedge);
float t=sprig.z;
float gust=sin(dot(p,vec2(.72,.39))-seaClock*1.88+bank*.68);
float ripple=sin(dot(p,vec2(2.3,-1.3))-seaClock*3.6);
vec2 wind=vec2(.09+.18*gust+.084*ripple,.105*gust-.08*ripple)*(1.+shower*.8);
vec2 away=vec2(0.);
float pressed=0.;
#ifdef NEAR_GRASS
  for(int k=0;k<4;k++){
    vec2 delta=p-prints[k].xz;
    float weight=prints[k].w*(1.-smoothstep(.018,.204,dot(delta,delta)))*(1.-smoothstep(.18,.72,abs(y-prints[k].y)));
    if(weight>pressed){pressed=weight;away=delta*inversesqrt(.004+dot(delta,delta));}
  }
#endif
float turn=cell.z*6.283+sprig.x*4.1;
vec2 side=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*position.xz;
// The stem and its flower head bend by the same amount at their joint.
float arc=sprig.w>.5?position.y:position.y*t;
vec2 bend=side*min(1.,lengthScale*2.)+arc*lengthScale*(wind+away*pressed*.76);
vec3 transformed=vec3(p.x+bend.x,y-.018+position.y*lengthScale*(1.-.71*pressed),p.y+bend.y);
vec3 foot=mix(vec3(.042,.182,.102),vec3(.115,.295,.068),sunPool);
vec3 lamp=mix(vec3(.215,.60,.225),vec3(.62,.80,.130),sunPool);
float tilt=clamp(.44*t+.52*t*t+.10*gust+.08*brush+.08*side.x,.0,1.);
vec3 paint=mix(foot,lamp,tilt)*(.96-.22*hedge+.12*bank);
// Genshin grass-to-terrain continuity: as blades fade out toward span.y, blend their tint into the
// underlying meadow ground so no popping grass ring is visible while running across hillsides.
vec3 soilBlend=mix(vec3(.075,.335,.148),vec3(.285,.535,.095),sunPool);
paint=mix(paint,soilBlend,farGrass*.72);
if(sprig.w>4.5)paint=mix(vec3(.72,.60,.16),vec3(1.,.96,.55),smoothstep(.74,1.,t));
else if(sprig.w>1.5&&sprig.w<3.5){
  vec3 blossom=mix(vec3(1.,.95,.68),vec3(.59,.50,1.),smoothstep(.3,.66,hill));
  if(cell.z>.78)blossom=vec3(1.,.71,.15);
  paint=sprig.w>2.5?blossom:vec3(1.,.47,.04);
}
vColor.rgb*=paint*mix(vec3(1.),vec3(.60,.76,.81),shower);
`;

export function createMeadow(pieces:T.Mesh[],clock:Clock,compact:boolean,plots:Placement[],atlas:T.Texture,rings:readonly [number,number,number]){
  const group=new T.Group(),grid=meadowGrid(pieces,plots);
  let openCells=0;
  for(let id=0;id<grid.length;id+=stride)if(grid[id+3]>0)openCells++;
  const prints=Array.from({length:4},()=>new T.Vector4(0,0,0,0));
  let stamp=-1;
  // Three rings of blades out to the device's reach (detail.ts), with a smooth ground-blended outer fade band.
  const layers=rings.map((radius,i)=>{
    const geometry=tuft(i,compact);
    const capacity=Math.max(1,Math.min((2*radius+13)**2,openCells));
    const cells=new T.InstancedInterleavedBuffer(new Float32Array(capacity*stride),stride);
    cells.setUsage(T.DynamicDrawUsage);
    for(const [j,key] of ['cell','heights','coverage','shelter'].entries()){
      geometry.setAttribute(key,new T.InterleavedBufferAttribute(cells,4,j*4));
    }
    geometry.instanceCount=0;
    const span=new T.Vector2(radius*(compact?.55:.58),radius);
    const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    if(i<2)Object.assign(material,{defines:{NEAR_GRASS:1}});
    material.customProgramCacheKey=()=>'coast-grass-'+i;
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{lampMap:{value:atlas},night:SEA_VIEW.dark,twilight:SEA_VIEW.dusk,seaClock:clock,shower:SEA_VIEW.rain,span:{value:span},prints:{value:prints}});
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\n'+head)
        .replace('#include <begin_vertex>',grow);
      // Keep the field lit continuously across both faces of a narrow blade.
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>',`#include <common>
          varying vec2 turfUv;
          uniform sampler2D lampMap;
          uniform float night,twilight;`)
        .replace('#include <opaque_fragment>',`
          if(night+twilight>.01){
            vec2 street=texture2D(lampMap,turfUv).rg;
            outgoingLight+=street.g*(1.-.46*street.r)*(night*1.12+twilight*.66)*vec3(.66,.37,.10);
          }
          if(twilight>.01)outgoingLight+=diffuseColor.rgb*vec3(.32,.14,.03)*twilight;
          if(night>.01)outgoingLight+=diffuseColor.rgb*vec3(.07,.16,.32)*night;
          #include <opaque_fragment>`)
        .replace('#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal=normalize(mat3(viewMatrix)*vec3(0.,1.,0.));');
    };
    const mesh=new T.Mesh(geometry,material);
    mesh.name='coastal-meadow';mesh.receiveShadow=true;mesh.frustumCulled=false;
    group.add(mesh);
    return {geometry,mesh,span,cells,radius,capacity};
  });
  const previous=new T.Vector3(Infinity,0,0),heading=new T.Vector3(),forward=new T.Vector3();
  const frustum=new T.Frustum(),viewProjection=new T.Matrix4(),center=new T.Vector3();
  const lastLens=new T.Matrix4();
  let lastBudget=0,eased=1,easedAt=0,top=-Infinity;
  for(let id=0;id<grid.length;id+=stride)if(grid[id+3]>0)top=Math.max(top,grid[id+4],grid[id+5],grid[id+6],grid[id+7]);
  const reach=layers[layers.length-1].radius;
  function update(camera:T.Camera,pet:Point,overview:boolean,level:number,still:boolean,initial=false){
    const eye=camera.position;
    // Climbing from 34 m to 58 m the blades shrink away to nothing, so above that the meadow costs nothing at all and
    // never stops all at once. Blades are listed only within reach of the eye in all three directions.
    const lift=1-T.MathUtils.smoothstep(eye.y,34,58);
    group.visible=!overview&&eye.y>-.2&&lift>0&&eye.y-top<reach+2;
    if(!group.visible){stamp=-1;return;}
    // Ease out within a second under load. Let the grass return more slowly.
    const goal=level===0?1:level===1?.8:level===2?.64:.5,time=performance.now();
    const rate=(time-easedAt)*(goal<eased?.0005:.0002);
    eased=initial?goal:eased+Math.max(-rate,Math.min(rate,goal-eased));
    easedAt=time;
    for(const layer of layers)layer.span.set(layer.radius*eased*lift*(compact?.55:.58),layer.radius*eased*lift);
    if(stamp<0||clock.value<stamp||clock.value-stamp>.35||
      (prints[0].x-pet.x)**2+(prints[0].z-pet.z)**2>9){
      for(const mark of prints)mark.set(pet.x,pet.y,pet.z,0);
      stamp=clock.value;
    }
    if(clock.value-stamp>.065){
      for(let k=3;k>0;k--)prints[k].copy(prints[k-1]);
      stamp=clock.value;
    }
    prints[0].set(pet.x,pet.y,pet.z,1);
    for(let k=1;k<4;k++)prints[k].w=still?0:Math.max(0,1-k*.26-(clock.value-stamp)*4);
    camera.getWorldDirection(forward);
    const budget=Math.max(eased>goal+.001?Math.ceil(eased*5)/5:goal,goal)*Math.ceil(lift*20)/20;
    // Together, .19 radians of turning and .008 of lens change fit the .20*distance margin below.
    if(budget===lastBudget&&eye.distanceToSquared(previous)<4&&heading.dot(forward)>.982&&sameFraming(camera.projectionMatrix,lastLens))return;
    lastLens.copy(camera.projectionMatrix);
    frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    previous.copy(eye);heading.copy(forward);lastBudget=budget;
    const ox=Math.floor(eye.x),oz=Math.floor(eye.z);
    // Refresh three contiguous instance lists only on travel or a substantial turn.
    // The padding exceeds the distance to the next refresh, including diagonals.
    for(const {mesh,cells,geometry,radius,capacity} of layers){
      const end=radius*budget,r=Math.ceil(end)+4;
      let count=0;
      for(let z=Math.max(0,oz-r);z<=Math.min(DEPTH-1,oz+r)&&count<capacity;z++){
        const dz=z+.5-eye.z;
        for(let x=Math.max(0,ox-r);x<=Math.min(WIDTH-1,ox+r)&&count<capacity;x++){
          const id=(z*WIDTH+x)*stride;
          if(grid[id+3]===0)continue;
          const dx=x+.5-eye.x,d2=dx*dx+dz*dz;
          if(d2>r*r)continue;
          // Bound all four terrain corners, wind and the full motion allowed before refresh.
          const h0=grid[id+4],h1=grid[id+5],h2=grid[id+6],h3=grid[id+7];
          const low=Math.min(h0,h1,h2,h3),high=Math.max(h0,h1,h2,h3);
          const above=eye.y-high;
          if(above>0&&d2+above*above>r*r)continue;
          center.set(x+.5,(low+high)*.5+.4,z+.5);
          const pad=4+(high-low)*.5+.20*eye.distanceTo(center);
          let outside=false;
          for(const plane of frustum.planes)if(plane.distanceToPoint(center)<-pad){outside=true;break;}
          if(outside)continue;
          const at=count++*stride;
          for(let k=0;k<stride;k++)cells.array[at+k]=grid[id+k];
        }
      }
      geometry.instanceCount=count;
      mesh.visible=count>0;
      if(count){
        cells.clearUpdateRanges();cells.addUpdateRange(0,count*stride);cells.needsUpdate=true;
      }
    }
  }
  function canPlant(x:number,z:number){
    const at=(Math.floor(z)*WIDTH+Math.floor(x))*stride;
    return grid[at+3]>0&&Math.max(grid[at+8],grid[at+9],grid[at+10],grid[at+11])<.38;
  }
  /** Keep the blades short round each small thing set out in the grass, so that it can be seen; what was cut before grows back. */
  const cut=new Map<number,number>();
  function mow(spots:readonly (readonly [number,number])[]){
    for(const [at,cover] of cut)grid[at]=cover;
    cut.clear();
    for(const [x,z] of spots)for(let j=Math.floor(z)-1;j<=Math.floor(z)+1;j++)for(let i=Math.floor(x)-1;i<=Math.floor(x)+1;i++){
      if(i<0||j<0||i>=WIDTH||j>=DEPTH)continue;
      for(let k=0;k<4;k++){
        const at=(j*WIDTH+i)*stride+8+k,cover=Math.min(1,1.75-Math.hypot(i+k%2-x,j+(k>>1)-z));
        if(cover<=grid[at])continue;
        if(!cut.has(at))cut.set(at,grid[at]);
        grid[at]=cover;
      }
    }
    lastBudget=0;
  }
  return {group,update,canPlant,mow};
}

