import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const standard=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:.55,...extra});
const mesh=(geometry,material)=>new THREE.Mesh(geometry,material);
const lathe=(points,material)=>mesh(new THREE.LatheGeometry(points.map(p=>new THREE.Vector2(...p)),64),material);
const silver=()=>new THREE.MeshPhysicalMaterial({color:'#b9c8d1',metalness:.88,roughness:.23,clearcoat:.4});
const glass=()=>new THREE.MeshPhysicalMaterial({color:'#8ebccb',metalness:0,roughness:.08,transparent:true,opacity:.26,side:THREE.DoubleSide,depthWrite:false,clearcoat:1});
function seeded(seed){return()=>{seed=seed*16807%2147483647;return(seed-1)/2147483646;};}
let powderBump;
function powderTexture(){
  if(powderBump)return powderBump;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const ctx=canvas.getContext('2d'),random=seeded(1719);
  ctx.fillStyle='#a7a7a7';ctx.fillRect(0,0,256,256);
  for(let i=0;i<16000;i++){const n=Math.floor(90+random()*140);ctx.fillStyle=`rgb(${n},${n},${n})`;ctx.fillRect(random()*256,random()*256,random()>0.8?2:1,1);}
  powderBump=new THREE.CanvasTexture(canvas);powderBump.wrapS=powderBump.wrapT=THREE.RepeatWrapping;powderBump.repeat.set(2,2);return powderBump;
}

// Irregular piles: radial height and grain noise avoid flat cylinders.
export function powderPile(radius,height,color,seed=41){
  const rings=18,segments=64,positions=[],uvs=[],colors=[],indices=[],random=seeded(seed);
  for(let r=0;r<=rings;r++)for(let j=0;j<=segments;j++){
    const q=r/rings,a=j/segments*Math.PI*2,rr=radius*q;
    const n=(Math.sin(a*3+q*13)*.025+Math.sin(a*7-q*9)*.018)*q;
    const y=height*Math.max(0,(1-q*q)**1.5)+height*n+(random()-.5)*height*.025*q*(1-q);
    positions.push(Math.sin(a)*rr,y,Math.cos(a)*rr);uvs.push((Math.sin(a)*q+1)/2,(Math.cos(a)*q+1)/2);const shade=.70+.30*(1-q)**.8+Math.sin(a)*.018*q;colors.push(shade,shade,shade);
  }
  for(let r=0;r<rings;r++)for(let j=0;j<segments;j++){
    const a=r*(segments+1)+j,b=a+segments+1;indices.push(a,b,a+1,a+1,b,b+1);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
  const pile=mesh(g,standard(color,{roughness:.97,vertexColors:true,bumpMap:powderTexture(),bumpScale:.018,side:THREE.DoubleSide}));pile.castShadow=true;pile.receiveShadow=true;return pile;
}
function flowTube(){
  const segments=28,sides=10,positions=new Float32Array((segments+1)*(sides+1)*3),indices=[];
  for(let i=0;i<segments;i++)for(let j=0;j<sides;j++){const a=i*(sides+1)+j,b=a+sides+1;indices.push(a,b,a+1,a+1,b,b+1);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(positions,3));g.setIndex(indices);g.userData={segments,sides};
  const m=new THREE.MeshPhysicalMaterial({color:'#a4d2e3',roughness:.10,transparent:true,opacity:.63,clearcoat:1,transmission:.12,thickness:.025,ior:1.333,depthWrite:false});
  const object=mesh(g,m);object.frustumCulled=false;return object;
}
function bowl(radius,color='#ded7c7'){
  const outside=[[0,0],[radius*.6,0],[radius*.86,.09],[radius,.36],[radius,.39],[radius*.94,.40]],inside=[[radius*.94,.40],[radius*.87,.15],[radius*.55,.075],[0,.075]];
  const g=new THREE.Group();
  for(const [points,tint]of [[outside,color],[inside,'#426774']]){const body=lathe(points,new THREE.MeshPhysicalMaterial({color:tint,roughness:.4,clearcoat:.5,side:THREE.DoubleSide}));body.castShadow=true;body.receiveShadow=true;g.add(body);}return g;
}
function grains(group,count,radius,y,color,seed,size=.025){
  const rand=seeded(seed),geometry=new THREE.IcosahedronGeometry(size,1),material=standard(color,{roughness:1}),inst=new THREE.InstancedMesh(geometry,material,count),dummy=new THREE.Object3D();
  for(let i=0;i<count;i++){const a=rand()*Math.PI*2,r=Math.sqrt(rand())*radius;dummy.position.set(Math.cos(a)*r,y+.12*(1-r/radius),Math.sin(a)*r);dummy.rotation.set(rand()*3,rand()*3,rand()*3);dummy.scale.set(.55+rand()*.8,.45+rand()*.45,.55+rand()*.6);dummy.updateMatrix();inst.setMatrixAt(i,dummy.matrix);}
  inst.castShadow=true;group.add(inst);return inst;
}
function hit(group,geometry,data,position=[0,.35,0]){
  const pick=mesh(geometry,new THREE.MeshBasicMaterial({visible:false}));pick.position.set(...position);pick.userData=data;group.add(pick);return pick;
}
export function buildToolBench(scene){
  const bench=new THREE.Group();scene.add(bench);const sources={};
  for(const [id,x,r,color]of [['flour',-3.25,.82,'#fff9eb'],['sugar',1.15,.68,'#faf8ed'],['yeast',3.45,.68,'#c8a16a']]){
    const group=bowl(r);group.position.set(x,.015,2.75);
    const pile=powderPile(r*.82,id==='flour'?.55:.25,color,id==='flour'?17:58);pile.position.y=.21;group.add(pile);
    const particles=grains(group,id==='flour'?100:210,r*.72,.24,color,87,id==='yeast'?.022:.017);
    if(id==='flour'){
      for(let j=0;j<15;j++){const lump=mesh(new THREE.DodecahedronGeometry(.02+(j%4)*.007,0),standard('#fff9ee',{roughness:1}));lump.position.set(Math.sin(j*2.4)*.45,.34+(j%3)*.035,Math.cos(j*2.4)*.45);group.add(lump);}
      const dust=grains(group,50,1.0,-.003,'#eee8d9',419,.012);dust.position.y=-.01;
    }
    const pick=hit(group,new THREE.CylinderGeometry(r,r,.9,32),{kind:'source',id},[0,.4,0]);
    bench.add(group);sources[id]={group,pile,particles,pick,radius:r,pileHeight:id==='flour'?.55:.25};
  }
  const jug=new THREE.Group(),jugGlass=lathe([[0,0],[.43,0],[.49,.06],[.49,1.45],[.47,1.48],[.435,1.45],[.435,.07],[0,.07]],glass());jugGlass.renderOrder=8;jug.add(jugGlass);
  for(const y of [.06,1.45]){const rim=mesh(new THREE.TorusGeometry(.468,.018,8,64),new THREE.MeshPhysicalMaterial({color:'#76a4b6',roughness:.15,transparent:true,opacity:.88}));rim.rotation.x=Math.PI/2;rim.position.y=y;jug.add(rim);}
  const water=mesh(new THREE.CylinderGeometry(.43,.43,.92,64),new THREE.MeshPhysicalMaterial({color:'#83b6cc',roughness:.12,metalness:0,transparent:true,opacity:.64,clearcoat:1}));water.position.y=.54;jug.add(water);
  const waterTop=mesh(new THREE.CircleGeometry(.43,64),new THREE.MeshPhysicalMaterial({color:'#b8d9e6',roughness:.12,transparent:true,opacity:.48,clearcoat:1}));waterTop.rotation.x=-Math.PI/2;waterTop.position.y=1.005;jug.add(waterTop);
  const handleCurve=new THREE.CatmullRomCurve3([new THREE.Vector3(.47,1.2,0),new THREE.Vector3(.9,1.2,0),new THREE.Vector3(.98,.65,0),new THREE.Vector3(.5,.35,0)]);
  jug.add(mesh(new THREE.TubeGeometry(handleCurve,32,.055,10,false),new THREE.MeshPhysicalMaterial({color:'#d0e1e6',roughness:.12,transparent:true,opacity:.65})));
  const spout=new THREE.Shape();spout.moveTo(-.43,1.29);spout.lineTo(-.76,1.43);spout.lineTo(-.45,1.46);spout.closePath();const spoutMesh=mesh(new THREE.ExtrudeGeometry(spout,{depth:.2,bevelEnabled:true,bevelSize:.015,bevelThickness:.015,bevelSegments:2,steps:1}),glass());spoutMesh.position.z=-.1;jug.add(spoutMesh);
  for(let j=0;j<6;j++){const tick=mesh(new THREE.BoxGeometry(j%2?.09:.17,.012,.012),standard('#60869a'));tick.position.set(-.16,.28+j*.17,.449);jug.add(tick);}
  jug.position.set(-1.4,.015,2.75);const jugHome=jug.position.clone();const jugPick=hit(jug,new THREE.CylinderGeometry(.7,.65,1.6,32),{kind:'tool',id:'jug'},[0,.8,0]);bench.add(jug);
  const jugLip=new THREE.Object3D();jugLip.position.set(-.76,1.43,0);jug.add(jugLip);
  sources.water={group:jug,pick:jugPick};

  const spoon=new THREE.Group();const cup=lathe([[0,-.13],[.12,-.12],[.27,-.07],[.35,.02],[.35,.045],[.32,.06],[.25,-.025],[.11,-.07],[0,-.075]],silver());cup.scale.set(.9,.9,1.08);cup.castShadow=true;spoon.add(cup);
  const handle=mesh(new RoundedBoxGeometry(.13,.045,1.45,3,.025),silver());handle.position.set(0,.025,1.04);handle.castShadow=true;spoon.add(handle);
  const grip=mesh(new RoundedBoxGeometry(.17,.07,.48,3,.035),standard('#a78355',{roughness:.6}));grip.position.set(0,.045,1.54);spoon.add(grip);
  const load=powderPile(.265,.17,'#fff7e6',74);load.scale.z=1.16;load.position.y=.015;load.visible=false;spoon.add(load);
  const spoonHome=new THREE.Vector3(4.65,.17,.40);spoon.position.copy(spoonHome);spoon.rotation.y=-.18;const spoonPick=hit(spoon,new THREE.BoxGeometry(.74,.35,2.25),{kind:'tool',id:'spoon'},[0,.1,.65]);bench.add(spoon);
  const spoonLip=new THREE.Object3D();spoonLip.position.set(0,.025,-.365);spoon.add(spoonLip);
  const stirrer=new THREE.Group();const rod=mesh(new THREE.CylinderGeometry(.045,.055,2.1,16),standard('#956a38',{roughness:.6}));rod.position.y=1.0;rod.castShadow=true;stirrer.add(rod);
  const paddle=mesh(new THREE.SphereGeometry(.16,24,16),standard('#a47740',{roughness:.75}));paddle.scale.set(.65,1.7,.35);paddle.position.y=.14;stirrer.add(paddle);
  const stirrerHome=new THREE.Vector3(5.55,.14,.33);stirrer.position.copy(stirrerHome);stirrer.rotation.x=Math.PI/2;stirrer.rotation.z=0;
  const stirrerPick=hit(stirrer,new THREE.CylinderGeometry(.16,.16,2.25,16),{kind:'tool',id:'stirrer'},[0,1,0]);bench.add(stirrer);
  const tray=mesh(new RoundedBoxGeometry(1.6,.065,3.0,3,.10),standard('#e4dfd1',{roughness:.75}));tray.position.set(5,.035,1.25);tray.receiveShadow=true;bench.add(tray);
  const streamGroup=new THREE.Group();bench.add(streamGroup);streamGroup.visible=false;
  const falling=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.018,0),standard('#fff4df',{roughness:1}),60);falling.frustumCulled=false;streamGroup.add(falling);
  const waterStream=flowTube();streamGroup.add(waterStream);waterStream.visible=false;
  const splash=new THREE.Group();streamGroup.add(splash);splash.visible=false;
  const splashDrops=[];for(let i=0;i<10;i++){const drop=mesh(new THREE.SphereGeometry(.018,8,6),new THREE.MeshPhysicalMaterial({color:'#b2d9e5',transparent:true,opacity:.6,roughness:.1,depthWrite:false}));splash.add(drop);splashDrops.push(drop);}
  const ripple=mesh(new THREE.TorusGeometry(.08,.005,6,40),new THREE.MeshBasicMaterial({color:'#9ec5d3',transparent:true,opacity:.4,depthWrite:false}));ripple.rotation.x=-Math.PI/2;splash.add(ripple);
  return{group:bench,sources,tray,tools:{spoon:{group:spoon,pick:spoonPick,home:spoonHome,load,lip:spoonLip,solidParts:[cup,handle,grip]},jug:{group:jug,pick:jugPick,home:jugHome,water,waterTop,lip:jugLip},stirrer:{group:stirrer,pick:stirrerPick,home:stirrerHome}},streamGroup,falling,waterStream,splash,splashDrops,ripple};
}

export function createPreparationVisual(texture){
  const group=new THREE.Group();group.position.y=.085;
  const flour=powderPile(.72,.69,'#fff9ed',134);flour.material.bumpMap=texture;flour.material.bumpScale=.015;flour.material.color.set('#fffdf3');group.add(flour);
  const flourDust=grains(group,95,.65,.16,'#fffdf3',823,.025);
  const waterGeometry=new THREE.CylinderGeometry(.72,.72,.1,64,4),water=mesh(waterGeometry,new THREE.MeshPhysicalMaterial({color:'#96bfd0',roughness:.13,transparent:true,opacity:.62,clearcoat:1}));group.add(water);
  const top=mesh(new THREE.CircleGeometry(.715,64),new THREE.MeshPhysicalMaterial({color:'#b9d6df',roughness:.1,transparent:true,opacity:.46,clearcoat:1}));top.rotation.x=-Math.PI/2;group.add(top);
  const clumps=new THREE.Group();group.add(clumps);
  for(let j=0;j<19;j++){const c=mesh(new THREE.DodecahedronGeometry(.10+(j%4)*.023,2),standard('#dbc9a5',{map:texture,roughness:.88}));c.position.set(Math.sin(j*2.399)*(.14+(j%4)*.13),.14+(j%3)*.06,Math.cos(j*2.399)*(.14+(j%4)*.13));c.scale.y=.6+(j%4)*.12;c.castShadow=true;clumps.add(c);}
  const sugar=grains(group,70,.42,.16,'#fffbea',515,.018),yeast=grains(group,95,.42,.18,'#b08b54',715,.013);
  const pasteGeometry=new THREE.SphereGeometry(.71,48,32),pastePosition=pasteGeometry.getAttribute('position');for(let i=0;i<pastePosition.count;i++){const x=pastePosition.getX(i),y=pastePosition.getY(i),z=pastePosition.getZ(i),n=Math.sin(x*14+z*7)*Math.cos(z*12-y*8)*.025;pastePosition.setXYZ(i,x*(1+n),y+n,z*(1+n));}pasteGeometry.computeVertexNormals();
  const paste=mesh(pasteGeometry,standard('#e5d2ab',{map:texture,bumpMap:texture,bumpScale:.025,roughness:.86}));paste.scale.set(1,.49,1);paste.position.y=.26;paste.castShadow=true;group.add(paste);
  const streaks=new THREE.Group();group.add(streaks);for(let j=0;j<5;j++){const curve=new THREE.CatmullRomCurve3(Array.from({length:18},(_,i)=>{const a=i/17*3.9+j*.75,r=.12+j*.09;return new THREE.Vector3(Math.cos(a)*r,.28+Math.sqrt(Math.max(0,1-r*r/.5))*.3,Math.sin(a)*r);}));streaks.add(mesh(new THREE.TubeGeometry(curve,30,.009,6,false),standard('#d6c29b',{roughness:1})));}
  return{group,flour,flourDust,water,top,clumps,sugar,yeast,paste,streaks};
}
export function updatePreparation(v,s,time,pouring){
  const amounts={...s.ingredients};if(pouring?.id===s.id)amounts[pouring.ingredient]+=pouring.amount*pouring.progress;
  const flour=amounts.flour/50,water=amounts.water/30,p=Math.max(0,s.mixProgress||0);
  v.group.visible=!s.mixed&&Object.values(amounts).some(n=>n>0);
  v.flour.visible=flour>.001;v.flour.scale.setScalar(Math.max(.01,Math.cbrt(flour)));v.flour.scale.y*=water>0?1-water*.38-p*.45:1;
  v.flour.material.color.set(water>0?'#efe1c1':'#fffdf3');v.flourDust.visible=flour>.01&&p<.55;v.flourDust.scale.y=1-p*.7;
  v.water.visible=water>.001;v.top.visible=v.water.visible;
  const depth=water*(flour>0?.12:.30)*(1-p*.72);v.water.scale.y=Math.max(.01,depth/.1);v.water.position.y=.01+depth/2;v.top.position.y=.012+depth;
  v.top.scale.setScalar(1+Math.sin(time*3)*.006*(pouring?.ingredient==='water'?4:1));
  v.clumps.visible=flour>0&&water>0;v.clumps.scale.setScalar(.6+p*.4);
  v.sugar.visible=amounts.sugar>0&&p<.7;v.sugar.position.y=flour>0?.30:.01;
  v.yeast.visible=amounts.yeast>0&&p<.75;v.yeast.position.y=flour>0?.32:.01;
  v.paste.visible=p>.08&&flour>0&&water>0;v.paste.scale.set(1,.20+p*.31,1);v.paste.position.y=.17+p*.10;
  v.streaks.visible=p>.10&&p<.94;v.streaks.rotation.y=time*1.6;v.streaks.scale.y=.75+p*.25;
  v.flour.visible&&=p<.86;v.flour.material.opacity=1;v.clumps.children.forEach((c,j)=>{c.scale.y=(.6+(j%4)*.12)*(1-p*.45);c.rotation.y=p*3+j*.37;});
}
