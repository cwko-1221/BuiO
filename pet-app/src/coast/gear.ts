import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { disposeGroup } from './scenery';
import { gearFits, wardrobe, type Fit } from './wardrobe';

const files = import.meta.glob('./wearables/*.glb', { eager: true, query: '?url', import: 'default' }) as Record<string,string>;

// The supplied fronts end at the cheeks. Continue their edges around the shoulders.
function addStraps(model:T.Group, fit:Fit, id:string) {
  const [w,d,h]=fit.size;
  const collar=id==='06', scarf=id==='05';
  const cloth=new T.MeshStandardMaterial({color:collar||id==='08'?0x542365:0x09635f,roughness:.8});
  const edging=new T.MeshStandardMaterial({color:0xe3af63,roughness:.55});
  for (const side of [-1,1]) {
    const path=new T.CatmullRomCurve3([
      new T.Vector3(side*w*.33,h*(collar ? .195 : .29),d*.04),
      new T.Vector3(side*w*.46,h*(collar ? .32 : .37),-d*.32),
      new T.Vector3(side*w*.63,h*.43,-d*.95),
      new T.Vector3(side*w*.80,h*.58,-d*1.83),
      new T.Vector3(side*w*.82,h*.76,-d*2.55),
      new T.Vector3(side*w*.51,h*.87,-d*3.20),
      new T.Vector3(0,h*.88,-d*3.45)
    ]);
    const height=collar ? .041 : scarf ? .045 : .056;
    const vertices=[],indices=[];
    for(let i=0;i<=24;i++){
      const point=path.getPoint(i/24);
      const t=path.getTangent(i/24);
      const normal=new T.Vector3(-t.z,0,t.x).normalize().multiplyScalar(.008);
      for(const [a,b] of [[1,1],[1,-1],[-1,-1],[-1,1]]){
        vertices.push(point.x+a*normal.x,point.y+b*height/2,point.z+a*normal.z);
      }
      if(i) for(let j=0;j<4;j++){
        const a=(i-1)*4+j,b=(i-1)*4+(j+1)%4;
        indices.push(a,b,b+4,a,b+4,a+4);
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geo.setIndex(indices);geo.computeVertexNormals();
    cloth.side=T.DoubleSide;
    model.add(new T.Mesh(geo,cloth));
    for(const dir of [-1,1]){
      const trim=path.clone();
      trim.points.forEach(pt=>pt.y+=dir*height*.47);
      model.add(new T.Mesh(new T.TubeGeometry(trim,24,.003,5,false),edging));
    }
  }
}

function fitMesh(model:T.Group, fit:Fit) {
  const bounds=new T.Box3().setFromObject(model,true);
  const [w,d,h]=fit.size;
  const scale=new T.Vector3(w,h,d).divide(bounds.getSize(new T.Vector3()));
  const center=bounds.getCenter(new T.Vector3());
  model.traverse(mesh=>{
    if (!(mesh instanceof T.Mesh)) return;
    const geometry=mesh.geometry as T.BufferGeometry;
    geometry.applyMatrix4(mesh.matrixWorld);
    geometry.translate(-center.x,-center.y,-center.z);
    geometry.scale(scale.x,scale.y,scale.z);
    if(fit.flare){
      const positions=geometry.getAttribute("position");
      for(let i=0;i<positions.count;i++){
        const amount=T.MathUtils.smoothstep(-positions.getY(i)/h,-.15,.36);
        positions.setZ(i,positions.getZ(i)+fit.flare*amount);
      }
      geometry.computeVertexNormals();
    }
    mesh.matrixWorld.identity();
    mesh.position.setScalar(0);
    mesh.quaternion.identity();
    mesh.scale.setScalar(1);
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
  });
  const [x,y,z]=fit.center;
  model.rotation.set(fit.pitch ?? 0,fit.yaw ?? 0,0,'YXZ');
  model.position.set(x,z,-y);
}

// A closed collar for a pendant, along the line measured round this pet's own neck.
function addCollar(model:T.Group, fit:Fit) {
  const points=fit.cord!.map(([x,y,z])=>new T.Vector3(x,y,z)),middle=points.reduce((sum,p)=>sum.add(p),new T.Vector3()).divideScalar(points.length);
  const up=new T.Vector3();points.forEach((p,i)=>up.add(p.clone().sub(middle).cross(points[(i+1)%points.length].clone().sub(middle))));up.normalize();if(up.y<0)up.negate();
  const path=new T.CatmullRomCurve3(points,true),[cloth,edge]=fit.band!,steps=72,height=.034,vertices:number[]=[],indices:number[]=[];
  for(let i=0;i<=steps;i++){
    const p=path.getPointAt(i%steps/steps),out=p.clone().sub(middle).projectOnPlane(up).normalize();
    for(const [a,b] of [[.007,1],[.007,-1],[-.006,-1],[-.006,1]]){const v=p.clone().addScaledVector(out,a).addScaledVector(up,b*height/2);vertices.push(v.x,v.y,v.z);}
    if(i) for(let j=0;j<4;j++){const a=(i-1)*4+j,b=(i-1)*4+(j+1)%4;indices.push(a,b,b+4,a,b+4,a+4);}
  }
  const band=new T.BufferGeometry();band.setAttribute('position',new T.Float32BufferAttribute(vertices,3));band.setIndex(indices);band.computeVertexNormals();
  // Measured where the pet stands, while the pendant itself is moved and turned into place.
  const collar=new T.Group();model.updateMatrix();collar.matrixAutoUpdate=false;collar.matrix.copy(model.matrix).invert();
  collar.add(new T.Mesh(band,new T.MeshStandardMaterial({color:cloth,roughness:.75,side:T.DoubleSide})));
  const metal=new T.MeshStandardMaterial({color:edge,roughness:.5});
  for(const side of [-1,1]){const trim=new T.CatmullRomCurve3(points.map(p=>p.clone().addScaledVector(p.clone().sub(middle).projectOnPlane(up).normalize(),.004).addScaledVector(up,side*height*.5)),true);collar.add(new T.Mesh(new T.TubeGeometry(trim,72,.0038,5,true),metal));}
  model.add(collar);
}

/** One piece as it is worn by one species: fitted, with the straps, pads and bands that hold it. */
export function dressGear(model:T.Group, fit:Fit, id:string) {
  fitMesh(model,fit);
  if(fit.wrap) addStraps(model,fit,id);
  if(fit.cord) addCollar(model,fit);
  const [w,d,h]=fit.size;
  if(fit.pad){
    const base=new T.Mesh(new T.SphereGeometry(1,20,12),new T.MeshStandardMaterial({color:0x512662}));
    base.scale.set(w*.155,.075,d*.40);
    base.position.y=-h*.41;
    model.add(base);
  }
  if(fit.saddle){
    // A padded seat between the house and the coat, so that it neither floats nor cuts into a curved back.
    const seat=new T.Mesh(new T.SphereGeometry(1,24,12),new T.MeshStandardMaterial({color:0x6b3d25,roughness:.85}));
    seat.scale.set(w*.37,h*.13,d*.37);
    seat.position.y=-fit.saddle;
    model.add(seat);
  }
  if(fit.crown){
    const gold=new T.MeshStandardMaterial({color:0xd09a40,roughness:.45});
    for(const side of [-1,1]){
      const arc=new T.CatmullRomCurve3([
        new T.Vector3(side*w*.37,-h*.37,-d*.18),
        new T.Vector3(side*w*.48,-h*.43,-d*.40),
        new T.Vector3(side*w*.48,-h*.60,-d*.68),
        new T.Vector3(side*w*.34,-h*.87,-d*.93),
        new T.Vector3(0,-h,-d)
      ]);
      model.add(new T.Mesh(new T.TubeGeometry(arc,20,.012,6,false),gold));
    }
  }
  if(fit.mask){
    const reach=Math.min(d,.22);
    const band=new T.MeshStandardMaterial({color:0x492046,roughness:.75});
    for(const sign of [-1,1]){
      const path=new T.CatmullRomCurve3([
        new T.Vector3(sign*w*.43,h*.23,-d*.28),
        new T.Vector3(sign*w*.5,h*.24,-d*.54),
        new T.Vector3(sign*w*.53,h*.20,-reach*.94),
        new T.Vector3(sign*w*.37,h*.07,-reach*1.5),
        new T.Vector3(0,h*.32,-reach*1.95)
      ]);
      model.add(new T.Mesh(new T.TubeGeometry(path,24,.013,6,false),band));
    }
  }
}

/** Where each piece hangs: the bones it is fixed to, as they stand before the pet first moves or is scaled. */
export type GearRest=Map<string,T.Matrix4>;
export function gearRest(modelId:string, scene:T.Group):GearRest {
  scene.updateMatrixWorld(true);
  const rest:GearRest=new Map();
  for(const {bone} of Object.values(gearFits(modelId) ?? {})){
    const node=bone && !rest.has(bone) && scene.getObjectByName(bone);
    if(bone && node) rest.set(bone,node.matrixWorld.clone().invert());
  }
  return rest;
}

export function setupGear(species:string, scene:T.Group, stance:T.Group, preview?:string[]) {
  const fits=wardrobe(species);
  if(!fits) return;
  scene.updateMatrixWorld(true);
  const sockets=new Map<string,{node:T.Object3D,inverse:T.Matrix4}>();
  for(const {bone} of Object.values(fits)){
    const node=bone && scene.getObjectByName(bone);
    if(node) sockets.set(bone,{node,inverse:node.matrixWorld.clone().invert()});
  }
  const mounts=new Map<string,T.Group>();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let phase=0;
  const requests: Promise<void>[] = [];
  for (const item of preview ?? []) {
      const id = item.replace(/^gear-/, '');
      const url = files['./wearables/'+id+'.glb'];
      if (!url || !Object.hasOwn(fits,id) || mounts.has(id)) continue;
      const mount=new T.Group();
      mount.name='gear-'+id;
      mount.matrixAutoUpdate=false;
      mounts.set(id,mount);
      stance.add(mount);
      const loader=new GLTFLoader();
      loader.register(parser=>{
        parser.textureLoader=new T.TextureLoader(loader.manager);
        return {name:'GearImages'};
      });
      requests.push(loader.loadAsync(url).then(({scene:model})=>{
        if(mounts.get(id)!==mount){ disposeGroup(model); return; }
        dressGear(model,fits![id],id);
        mount.add(model);
      }).catch(error=>{
        if(mounts.get(id)===mount){mount.removeFromParent();mounts.delete(id);}
        console.warn('Gear load failed',id,error);
      }));
  }
  const inverse=new T.Matrix4();
  return {
    ready: Promise.all(requests),
    update(dt:number){
      if(!mounts.size) return;
      if(!reduced) phase+=dt*1.2;
      stance.updateWorldMatrix(true,false);
      inverse.copy(stance.matrixWorld).invert();
      for(const [id,mount] of mounts){
        const fit=fits![id];
        const socket=sockets.get(fit.bone||'');
        if(socket){
          socket.node.updateWorldMatrix(true,false);
          mount.matrix.multiplyMatrices(inverse,socket.node.matrixWorld).multiply(socket.inverse);
        }else if(fit.radius){
          scene.updateMatrix();
          mount.matrix.copy(scene.matrix);
          const model=mount.children[0];
          if(model){
            model.position.x=fit.center[0]+Math.cos(phase)*fit.radius;
            model.position.z=-fit.center[1]+Math.sin(phase)*fit.radius;
          }
        }
        mount.matrixWorldNeedsUpdate=true;
      }
    },
    release(){mounts.clear();}
  };
}
