import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Point } from '../island';
import type { ModelFetch } from '../model-fetch';
import type { IslandCollider } from '../world';

export type RealmId = 'sky' | 'sea';
export type RealmPlace = { id:string; zh:string; en:string; tint:string; at:Point };
export type RealmFrame = { time:number; dt:number; x:number; y:number; z:number; camera:T.Camera; overview:boolean; view:{ratio:number;height:number} };

/** Where the corner of each model lies in the town's metres. */
export const SKY_ORIGIN={x:41,y:61,z:-28} as const;
export const SEA_ORIGIN={x:-174,y:-24.6,z:32} as const;
/** The whole world: the town's square, the sea round it and the sky over it, as minX, minZ, maxX, maxZ. */
export const WORLD=[-168,-62,712,322] as const;

/** A part of the one world that has its own floor to walk on. Everything is in the town's metres. */
export interface Realm {
  id:RealmId;
  group:T.Group;
  surfaces:T.BufferGeometry[];
  boxes:IslandCollider[];
  ground(x:number,z:number):number;
  spawn:Point;
  places:RealmPlace[];
  isles?:readonly (readonly [number,number,number])[];
  water:boolean;
  /** What is only worth drawing from close by; the rest of the group is always in view. */
  detail?:T.Object3D;
  /** Floors below this are not floors but open sky. */
  gate:number;
  ceiling:number;
  route(start:Point,end:string):Point[];
  mapCamera(aspect:number):T.PerspectiveCamera;
  update(frame:RealmFrame):void;
  release():void;
}

/** Milliseconds of work at a time: plenty behind the loading card, next to nothing while somebody is playing. */
export const PACE={budget:5};
export function inSmallSteps() {
  let since=performance.now();
  return async()=>{
    if(performance.now()-since<PACE.budget)return;
    await new Promise(resolve=>setTimeout(resolve,document.hidden||PACE.budget>20?0:12));
    since=performance.now();
  };
}
export const NO_GROUND=-200;
type Graph={ nodes:Record<string,[number,number]>; links:[string,string][]; spawn:Point; places:Record<string,Point>; boxes:IslandCollider[]; isles?:[number,number,number][]; plants?:unknown; fires?:unknown; lights?:unknown };
export type RealmModel={ root:T.Group; graph:Graph; parts:T.Object3D[]; props:T.InstancedMesh[]; solids:T.Mesh[]; walk:T.Mesh[] };
type Corner={readonly x:number;readonly y:number;readonly z:number};

export async function loadRealmModel(url:string, load:ModelFetch, origin:Corner):Promise<RealmModel> {
  const { scene }=await load(new GLTFLoader(),url);
  const props:T.InstancedMesh[]=[], solids:T.Mesh[]=[], walk:T.Mesh[]=[];
  scene.position.set(origin.x,origin.y,origin.z);
  scene.updateMatrixWorld(true);
  scene.traverse(node=>{
    if(node instanceof T.InstancedMesh)props.push(node);
    else if(node instanceof T.Mesh){
      solids.push(node);
      if(node.parent?.userData.walk)walk.push(node);
    }
  });
  return {root:scene,graph:scene.userData as Graph,parts:[...scene.children],props,solids,walk};
}
/** Paths, places and obstacles, moved to where the model stands. */
export function shiftGraph(graph:Graph,{x,y,z}:Corner):Graph {
  const move=([a,b]:readonly [number,number]):[number,number]=>[a+x,b+z], all=<V extends readonly [number,number]>(of:Record<string,V>)=>Object.fromEntries(Object.entries(of).map(([id,at])=>[id,move(at)]));
  return {...graph,nodes:all(graph.nodes),places:all(graph.places),spawn:move(graph.spawn),isles:graph.isles?.map(([a,b,r])=>[a+x,b+z,r]),
    boxes:graph.boxes.map(box=>({...box,x:box.x+x,y:box.y+y,z:box.z+z}))};
}

/** Props spread over the whole place are drawn in tiles, so what is behind the camera or lost in haze costs nothing. */
export function tiled(mesh:T.InstancedMesh, tile=44) {
  const groups=new Map<string,number[]>(), m=new T.Matrix4(), colour=new T.Color();
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,m);
    const key=Math.floor(m.elements[12]/tile)+','+Math.floor(m.elements[14]/tile);
    groups.get(key)?.push(i)??groups.set(key,[i]);
  }
  const parts=[...groups.values()].map(ids=>{
    const part=new T.InstancedMesh(mesh.geometry,mesh.material,ids.length);
    part.name=mesh.name;part.castShadow=mesh.castShadow;part.receiveShadow=mesh.receiveShadow;
    ids.forEach((id,i)=>{mesh.getMatrixAt(id,m);part.setMatrixAt(i,m);if(mesh.instanceColor){mesh.getColorAt(id,colour);part.setColorAt(i,colour);}});
    part.computeBoundingSphere();
    return part;
  });
  mesh.parent?.add(...parts);mesh.removeFromParent();mesh.dispose();
  return parts;
}
/**
 * Buildings modelled in many pieces but in few materials, joined so that a material is one order to the graphics card
 * for each quarter of the place rather than one for every step, wall and roof. For pieces that never move. The pieces
 * themselves are let go of. Returns what stands in their stead.
 */
export function joinStill(root:T.Object3D, pieces:readonly T.Mesh[], cell=80) {
  root.updateMatrixWorld(true);
  const back=root.matrixWorld.clone().invert(),groups=new Map<string,T.Mesh[]>(),middle=new T.Vector3(),made:T.Mesh[]=[];
  for(const mesh of pieces){
    mesh.geometry.computeBoundingBox();mesh.geometry.boundingBox!.getCenter(middle).applyMatrix4(mesh.matrixWorld);
    const kinds=Object.entries(mesh.geometry.attributes).map(([name,a])=>name+a.itemSize).sort().join();
    const key=[(mesh.material as T.Material).uuid,mesh.castShadow,mesh.receiveShadow,mesh.renderOrder,mesh.layers.mask,kinds,Math.floor(middle.x/cell),Math.floor(middle.z/cell)].join('/');
    groups.get(key)?.push(mesh)??groups.set(key,[mesh]);
  }
  const p=new T.Vector3(),matrix=new T.Matrix4(),turn=new T.Matrix3();
  for(const all of groups.values()){
    if(all.length<2)continue;
    const total=all.reduce((n,m)=>n+m.geometry.getAttribute('position').count,0),shape=new T.BufferGeometry(),index:number[]=[];
    for(const [name,first] of Object.entries(all[0].geometry.attributes)){
      const size=first.itemSize,at=new Float32Array(total*size);let k=0;
      for(const mesh of all){
        const from=mesh.geometry.getAttribute(name);
        matrix.multiplyMatrices(back,mesh.matrixWorld);turn.getNormalMatrix(matrix);
        for(let i=0;i<from.count;i++,k++){
          if(name==='position')p.fromBufferAttribute(from,i).applyMatrix4(matrix).toArray(at,k*size);
          else if(name==='normal')p.fromBufferAttribute(from,i).applyMatrix3(turn).normalize().toArray(at,k*size);
          else for(let c=0;c<size;c++)at[k*size+c]=from.getComponent(i,c);
        }
      }
      // Directions and colours need no more than a byte or two each.
      shape.setAttribute(name,name==='normal'?new T.BufferAttribute(Int16Array.from(at,v=>Math.round(v*32767)),size,true)
        :name.startsWith('color')&&at.every(v=>v>=0&&v<=1)?new T.BufferAttribute(Uint16Array.from(at,v=>Math.round(v*65535)),size,true):new T.BufferAttribute(at,size));
    }
    let base=0;
    for(const mesh of all){
      const {index:from}=mesh.geometry,count=mesh.geometry.getAttribute('position').count,flip=mesh.matrixWorld.determinant()<0;
      for(let i=0;i<(from?from.count:count);i+=3){
        const [a,b,c]=[i,i+1,i+2].map(n=>base+(from?from.getX(n):n));
        if(flip)index.push(a,c,b);else index.push(a,b,c);
      }
      base+=count;
    }
    shape.setIndex(index);shape.computeBoundingSphere();
    const mesh=new T.Mesh(shape,all[0].material);
    mesh.name='still';mesh.castShadow=all[0].castShadow;mesh.receiveShadow=all[0].receiveShadow;mesh.renderOrder=all[0].renderOrder;mesh.layers.mask=all[0].layers.mask;
    const gone=new Set(all.map(m=>m.geometry));
    for(const piece of all)piece.removeFromParent();
    for(const geometry of gone)if(!pieces.some(m=>m.parent&&m.geometry===geometry))geometry.dispose();
    root.add(mesh);made.push(mesh);
  }
  return made;
}
/** The packed models count in tiny steps; motion written in shaders needs metres. */
export function inMetres(mesh:T.Mesh) {
  const source=mesh.geometry.getAttribute('position'),at=new Float32Array(source.count*3),p=new T.Vector3();
  mesh.updateMatrix();
  for(let i=0;i<source.count;i++)p.fromBufferAttribute(source,i).applyMatrix4(mesh.matrix).toArray(at,i*3);
  mesh.geometry.setAttribute('position',new T.BufferAttribute(at,3));
  mesh.geometry.computeBoundingSphere();
  mesh.position.set(0,0,0);mesh.scale.setScalar(1);mesh.updateMatrix();
  return mesh;
}
/** Walking surfaces in world metres, for the physics. */
export function worldSurface(mesh:T.Mesh) {
  const source=mesh.geometry.getAttribute('position'), at=new Float32Array(source.count*3), p=new T.Vector3();
  for(let i=0;i<source.count;i++)p.fromBufferAttribute(source,i).applyMatrix4(mesh.matrixWorld).multiplyScalar(200).round().divideScalar(200).toArray(at,i*3);
  const surface=new T.BufferGeometry();
  surface.setAttribute('position',new T.BufferAttribute(at,3));
  surface.setIndex(Array.from(mesh.geometry.index!.array));
  return surface;
}

/** Heights of every walking surface on a half-metre grid; NO_GROUND where there is nothing to stand on. */
export async function groundGrid(surfaces:T.BufferGeometry[],[minX,minZ,maxX,maxZ]:readonly [number,number,number,number],cell=.5,pause=inSmallSteps()) {
  const nx=Math.ceil((maxX-minX)/cell)+1, nz=Math.ceil((maxZ-minZ)/cell)+1, heights=new Float32Array(nx*nz).fill(NO_GROUND);
  for(const surface of surfaces){
    const p=surface.getAttribute('position').array, index=surface.index!.array;
    for(let i=0;i<index.length;i+=3){
      if(i%600===0)await pause();
      const [a,b,c]=[index[i]*3,index[i+1]*3,index[i+2]*3];
      const ax=p[a]-minX,az=p[a+2]-minZ,bx=p[b]-minX,bz=p[b+2]-minZ,cx=p[c]-minX,cz=p[c+2]-minZ, area=(bx-ax)*(cz-az)-(cx-ax)*(bz-az);
      if(Math.abs(area)<1e-7)continue;
      const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx)/cell)),x1=Math.min(nx-1,Math.floor(Math.max(ax,bx,cx)/cell));
      const z0=Math.max(0,Math.ceil(Math.min(az,bz,cz)/cell)),z1=Math.min(nz-1,Math.floor(Math.max(az,bz,cz)/cell));
      for(let gz=z0;gz<=z1;gz++)for(let gx=x0;gx<=x1;gx++){
        const x=gx*cell,z=gz*cell;
        const u=((x-ax)*(cz-az)-(cx-ax)*(z-az))/area, v=((bx-ax)*(z-az)-(x-ax)*(bz-az))/area;
        if(u<-.001||v<-.001||u+v>1.001)continue;
        const y=p[a+1]+(p[b+1]-p[a+1])*u+(p[c+1]-p[a+1])*v, at=gz*nx+gx;
        if(y>heights[at])heights[at]=y;
      }
    }
  }
  return (x:number,z:number)=>{
    const gx=(x-minX)/cell,gz=(z-minZ)/cell;
    if(gx<0||gz<0||gx>=nx-1||gz>=nz-1)return NO_GROUND;
    const ix=Math.floor(gx),iz=Math.floor(gz),fx=gx-ix,fz=gz-iz,at=iz*nx+ix;
    const a=heights[at],b=heights[at+1],c=heights[at+nx],d=heights[at+nx+1];
    if(Math.min(a,b,c,d)>NO_GROUND)return (a+(b-a)*fx)*(1-fz)+(c+(d-c)*fx)*fz;
    return heights[Math.round(gz)*nx+Math.round(gx)];
  };
}

const apart=(a:readonly number[],b:readonly number[])=>Math.hypot(a[0]-b[0],a[1]-b[1]);
/** Shortest way along the paths, starting from the nearest one. */
export function pathFinder({nodes,links}:Graph) {
  const near=new Map(Object.keys(nodes).map(id=>[id,[] as string[]]));
  for(const [a,b] of links){near.get(a)!.push(b);near.get(b)!.push(a);}
  return (start:Point,end:string):Point[]=>{
    if(!nodes[end])return [];
    const first=Object.keys(nodes).reduce((a,b)=>apart(nodes[a],start)<=apart(nodes[b],start)?a:b);
    const cost=new Map([[first,0]]),from=new Map<string,string>(),open=new Set([first]);
    while(open.size){
      const at=[...open].reduce((a,b)=>cost.get(a)!<cost.get(b)!?a:b);
      if(at===end)break;
      open.delete(at);
      for(const id of near.get(at)!){
        const next=cost.get(at)!+apart(nodes[at],nodes[id]);
        if(next>=(cost.get(id)??Infinity))continue;
        cost.set(id,next);from.set(id,at);open.add(id);
      }
    }
    if(!cost.has(end))return [];
    const steps:Point[]=[];
    for(let id:string|undefined=end;id;id=from.get(id))steps.unshift(nodes[id]);
    // Already past the first corner: do not walk back to it.
    if(steps.length>1&&apart(start,steps[1])<apart(steps[0],steps[1]))steps.shift();
    return steps;
  };
}

/** Looks down on the whole place whatever the shape of the screen. */
export function realmMapCamera(aspect:number, outline:readonly (readonly [number,number,number])[], pitch=.8) {
  const distance=330, camera=new T.PerspectiveCamera(40,aspect,20,900), focus=new T.Vector3(...outline[0]), point=new T.Vector3();
  for(let pass=0;pass<7;pass++){
    camera.position.set(focus.x,focus.y+Math.sin(pitch)*distance,focus.z+Math.cos(pitch)*distance);
    camera.lookAt(focus);camera.updateMatrixWorld();camera.updateProjectionMatrix();
    let left=Infinity,right=-Infinity,low=Infinity,high=-Infinity;
    for(const at of outline){
      point.set(...at).project(camera);
      left=Math.min(left,point.x);right=Math.max(right,point.x);low=Math.min(low,point.y);high=Math.max(high,point.y);
    }
    const half=Math.tan(T.MathUtils.degToRad(camera.fov)/2);
    focus.x+=(left+right)/2*half*aspect*distance;
    focus.z-=((low+high)/2-.09)*half*distance/Math.sin(pitch);
    camera.fov=T.MathUtils.radToDeg(2*Math.atan(half*Math.max((right-left)/1.8,(high-low)/1.52)));
  }
  camera.updateProjectionMatrix();camera.updateMatrixWorld();return camera;
}

