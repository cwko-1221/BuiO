import * as THREE from 'three';
import { RECIPE } from './simulation.js';
import { buildToolBench } from './bench-assets.js';

const colors={flour:'#fffaf0',sugar:'#fffde8',yeast:'#ba925b',water:'#8bc2dc'};
const smooth=t=>t*t*(3-2*t);
const scoopTiming={approach:.44,sweep:.72,lift:.36};
const sideways=right=>new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.atan2(right.x,right.z));
const pourAngle=(level,tilt,isJug)=>level.clone().multiply(new THREE.Quaternion().setFromAxisAngle(isJug?new THREE.Vector3(0,0,1):new THREE.Vector3(1,0,0),isJug?tilt:-tilt));
export class ToolBench {
  constructor(scene,simulation,{onIngredient,onStir,onSelect,onIssue,samplePosition,viewRight}){
    Object.assign(this,{simulation,onIngredient,onStir,onSelect,onIssue,samplePosition,viewRight});
    this.visual=buildToolBench(scene);this.active='spoon';this.loaded=null;this.loadFraction=0;this.action=null;this.drag=null;this.scoop=null;this.returns={};this.time=0;this.waterUsed=0;this.reduced=false;
    this.waterVertices=this.visual.tools.jug.water.geometry.getAttribute('position').array.slice();this.waterTopVertices=this.visual.tools.jug.waterTop.geometry.getAttribute('position').array.slice();
  }
  get scooping(){return Boolean(this.scoop&&this.scoop.stage!=='full');}
  get busy(){return Boolean(this.action)||this.scooping;}
  state(){return{active:this.active,loaded:this.loaded,loadFraction:this.loadFraction,loadVisible:this.visual.tools.spoon.load.visible,settling:Object.keys(this.returns).length>0,busy:this.busy,action:this.action?.kind??(this.scooping?'scoop':null),dragging:this.drag?.tool??null,stirring:this.drag?.sample??null,pourPreview:this.drag?.preview??null,spoonPosition:this.visual.tools.spoon.group.position.toArray(),toolPoses:Object.fromEntries(Object.entries(this.visual.tools).map(([id,t])=>[id,{position:t.group.position.toArray(),rotation:t.group.quaternion.toArray()}])),scooping:this.scoop?{ingredient:this.scoop.ingredient,stage:this.scoop.stage,elapsed:this.scoop.elapsed,fill:this.loadFraction}:null};}
  reset(){this.action=null;this.drag=null;this.scoop=null;this.returns={};this.loaded=null;this.loadFraction=0;this.active='spoon';this.waterUsed=0;this.returnTools();for(const s of Object.values(this.visual.sources))if(s.pile){s.pile.scale.y=1;s.scoops=0;}this.updateJug(0,0);}
  setCompact(compact){
    this.compact=compact;const v=this.visual;
    v.tools.spoon.home.set(compact?-.35:4.65,.17,compact?1.82:.4);v.tools.stirrer.home.set(compact?.7:5.55,.14,compact?1.82:.33);
    v.tray.position.set(compact?.25:5,.035,compact?1.82:1.25);v.tray.scale.set(compact?3.85:1,1,compact?.19:1);
    if(!this.busy&&!this.drag)this.returnTools();
  }
  returnTools(animate=false){
    for(const [id,t]of Object.entries(this.visual.tools)){
      const rotation=new THREE.Quaternion().setFromEuler(new THREE.Euler(id==='stirrer'&&!this.compact?Math.PI/2:0,id==='spoon'&&this.compact?-Math.PI/2:0,id==='stirrer'&&this.compact?-Math.PI/2:0));
      if(animate&&!this.reduced&&(t.group.position.distanceTo(t.home)>1e-5||t.group.quaternion.angleTo(rotation)>1e-5))this.returns[id]={from:t.group.position.clone(),rotation:t.group.quaternion.clone(),target:rotation,lift:Math.max(t.group.position.y,2.85),t:0};
      else{delete this.returns[id];t.group.position.copy(t.home);t.group.quaternion.copy(rotation);}
    }this.updateLoad();
  }
  updateReturns(dt){
    for(const [id,r]of Object.entries(this.returns)){
      if(this.drag?.tool===id||this.action?.tool===id){delete this.returns[id];continue;}
      r.t+=dt;const p=Math.min(1,r.t/.8),t=this.visual.tools[id],above=r.from.clone().setY(r.lift),overHome=t.home.clone().setY(r.lift);
      if(p<.3)t.group.position.lerpVectors(r.from,above,smooth(p/.3));else if(p<.7)t.group.position.lerpVectors(above,overHome,smooth((p-.3)/.4));else t.group.position.lerpVectors(overHome,t.home,smooth((p-.7)/.3));
      t.group.quaternion.slerpQuaternions(r.rotation,r.target,smooth(THREE.MathUtils.clamp((p-.3)/.4,0,1)));if(p===1)delete this.returns[id];
    }
  }
  updateLoad(){const load=this.visual.tools.spoon.load;load.visible=Boolean(this.loaded)&&this.loadFraction>.0001;load.scale.y=Math.max(.01,this.loadFraction);if(this.loaded)load.material.color.set(colors[this.loaded]);}
  updateJug(tilt,portion){
    const tool=this.visual.tools.jug,level=Math.max(.40,.92*(1-(this.waterUsed+portion)/300)),slope=Math.tan(tilt),p=tool.water.geometry.getAttribute('position');
    tool.water.scale.y=1;tool.water.position.y=.08+level/2;
    for(let i=0;i<p.count;i++){const x=this.waterVertices[i*3],y=this.waterVertices[i*3+1],z=this.waterVertices[i*3+2],t=(y+.46)/.92,h=THREE.MathUtils.clamp(level-x*slope,.02,1.43);p.setXYZ(i,x,-level/2+t*h,z);}p.needsUpdate=true;tool.water.geometry.computeVertexNormals();
    const top=tool.waterTop.geometry.getAttribute('position');tool.waterTop.position.y=.08+level;
    for(let i=0;i<top.count;i++){const x=this.waterTopVertices[i*3],y=this.waterTopVertices[i*3+1];top.setXYZ(i,x,y,THREE.MathUtils.clamp(level-x*slope,.02,1.43)-level);}top.needsUpdate=true;tool.waterTop.geometry.computeVertexNormals();
  }
  picks(){return[...Object.values(this.visual.sources).map(s=>s.pick),this.visual.tools.spoon.pick,this.visual.tools.stirrer.pick];}
  activate(tool){if(this.busy)return false;if(!['spoon','jug','stirrer'].includes(tool))return false;if(tool!=='spoon'&&this.scoop){this.scoop=null;if(!this.loaded)this.visual.tools.spoon.load.visible=false;this.returnTools();}this.drag=null;this.active=tool;return true;}
  rest(){if(this.busy)return false;this.drag=null;this.scoop=null;this.loaded=null;this.loadFraction=0;this.returnTools(true);return true;}
  source(id){
    if(this.busy||this.simulation.running||this.simulation.done)return false;
    if(id==='water')return this.activate('jug');
    if(!['flour','sugar','yeast'].includes(id))return false;
    this.activate('spoon');this.onIssue('dragToScoop');return true;
  }
  beginScoop(id){
    if(this.busy||this.loadFraction===1||(this.loaded&&this.loaded!==id))return;
    const source=this.visual.sources[id], center=source.group.getWorldPosition(new THREE.Vector3());
    if(center.distanceToSquared(this.drag.near.point.clone().setY(center.y))>(source.radius*.8)**2)return;

    const right=this.viewRight(), span=source.radius*.33, spoon=this.visual.tools.spoon.group;
    const fillHeight=center.y+.21+source.pileHeight*source.pile.scale.y+.082;
    const entry=center.clone().addScaledVector(right,span).setY(fillHeight-.05);
    const exit=center.clone().addScaledVector(right,-span).setY(fillHeight-.06);
    const overhead=Math.max(spoon.position.y,fillHeight+.42);
    const approach=new THREE.CubicBezierCurve3(spoon.position.clone(),spoon.position.clone().setY(overhead),entry.clone().setY(overhead),entry);
    this.scoop={ingredient:id,entry,exit,approach,fromRotation:spoon.quaternion.clone(),level:sideways(right),startFill:this.loadFraction,elapsed:0,stage:'lower'};
  }
  updateScoop(dt){
    const s=this.scoop;
    if(!s||s.stage==='full'||dt<=0)return;
    s.elapsed+=dt*(this.reduced?3:1);
    const g=this.visual.tools.spoon.group;
    const {approach,sweep,lift}=scoopTiming;
    if(s.elapsed<approach){
      const t=smooth(s.elapsed/approach);
      s.approach.getPoint(t,g.position);
      g.quaternion.slerpQuaternions(s.fromRotation,pourAngle(s.level,.22,false),t);
      return;
    }
    const sweepProgress=THREE.MathUtils.clamp((s.elapsed-approach)/sweep,0,1);
    const progress=smooth(sweepProgress);
    const fraction=THREE.MathUtils.lerp(s.startFill,1,progress);
    const gain=fraction-this.loadFraction;
    if(gain>0){
      const source=this.visual.sources[s.ingredient];
      this.loaded=s.ingredient;
      this.loadFraction=fraction;
      source.scoops=(source.scoops||0)+gain;source.pile.scale.y=Math.max(.65,1-source.scoops*.045);
      this.updateLoad();
    }
    g.position.lerpVectors(s.entry,s.exit,progress);
    g.position.y-=.04*Math.sin(Math.PI*progress);
    g.quaternion.copy(pourAngle(s.level,.22*(1-progress),false));
    s.stage='scoop';
    if(sweepProgress===1){
      const lifted=THREE.MathUtils.clamp((s.elapsed-approach-sweep)/lift,0,1);
      g.position.y+=.46*smooth(lifted);
      s.stage=lifted===1?'full':'lift';
      if(lifted===1&&this.drag?.near?.id!==s.ingredient){
        this.scoop=null;
        if(!this.drag)this.returnTools(true);
      }
    }
  }
  scoopClearance(){
    if(!this.scoop)return null;const source=this.visual.sources[this.scoop.ingredient],center=source.group.getWorldPosition(new THREE.Vector3());let wall=Infinity,bottom=Infinity;
    for(const part of this.visual.tools.spoon.solidParts){part.updateWorldMatrix(true,false);const p=part.geometry.getAttribute('position');for(let i=0;i<p.count;i++){const v=part.localToWorld(new THREE.Vector3().fromBufferAttribute(p,i)).sub(center);if(v.y>=.40)continue;bottom=Math.min(bottom,v.y-.075);const radius=source.radius*(v.y<.15?THREE.MathUtils.lerp(.55,.87,THREE.MathUtils.clamp((v.y-.075)/.075,0,1)):THREE.MathUtils.lerp(.87,.94,THREE.MathUtils.clamp((v.y-.15)/.25,0,1)));wall=Math.min(wall,radius-Math.hypot(v.x,v.z));}}
    return{ingredient:this.scoop.ingredient,wall:Number.isFinite(wall)?wall:null,bottom:Number.isFinite(bottom)?bottom:null};
  }
  validate(id,ingredient){
    if(!this.simulation.canOperate(id)){this.onIssue('sequence');return false;}
    if(this.simulation.canAdd(id,ingredient))return true;
    const s=this.simulation.sample(id);this.onIssue(ingredient==='yeast'&&!s?.needsYeast?'control':s?.ingredients[ingredient]?'alreadyAdded':'cannotAdd');return false;
  }
  useSample(id){
    if(this.busy)return false;
    if(!this.simulation.canOperate(id)){this.onIssue('sequence');return false;}
    this.onSelect(id);
    if(this.scoop)this.scoop=null;
    if(this.active==='stirrer')return this.assistStir(id);
    const ingredient=this.active==='jug'?'water':this.loaded;
    if(!ingredient){this.onIssue('scoopFirst');return false;}
    return this.pour(id,ingredient);
  }
  pour(id,ingredient,aligned=false){
    if(this.busy||!this.validate(id,ingredient))return false;
    if(ingredient!=='water'&&this.loadFraction<1){this.onIssue('scoopShort');return false;}
    const tool=ingredient==='water'?'jug':'spoon',g=this.visual.tools[tool].group;
    this.active=tool;this.drag=null;delete this.returns[tool];
    const amount=Math.min(RECIPE[ingredient]-this.simulation.sample(id).ingredients[ingredient],ingredient==='water'?RECIPE.water:RECIPE[ingredient]*this.loadFraction);
    if(amount<.0005){this.onIssue('dragToScoop');return false;}
    const level=tool==='spoon'?sideways(this.viewRight()):new THREE.Quaternion();
    this.scoop=null;this.action={kind:'pour',tool,ingredient,id,amount,aligned,level,t:0,duration:this.reduced?.5:aligned?1.65:tool==='jug'?2.3:1.8,from:g.position.clone(),fromRotation:g.quaternion.clone()};return true;
  }
  assistStir(id){
    if(this.busy)return false;
    if(!this.simulation.canMix(id)){this.onIssue(this.simulation.canOperate(id)?'needRecipe':'sequence');return false;}
    this.activate('stirrer');delete this.returns.stirrer;const g=this.visual.tools.stirrer.group;this.action={kind:'stir',id,t:0,duration:this.reduced?1.1:4.8,from:g.position.clone(),fromRotation:g.quaternion.clone()};return true;
  }
  beginDrag(tool,point=null,screen=null){
    if(this.busy||this.simulation.running||this.simulation.done)return false;
    this.activate(tool);this.scoop=null;delete this.returns[tool];const start=point??this.visual.tools[tool].group.position;
    const carryRotation=tool==='spoon'?sideways(this.viewRight()):null;
    this.drag={tool,moved:false,sample:null,lastAngle:null,lastPoint:start.clone(),cursor:start.clone(),near:null,preview:null,carryRotation};this.updateLoad();return true;
  }
  moveDrag(point,over,screen=null,preview=null){
    const d=this.drag;if(!d)return;
    d.moved=true;d.cursor.copy(point);d.preview=preview;d.near=over?.kind==='source'?over:null;
    if(d.tool==='spoon'){
      if(this.scooping)return;
      if(this.scoop&&d.near?.id!==this.scoop.ingredient)this.scoop=null;
      if(d.near&&!this.scoop)this.beginScoop(d.near.id);
      if(this.scoop)return;
    }
    if(d.tool==='stirrer'&&over?.kind==='sample'&&this.simulation.canMix(over.id)){
      const base=this.samplePosition(over.id),delta=point.clone().sub(base);delta.y=0;
      if(d.sample!==over.id){d.sample=over.id;d.lastAngle=null;this.onSelect(over.id);}
      const angle=Math.atan2(delta.z,delta.x),radius=Math.min(.50,Math.max(.16,Math.hypot(delta.x,delta.z)));
      d.carryRotation=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,0,-.09));d.cursor.copy(base).add(new THREE.Vector3(Math.cos(angle)*radius,.22,Math.sin(angle)*radius));
      if(d.lastAngle!==null){const da=Math.atan2(Math.sin(angle-d.lastAngle),Math.cos(angle-d.lastAngle));if(Math.abs(da)<.65&&Math.hypot(point.x-d.lastPoint.x,point.z-d.lastPoint.z)>.006)this.onStir(over.id,Math.abs(da)/(Math.PI*5.4));}
      d.lastAngle=angle;d.lastPoint.copy(point);return;
    }
    if(d.tool==='stirrer'&&d.sample&&this.simulation.sample(d.sample)?.mixed){this.drag=null;this.returnTools(true);return;}
    d.sample=null;d.lastAngle=null;if(d.tool==='stirrer')d.carryRotation=new THREE.Quaternion();
  }
  updateCarry(dt){
    const d=this.drag;if(!d||!d.moved||this.scoop||dt<=0)return;
    const tool=this.visual.tools[d.tool],g=tool.group,target=d.cursor.clone(),q=d.carryRotation?.clone()??new THREE.Quaternion();
    if(d.preview?.capture>0&&(d.tool==='jug'||this.loadFraction===1)){
      const capture=d.preview.capture,isJug=d.tool==='jug';
      if(isJug)q.copy(pourAngle(q,1.10*capture,true));
      const lipTarget=this.samplePosition(d.preview.id).add(new THREE.Vector3(0,2.21+(isJug?.18:.14),0));
      target.lerp(lipTarget.sub(tool.lip.position.clone().applyQuaternion(q)),capture);
    }
    const alpha=this.reduced?1:1-Math.exp(-dt*(d.tool==='spoon'?28:14));g.position.lerp(target,alpha);g.quaternion.slerp(q,alpha);
    if(d.tool==='jug')this.updateJug(g.rotation.z,0);
  }
  endDrag(over){
    const d=this.drag;if(!d)return false;this.drag=null;
    if(this.scooping)return true;
    this.scoop=null;
    if(d.preview?.capture>=.85&&(d.tool==='jug'||d.tool==='spoon'&&this.loaded)){const ok=this.pour(d.preview.id,d.tool==='jug'?'water':this.loaded,true);if(!ok)this.returnTools(true);return ok;}
    if(over?.kind==='sample'){
      if(d.tool==='stirrer'){
        if(this.simulation.sample(over.id)?.mixed){this.returnTools();return true;}
        if(!this.simulation.canMix(over.id)&&!this.simulation.sample(over.id)?.mixed)this.onIssue(this.simulation.canOperate(over.id)?'needRecipe':'sequence');
        // A dropped stirrer remains inside the beaker, ready for another drag.
        const g=this.visual.tools.stirrer.group;g.position.copy(this.samplePosition(over.id)).add(new THREE.Vector3(.25,.22,.12));g.rotation.set(0,0,-.1);return true;
      }
      if(d.tool==='jug'||d.tool==='spoon')this.onIssue('alignFirst');
    }
    this.returnTools(true);return false;
  }
  pouring(){
    const a=this.action;if(a?.kind!=='pour')return null;
    const start=a.aligned?.08:.42,end=a.aligned?.72:.75;
    return{id:a.id,ingredient:a.ingredient,amount:a.amount,progress:THREE.MathUtils.clamp((a.t/a.duration-start)/(end-start),0,1)};
  }
  renderWater(from,end,envelope){
    const v=this.visual,g=v.waterStream.geometry,p=g.getAttribute('position'),{segments,sides}=g.userData;
    for(let i=0;i<=segments;i++){
      const t=i/segments,wave=Math.sin(Math.PI*t),cx=THREE.MathUtils.lerp(from.x,end.x,t)+wave*Math.sin(this.time*12-t*9)*.015,cy=THREE.MathUtils.lerp(from.y,end.y,t),cz=THREE.MathUtils.lerp(from.z,end.z,t)+wave*Math.sin(this.time*9+t*12)*.012;
      const radius=.046*(1-t*.30)*(.92+Math.sin(this.time*22-t*16)*.08)*Math.max(.05,envelope);
      for(let j=0;j<=sides;j++){const a=j/sides*Math.PI*2;p.setXYZ(i*(sides+1)+j,cx+Math.cos(a)*radius,cy,cz+Math.sin(a)*radius);}
    }
    p.needsUpdate=true;g.computeVertexNormals();v.splash.visible=true;v.splash.position.copy(end);
    v.splashDrops.forEach((drop,j)=>{const t=(this.time*2+j/10)%1,a=j*2.399;drop.position.set(Math.cos(a)*t*.11,Math.sin(t*Math.PI)*.075,Math.sin(a)*t*.11);drop.scale.set(.7,1.3-t*.5,.7);});
    const pulse=(this.time*2)%1;v.ripple.scale.setScalar(.6+pulse*1.5);v.ripple.material.opacity=.35*(1-pulse);v.ripple.position.y=.004;
  }
  update(dt){
    this.time+=dt;this.updateReturns(dt);this.updateScoop(dt);this.updateCarry(dt);const v=this.visual,a=this.action;
    if(!a){v.streamGroup.visible=false;v.splash.visible=false;return;}
    a.t+=dt;const p=Math.min(1,a.t/a.duration);
    if(a.kind==='pour'){
      const tool=v.tools[a.tool],g=tool.group,base=this.samplePosition(a.id),isJug=a.tool==='jug',fullTilt=isJug?1.10:.85;
      const parked=base.clone().add(new THREE.Vector3(a.tool==='jug'?1.85:.5,2.85,0));
      const nozzle=base.clone().add(new THREE.Vector3(0,2.21+(a.tool==='jug'?.18:.14),0));
      const rotation=pourAngle(a.level,fullTilt,isJug);
      const pouringPosition=nozzle.clone().sub(tool.lip.position.clone().applyQuaternion(rotation));
      const start=a.aligned?.08:.42,endTime=a.aligned?.72:.75;let tilt=0;
      if(a.aligned&&p<start){const t=smooth(p/start);g.position.lerpVectors(a.from,pouringPosition,t);g.quaternion.slerpQuaternions(a.fromRotation,rotation,t);tilt=g.rotation.z;}
      else if(a.aligned&&p<=endTime){tilt=fullTilt;g.position.copy(pouringPosition);g.quaternion.copy(rotation);}
      else if(p<.25){const lifted=a.from.clone().setY(Math.max(a.from.y,parked.y));if(p<.10)g.position.lerpVectors(a.from,lifted,smooth(p/.10));else g.position.lerpVectors(lifted,parked,smooth((p-.10)/.15));g.quaternion.slerpQuaternions(a.fromRotation,a.level,smooth(p/.25));}
      else if(p<.42){const t=smooth((p-.25)/.17);tilt=fullTilt*t;g.position.lerpVectors(parked,pouringPosition,t);g.quaternion.copy(pourAngle(a.level,tilt,isJug));}
      else if(!a.aligned&&p<=.75){tilt=fullTilt;g.position.copy(pouringPosition);g.quaternion.copy(rotation);}
      else if(p<.90){const t=smooth((p-endTime)/(.90-endTime));tilt=fullTilt*(1-t);g.position.lerpVectors(pouringPosition,parked,t);g.quaternion.copy(pourAngle(a.level,tilt,isJug));}
      else{g.position.copy(parked);g.quaternion.copy(a.level);}
      const pouring=p>start&&p<endTime,transfer=THREE.MathUtils.clamp((p-start)/(endTime-start),0,1);v.streamGroup.visible=pouring;v.splash.visible=pouring&&a.tool==='jug';
      if(a.tool==='jug')this.updateJug(tilt,a.amount*transfer);
      if(pouring){
        const from=tool.lip.getWorldPosition(new THREE.Vector3()),sample=this.simulation.sample(a.id);
        const waterFraction=(sample.ingredients.water+(a.ingredient==='water'?a.amount*transfer:0))/30;
        const surface=sample.ingredients.flour>0?.085+.69*Math.cbrt(sample.ingredients.flour/50)*(1-.38*waterFraction):.085+.30*waterFraction;
        // Gravity: the actual modeled lip is directly over the opening. The
        // stream shares its x/z coordinates all the way to the material surface.
        const end=new THREE.Vector3(from.x,base.y+Math.max(.10,surface),from.z);
        v.falling.material.color.set(colors[a.ingredient]);v.falling.visible=a.tool!=='jug';v.waterStream.visible=a.tool==='jug';
        const dummy=new THREE.Object3D();for(let j=0;j<60;j++){const t=(this.time*1.5+j/60)%1;dummy.position.lerpVectors(from,end,t);dummy.position.x+=Math.sin(j*3.1)*.07;dummy.position.z+=Math.cos(j*2.3)*.07;dummy.scale.setScalar(a.ingredient==='yeast'?.65:1);dummy.updateMatrix();v.falling.setMatrixAt(j,dummy.matrix);}v.falling.instanceMatrix.needsUpdate=true;
        if(a.tool==='jug')this.renderWater(from,end,Math.min(1,transfer*8,(1-transfer)*8));
        if(a.tool==='spoon')v.tools.spoon.load.scale.y=Math.max(.01,this.loadFraction-a.amount/RECIPE[a.ingredient]*transfer);
      }
      if(p===1){
        v.streamGroup.visible=false;const ok=this.onIngredient(a.id,a.ingredient,a.amount);if(ok&&a.ingredient==='water')this.waterUsed+=a.amount;
        if(a.tool==='spoon'){this.loadFraction=Math.max(0,this.loadFraction-a.amount/RECIPE[a.ingredient]);if(this.loadFraction<.0001){this.loaded=null;this.loadFraction=0;}this.updateLoad();}
        this.updateJug(0,0);
        this.action=null;this.returnTools(true);
      }
      return;
    }
    if(a.kind==='stir'){
      const g=v.tools.stirrer.group,base=this.samplePosition(a.id),angle=this.reduced?0:smooth(Math.max(0,(p-.15)/.85))*Math.PI*8;
      if(p<.15){const t=smooth(p/.15);g.position.lerpVectors(a.from,base.clone().add(new THREE.Vector3(.4,.22,0)),t);g.quaternion.slerpQuaternions(a.fromRotation,new THREE.Quaternion().setFromEuler(new THREE.Euler(0,0,-.12)),t);}
      else{g.rotation.set(0,angle,-.12);g.position.copy(base).add(new THREE.Vector3(Math.cos(angle)*.4,.22+Math.sin(angle*2)*.035,Math.sin(angle)*.4));this.onStir(a.id,dt/(a.duration*.8));}
      if(p===1){this.action=null;this.returnTools(true);}
    }
  }
}
