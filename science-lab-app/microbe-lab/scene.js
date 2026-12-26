import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ToolBench } from './bench-interaction.js';
import { createPreparationVisual, updatePreparation } from './bench-assets.js';

const mat = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: .65, ...options });
function box(w,h,d,color,r=.07) { return new THREE.Mesh(new RoundedBoxGeometry(w,h,d,3,r),mat(color)); }
function doughTexture() {
  const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');
  x.fillStyle='#eedbb1';x.fillRect(0,0,256,256);
  let seed=117;const random=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
  for(let i=0;i<3800;i++){const px=random()*256,py=random()*256;x.fillStyle=`rgba(${random()>.45?'144,111,67':'255,249,220'},${.03+random()*.12})`;x.beginPath();x.ellipse(px,py,.3+random()*1.7,.3+random(),0,0,Math.PI*2);x.fill();}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
}
function doughGeometry(profile,cut=false){
  const geometry=new THREE.LatheGeometry(profile,80,cut?Math.PI/2:0,cut?Math.PI:Math.PI*2),p=geometry.getAttribute('position');
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),n=Math.sin(x*16+z*9)*Math.sin(z*13-y*7)*.006+Math.sin(x*8-y*11)*Math.cos(z*7)*.004,f=Math.min(1,y*8);p.setXYZ(i,x*(1+n*f),y+n*f,z*(1+n*f));}
  p.needsUpdate=true;geometry.computeVertexNormals();return geometry;
}
export class MicrobeScene {
  constructor(canvas,{simulation,onSelect,onPlace,onIngredient,onStir,onToolIssue,onIssue}) {
    Object.assign(this,{canvas,simulation,onSelect,onPlace,onIngredient,onToolIssue,onIssue});
    this.models=[];this.pads=[];this.labels=[];this.selected='A';this.section=false;this.reduced=false;
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#91a8ba');
    this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));this.renderer.shadowMap.enabled=true;
    this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=.88;
    const pmrem=new THREE.PMREMGenerator(this.renderer),room=new RoomEnvironment();
    this.environment=pmrem.fromScene(room,.04);this.scene.environment=this.environment.texture;room.dispose();pmrem.dispose();
    this.camera=new THREE.PerspectiveCamera(36,1,.1,80);
    this.controls=new OrbitControls(this.camera,canvas);this.controls.enableDamping=true;this.controls.enablePan=false;
    this.controls.minDistance=8;this.controls.maxDistance=24;this.controls.maxPolarAngle=Math.PI*.46;this.controls.minPolarAngle=.3;
    this.controls.target.set(0,.55,0);
    this.scene.add(new THREE.HemisphereLight('#ffffff','#7c8b92',1.5));
    const sun=new THREE.DirectionalLight('#fff7e8',2.6);sun.position.set(-4,9,6);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-9;sun.shadow.camera.right=9;sun.shadow.camera.top=8;sun.shadow.camera.bottom=-8;sun.shadow.normalBias=.025;this.scene.add(sun);
    const table=box(12.6,.25,8.7,'#344d5b',.08);table.position.y=-.13;table.receiveShadow=true;this.scene.add(table);
    const skirt=box(11.8,.38,7.9,'#243a48',.04);skirt.position.y=-.43;this.scene.add(skirt);
    for(const x of [-5.3,5.3])for(const z of [-3.4,3.4]){const leg=box(.19,2.3,.19,'#b2bec3',.02);leg.position.set(x,-1.65,z);this.scene.add(leg);const foot=box(.26,.12,.26,'#4c5c66',.025);foot.position.set(x,-2.85,z);this.scene.add(foot);}
    const floor=new THREE.Mesh(new THREE.PlaneGeometry(200,200),mat('#91a8ba'));floor.rotation.x=-Math.PI/2;floor.position.y=-2.95;floor.receiveShadow=true;this.scene.add(floor);
    this.texture=doughTexture();this.buildStations();this.rebuild();this.visualTime=0;
    this.bench=new ToolBench(this.scene,simulation,{onIngredient,onStir,onSelect,onIssue:onToolIssue,samplePosition:id=>this.models[simulation.samples.findIndex(s=>s.id===id)].group.position.clone(),viewRight:()=>new THREE.Vector3(1,0,0).applyQuaternion(this.camera.quaternion).setY(0).normalize()});
    this.raycaster=new THREE.Raycaster();this.pointer=new THREE.Vector2();this.drag=null;
    canvas.addEventListener('pointerdown',e=>this.down(e));canvas.addEventListener('pointermove',e=>this.move(e));
    canvas.addEventListener('pointerup',e=>this.up(e));canvas.addEventListener('pointercancel',()=>this.cancel());
    this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(canvas);this.resetCamera();
  }
  buildStations(){
    for(let i=0;i<3;i++){
      const g=new THREE.Group();g.position.set((i-1)*2.9,0,-1.55);
      const base=box(2.45,.28,2.35,'#d8e2e5');base.position.y=.14;base.receiveShadow=true;g.add(base);
      const pad=new THREE.Mesh(new THREE.CylinderGeometry(.98,1.01,.04,64),mat('#afc2c8',{metalness:.3,roughness:.42}));pad.position.y=.3;g.add(pad);
      const back=box(2.45,1.1,.19,'#e8eeec');back.position.set(0,.7,-1.05);g.add(back);
      const screen=box(.76,.28,.025,'#253f52',.025);screen.position.set(0,.79,-.943);g.add(screen);
      for(const x of [-.83,.83]){const knob=new THREE.Mesh(new THREE.CylinderGeometry(.085,.085,.07,24),mat('#8a9da9',{metalness:.55}));knob.rotation.x=Math.PI/2;knob.position.set(x,.78,-.93);g.add(knob);}
      const light=new THREE.Mesh(new THREE.SphereGeometry(.035,12,8),mat('#d9b76d',{emissive:'#8b5e12',emissiveIntensity:.3}));light.position.set(.52,.8,-.92);g.add(light);
      const ring=new THREE.Mesh(new THREE.TorusGeometry(.97,.023,10,64),mat('#b88f49'));ring.rotation.x=-Math.PI/2;ring.position.y=.33;ring.visible=false;g.add(ring);
      const pick=new THREE.Mesh(new THREE.BoxGeometry(2.45,.9,2.35),new THREE.MeshBasicMaterial({visible:false}));pick.position.y=.6;pick.userData={kind:'station',index:i};g.add(pick);
      this.scene.add(g);this.pads.push({group:g,surface:pad,pick,ring});
    }
  }
  rebuild(){
    this.bench?.reset();
    // Restore every station on each round change, including previously hidden
    // stations. The two-sample layout must not leak into the three-sample round.
    const count=this.simulation.samples.length;
    this.pads.forEach((p,i)=>{p.group.visible=i<count;p.group.position.x=count===2?(i-.5)*3:(i-1)*2.9;});
    for(const model of this.models){this.scene.remove(model.group);model.group.traverse(o=>{if(o.isMesh){o.geometry.dispose();for(const m of [].concat(o.material))m.dispose();}});}
    this.models=[];
    this.simulation.samples.forEach((s,i)=>{
      const group=new THREE.Group();group.position.copy(this.samplePosition(i));
      const glassMaterial=new THREE.MeshPhysicalMaterial({color:'#8ebccb',roughness:.08,metalness:0,transparent:true,opacity:.26,side:THREE.DoubleSide,depthWrite:false,clearcoat:1});
      const points=[new THREE.Vector2(0,0),new THREE.Vector2(.79,0),new THREE.Vector2(.83,.05),new THREE.Vector2(.83,2.18),new THREE.Vector2(.80,2.21),new THREE.Vector2(.775,2.18),new THREE.Vector2(.775,.08),new THREE.Vector2(0,.08)];
      const glass=new THREE.Mesh(new THREE.LatheGeometry(points,80),glassMaterial);glass.renderOrder=5;group.add(glass);
      for(const y of [.07,2.18]){const lip=new THREE.Mesh(new THREE.TorusGeometry(.802,.024,8,80),new THREE.MeshPhysicalMaterial({color:'#76a4b6',roughness:.15,metalness:.1,transparent:true,opacity:.88}));lip.rotation.x=Math.PI/2;lip.position.y=y;group.add(lip);}
      const tickMaterial=mat('#284e64',{transparent:true,opacity:.95});
      for(let j=0;j<9;j++){const tick=box(j%2===0?.18:.10,.012,.012,'#6c8494',.003);tick.position.set(-.36,.25+j*.2,.744);tick.material=tickMaterial;group.add(tick);}
      const profile=[[0,0],[.70,0],[.75,.04],[.755,.55],[.72,.64],[.6,.72],[.38,.77],[0,.79]].map(([x,y])=>new THREE.Vector2(x,y));
      const dm=mat('#f1dfb7',{map:this.texture,bumpMap:this.texture,bumpScale:.018,roughness:.87});
      const dough=new THREE.Group();dough.position.y=.085;group.add(dough);
      const full=new THREE.Mesh(doughGeometry(profile),dm);full.castShadow=true;dough.add(full);
      const half=new THREE.Mesh(doughGeometry(profile,true),dm.clone());dough.add(half);half.visible=false;
      const shape=new THREE.Shape();shape.moveTo(-.70,0);shape.lineTo(.70,0);shape.lineTo(.75,.04);shape.lineTo(.755,.55);shape.quadraticCurveTo(.75,.79,0,.79);shape.quadraticCurveTo(-.75,.79,-.755,.55);shape.lineTo(-.75,.04);shape.closePath();
      const face=new THREE.Mesh(new THREE.ShapeGeometry(shape,32),mat('#eddbb0',{map:this.texture,roughness:1}));face.position.z=.002;dough.add(face);face.visible=false;
      const pores=new THREE.Group();face.add(pores);
      for(let j=0;j<38;j++){
        const a=j*2.39996,rad=Math.sqrt((j+.5)/38),px=Math.cos(a)*rad*.65,py=.36+Math.sin(a)*rad*.3;
        const p=new THREE.Mesh(new THREE.CircleGeometry(.018+(j%5)*.007,20),mat(j%3?'#9c7749':'#b28b56'));
        p.position.set(px,py,.005);p.scale.y=.7+(j%3)*.17;pores.add(p);
        const rim=new THREE.Mesh(new THREE.RingGeometry(.021+(j%5)*.007,.026+(j%5)*.007,20),mat('#f9e7c3'));rim.position.z=.001;p.add(rim);
      }
      const preparation=createPreparationVisual(this.texture);group.add(preparation.group);
      const halo=new THREE.Mesh(new THREE.TorusGeometry(.90,.018,10,80),mat('#b28b43'));halo.rotation.x=-Math.PI/2;halo.position.y=.018;group.add(halo);
      const pick=new THREE.Mesh(new THREE.CylinderGeometry(.86,.86,2.22,32),new THREE.MeshBasicMaterial({visible:false}));pick.position.y=1.1;pick.userData={kind:'sample',id:s.id};group.add(pick);
      this.scene.add(group);this.models.push({group,glass,dough,full,half,face,pores,halo,pick,preparation});
    });
  }
  samplePosition(i){const x=this.simulation.samples.length===2?(i-.5)*3:(i-1)*2.9;return new THREE.Vector3(x,.015,.65);}
  targetPosition(i){const surface=this.pads[i].surface;return surface.localToWorld(new THREE.Vector3(0,surface.geometry.parameters.height/2,0));}
  layoutState(){
    this.scene.updateMatrixWorld(true);
    return this.simulation.samples.map((s,i)=>({id:s.id,placed:s.placed,
      vessel:this.models[i].group.getWorldPosition(new THREE.Vector3()).toArray(),
      station:this.pads[i].surface.getWorldPosition(new THREE.Vector3()).toArray(),
      stationTop:this.targetPosition(i).toArray()}));
  }
  resetCamera(){const r=this.canvas.getBoundingClientRect();const narrow=r.width<650;this.camera.fov=narrow?44:35;this.camera.position.set(0,narrow?16:11.6,narrow?18:12.8);this.controls.target.set(0,narrow?4.3:.65,0);this.controls.update();this.resize();}
  resize(){const r=this.canvas.getBoundingClientRect();if(!r.width||!r.height)return;const compact=r.width<650;if(this.compact!==compact){this.compact=compact;this.bench?.setCompact(compact);this.resetCamera();return;}this.renderer.setSize(r.width,r.height,false);this.camera.aspect=r.width/r.height;this.camera.updateProjectionMatrix();}
  pointFor(id){const i=this.simulation.samples.findIndex(s=>s.id===id);if(i<0)return null;return this.project(this.models[i].group.position.clone().add(new THREE.Vector3(0,.7,0)));}
  stationPoint(i){return this.project(this.targetPosition(i).add(new THREE.Vector3(0,.2,0)));}
  toolPoint(id,portion=.5){const tool=this.bench.visual.tools[id];this.scene.updateMatrixWorld(true);return this.project(id==='spoon'?tool.group.localToWorld(new THREE.Vector3(0,.04,0)):id==='stirrer'?tool.group.localToWorld(new THREE.Vector3(0,portion*2.1,0)):tool.pick.getWorldPosition(new THREE.Vector3()));}
  sourcePoint(id){const object=this.bench.visual.sources[id].pick;this.scene.updateMatrixWorld(true);return this.project(object.getWorldPosition(new THREE.Vector3()));}
  stirPoint(id,angle){const i=this.simulation.samples.findIndex(s=>s.id===id);return this.project(this.models[i].group.position.clone().add(new THREE.Vector3(Math.cos(angle)*.38,1,Math.sin(angle)*.38)));}
  sourceAnchor(id){const source=this.bench.visual.sources[id];return this.project(source.group.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0,.04,id==='water'?.66:.88)));}
  activateTool(id){return this.bench.activate(id);}
  useSource(id){return this.bench.source(id);}
  rimPoint(id){const i=this.simulation.samples.findIndex(s=>s.id===id);return this.project(this.models[i].group.position.clone().add(new THREE.Vector3(0,2.21,0)));}
  pourGeometry(){
    const a=this.bench.action;if(a?.kind!=='pour'||!this.bench.visual.streamGroup.visible)return null;
    this.scene.updateMatrixWorld(true);const model=this.models[this.simulation.samples.findIndex(s=>s.id===a.id)],base=model.group.getWorldPosition(new THREE.Vector3()),v=this.bench.visual;
    const p=v.waterStream.geometry.getAttribute('position'),{segments,sides}=v.waterStream.geometry.userData,ring=i=>{const point=new THREE.Vector3();for(let j=0;j<sides;j++)point.add(new THREE.Vector3().fromBufferAttribute(p,i*(sides+1)+j));return v.waterStream.localToWorld(point.multiplyScalar(1/sides)).toArray();};
    return{tool:a.tool,id:a.id,nozzle:v.tools[a.tool].lip.getWorldPosition(new THREE.Vector3()).toArray(),rim:base.clone().add(new THREE.Vector3(0,2.21,0)).toArray(),streamStart:ring(0),streamEnd:ring(segments)};
  }
  useSample(id){return this.bench.useSample(id);}
  stirSample(id){return this.bench.assistStir(id);}
  project(v){v.project(this.camera);const r=this.canvas.getBoundingClientRect();return{x:(v.x+1)*r.width/2,y:(1-v.y)*r.height/2,visible:v.z<1};}
  anchor(i,stationLabel=false){return this.project((stationLabel?this.targetPosition(i).add(new THREE.Vector3(0,1.48,-.55)):this.models[i].group.position.clone().add(new THREE.Vector3(0,2.4,0))));}
  ray(e){const r=this.canvas.getBoundingClientRect();this.pointer.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);this.raycaster.setFromCamera(this.pointer,this.camera);}
  hit(e){this.ray(e);this.scene.updateMatrixWorld(true);return this.raycaster.intersectObjects(this.models.map(m=>m.pick),false)[0]?.object.userData;}
  interactionHit(e,includeTools=true){
    this.ray(e);this.scene.updateMatrixWorld(true);
    // Source hit volumes extend above their contents. They must not intercept
    // a tool lying beside them, especially in the compact bench layout.
    if(includeTools){const toolHit=this.raycaster.intersectObjects(Object.values(this.bench.visual.tools).map(t=>t.pick),false)[0];if(toolHit)return toolHit.object.userData;}
    const objects=[...this.models.map(m=>m.pick),...Object.values(this.bench.visual.sources).filter(s=>includeTools||s!==this.bench.visual.sources.water).map(s=>s.pick)];
    return this.raycaster.intersectObjects(objects,false)[0]?.object.userData;
  }
  startSourceDrag(id,e=null){
    if(this.bench.busy||this.simulation.running||this.simulation.done)return false;
    const source=this.bench.visual.sources[id];if(!source)return false;
    if(id!=='water'&&this.bench.loaded&&this.bench.loaded!==id){this.onToolIssue('emptySpoon');return false;}
    const tool=id==='water'?'jug':'spoon',center=source.group.getWorldPosition(new THREE.Vector3());
    this.controls.enabled=false;this.drag={kind:'tool',id:tool,x:e?.clientX??0,y:e?.clientY??0,moved:false,keyboard:!e,fromSource:true};
    if(e)this.canvas.setPointerCapture(e.pointerId);
    this.bench.beginDrag(tool,center.clone().add(new THREE.Vector3(0,.5,0)));
    if(id!=='water')this.bench.moveDrag(center.clone().add(new THREE.Vector3(0,2.65,0)),{kind:'source',id,point:center.clone()});
    return true;
  }
  finishSourceDrag(){if(!this.drag?.keyboard)return;this.bench.endDrag(null);this.cancel();}
  pourPreview(e){
    let best=null;const rect=this.canvas.getBoundingClientRect(),captureRadius=THREE.MathUtils.clamp(rect.width*.055,52,92),lock=captureRadius*.6;
    for(const s of this.simulation.samples){if(!this.simulation.canOperate(s.id)||s.mixed||s.placed)continue;const p=this.rimPoint(s.id),distance=Math.hypot(e.clientX-rect.left-p.x,e.clientY-rect.top-p.y);if(distance>=captureRadius)continue;const capture=distance<=lock?1:1-THREE.MathUtils.smoothstep(distance,lock,captureRadius);if(!best||capture>best.capture)best={id:s.id,capture};}
    return best;
  }
  down(e){
    if(e.button!==0||!this.controls.enabled||this.bench.busy)return;
    const h=this.interactionHit(e);if(!h)return;
    if(h.kind==='source'){this.startSourceDrag(h.id,e);return;}
    if(h.kind==='sample'&&!this.simulation.canOperate(h.id)){this.onToolIssue('sequence');return;}
    this.controls.enabled=false;this.canvas.setPointerCapture(e.pointerId);this.drag={kind:h.kind,id:h.id,x:e.clientX,y:e.clientY,moved:false};
    if(h.kind==='tool'){this.bench.beginDrag(h.id);return;}
    this.onSelect(h.id);const s=this.simulation.sample(h.id);
    if(this.bench.active==='stirrer'&&this.simulation.canMix(h.id)){this.drag.kind='tool';this.drag.id='stirrer';this.bench.beginDrag('stirrer');return;}
    if(!s.mixed||s.placed||this.simulation.running||this.simulation.done)this.drag.kind='sample-click';
  }
  move(e){
    if(!this.drag)return;const d=this.drag;d.moved ||= Math.hypot(e.clientX-d.x,e.clientY-d.y)>5;
    if(d.kind==='source'||d.kind==='sample-click'||d.fromSource&&!d.moved)return;
    if(d.kind==='tool'){
      let over=this.interactionHit(e,false);const p=new THREE.Vector3(),height=d.id==='stirrer'?1.015:2.65;
      if(d.id==='spoon'){
        const near=new THREE.Vector3();if(this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),-.55),near)){
          let found=null;for(const [id,source]of Object.entries(this.bench.visual.sources)){if(id==='water')continue;const center=source.group.getWorldPosition(new THREE.Vector3()),radius=source.radius+.15;if(Math.hypot(near.x-center.x,near.z-center.z)<radius){found={kind:'source',id,point:near.clone()};break;}}over=found??(over?.kind==='sample'?over:null);
        }
      }
      const preview=d.id==='jug'||d.id==='spoon'&&this.bench.loaded?this.pourPreview(e):null;
      if(this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),-height),p)){p.x=THREE.MathUtils.clamp(p.x,-5.5,5.5);p.z=THREE.MathUtils.clamp(p.z,-3,3.8);this.bench.moveDrag(p,over,{x:e.clientX,y:e.clientY},preview);}return;
    }
    this.ray(e);const p=new THREE.Vector3();if(!this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),-.75),p))return;
    const i=this.simulation.samples.findIndex(s=>s.id===d.id);this.models[i].group.position.set(THREE.MathUtils.clamp(p.x,-5,5),.65,THREE.MathUtils.clamp(p.z,-3,3));this.pads.forEach((pad,j)=>pad.ring.visible=j===i);
  }
  up(e){
    if(!this.drag)return;const d=this.drag;
    if(d.kind==='sample-click'&&!d.moved&&!this.simulation.sample(d.id).mixed)this.bench.useSample(d.id);
    else if(d.kind==='tool'){const over=this.interactionHit(e,false);this.bench.endDrag(over);}
    else if(d.kind==='sample'){
      const i=this.simulation.samples.findIndex(s=>s.id===d.id);this.ray(e);const hits=this.raycaster.intersectObjects(this.pads.slice(0,this.models.length).map(p=>p.pick));if(d.moved&&hits[0]?.object.userData.index===i)this.onPlace(d.id);else if(d.moved)this.onIssue();
    }
    this.cancel();
  }
  cancel(){this.drag=null;if(this.bench?.drag){this.bench.drag=null;if(!this.bench.scooping){this.bench.scoop=null;this.bench.returnTools(true);}}this.controls.enabled=true;this.pads.forEach(p=>p.ring.visible=false);}
  update(dt){
    this.controls.update();
    this.visualTime+=dt;this.bench.reduced=this.reduced;this.bench.update(dt);
    this.simulation.samples.forEach((s,i)=>{
      const m=this.models[i];if(!m)return;
      if(this.drag?.kind!=='sample'||this.drag.id!==s.id){const target=s.placed?this.targetPosition(i):this.samplePosition(i);m.group.position.lerp(target,this.reduced?1:Math.min(1,.18+dt*5));}
      updatePreparation(m.preparation,s,this.reduced?0:this.visualTime,this.bench.pouring());m.dough.visible=s.mixed;
      m.dough.scale.y=s.volume/100;
      const cut=this.section&&s.id===this.selected;
      m.full.visible=!cut;m.half.visible=cut;m.face.visible=cut;m.halo.visible=s.id===this.selected;
      m.glass.material.opacity=cut?.09:.19;
      const growth=(s.volume-100)/125;m.pores.children.forEach((p,j)=>{p.visible=j<Math.floor(growth*36)+2;p.scale.setScalar(.35+growth*.9);p.scale.y*=.8;});
    });
    this.renderer.render(this.scene,this.camera);
  }
}
