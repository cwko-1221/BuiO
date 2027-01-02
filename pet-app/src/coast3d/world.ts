import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { disposeGroup } from '../coast/scenery';
import { ASSETS, authoredObjectCount, cottageLocation, cottagePlots, fountainPlacement, moonPlacement, objects, type Asset, type AssetId, type Placement } from './assets';
import { detectDeviceTier } from './device';
import { detailFor, SPARE_TREES } from './detail';
import type { ModelFetch } from './model-fetch';
import { createFountainWater } from './fountain-water';
import { createNpcWanderSystem } from './npc-wander';
import { createSkyDome } from './sky';
import { undergrowth } from './undergrowth';
import { createMeadow } from './meadow';
import { distantIsles, moonLight, drizzle, streetDetails, coastalMotes } from './coastal-air';
import { applyGenshinNPR, BAYER_DITHER_GLSL } from './genshin-npr';
import { createSeagulls, createFallingPetals, createChimneySmoke, createSunbeams } from './ambient-life';
import { createWaterfallWater } from './waterfall-water';
import { dressHarbourModel } from './harbour-material';
import { COASTS, WIDTH, DEPTH, CHUNK, SPAWN, STAIR_LANDING_RADIUS, trails, terrain, nodes, staircase, stairLevels, shore, trailHeight, nearestTrail } from './island';
import { makeModel } from './models';
import { SEA_VIEW, createTerrain, createScarps, createWater, deckGeometry, deckMiter, dockEdge, groundMaterials, type ArtMaterials, type GroundSet } from './terrain';
import type { GroundSamples } from './ground-samples';
import { weather } from './ground';
import { farHouse } from './far-house';
import { coarser, grain } from './coarser';
import { distributeGrove, groveDoors, groveLevels } from './grove-lod';
import { InstanceView, tileBindings } from './instance-view';
import { FADES, instanceDoor } from './fade';
import { markResizedPicture } from './memory';
import { rockMaterial, weatherRock } from './rock';
import { finishType, houseLighting } from './house-light';
import { dressArchitecture, lampHaze } from './town-light';
import type { TrialModel } from './trial-models';

export type IslandCollider = { x:number; y:number; z:number; w:number; h:number; d:number; yaw:number; shape?:'round'; walkable?:boolean; noCamera?:boolean; dynamic?:string };
export type Appearance = { model: T.Object3D; official:boolean; preview?:boolean };
export const CLUTTER_LAYER = 1;
export const REFLECT_LAYER = 2;
/** The player's pet on a tablet or phone: drawn after the enlarged town at the screen's own sharpness. */
export const SHARP_LAYER = 5;
const officialGlbUrls=import.meta.glob<string>('./models/*.glb',{eager:true,query:'?url',import:'default'});
export const OFFICIAL_ASSET_IDS: ReadonlySet<AssetId> = new Set(
  Object.keys(officialGlbUrls).map(file=>file.slice('./models/'.length,-4) as AssetId)
);
// Generated deck modules and surface-derived collision must be present when building terrain.
const structuralAssets = new Set<AssetId>(['gazebo', 'plaza-steps', 'waterfall']);
// On the skyline from the very first step.
const landmarksInSight = new Set<AssetId>(['observatory']);
const spawnPreloadRadius = 42;
const byAsset = new Map<AssetId, Placement[]>();
for (const placement of objects) {
  const group = byAsset.get(placement.id) ?? [];
  group.push(placement);
  byAsset.set(placement.id, group);
}
export const DEFERRED_ISLAND_ASSETS = new Set([...byAsset].filter(([id, placements]) =>
  OFFICIAL_ASSET_IDS.has(id) && !structuralAssets.has(id) && !landmarksInSight.has(id)
    && placements.every(({x,z}) => Math.hypot(x-SPAWN[0], z-SPAWN[1]) > spawnPreloadRadius),
).map(([id]) => id));
export function islandAssetDistance(id: AssetId, x: number, z: number) {
  let distance = Infinity;
  for (const placement of byAsset.get(id) ?? []) distance = Math.min(distance, Math.hypot(placement.x-x, placement.z-z));
  return distance;
}
type Vegetation = { near:T.Vector3; radiusSq:number; chunk:T.InstancedMesh; home:T.Matrix4; instance:number; fadeMaterial:T.Material|T.Material[] };
type OfficialPart = { geometry:T.BufferGeometry; material:T.Material|T.Material[]; canopy:boolean; fadeMaterial?:T.Material|T.Material[]; localCenter:T.Vector3; radius:number };
const yaxis=new T.Vector3(0,1,0), dynamicMatrix=new T.Matrix4();
const landmarkAssets = new Set<AssetId>([
  'crescent','fountain','observatory','waterfall','west-bridge','east-bridge',
]);
const skylineAssets = new Set<AssetId>([
  'pine','green-tree','gold-tree','pink-tree','palm','cliff-rock','shore-rock','parasol',
  'market-stall','market-coral','market-salmon','market-canopy','gazebo','flower-arch','orrery','boathouse','sailboat',
  'cottage-moss','cottage-clay','cottage-clay-annex','cottage-teal',
  'harbour-house-a','harbour-house-b','harbour-house-c','harbour-hall','lighthouse','windmill','windmill-sails','harbour-gate','ship-wheel',
  // Structural stonework, bridges, stairs, docks, and lamp posts stay full silhouette island-wide (never shrink/pop).
  'lamp','plaza-railing','summit-rail','plaza-steps','summit-steps','west-rail','east-rail','west-post','east-post','dock-deck',
]);
const midRangeAssets = new Set<AssetId>([
  'wish-lantern','bench','market-cart','village-cart','market-sign','village-fence','flower-bed',
]);
/**
 * Stonework, rocks, rails and lamps: island-wide where the device's profile has no structure band (a computer),
 * otherwise dissolving over that band (detail.ts). Drawn to the far shore they were a third of an iPad's triangles.
 */
const stoneworkAssets = new Set<AssetId>([
  'shore-rock','lamp','plaza-railing','summit-rail','plaza-steps','summit-steps','west-rail','east-rail','west-post','east-post','dock-deck',
]);
// Localized multi-material clusters: keep all placements in one centroid tile so a 13-material building set isn't split across tile borders.
const unifiedClusterAssets = new Set<AssetId>([
  'market-salmon','market-stall','market-canopy','market-cart','flower-bed',
  'plaza-railing','summit-rail','summit-steps','west-rail','east-rail','west-post','east-post',
  'dock-post','dock-rope','sailboat','parasol',
]);
const noShadowAssets = new Set<AssetId>([
  'daisy','lavender','hydrangea','shrub','flower-pot','flower-bed',
  'plaza-steps','summit-steps','dock-deck','dock-rope','west-rail','east-rail',
  'shore-rock','plaza-railing','summit-rail','dock-post','market-sign','west-post','east-post','village-fence',
]);
const coarseNoShadowAssets = new Set<AssetId>([
  'bench','lamp','cliff-rock','market-cart','village-cart',
]);
const clutterAssets = new Set<AssetId>([
  'daisy','lavender','hydrangea','shrub','flower-pot','flower-bed','bench',
  'village-fence','plaza-railing','summit-rail','plaza-steps','summit-steps',
  'shore-rock','cliff-rock','dock-post','dock-rope','dock-deck',
  'east-post','west-post','east-rail','west-rail',
  'pine','green-tree','gold-tree','pink-tree','palm',
  'market-stall','market-canopy','lamp','parasol','sailboat','village-cart',
]);
const instancedOfficialAssets = new Set<AssetId>([
  'daisy','lavender','hydrangea','shrub','flower-pot','flower-bed','bench',
  'village-fence','plaza-railing','summit-rail','summit-steps','dock-post','dock-rope','dock-deck',
  'east-post','west-post','east-rail','west-rail',
  'pine','green-tree','gold-tree','pink-tree','palm','lamp','parasol','market-stall',
  'market-salmon','market-canopy','market-cart','sailboat',
  'cottage-moss','cottage-clay','cottage-clay-annex','cottage-teal',
  'harbour-house-a','harbour-house-b','harbour-house-c','wish-lantern',
]);
const reflectAssets = new Set<AssetId>(['crescent','fountain','observatory','waterfall']);
const secondaryPbrMaps = ['normalMap','roughnessMap','metalnessMap','aoMap','bumpMap','displacementMap'] as const;
function resizeTexture(tex:T.Texture, maxDim:number) {
  // One atlas serves the whole harbour; at a single model's budget its cells would blur.
  if(tex.userData.sharedAtlas)maxDim=maxDim<=192?512:maxDim<=256?1024:2048;
  if(!tex.source.dataReady)return;
  const img=tex.image as { width?:number; height?:number }|undefined;
  const w=img?.width??0, h=img?.height??0;
  if(w<=maxDim && h<=maxDim)return;
  const scale=maxDim/Math.max(w,h), nw=Math.max(64,Math.round(w*scale)), nh=Math.max(64,Math.round(h*scale));
  const canvas=document.createElement('canvas');
  canvas.width=nw;canvas.height=nh;
  const ctx=canvas.getContext('2d');
  if(ctx){
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(img as CanvasImageSource,0,0,nw,nh);
    markResizedPicture(canvas);
    tex.image=canvas;
    tex.needsUpdate=true;
  }
}
export function capModelTextures(root:T.Object3D, maxDim:number, stripSecondary=false, anisotropy=4) {
  const seen=new Set<T.Texture>();
  root.traverse(node=>{
    if(!(node instanceof T.Mesh))return;
    for(const mat of Array.isArray(node.material)?node.material:[node.material]){
      if(!mat)continue;
      if(stripSecondary){
        const std=mat as T.MeshStandardMaterial;
        for(const key of secondaryPbrMaps){
          const map=std[key] as T.Texture|null|undefined;
          if(!map)continue;
          if(key==='metalnessMap' && typeof std.metalness==='number' && std.metalness>.35)std.metalness=.15;
          if(key==='roughnessMap' && typeof std.roughness==='number' && std.roughness<.45)std.roughness=.85;
          map.dispose();
          (std as unknown as Record<string,unknown>)[key]=null;
          mat.needsUpdate=true;
        }
      }
      for(const val of Object.values(mat)){
        if(!(val instanceof T.Texture)||!val.source.dataReady||seen.has(val))continue;
        seen.add(val);
        resizeTexture(val,maxDim);
        if(val.generateMipmaps!==false){
          val.anisotropy=Math.max(val.anisotropy||1,anisotropy);
          val.minFilter=T.LinearMipmapLinearFilter;
          val.needsUpdate=true;
        }
      }
    }
  });
}
export function capArtTextures(art:ArtMaterials, maxDim:number) {
  for(const tex of Object.values(art))if(tex)resizeTexture(tex,maxDim);
}

function plazaStonework(boxes:IslandCollider[], plants:Placement[], phoneDevice=false) {
  const stonework=new T.Group();
  const color=new T.MeshStandardMaterial({color:0xf2d1ae,roughness:.86});
  const blocks=new T.InstancedMesh(new T.BoxGeometry(1.02,.49,.55),color,154);
  const transform=new T.Object3D();
  let count=0;
  for(const radius of [22.6,24.65])for(let i=0;i<80;i++){
    const a=i/80*Math.PI*2;
    if(Math.abs(a-Math.PI*.5)<.153)continue;
    const x=121+Math.cos(a)*radius,z=88+Math.sin(a)*radius;
    transform.position.set(x,terrain(x,z).y-.204,z);
    transform.rotation.y=-a-Math.PI/2;
    transform.scale.set(radius*Math.PI*2/80/.99,1,1);transform.updateMatrix();
    if(count>=blocks.count)break;
    blocks.setMatrixAt(count++,transform.matrix);
  }
  blocks.count=count;blocks.receiveShadow=true;blocks.castShadow=false;
  stonework.add(blocks);
  // Low curved retaining beds flank the wide southern steps (merged by material to minimize draw calls).
  const top=new T.MeshStandardMaterial({color:0xffe4b9,roughness:.85});
  const fill=new T.MeshStandardMaterial({color:0x453827,roughness:.98,side:T.DoubleSide});
  const wallMat=new T.MeshStandardMaterial({color:0xe4b992,side:T.DoubleSide,roughness:.91});
  const soilGeos:T.BufferGeometry[]=[], lipGeos:T.BufferGeometry[]=[], wallGeos:T.BufferGeometry[]=[];
  for(const side of [-1,1]){
    const path:number[]=[], indices:number[]=[], profiles:T.Vector3[][]=[[],[]];
    const count=28;
    for(let i=0;i<=count;i++){
      const angle=side*(.31+i*.038);
      for(const [j,r] of [23.7,25.6].entries()){
        const x=121+Math.sin(angle)*r,z=88+Math.cos(angle)*r,y=terrain(x,z).y+.44;
        path.push(x,y-.04,z);profiles[j].push(new T.Vector3(x,y,z));
      }
      if(i<count)indices.push(i*2,i*2+2,i*2+1,i*2+1,i*2+2,i*2+3);
      if(i>0){
        const middle=angle-side*.019,r=24.65;
        const x=121+Math.sin(middle)*r,z=88+Math.cos(middle)*r;
        const edges=[...profiles[0].slice(-2),...profiles[1].slice(-2)];
        const bottom=Math.min(...edges.map(p=>p.y))-.61, top=Math.max(...edges.map(p=>p.y))+.14;
        const bedTop=top+1.15;
        boxes.push({x,y:(bedTop+bottom)*.5,z,w:r*.038+.083,h:bedTop-bottom,d:2.18,yaw:middle,noCamera:true});
        for(const [row,plantRadius] of [24.12,25.07].entries()) {
          if(phoneDevice && (i+row)%3!==0)continue;
          const a=middle+Math.sin(i*2.4+row)*.010;
          const px=121+Math.sin(a)*plantRadius,pz=88+Math.cos(a)*plantRadius;
          if(objects.some(o=>(ASSETS[o.id] as Asset).collision==='trunk'&&Math.hypot(o.x-px,o.z-pz)<1.25))continue;
          const inner=(profiles[0][i-1].y+profiles[0][i].y)*.5, outer=(profiles[1][i-1].y+profiles[1][i].y)*.5;
          const y=T.MathUtils.lerp(inner,outer,(plantRadius-23.7)/1.9)-.035;
          plants.push({id:(i+row)%4===0?'daisy':(i+row)%3===0?'lavender':'hydrangea',x:px,y,z:pz,yaw:i*2.4,scale:.88+((i+row)%5)*.092});
        }
      }
    }
    const soil=new T.BufferGeometry();
    soil.setAttribute('position',new T.Float32BufferAttribute(path,3));soil.setIndex(indices);soil.computeVertexNormals();
    soilGeos.push(normalizeForMerge(soil));soil.dispose();
    for(const profile of profiles){
      const lipG=new T.TubeGeometry(new T.CatmullRomCurve3(profile),44,.15,8);
      lipGeos.push(normalizeForMerge(lipG));lipG.dispose();
      const verts=profile.flatMap(p=>[p.x,p.y-.08,p.z,p.x,p.y-.52,p.z]);
      const wall=new T.BufferGeometry();wall.setAttribute('position',new T.Float32BufferAttribute(verts,3));
      wall.setIndex(indices);wall.computeVertexNormals();
      wallGeos.push(normalizeForMerge(wall));wall.dispose();
    }
    for(const i of [0,count]) {
      const points=profiles.map(row=>row[i]);
      for(const p of points){
        const finial=new T.SphereGeometry(.155,12,8).translate(p.x,p.y,p.z);
        lipGeos.push(normalizeForMerge(finial));finial.dispose();
      }
      const cap=new T.BufferGeometry();
      cap.setAttribute('position',new T.Float32BufferAttribute(points.flatMap(p=>[p.x,p.y,p.z,p.x,p.y-.52,p.z]),3));
      cap.setIndex([0,1,2,2,1,3]);cap.computeVertexNormals();
      wallGeos.push(normalizeForMerge(cap));cap.dispose();
      const endLip=new T.TubeGeometry(new T.LineCurve3(points[0],points[1]),2,.15,8);
      lipGeos.push(normalizeForMerge(endLip));endLip.dispose();
    }
  }
  const addMerged=(geos:T.BufferGeometry[],mat:T.Material,name:string,cast:boolean)=>{
    const merged=mergeGeometries(geos,false);geos.forEach(g=>g.dispose());
    if(!merged)return;
    const m=new T.Mesh(merged,mat);m.name=name;m.castShadow=cast;m.receiveShadow=true;stonework.add(m);
  };
  // Kerbs and planter walls weather like any other stone of the town.
  color.name='Kerb limestone';top.name='Planter lip limestone';wallMat.name='Planter wall stone';
  addMerged(soilGeos,fill,'plaza-bed-soil',false);
  addMerged(lipGeos,top,'plaza-bed-lip',!phoneDevice);
  addMerged(wallGeos,wallMat,'plaza-bed-wall',false);
  return stonework;
}

function solidModelPart(root:T.Object3D, placement:T.Matrix4) {
  const positions:number[]=[], indices:number[]=[];
  const matrix=new T.Matrix4(), point=new T.Vector3();
  root.traverse(node=>{
    if(!(node instanceof T.Mesh))return;
    matrix.multiplyMatrices(placement,node.matrixWorld);
    const attribute=node.geometry.getAttribute('position'), index=node.geometry.index;
    const offset=positions.length/3;
    for(let i=0;i<attribute.count;i++){
      point.fromBufferAttribute(attribute,i).applyMatrix4(matrix);positions.push(point.x,point.y,point.z);
    }
    for(let i=0;i<(index?.count??attribute.count);i++)indices.push(offset+(index?index.getX(i):i));
  });
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setIndex(indices);
  return geometry;
}

// The imported platform has incomplete risers. Build closed courses after
// extracting the original walk ramp, so animation and contact stay unchanged.
function faceGazebo(platform:T.Mesh,grain:T.Texture){
  const xyz:number[]=[],colors:number[]=[],index:number[]=[],tint=new T.Color();
  const cuts=96;
  function course(r:number,h:number,r2:number,h2:number,paint:number,shade:number,joints=false){
    for(let i=0;i<cuts;i++){
      const n=xyz.length/3;
      const a=i*Math.PI*2/cuts,b=(i+1)*Math.PI*2/cuts;
      const warm=1+.048*Math.sin(Math.floor(i/3)*47.7);
      function point(t:number,d:number,y:number,value:number){
        xyz.push(Math.sin(t)*d,y,Math.cos(t)*d);
        tint.setHex(paint).multiplyScalar(value*warm).toArray(colors,colors.length);
      }
      point(a,r,h,joints&&i%3===0?shade*.81:shade);
      point(b,r,h,shade);point(b,r2,h2,1);point(a,r2,h2,1);
      index.push(n,n+1,n+2);
      if(r2>0)index.push(n,n+2,n+3);
    }
  }
  const radii=[2.75,2.60,2.46,2.30];
  radii.forEach((r,i)=>{
    const y=(i+1)*.075;
    course(r,y-(i?.075:.22),r,y-.012,0xe3cba6,.66,true);
    course(r,y-.012,r-.014,y,0xffebc6,.89);
    course(r-.014,y,radii[i+1]??2.03,y,0xefdaba,.96,true);
  });
  course(2.03,.30,2,.30,0xb88243,1);
  course(2,.30,1.84,.30,0x488d87,.84,true);
  course(1.84,.30,1.805,.30,0xd7a35b,1);
  course(1.805,.30,0,.30,0xf0dfc4,1);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(index);g.computeVertexNormals();
  platform.geometry.dispose();
  platform.geometry=g;
  platform.material=new T.MeshStandardMaterial({name:'Pavilion limestone',roughness:.87,vertexColors:true});
  weather(platform,grain);
}

function gazeboFloor(geometry:T.BufferGeometry,x:number,z:number) {
  const vertices=geometry.getAttribute('position'), levels=new Map<number,{y:number;radius:number}>();
  for(let i=0;i<vertices.count;i++){
    const y=vertices.getY(i),key=Math.round(y*10000);
    const radius=Math.hypot(vertices.getX(i)-x,vertices.getZ(i)-z);
    levels.set(key,{y,radius:Math.max(radius,levels.get(key)?.radius??0)});
  }
  return gazeboRamp([...levels.values()].sort((a,b)=>a.y-b.y),x,z);
}

function gazeboRamp(rows:{y:number;radius:number}[],x:number,z:number) {
  const bottom=rows[0],top=rows[rows.length-1], count=64;
  const positions:number[]=[],indices:number[]=[];
  // A shallow collision bevel spans the visible stone treads. The thinner
  // individually modelled nosings otherwise catch a capsule in their seams.
  for(let i=0;i<count;i++){
    const a=i/count*Math.PI*2,c=Math.cos(a),s=Math.sin(a);
    positions.push(x+c*(bottom.radius+.055),bottom.y-.03,z+s*(bottom.radius+.055),x+c*top.radius,top.y,z+s*top.radius);
    const j=(i+1)%count*2,k=i*2;
    indices.push(k,k+1,j,j,k+1,j+1,count*2,j+1,k+1);
  }
  positions.push(x,top.y,z);
  const ramp=new T.BufferGeometry();
  ramp.setAttribute('position',new T.Float32BufferAttribute(positions,3));ramp.setIndex(indices);
  return {ramp,steps:rows.slice(1).reverse(),x,z};
}

function islandBanners() {
  const group=new T.Group();
  const bronze=new T.MeshStandardMaterial({color:0x927547,metalness:.22,roughness:.55});
  const gilt=new T.MeshStandardMaterial({color:0xf5c871,metalness:.12,roughness:.52});
  const cloth=[0x4aacd1,0x65b2dc,0xeeb557].map(color=>new T.MeshStandardMaterial({color,side:T.DoubleSide,roughness:.84}));
  const byMat=new Map<T.Material,T.BufferGeometry[]>();
  const push=(mat:T.Material,geo:T.BufferGeometry,parent:T.Matrix4,lx=0,ly=0,lz=0,rz=0)=>{
    const g=normalizeForMerge(geo);
    geo.dispose();
    if(rz)g.rotateZ(rz);
    if(lx||ly||lz)g.translate(lx,ly,lz);
    g.applyMatrix4(parent);
    const list=byMat.get(mat)??[];list.push(g);byMat.set(mat,list);
  };
  const root=new T.Object3D();
  for(const [x,z,bearing] of [[106.7,73.4,.24],[135.2,74.0,-.24],[213.4,110.2,.12]]) {
    const harbor=x>200, h=harbor?5.8:4.75;
    root.position.set(x,harbor?1.59:terrain(x,z).y,z);root.rotation.set(0,bearing,0);root.updateMatrix();
    push(bronze,new T.CylinderGeometry(.054,.086,h,10),root.matrix,0,h*.5,0);
    push(bronze,new T.CylinderGeometry(.19,.24,.2,10),root.matrix,0,.1,0);
    push(gilt,new T.SphereGeometry(.122,10,7),root.matrix,0,h+.035,0);
    const banners=harbor?[{color:2,base:h-.26},{color:1,base:h-1.27}]:[{color:0,base:h-.35}];
    for(const {color,base} of banners){
      const width=harbor?2.05:1.46,length=harbor?.72:1.92;
      const patch=new T.PlaneGeometry(width,length,16,6);
      const points=patch.getAttribute('position');
      for(let i=0;i<points.count;i++){
        const px=points.getX(i),py=points.getY(i),u=px/width+.5,v=py/length+.5;
        points.setXYZ(i,px+width*.5+.11,py+(harbor?.30*u*Math.sin(u*6.3):.35*(1-v)*Math.abs(2*u-1)),.20*u*Math.sin(u*7.8-v*1.55));
      }
      patch.computeVertexNormals();
      push(cloth[color],patch,root.matrix,0,base-length*.5,0);
      if(harbor)continue;
      push(gilt,new T.CylinderGeometry(.034,.034,width+.20,8).rotateZ(Math.PI/2),root.matrix,width*.5+.11,base+.04,0);
      push(gilt,new T.TorusGeometry(.24,.027,6,20,Math.PI*1.40),root.matrix,.78,base-.78,.127,Math.PI*.38);
    }
  }
  for(const [mat,geos] of byMat){
    const merged=mergeGeometries(geos,false);geos.forEach(g=>g.dispose());
    if(!merged)continue;
    const m=new T.Mesh(merged,mat);m.name='island-banners';m.castShadow=true;group.add(m);
  }
  return group;
}

function lagoonBotanics() {
  const plants=new T.Group(),leaf=new T.Shape();
  const r=.61;
  leaf.moveTo(.13,0);
  for(let i=0;i<=30;i++){
    const a=.37+i*(Math.PI*2-.74)/30;
    leaf.lineTo(Math.cos(a)*r,Math.sin(a)*r);
  }
  leaf.closePath();
  const blade=new T.ShapeGeometry(leaf).rotateX(-Math.PI/2);
  const pink=new T.SphereGeometry(.20,9,5);
  const padMat=new T.MeshStandardMaterial({color:0xffffff,roughness:.89,side:T.DoubleSide});
  const petalMat=new T.MeshStandardMaterial({color:0xffffff,roughness:.75});
  const centre=new T.SphereGeometry(.09,10,6),pollen=new T.MeshStandardMaterial({color:0xfacc69,roughness:.9});
  const padShades=[0x80ae47,0x6d9b42,0x92bd54,0x749742].map(c=>new T.Color(c));
  const petalShades=[0xef9db1,0xe588b0,0xf9b9c4].map(c=>new T.Color(c));
  const padMatrices:T.Matrix4[]=[], padColors:T.Color[]=[];
  const budMatrices:T.Matrix4[]=[];
  const petalMatrices:T.Matrix4[]=[], petalColors:T.Color[]=[];
  const pose=new T.Object3D();
  for(const [gx,gz] of [[59,124],[56,128],[67,130],[62,135],[53,136]])for(let i=0;i<6;i++){
    const a=i*2.399,rad=.56+i*.47,x=gx+Math.sin(a)*rad,z=gz+Math.cos(a)*rad;
    if(shore(x,z)>-.4)continue;
    pose.position.set(x,.046+i*.002,z);pose.rotation.set(0,a,0);pose.scale.setScalar(.57+(i%4)*.21);pose.updateMatrix();
    padMatrices.push(pose.matrix.clone());padColors.push(padShades[i%4]);
    if(i%3!==0)continue;
    pose.position.set(x,.19,z);pose.rotation.set(0,0,0);pose.scale.setScalar(1);pose.updateMatrix();
    budMatrices.push(pose.matrix.clone());
    for(let j=0;j<7;j++){
      const angle=j*Math.PI*2/7;
      pose.position.set(x+Math.sin(angle)*.12,.135,z+Math.cos(angle)*.12);
      pose.scale.set(.37,.28,.8);pose.rotation.set(.33,angle,0,'YXZ');pose.updateMatrix();
      petalMatrices.push(pose.matrix.clone());petalColors.push(petalShades[j%3]);
    }
  }
  if(padMatrices.length){
    const pads=new T.InstancedMesh(blade,padMat,padMatrices.length);
    padMatrices.forEach((m,i)=>{pads.setMatrixAt(i,m);pads.setColorAt(i,padColors[i]);});
    pads.computeBoundingSphere();plants.add(pads);
  }
  if(budMatrices.length){
    const buds=new T.InstancedMesh(centre,pollen,budMatrices.length);
    budMatrices.forEach((m,i)=>buds.setMatrixAt(i,m));
    buds.computeBoundingSphere();plants.add(buds);
  }
  if(petalMatrices.length){
    const petals=new T.InstancedMesh(pink,petalMat,petalMatrices.length);
    petalMatrices.forEach((m,i)=>{petals.setMatrixAt(i,m);petals.setColorAt(i,petalColors[i]);});
    petals.computeBoundingSphere();plants.add(petals);
  }
  return plants;
}

function cottageWalkways() {
  const geometry=new T.CylinderGeometry(.35,.41,.065,8);
  const stepsPerHouse=6;
  const stones=new T.InstancedMesh(geometry,new T.MeshStandardMaterial({name:'Stepping stone',color:0xe8d4b2,roughness:.93}),cottagePlots.length*stepsPerHouse);
  const pose=new T.Object3D();
  let count=0;
  for(const cottage of cottagePlots) {
    const depth=ASSETS[cottage.id].size[1]*cottage.scale*cottage.stretch[2];
    for(let i=0;i<stepsPerHouse;i++){
      const [x,z]=cottageLocation(cottage,Math.sin(i*.65)*.14,depth*.54+.74+i*.78);
      const road=nearestTrail(x,z,false);
      if(shore(x,z)<1.4 || road.distance<road.trail.width*.48+.32)break;
      pose.position.set(x,terrain(x,z).y+.014,z);
      pose.rotation.y=cottage.yaw+i*.28;
      pose.scale.set(1.06-(i%2)*.10,1,.84+(i%3)*.06);
      pose.updateMatrix();stones.setMatrixAt(count++,pose.matrix);
    }
  }
  stones.count=count;stones.receiveShadow=true;stones.castShadow=false;
  return stones;
}

export function lighting(scene:T.Scene) {
  scene.background=new T.Color(0xc2e7ff);
  scene.fog=new T.FogExp2(0xa4d6ff,.0062);
  const hemi=new T.HemisphereLight(0x9cc8ff,0x7c90b8,1.48);
  hemi.layers.enable(REFLECT_LAYER);hemi.layers.enable(SHARP_LAYER);
  scene.add(hemi);
  const sun=new T.DirectionalLight(0xfff0cc,3.05);
  sun.layers.enable(REFLECT_LAYER);sun.layers.enable(SHARP_LAYER);
  sun.castShadow=true;
  // Wide 64m near-shadow frustum (128m coverage) at 2048x2048 paired with circular radial feathering
  // (45m..59m round the pet, see genshin-npr.ts) and light-space texel snapping delivers Genshin-grade crispness with ZERO hard box edge!
  Object.assign(sun.shadow.camera,{left:-64,right:64,top:64,bottom:-64,near:1,far:180});
  sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.00018;sun.shadow.normalBias=.042;
  scene.add(sun,sun.target);
  return sun;
}
/**
 * Approved rock variants share one atlas and a single material. Batch
 * each silhouette per visibility tile without dropping the baked textures.
 */
const treeFoliageAssets = new Set<AssetId>(['pink-tree','green-tree','gold-tree','pine','palm']);
function lightWindows(model:T.Object3D){
  model.traverse(node=>{
    if(!(node instanceof T.Mesh))return;
    for(const mat of Array.isArray(node.material)?node.material:[node.material]){
      if(!(mat instanceof T.MeshStandardMaterial)||mat.userData.windowLight)continue;
      const lamp=/opal globe|lanternglow/i.test(mat.name);
      const moon=/satin cast gold|polished gilded lip/i.test(mat.name);
      if(!lamp&&!moon&&!/glass|window|pane/i.test(mat.name))continue;
      mat.userData.windowLight=true;
      const base=mat.onBeforeCompile, key=mat.customProgramCacheKey();
      mat.onBeforeCompile=(shader,renderer)=>{
        base.call(mat,shader,renderer);
        shader.uniforms.evening=SEA_VIEW.dusk;
        shader.uniforms.nightDepth=SEA_VIEW.dark;
        shader.fragmentShader=shader.fragmentShader
          .replace('#include <common>','#include <common>\nuniform float evening,nightDepth;')
          .replace('#include <opaque_fragment>',`${moon
            ? `float moonRim=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),1.9);
               float moonSpec=pow(max(0.,dot(reflect(-normalize(vViewPosition),normal),normalize(vec3(-.63,.28,.295)))),14.);
               outgoingLight+=vec3(1.32,.74,.20)*evening*(.34+.82*moonRim+.55*moonSpec)+vec3(1.05,.66,.24)*nightDepth*(.42+.45*moonRim);`
            : `outgoingLight+=vec3(1.05,.58,.17)*(nightDepth*1.10+evening*.96)*${lamp?'1.85':'1.08'};`}
            #include <opaque_fragment>`);
      };
      mat.customProgramCacheKey=()=>key+'|window-'+(lamp?'lamp':moon?'moon':'glass');
    }
  });
}
function enhanceFoliageMaterial(material:T.Material, clock:{value:number}) {
  if(!(material instanceof T.MeshStandardMaterial) || material.userData.foliageEnhanced)return;
  material.userData.foliageEnhanced=true;
  material.side=T.DoubleSide;
  if(material.transparent || material.alphaTest>0){
    // Convert alpha-blended tree foliage cards to alpha-cutout with depthWrite so
    // closer canopies cleanly occlude farther trees with zero Z-sorting bleed-through.
    material.transparent=false;
    material.depthWrite=true;
    material.alphaTest=Math.max(material.alphaTest,.42);
  }
  const prevCompile=material.onBeforeCompile;
  material.onBeforeCompile=(shader,renderer)=>{
    prevCompile.call(material,shader,renderer);
    shader.uniforms.treeWind=clock;
    shader.uniforms.nightDepth=SEA_VIEW.dark;
    shader.uniforms.foliageDusk=SEA_VIEW.dusk;
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec3 vFoliageWorld;\nvarying vec3 vFoliageN; varying float crownHeight; uniform float treeWind;\n#ifdef COAST_LITE\nvarying vec3 leafTone;\n#endif')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec4 fwPos=modelMatrix*instanceMatrix*vec4(transformed,1.);
          vFoliageN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*objectNormal);
        #else
          vec4 fwPos=modelMatrix*vec4(transformed,1.);
          vFoliageN=normalize(mat3(modelMatrix)*objectNormal);
        #endif
        vFoliageWorld=fwPos.xyz;
        crownHeight=smoothstep(1.25,5.55,position.y);
        // Break up repeated crown tiers without changing the base of the trunk.
        float crownWarp=sin(fwPos.x*.82+sin(fwPos.z*1.4))+cos(fwPos.z*1.21+fwPos.x*.38);
        transformed.y+=crownHeight*(.225*crownWarp+.092*sin(fwPos.z*3.05+fwPos.y*1.8));
        transformed.xz+=crownHeight*vec2(.14*sin(fwPos.z*.87),.10*cos(fwPos.x));
        float rustle=sin(fwPos.x*1.74+fwPos.z*1.25-treeWind*1.6);
        transformed.x+=.034*rustle+.024*sin(treeWind*.92+fwPos.y);
        transformed.y+=.018*rustle;
        #ifdef COAST_LITE
        {
          // Leaves are small: light worked out at their corners is all a weak card needs.
          vec3 sun=normalize(vec3(-.63,.73,.295)), away=normalize(vFoliageWorld-cameraPosition);
          float leafPatch=sin(vFoliageWorld.x*2.6+vFoliageWorld.z)*sin(vFoliageWorld.y*3.7-vFoliageWorld.z*.65);
          leafTone.x=smoothstep(.34,.66,(dot(vFoliageN,sun)*.5+.5)*.28+(vFoliageN.y*.5+.5)*.22+.50*crownHeight+.108*leafPatch);
          leafTone.y=.12+.16*leafTone.x+.38*pow(clamp(dot(away,sun),0.,1.),2.4);
          leafTone.z=leafTone.x*.55+crownHeight*.45;
        }
        #endif`);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying vec3 vFoliageWorld;\nvarying vec3 vFoliageN; varying float crownHeight; uniform float nightDepth,foliageDusk;\n#ifdef COAST_LITE\nvarying vec3 leafTone;\n#endif')
      .replace('#include <opaque_fragment>',`
        #ifdef COAST_LITE
        vec3 sssCol=diffuseColor.rgb*vec3(1.12,1.05,.96);
        vec3 pigment=mix(sssCol,vec3(.09,.28,.26),.15*(1.-leafTone.x))*mix(vec3(1.),vec3(.11,.19,.34),nightDepth);
        outgoingLight=mix(outgoingLight,pigment*mix(vec3(.38,.62,.92),vec3(1.24,1.12,.84),leafTone.x),.52);
        outgoingLight+=(1.-nightDepth*.94)*sssCol*leafTone.y*mix(vec3(1.,.96,.72),vec3(1.32,.74,.32),foliageDusk);
        outgoingLight*=mix(vec3(.50,.68,.88),vec3(1.18,1.08,.90),leafTone.z);
        #else
        vec3 sssSun=normalize(vec3(-.63,mix(.73,.26,foliageDusk),.295));
        vec3 sssView=normalize(cameraPosition-vFoliageWorld);
        vec3 sssN=normalize(vFoliageN);
        float sssBack=pow(clamp(dot(-sssView,sssSun),0.,1.),2.4);
        float sssWrap=clamp(dot(sssN,sssSun)*.5+.5,0.,1.);
        float sssSky=clamp(sssN.y*.5+.5,0.,1.);
        vec3 sssCol=diffuseColor.rgb*vec3(1.12,1.05,.96);
        // Genshin spherical-crown anime cel foliage: luminous golden-lit crowns vs cool turquoise-periwinkle bellies.
        float foliagePatch=sin(vFoliageWorld.x*2.6+vFoliageWorld.z)*sin(vFoliageWorld.y*3.7-vFoliageWorld.z*.65);
        float rawBand=sssWrap*.28+sssSky*.22+.50*crownHeight+.108*foliagePatch;
        float bank=smoothstep(.34,.64,rawBand);
        float celRim=pow(1.-clamp(abs(dot(sssN,sssView)),0.,1.),2.4)*smoothstep(.15,.85,crownHeight+sssWrap*.4);
        vec3 coolLeaf=mix(vec3(.54,.74,1.02),vec3(.64,.56,.94),foliageDusk);
        vec3 warmLeaf=mix(vec3(1.20,1.10,.86),vec3(1.26,.92,.66),foliageDusk);
        vec3 pigment=mix(sssCol,vec3(.12,.30,.28),.11*(1.-bank))*mix(vec3(1.),vec3(.18,.28,.46),nightDepth);
        outgoingLight=mix(outgoingLight,pigment*mix(coolLeaf,warmLeaf,bank),.50);
        outgoingLight+=(1.-nightDepth*.92)*sssCol*(.12+.14*bank+.36*sssBack)*mix(vec3(1.,.96,.74),vec3(1.20,.78,.42),foliageDusk);
        outgoingLight+=mix(vec3(1.02,.95,.72),vec3(1.24,.78,.42),foliageDusk)*celRim*.20*(1.-nightDepth*.75);
        outgoingLight+=vec3(.18,.32,.60)*celRim*nightDepth*.38;
        outgoingLight*=mix(vec3(.62,.76,.92),vec3(1.15,1.06,.92),bank*.55+crownHeight*.45);
        #endif
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=>'moonbay-foliage-sss-v2';
  material.needsUpdate=true;
}
function normalizeForMerge(geometry:T.BufferGeometry,keepColour=false) {
  const g=geometry.index?geometry.toNonIndexed():geometry.clone();
  for(const key of Object.keys(g.attributes)){
    if(key!=='position'&&key!=='normal'&&key!=='uv'&&!(keepColour&&key==='color'))g.deleteAttribute(key);
  }
  if(!g.getAttribute('normal'))g.computeVertexNormals();
  return g;
}
/** Leaves between the camera and the pet. Cut-out leaves are dropped below a set opacity, so that limit has to come down with it. */
function seeThrough(material:T.Material, opacity:number) {
  const thin=material.clone();
  thin.transparent=true;thin.opacity=opacity;thin.depthWrite=false;thin.forceSinglePass=true;
  thin.alphaTest=material.alphaTest*opacity;
  return thin;
}
function officialInstanceSources(model:T.Object3D, id:AssetId, clock:{value:number}): OfficialPart[] {
  const parts:OfficialPart[]=[];
  const fadeCache=new Map<T.Material,T.Material>();
  const isTree=id!==undefined && treeFoliageAssets.has(id);
  const toFade=(m:T.Material)=>{
    let cached=fadeCache.get(m);
    if(!cached){cached=seeThrough(m,.24);fadeCache.set(m,cached);}
    return cached;
  };
  model.updateMatrixWorld(true);
  const grouped=new Map<T.Material,{canopy:boolean;geos:T.BufferGeometry[]}>();
  const multiMat:OfficialPart[]=[];
  model.traverse(node=>{
    if(!(node instanceof T.Mesh))return;
    let canopy=false;
    for(let cur:T.Object3D|null=node;cur&&cur!==model;cur=cur.parent)if(cur.name==='canopy'){canopy=true;break;}
    if(canopy && isTree){
      for(const m of Array.isArray(node.material)?node.material:[node.material])enhanceFoliageMaterial(m,clock);
    }
    const geometry=node.geometry.clone().applyMatrix4(node.matrixWorld);
    if(Array.isArray(node.material)){
      geometry.computeBoundingBox();
      const box=geometry.boundingBox!;
      multiMat.push({
        geometry,
        material:node.material,
        canopy,
        fadeMaterial:canopy?node.material.map(toFade):undefined,
        localCenter:box.getCenter(new T.Vector3()),
        radius:Math.max(1.4,box.getSize(new T.Vector3()).length()*.28),
      });
      return;
    }
    const bucket=grouped.get(node.material);
    if(bucket && bucket.canopy===canopy){
      bucket.geos.push(geometry);
    } else if(!bucket){
      grouped.set(node.material,{canopy,geos:[geometry]});
    } else {
      geometry.computeBoundingBox();
      const box=geometry.boundingBox!;
      multiMat.push({
        geometry,
        material:node.material,
        canopy,
        fadeMaterial:canopy?toFade(node.material):undefined,
        localCenter:box.getCenter(new T.Vector3()),
        radius:Math.max(1.4,box.getSize(new T.Vector3()).length()*.28),
      });
    }
  });
  for(const [mat,{canopy,geos}] of grouped){
    let geometry:T.BufferGeometry;
    if(geos.length===1){
      geometry=geos[0];
    } else {
      const normalized=geos.map(geo=>normalizeForMerge(geo,true));
      const merged=mergeGeometries(normalized,false);
      normalized.forEach(g=>g.dispose());
      if(merged){
        geos.forEach(g=>g.dispose());
        geometry=merged;
      } else {
        for(const g of geos){
          g.computeBoundingBox();
          const box=g.boundingBox!;
          parts.push({geometry:g,material:mat,canopy,fadeMaterial:canopy?toFade(mat):undefined,localCenter:box.getCenter(new T.Vector3()),radius:Math.max(1.4,box.getSize(new T.Vector3()).length()*.28)});
        }
        continue;
      }
    }
    geometry.computeBoundingBox();
    const box=geometry.boundingBox!;
    const localCenter=box.getCenter(new T.Vector3());
    const radius=Math.max(1.4,box.getSize(new T.Vector3()).length()*.28);
    const fadeMaterial=canopy?toFade(mat):undefined;
    parts.push({geometry,material:mat,canopy,fadeMaterial,localCenter,radius});
  }
  return [...parts,...multiMat];
}

/** The modelled boulders and ledges, each shape weathered once (rock.ts), all in the island's one rock. */
function rockInstanceSources(model:T.Object3D,id:AssetId,rock:T.Material,split:boolean) {
  const parts:T.Mesh[]=[];
  model.updateMatrixWorld(true);
  model.traverse(part=>{if(part instanceof T.Mesh)parts.push(part);});
  if(!parts.length || !parts.every(part=>part.name.startsWith(id+'-')))return;
  // Their own pictures (three each, the relief all but blank) are not needed.
  for(const material of new Set(parts.flatMap(part=>part.material)))for(const value of Object.values(material))if(value instanceof T.Texture)value.dispose();
  return parts.map(part=>({name:part.name,geometry:weatherRock(part.geometry.clone().applyMatrix4(part.matrixWorld),split),material:rock}));
}

function shoreRockBase(p:Placement) {
  const height=p.y??terrain(p.x,p.z).y;
  if(height<=.15)return height;
  const radius=.49*(p.scale??1), shoulder=terrain(p.x,p.z).y;
  const relief=Math.max(...[[radius,0],[-radius,0],[0,radius],[0,-radius]].map(([x,z])=>
    Math.abs(terrain(p.x+x,p.z+z).y-shoulder)));
  // On sloping banks embed the foot far enough to preserve contact downhill.
  return height-Math.min(.18,relief*.37);
}

// Fit protruding bedrock tips to their actual ledges. Anchor coordinates
// remain stable for variant assignment and deterministic vegetation placement.
const cliffShelfFits: Readonly<Record<string,{x:number;z:number;bury:number;width:number;depth:number;turn:number}>>={
  '157:40':{x:158.03,z:39.92,bury:.27,width:.75,depth:.79,turn:-.16},
  '150:58':{x:152,z:57.6,bury:.39,width:.71,depth:.79,turn:.12},
  '201:51.4':{x:200.20,z:50.70,bury:.70,width:.87,depth:.72,turn:.11},
};

function rockPlacement(id:AssetId,p:Placement) {
  const originalY=p.y??terrain(p.x,p.z).y;
  const fit=id==='cliff-rock'?cliffShelfFits[p.x+':'+p.z]:undefined;
  const x=fit?.x??p.x,z=fit?.z??p.z,yaw=p.yaw+(fit?.turn??0);
  const [sx,sy,sz]=p.stretch??[1,1,1];
  const stretch:[number,number,number]=[sx*(fit?.width??1),sy,sz*(fit?.depth??1)];
  const pose={x,y:originalY-(fit?.bury??0),z,yaw,stretch};
  if(id==='shore-rock')return {...pose,y:shoreRockBase(p)};
  if(!p.stretch)return pose;
  const dx=Math.sin(yaw),dz=Math.cos(yaw),reach=1.07*stretch[2]*(p.scale??1);
  const baseExposure=pose.y-terrain(x+dx*reach,z+dz*reach).y;
  if(baseExposure<=.05)return pose;
  // Steep shelves vary by metres across one placement. Embed the exposed
  // ledges and bring their front heels into the convex hillside.
  const inset=Math.min(.82,baseExposure*.46);
  return {...pose,x:x-dx*inset,y:pose.y-Math.min(.55,baseExposure*.38),z:z-dz*inset};
}

type PlacementFit = {from:readonly [number,number];to:readonly [number,number];scale?:number};
const placementFits: Partial<Record<AssetId,readonly PlacementFit[]>>={
  'green-tree':[{from:[121.56,123.74],to:[113.8,126],scale:.86}],
  'gold-tree':[
    {from:[108.43,119.16],to:[100.9,131.2],scale:1.05},
    {from:[126.1,122.1],to:[130.2,124.8],scale:1.42},
    {from:[137.87,114.6],to:[143.9,109.1],scale:.84},
    {from:[149.07,91.01],to:[160.1,83.5],scale:1.08},
  ],
  'pink-tree':[
    {from:[87.85,114.41],to:[77.85,100.41]},
    {from:[103,123],to:[101.8,123.6],scale:1.72},
    {from:[201.37,151.63],to:[187.37,140.63]},
  ],
  'pine':[
    {from:[136,114],to:[132.5,126]},
    {from:[97,119],to:[96.2,120.2]},
    {from:[89,151],to:[88,152]},
    {from:[146.1,136],to:[140.1,135]},
    {from:[173.5,119.5],to:[177.5,118.5]},
    {from:[181,123.8],to:[188,123.8]},
    {from:[182.7,130],to:[192.5,134]},
    {from:[147,40],to:[142,35]},
    {from:[197.11,148.36],to:[201.5,159.4]},
    {from:[161.92,128.26],to:[165.8,138.3]},
    {from:[162.23,133.62],to:[161.2,136.6]},
    {from:[108,123],to:[108.8,123.3]},
  ],
  palm:[
    {from:[196,77],to:[195.8,78.2],scale:1.05},
    {from:[218,76],to:[204.2,62.2]},
  ],
  'market-stall':[
    {from:[96,49],to:[95,52.8]},
    {from:[91.7,42],to:[91.5,43.4]},
  ],
  'market-canopy':[{from:[52,45],to:[52,49.0]}],
  'market-cart':[
    {from:[74,55],to:[75.5,52.2]},
    {from:[86.4,56.6],to:[90.5,56.2]},
  ],
  bench:[
    {from:[102.4,86],to:[107.2,85.5]},
    {from:[104.5,94],to:[107.8,93.2]},
    {from:[105,99],to:[110.6,98]},
    {from:[34,93],to:[40,95]},
    {from:[164.3,152.4],to:[156.2,150.6]},
  ],
  'flower-bed':[
    {from:[112.6,109.5],to:[113,107.6]},
    {from:[129.4,109.5],to:[128.6,104.8]},
  ],
  lamp:[
    {from:[53,122],to:[49,121]},
    {from:[113.65,112],to:[114.28,112.1]},
    {from:[128.35,112],to:[127.72,112.1]},
  ],
};

function assignRockVariants(placements:Placement[],count:number) {
  const groups=Array.from({length:count},()=>[] as Placement[]);
  const assigned=new Map<Placement,number>();
  for(const p of placements) {
    // Favor the silhouette least recently seen in this immediate area.
    const offset=Math.abs(Math.round(19*p.x+13*p.z))%count;
    let winner=offset,best=-1;
    for(let i=0;i<count;i++) {
      const index=(offset+i)%count;
      let nearest=Infinity;
      for(const q of groups[index])nearest=Math.min(nearest,(p.x-q.x)**2+(p.z-q.z)**2);
      if(nearest>best){best=nearest;winner=index;}
    }
    groups[winner].push(p);
    assigned.set(p,winner);
  }
  return assigned;
}

function flattened(root:T.Object3D, canopy:boolean) {
  root.updateMatrixWorld(true);
  const geometries:T.BufferGeometry[]=[];
  root.traverse(child=>{
    if(!(child instanceof T.Mesh))return;
    let twig:T.Object3D|null=child;
    let leafy=false;
    while(twig && twig!==root){if(twig.name==='canopy'){leafy=true;break;}twig=twig.parent;}
    if(leafy!==canopy)return;
    const geometry=child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
    for(const attribute of Object.keys(geometry.attributes)) if(attribute!=='position' && attribute!=='normal' && attribute!=='uv') geometry.deleteAttribute(attribute);
    if(!geometry.getAttribute('normal'))geometry.computeVertexNormals();
    if(!geometry.getAttribute('uv'))geometry.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(geometry.getAttribute('position').count*2),2));
    const source=(Array.isArray(child.material)?child.material[0]:child.material) as T.MeshStandardMaterial;
    const color=source.color??new T.Color(0xffffff), colors=new Float32Array(geometry.getAttribute('position').count*3);
    for(let i=0;i<colors.length;i+=3){colors[i]=color.r;colors[i+1]=color.g;colors[i+2]=color.b;}
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.applyMatrix4(child.matrixWorld);
    geometries.push(geometry);
  });
  const merged=geometries.length ? mergeGeometries(geometries) : null;
  geometries.forEach(g=>g.dispose());
  return merged;
}

type DockPrimitive = { position:Float32Array; normal:Float32Array; uv:Float32Array|null; material:T.Material };
type DockVertex = { u:number; ly:number; s:number; nx:number; ny:number; nz:number; tx:number; ty:number };
function extractDockPrimitives(root:T.Object3D): DockPrimitive[] {
  root.updateMatrixWorld(true);
  const out:DockPrimitive[]=[], nmat=new T.Matrix3();
  root.traverse(child=>{
    if(!(child instanceof T.Mesh))return;
    const g=child.geometry.index?child.geometry.toNonIndexed():child.geometry.clone();
    if(!g.getAttribute('normal'))g.computeVertexNormals();
    g.applyMatrix4(child.matrixWorld);
    nmat.getNormalMatrix(child.matrixWorld);
    const pos=g.getAttribute('position'), norm=g.getAttribute('normal'), uv=g.getAttribute('uv');
    const nArr=new Float32Array(norm.count*3), v=new T.Vector3();
    for(let i=0;i<norm.count;i++){v.fromBufferAttribute(norm,i).applyMatrix3(nmat).normalize();nArr[i*3]=v.x;nArr[i*3+1]=v.y;nArr[i*3+2]=v.z;}
    const mats=Array.isArray(child.material)?child.material:[child.material];
    const groups=g.groups.length&&mats.length>1?g.groups:[{start:0,count:pos.count,materialIndex:0}];
    for(const grp of groups){
      const count=Math.min(grp.count,pos.count-grp.start);
      if(count<=0)continue;
      const pSub=(pos.array as Float32Array).slice(grp.start*3,(grp.start+count)*3);
      const nSub=nArr.slice(grp.start*3,(grp.start+count)*3);
      const uSub=uv?(uv.array as Float32Array).slice(grp.start*2,(grp.start+count)*2):null;
      out.push({position:pSub,normal:nSub,uv:uSub,material:mats[grp.materialIndex??0]});
    }
    g.dispose();
  });
  return out;
}
function clipDockPoly(poly:DockVertex[], dist:(p:DockVertex)=>number): DockVertex[] {
  if(poly.length<3)return [];
  const res:DockVertex[]=[];
  for(let i=0;i<poly.length;i++){
    const a=poly[i], b=poly[(i+1)%poly.length], da=dist(a), db=dist(b);
    const ina=da>=-1e-5, inb=db>=-1e-5;
    if(ina)res.push(a);
    if(ina!==inb){
      const t=da/(da-db);
      res.push({u:a.u+(b.u-a.u)*t,ly:a.ly+(b.ly-a.ly)*t,s:a.s+(b.s-a.s)*t,
        nx:a.nx+(b.nx-a.nx)*t,ny:a.ny+(b.ny-a.ny)*t,nz:a.nz+(b.nz-a.nz)*t,
        tx:a.tx+(b.tx-a.tx)*t,ty:a.ty+(b.ty-a.ty)*t});
    }
  }
  return res.length>=3?res:[];
}
function pickDockWoodPrimitive(primitives:DockPrimitive[]): DockPrimitive {
  return primitives.find(prim=>{
    const {position:p,normal:n}=prim;
    for(let k=0;k<p.length;k+=9)if((n[k+1]+n[k+4]+n[k+7])/3>.96&&(p[k+1]+p[k+4]+p[k+7])/3>.312)return true;
    return false;
  })??primitives[0];
}
function plankCenterUV(prim:DockPrimitive): readonly [number,number,number,number] {
  const {position:p,normal:n,uv}=prim;
  if(!uv)return [.25,.25,.75,.75];
  for(let k=0;k<p.length;k+=9){
    const ny=(n[k+1]+n[k+4]+n[k+7])/3, py=(p[k+1]+p[k+4]+p[k+7])/3;
    if(ny<.96||py<.312)continue;
    const vi=k/3*2;
    const us=[uv[vi],uv[vi+2],uv[vi+4]], vs=[uv[vi+1],uv[vi+3],uv[vi+5]];
    const u0=Math.min(...us), u1=Math.max(...us), v0=Math.min(...vs), v1=Math.max(...vs);
    if(u1-u0<.02&&v1-v0<.02)continue;
    const cu=(us[0]+us[1]+us[2])/3, cv=(vs[0]+vs[1]+vs[2])/3;
    return [cu+(u0-cu)*.45,cv+(v0-cv)*.45,cu+(u1-cu)*.45,cv+(v1-cv)*.45];
  }
  return [.4,.4,.6,.6];
}
function appendMiterSleeper(trailIn:typeof trails[number], trailOut:typeof trails[number], nx:number, nz:number, w:number, edgeVec:readonly[number,number], prim:DockPrimitive, dockBatches:Map<T.Material,T.BufferGeometry[]>) {
  const node=trailIn.b, [ex,ez]=edgeVec, len=Math.hypot(ex,ez);
  const bx=ex/len, bz=ez/len, mx=-bz, mz=bx, hw=.052, bev=.008, top=node.y+.003, bot=node.y-.322;
  const pOut=(trailOut.a===node?trailOut.b:trailOut.a).at, od=Math.hypot(pOut[0]-node.at[0],pOut[1]-node.at[1]);
  let n2x=-(pOut[1]-node.at[1])/od, n2z=(pOut[0]-node.at[0])/od;
  if(n2x*bx+n2z*bz<0){ n2x=-n2x; n2z=-n2z; }
  const inNeg=((trailIn.a.at[0]-node.at[0])*mx+(trailIn.a.at[1]-node.at[1])*mz)<0;
  const nNeg:[number,number]=inNeg?[nx,nz]:[n2x,n2z], nPos:[number,number]=inNeg?[n2x,n2z]:[nx,nz];
  const spanLimits=(nx_:number,nz_:number,o:number): [number,number]=>{
    const dnb=nx_*bx+nz_*bz, dnm=nx_*mx+nz_*mz;
    return [(-w-o*dnm)/dnb,(w-o*dnm)/dnb];
  };
  const [uA,vA,uB,vB]=plankCenterUV(prim);
  const pos:number[]=[], norm:number[]=[], uvs:number[]=[];
  const pt=(o:number,lam:number,y:number): [number,number,number]=>[node.at[0]+lam*bx+o*mx,y,node.at[1]+lam*bz+o*mz];
  const pushTri=(a:[number,number,number],b:[number,number,number],c:[number,number,number],u0:number,v0:number,u1:number,v1:number)=>{
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2], vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
    let nrx=uy*vz-uz*vy, nry=uz*vx-ux*vz, nrz=ux*vy-uy*vx;
    const nl=Math.hypot(nrx,nry,nrz)||1; nrx/=nl; nry/=nl; nrz/=nl;
    pos.push(...a,...b,...c); norm.push(nrx,nry,nrz,nrx,nry,nrz,nrx,nry,nrz); uvs.push(u0,v0,u1,v0,u1,v1);
  };
  const halves: [number,number,[number,number],readonly[number,number][]][]=[
    [-hw,0,nNeg,[[-hw,bot],[0,bot],[0,top],[-hw+bev,top],[-hw,top-bev]]],
    [0,hw,nPos,[[0,bot],[hw,bot],[hw,top-bev],[hw-bev,top],[0,top]]],
  ];
  const yc=.5*(bot+top);
  for(const [oStart,oEnd,[hnx,hnz],ring] of halves){
    for(let i=0;i<ring.length;i++){
      const [o0,y0]=ring[i], [o1,y1]=ring[(i+1)%ring.length];
      if(Math.abs(o0)<1e-6&&Math.abs(o1)<1e-6)continue;
      const [l0m,l0p]=spanLimits(hnx,hnz,o0), [l1m,l1p]=spanLimits(hnx,hnz,o1);
      const a0=pt(o0,l0m,y0), a1=pt(o0,l0p,y0), b1=pt(o1,l1p,y1), b0=pt(o1,l1m,y1);
      pushTri(a0,a1,b1,uA,vA,uB,vB); pushTri(a0,b1,b0,uA,vA,uB,vB);
    }
    const oc=.5*(oStart+oEnd), [lcm,lcp]=spanLimits(hnx,hnz,oc);
    const cm=pt(oc,lcm,yc), cp=pt(oc,lcp,yc);
    for(let i=0;i<ring.length;i++){
      const [o0,y0]=ring[i], [o1,y1]=ring[(i+1)%ring.length];
      const [l0m,l0p]=spanLimits(hnx,hnz,o0), [l1m,l1p]=spanLimits(hnx,hnz,o1);
      pushTri(cm,pt(o1,l1m,y1),pt(o0,l0m,y0),uA,vA,uB,vB);
      pushTri(cp,pt(o0,l0p,y0),pt(o1,l1p,y1),uA,vA,uB,vB);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  const list=dockBatches.get(prim.material)??[];list.push(g);dockBatches.set(prim.material,list);
}
function appendMiteredDockSpan(trail:typeof trails[number], primitives:DockPrimitive[], emittedJoints:Set<object>, dockBatches:Map<T.Material,T.BufferGeometry[]>) {
  const a=trail.a.at, b=trail.b.at, {d,w,tx,tz,nx,nz,aEdge,bEdge}=deckMiter(trail,.03);
  const rx=-nx, rz=-nz, leadA=-(aEdge[0]*tx+aEdge[1]*tz), leadB=-(bEdge[0]*tx+bEdge[1]*tz);
  const sMin=Math.min(0,-Math.abs(leadA)), sMax=Math.max(d,d+Math.abs(leadB));
  const [W,D,H]=ASSETS['dock-deck'].size, halfW=W/2;
  const count=Math.max(1,Math.round((sMax-sMin)/D)), step=(sMax-sMin)/count, sz=step/D;
  for(const src of primitives){
    const outPos:number[]=[], outNorm:number[]=[], outUv:number[]=[];
    const pArr=src.position, nArr=src.normal, uArr=src.uv;
    for(let i=0;i<count;i++){
      const sCenter=sMin+(i+.5)*step;
      for(let k=0;k<pArr.length;k+=9){
        const tri:DockVertex[]=[];
        for(let c=0;c<3;c++){
          const vi=k/3+c;
          tri.push({u:pArr[k+c*3]/halfW,ly:pArr[k+c*3+1],s:sCenter+pArr[k+c*3+2]*sz,
            nx:nArr[k+c*3],ny:nArr[k+c*3+1],nz:nArr[k+c*3+2],
            tx:uArr?uArr[vi*2]:0,ty:uArr?uArr[vi*2+1]:0});
        }
        let clipped=clipDockPoly(tri,v=>v.s-v.u*leadA);
        clipped=clipDockPoly(clipped,v=>d+v.u*leadB-v.s);
        for(let t=1;t+1<clipped.length;t++){
          for(const v of [clipped[0],clipped[t],clipped[t+1]]){
            const den=Math.max(.05,d+v.u*(leadB-leadA));
            const frac=Math.min(1,Math.max(0,(v.s-v.u*leadA)/den));
            const ySurf=trail.a.y+(trail.b.y-trail.a.y)*frac;
            outPos.push(a[0]+v.u*w*rx+v.s*tx, ySurf+(v.ly-H), a[1]+v.u*w*rz+v.s*tz);
            const nl=Math.hypot(v.nx,v.ny,v.nz)||1;
            outNorm.push((v.nx*rx+v.nz*tx)/nl, v.ny/nl, (v.nx*rz+v.nz*tz)/nl);
            outUv.push(v.tx,v.ty);
          }
        }
      }
    }
    if(!outPos.length)continue;
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(outPos,3));
    geo.setAttribute('normal',new T.Float32BufferAttribute(outNorm,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(outUv,2));
    const list=dockBatches.get(src.material)??[];list.push(geo);dockBatches.set(src.material,list);
  }
  const nextTrail=trails.find(t=>t.deck&&t!==trail&&t.surface==='wood'&&(t.a===trail.b||t.b===trail.b));
  if(nextTrail&&!emittedJoints.has(trail.b)&&primitives.length){
    emittedJoints.add(trail.b);
    appendMiterSleeper(trail,nextTrail,nx,nz,w,bEdge,pickDockWoodPrimitive(primitives),dockBatches);
  }
}
export type LoadProgress = { addTotal(n:number):void; step():void };
export function createIslandModelLoader() {
  const loader=new GLTFLoader();
  loader.register(parser=>{parser.textureLoader=new T.TextureLoader(loader.manager);return {name:'Moonbay3dEmbeddedTextures'};});
  return loader;
}
export async function officialModels(
  progress?: LoadProgress,
  load: ModelFetch = (loader,url) => loader.loadAsync(url),
  include: (id: AssetId) => boolean = () => true,
) {
  const loader=createIslandModelLoader();
  const entries = Object.entries(officialGlbUrls).map(([file, url]) =>
    [file.slice('./models/'.length, -4) as AssetId, url] as const,
  ).filter(([id]) => include(id));
  progress?.addTotal(entries.length);
  const models = new Map<AssetId,Appearance>();
  const results=await Promise.allSettled(entries.map(async ([id,url])=>{
    if(!Object.hasOwn(ASSETS,id))throw Error('Unknown Moonbay model '+id);
    const {scene}=await load(loader,url);
    await dressHarbourModel(scene);
    progress?.step();
    // Validate the foundation and roof envelope separately from cantilevered joinery.
    const bbox=new T.Box3(),details=new T.Box3();
    scene.updateMatrixWorld(true);
    for(const root of scene.children)(root.name.startsWith('Seafront')?details:bbox).expandByObject(root);
    const measures=bbox.getSize(new T.Vector3());
    const [w,d,h]=ASSETS[id].size;
    if ((!details.isEmpty()&&!bbox.clone().expandByScalar(1.55).containsBox(details))||Math.abs(measures.x/w-1)>.12 || Math.abs(measures.z/d-1)>.12 || Math.abs(measures.y/h-1)>.12 ||
      Math.abs(bbox.min.y)>.10 || Math.abs(bbox.min.x+bbox.max.x)>.14 || Math.abs(bbox.min.z+bbox.max.z)>.14) {
      disposeGroup(scene);
      throw Error('GLB dimensions or origin do not match the handoff: '+id);
    }
    models.set(id,{model:scene,official:true});
  }));
  const failure=results.find(result=>result.status==='rejected');
  if(failure){models.forEach(({model})=>disposeGroup(model));throw failure.reason;}
  return models;
}

type LowColliderBox = { cx:number; cz:number; w:number; d:number };
function extractLowColliderBox(root:T.Object3D, yMax=1.6): LowColliderBox | null {
  root.updateMatrixWorld(true);
  let minX=Infinity, maxX=-Infinity, minZ=Infinity, maxZ=-Infinity;
  const v=new T.Vector3();
  root.traverse(child=>{
    if(!(child instanceof T.Mesh))return;
    const pos=child.geometry.getAttribute('position');
    if(!pos)return;
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i).applyMatrix4(child.matrixWorld);
      if(v.y>=-.05 && v.y<=yMax){
        if(v.x<minX)minX=v.x; if(v.x>maxX)maxX=v.x;
        if(v.z<minZ)minZ=v.z; if(v.z>maxZ)maxZ=v.z;
      }
    }
  });
  if(!Number.isFinite(minX)||maxX-minX<.05||maxZ-minZ<.05)return null;
  return {cx:(minX+maxX)*.5,cz:(minZ+maxZ)*.5,w:maxX-minX,d:maxZ-minZ};
}
type PlinthFootprint = {
  minX:number; maxX:number; minZ:number; maxZ:number;
  steps?: { minX:number; maxX:number; maxZ:number };
};
function extractPlinthFootprint(root:T.Object3D): PlinthFootprint | null {
  root.updateMatrixWorld(true);
  const xs:number[]=[], zs:number[]=[];
  const v=new T.Vector3();
  let allMinX=Infinity, allMaxX=-Infinity, allMinZ=Infinity;
  root.traverse(child=>{
    if(!(child instanceof T.Mesh))return;
    const pos=child.geometry.getAttribute('position');
    if(!pos)return;
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i).applyMatrix4(child.matrixWorld);
      if(v.y>=-0.03 && v.y<=0.12){
        xs.push(v.x); zs.push(v.z);
        if(v.x<allMinX)allMinX=v.x;
        if(v.x>allMaxX)allMaxX=v.x;
        if(v.z<allMinZ)allMinZ=v.z;
      }
    }
  });
  if(!xs.length || allMaxX-allMinX<.5)return null;
  const centerX=(allMinX+allMaxX)*.5, sideThreshold=(allMaxX-allMinX)*.26;
  let minX=Infinity, maxX=-Infinity, maxZ=-Infinity;
  for(let i=0;i<xs.length;i++){
    if(Math.abs(xs[i]-centerX)>sideThreshold){
      if(xs[i]<minX)minX=xs[i];
      if(xs[i]>maxX)maxX=xs[i];
      if(zs[i]>maxZ)maxZ=zs[i];
    }
  }
  if(!Number.isFinite(maxZ))return null;
  let stepMinX=Infinity, stepMaxX=-Infinity, stepMaxZ=-Infinity;
  for(let i=0;i<xs.length;i++){
    if(zs[i]>maxZ+.05){
      if(xs[i]<stepMinX)stepMinX=xs[i];
      if(xs[i]>stepMaxX)stepMaxX=xs[i];
      if(zs[i]>stepMaxZ)stepMaxZ=zs[i];
    }
  }
  const steps=Number.isFinite(stepMaxZ)&&stepMaxX-stepMinX>.3?{minX:stepMinX,maxX:stepMaxX,maxZ:stepMaxZ}:undefined;
  return {minX,maxX,minZ:allMinZ,maxZ,steps};
}
function minFootprintTerrainY(p:Placement, fp:PlinthFootprint) {
  const sc=p.scale??1, [sx,,sz]=p.stretch??[1,1,1];
  const c=Math.cos(p.yaw), s=Math.sin(p.yaw);
  let minY=Infinity;
  const sample=(lx:number,lz:number)=>{
    const wx=p.x+lx*sx*sc*c+lz*sz*sc*s;
    const wz=p.z-lx*sx*sc*s+lz*sz*sc*c;
    const ty=terrain(wx,wz).y;
    if(ty<minY)minY=ty;
  };
  for(let ix=0;ix<=4;ix++){
    const lx=fp.minX+(fp.maxX-fp.minX)*(ix/4);
    for(let iz=0;iz<=4;iz++){
      const lz=fp.minZ+(fp.maxZ-fp.minZ)*(iz/4);
      sample(lx,lz);
    }
  }
  if(fp.steps){
    for(const lx of [fp.steps.minX,(fp.steps.minX+fp.steps.maxX)*.5,fp.steps.maxX]) sample(lx,fp.steps.maxZ);
  }
  return minY;
}
function createLimestoneMasonryTexture() {
  const size=128, data=new Uint8Array(size*size*4);
  const hash=(x:number,y:number)=>{const n=Math.sin(x*127.1+y*311.7)*43758.5453;return n-Math.floor(n);};
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    const row=y>>5, shift=(row&1)*32;
    const bx=(x+shift)&63, by=y&31;
    const colIdx=((x+shift)>>6)&1;
    const mortar=bx<2||bx>62||by<2||by>30;
    const bevel=by===2||bx===2 ? 10 : (by===30||bx===62 ? -10 : 0);
    const blockTint=(hash(colIdx+row*3.1,row*7.3)-.5)*14;
    const grain=(hash(x,y)-.5)*9;
    const baseR=220, baseG=207, baseB=184;
    const delta=mortar ? -34+grain*.4 : blockTint+bevel+grain;
    const i=(y*size+x)*4;
    data[i]=Math.max(0,Math.min(255,Math.round(baseR+delta)));
    data[i+1]=Math.max(0,Math.min(255,Math.round(baseG+delta*.96)));
    data[i+2]=Math.max(0,Math.min(255,Math.round(baseB+delta*.90)));
    data[i+3]=255;
  }
  const tex=new T.DataTexture(data,size,size,T.RGBAFormat);
  tex.colorSpace=T.SRGBColorSpace;
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.magFilter=T.LinearFilter;
  tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;
  tex.anisotropy=8;
  tex.needsUpdate=true;
  return tex;
}
function buildFoundationGeometry(fp:PlinthFootprint, dropLocal:number, worldScaleX:number, worldScaleY:number, worldScaleZ:number) {
  const pos:number[]=[], norm:number[]=[], uvs:number[]=[], cols:number[]=[];
  const topY=.045, botY=-dropLocal;
  const tileW=1.45, tileH=.92;
  const topCol=[1.0,.995,.985], botCol=[.72,.70,.67];
  const pushBox=(x0:number,x1:number,z0:number,z1:number)=>{
    const wWorld=(x1-x0)*worldScaleX, dWorld=(z1-z0)*worldScaleZ, hWorld=(topY-botY)*worldScaleY;
    const quad=(a:[number,number,number],b:[number,number,number],c:[number,number,number],d:[number,number,number],
      n:[number,number,number],uLen:number,vLen:number)=>{
      const u1=uLen/tileW, v1=vLen/tileH;
      const verts:[number,number,number,number,number,number[]][]=[
        [...a,0,0,botCol],[...b,u1,0,botCol],[...c,u1,v1,topCol],[...d,0,v1,topCol],
      ];
      for(const idx of [0,1,2, 0,2,3]){
        const [vx,vy,vz,uu,vv,col]=verts[idx];
        pos.push(vx,vy,vz);norm.push(...n);uvs.push(uu,vv);cols.push(...col);
      }
    };
    // +Z front, -Z back, +X right, -X left, +Y top cap (closes any open-bottom plinth lip)
    quad([x0,botY,z1],[x1,botY,z1],[x1,topY,z1],[x0,topY,z1],[0,0,1],wWorld,hWorld);
    quad([x1,botY,z0],[x0,botY,z0],[x0,topY,z0],[x1,topY,z0],[0,0,-1],wWorld,hWorld);
    quad([x1,botY,z1],[x1,botY,z0],[x1,topY,z0],[x1,topY,z1],[1,0,0],dWorld,hWorld);
    quad([x0,botY,z0],[x0,botY,z1],[x0,topY,z1],[x0,topY,z0],[-1,0,0],dWorld,hWorld);
    const capVerts:[number,number,number,number,number][]=[
      [x0,topY,z1,0,0],[x1,topY,z1,wWorld/tileW,0],[x1,topY,z0,wWorld/tileW,dWorld/tileW],[x0,topY,z0,0,dWorld/tileW],
    ];
    for(const idx of [0,1,2, 0,2,3]){
      const [vx,vy,vz,uu,vv]=capVerts[idx];
      pos.push(vx,vy,vz);norm.push(0,1,0);uvs.push(uu,vv);cols.push(...topCol);
    }
  };
  const inset=.012;
  pushBox(fp.minX+inset,fp.maxX-inset,fp.minZ+inset,fp.maxZ-inset);
  if(fp.steps){
    pushBox(fp.steps.minX+inset,fp.steps.maxX-inset,fp.maxZ-.08,fp.steps.maxZ-inset);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  geo.setAttribute('color',new T.Float32BufferAttribute(cols,3));
  return geo;
}

/** Piers, rails, stairs and street furniture joined into single meshes. */
const FAR_THINGS=/^(dock-spans|plot-mesh|coastal-understory|stair-rails|stair-balusters|mail-and-market|foundation|walkways|stonework|banners|undergrowth|street)/;
const PROP_RANGE=84;
// The plaza, gardens and stairs are separate from the GLB tiles. From the harbour
// their small details would still submit dozens of draws through the low-tier haze.
const STREET_DETAIL={distance:120};
const SPARE_REACH=[.46,.34,.22] as const;
const SPARE_HOUSES=[.85,.68,.56] as const;
export function createIsland(scene:T.Scene, approved:Map<AssetId,Appearance>, trials:TrialModel[]=[], sculpted=new Map<AssetId,Appearance>(),
  art:ArtMaterials, deferred:ReadonlySet<AssetId>, ground:GroundSet, samples?:GroundSamples) {
  const tier=detectDeviceTier();
  const coarseDevice=tier!=='desktop';
  const phoneDevice=tier==='phone';
  const detail=detailFor(tier);
  // Only moving roots need a transform walk between asset installations.
  const group=new class extends T.Group {
    override updateMatrixWorld(force=false){
      if(force||this.matrixWorldNeedsUpdate){super.updateMatrixWorld(true);return;}
      for(const child of dynamicRoots)if(child.visible)child.updateMatrixWorld();
    }
  }(), litPlots=objects.map(p=>fitOfficialPlacements(p.id,[p])[0]);
  const sky=createSkyDome();
  const {textures,terrainMaterial,atlas}=groundMaterials(art,ground,litPlots,sky.clock);
  // Scenery never moves after it is placed. Composing ~1,200 static matrices every
  // frame was pure overhead, so they are baked once and skipped by the renderer.
  const dynamicRoots=new Set<T.Object3D>(), spinners:T.Object3D[]=[];
  group.matrixAutoUpdate=false;
  const residents:T.Object3D[]=[];
  type Range={distance:number;fades?:boolean};
  const ranges=new WeakMap<T.Object3D,Range>();
  const scenery:{root:T.Object3D;bounds:T.Sphere;range:Range}[]=[];
  /** Hidden for this frame only: props already shrunk or dissolved to nothing, batches with nothing in them. */
  const outside:T.Object3D[]=[];
  /** Left out on a weak device for now; these go and come back through a door (fade.ts), never in one frame. */
  const beyond=new Set<T.Object3D>();
  /** Things swapped for one another by distance: a house and its far likeness. */
  const paired=new Set<T.Object3D>();
  let rangesDirty=true,rangeLift=1,lookJump=true,lookedAt=0;
  // Rebuild only when batches or player position change.
  function updateRanges(){
    outside.length=0;beyond.clear();
    // Seen from the Snow Kingdom the town lies deep in haze, however high one stands: its outline is enough.
    const away=nearX>286,trimmed=reducedScenery||away,lift=away?1.2:rangeLift;
    // Large buildings and the ground keep their silhouettes. At the two most expensive
    // settings for the CPU, shorten ordinary props' ranges as well as their tree detail.
    const props=lift*(away?1:1-.14*sparer);
    for(const thing of afloat())FADES.set(thing,nearX<318,0,lookJump);
    for(const {root,bounds,range} of scenery){
      if(root instanceof T.InstancedMesh){
        if(!root.count){outside.push(root);continue;}
        // drawNearby already compacts fading props. For the skyline use
        // placement origins, shared by the roof, walls and windows.
        if(!trimmed||range.fades)continue;
        const data=root.instanceMatrix.array,limitSq=(range.distance*(range.distance===PROP_RANGE?props:lift))**2;
        let near=false;
        for(let i=0;i<root.count*16;i+=16){
          if((data[i+12]-nearX)**2+(data[i+14]-nearZ)**2<=limitSq){near=true;break;}
        }
        if(!near)beyond.add(root);
      }else if(range.fades){
        const limit=range.distance*cullReach()+4;
        if((bounds.center.x-nearX)**2+(bounds.center.z-nearZ)**2>(limit+bounds.radius)**2)outside.push(root);
      }else if(trimmed){
        // The ground itself stays, or the town would seem to have sunk.
        const limit=range.distance*(range.distance===PROP_RANGE?props:lift)*(away&&root.name.startsWith('terrain')?9:1);
        if((bounds.center.x-nearX)**2+(bounds.center.z-nearZ)**2>(limit+bounds.radius)**2)beyond.add(root);
      }
    }
    rangesDirty=false;
    showLooks();
  }
  /** Every house, batch of trees and stretch of ground as the rules above say: through a door, or at once after a jump. */
  function showLooks(){
    const now=lookJump;lookJump=false;
    for(const house of farHouses){
      for(const part of house.near)FADES.set(part,!house.away&&!beyond.has(part),0,now);
      FADES.set(house.far,house.away&&!beyond.has(house.far),1,now);
    }
    for(const {root,range} of scenery)if(!range.fades&&!paired.has(root))FADES.set(root,!beyond.has(root),0,now);
  }
  /** Things that keep no range of their own, out of sight in the haze from the Snow Kingdom's slopes. */
  let things:T.Object3D[]|undefined;
  function afloat(){
    if(!things&&scenery.length){const ranged=new Set(scenery.map(s=>s.root));things=group.children.filter(o=>FAR_THINGS.test(o.name)&&!ranged.has(o));}
    return things??[];
  }
  const hidden:T.Object3D[]=[];
  const instances=new InstanceView();
  group.add(instances.group);
  // These branches have their own lifetime. Dressing another cottage
  // rebuilds the town batches but must not rebuild the distant scenery.
  const vistas:{root:T.Object3D;view:InstanceView}[]=[];
  function registerVista(root:T.Object3D,kind:'town'|'sky'|'snow'){
    root.updateWorldMatrix(true,true);
    const view=new InstanceView();
    root.traverse(node=>{
      if(node instanceof T.InstancedMesh){
        if(kind==='snow'&&node.name==='snow-firs-far')view.add(node);
        if(kind==='sky'&&(node.parent===root||node.parent?.name==='olympus-garden'))view.add(node);
      }else if(node instanceof T.Mesh&&/^(still|still-afar|misty-isles|coastal-understory|dock-spans|mail-and-market)$/.test(node.name)){
        view.addStatic(node);
      }
    });
    group.add(view.group);
    vistas.push({root,view});
  }
  function hide(node:T.Object3D){
    if(node.visible){node.visible=false;hidden.push(node);}
  }
  const sizes=new WeakMap<T.Object3D,{size:number;scale:number}>(),extent=new T.Box3(),span=new T.Vector3();
  /** How large a thing is across; looked at again when it has been made larger or smaller. */
  function sizeOf(o:T.Object3D){
    const known=sizes.get(o),scale=o.scale.x;
    if(known&&Math.abs(scale-known.scale)<=known.scale*.1)return known.size;
    extent.setFromObject(o);
    const size=extent.isEmpty()?Infinity:extent.getSize(span).length();
    if(size<Infinity)sizes.set(o,{size,scale});
    return size;
  }
  function limitScenery(camera:T.Camera,town?:T.Group,shadows=false){
    const eye=camera.position;
    // Back after a while away (the sea, the map): what changed meanwhile is simply there.
    const time=performance.now();if(time-lookedAt>500){lookJump=true;rangesDirty=true;}lookedAt=time;
    // Small quest props and distant NPCs used to account for dozens of draws even at
    // the lowest setting. Keep the existing generous range when overhead is low.
    const small=reducedScenery?115-16*sparer:coarseDevice?115:175;
    // Dynamic town models have local anchors. World-space pooled effects
    // stay at the origin and manage their own visibility.
    function trim(o:T.Object3D,thing=false){
      const site=o.userData.site as [number,number,number]|undefined,x=site?.[0]??o.position.x,z=site?.[1]??o.position.z;
      if(!x&&!z)return;
      // A tin or a litter bin is gone from a phone's screen long before a house is: at five pixels or so.
      const distance=(eye.x-x)**2+(eye.z-z)**2;
      if(distance<36*36)return;
      const limit=!thing?small:site?Math.min(small,site[2]):coarseDevice||reducedScenery?Math.min(small,Math.max(36,sizeOf(o)*70)):small;
      if(distance>limit*limit)hide(o);
    }
    if(town?.visible&&eye.x>318)hide(town);
    if(town?.visible)for(const child of town.children)if(child.visible)trim(child,true);
    for(const actor of residents)trim(actor);
    if(rangesDirty)updateRanges();
    for(const child of outside)hide(child);
    if(group.visible){
      instances.apply(camera,shadows,hide);
      for(const {root,view} of vistas)if(root.visible&&root.parent?.visible)view.apply(camera,shadows,hide);
    }
  }
  function restoreScenery(){
    instances.restore();
    for(const {view} of vistas)view.restore();
    for(const child of hidden)child.visible=true;
    hidden.length=0;
  }
  let lastChunkX=Infinity, lastChunkZ=Infinity, lastChunkY=0, lastChunkOverview=false;
  function freezeStatic() {
    for(const child of group.children){
      if(dynamicRoots.has(child))continue;
      child.traverse(o=>{if(o.matrixAutoUpdate){o.updateMatrix();o.matrixAutoUpdate=false;o.matrixWorldNeedsUpdate=true;}});
    }
    group.updateMatrixWorld(true);
    instances.clear();
    scenery.length=0;
    const box=new T.Box3();
    group.traverse(root=>{
      if(root instanceof T.InstancedMesh&&root.parent?.name.startsWith('objects-'))instances.add(root);
      const range=ranges.get(root);
      if(range===undefined)return;
      const bounds=new T.Sphere();
      if(!(root instanceof T.InstancedMesh))box.setFromObject(root).getBoundingSphere(bounds);
      scenery.push({root,bounds,range});
    });
    rangesDirty=true;
    for(const store of [skylineTiles,midTiles,detailTiles,structureTiles])for(const tile of store.values())tile.box.setFromObject(tile.group);
    lastChunkX=Infinity;
  }
  const reefs=objects.filter(p=>p.id==='shore-rock' && (p.y??0)<=.13 && shore(p.x,p.z)<1.3)
    .map(p=>[p.x,p.z,1.17*(p.scale??1)*(p.stretch?.[0]??1)] as const);
  const {pieces,edges}=createTerrain(terrainMaterial,samples);
  const water=createWater(art.water,reefs,edges), rock=rockMaterial(ground.cliff), scarps=createScarps(rock);
  // Drawn after whatever stands on it, so hidden ground costs nothing.
  for(const piece of pieces){ranges.set(piece,{distance:135});piece.renderOrder=5;}
  sky.mesh.layers.enable(REFLECT_LAYER);
  const ridges=distantIsles();
  ridges.layers.enable(REFLECT_LAYER);
  const grass=createMeadow(pieces,sky.clock,coarseDevice,litPlots,atlas,detail.grass), meadow=grass.group, orrery=moonLight(sky.clock);
  meadow.add(undergrowth(litPlots,coarseDevice,grass.canPlant,SEA_VIEW.dark));
  meadow.traverse(o=>o.layers.set(CLUTTER_LAYER));
  orrery.traverse(o=>o.layers.enable(REFLECT_LAYER));
  const rain=drizzle(sky.clock,coarseDevice), details=streetDetails(), motes=coastalMotes(sky.clock,coarseDevice);
  const seagulls=createSeagulls(sky.clock,coarseDevice), petals=createFallingPetals(sky.clock,coarseDevice);
  const smoke=createChimneySmoke(sky.clock), sunbeams=createSunbeams(sky.clock,coarseDevice);
  details.layers.set(CLUTTER_LAYER);
  applyGenshinNPR(details,'prop');
  const housing=houseLighting(SEA_VIEW);
  const halos=lampHaze(SEA_VIEW,litPlots);
  group.add(ridges,meadow,orrery,rain,details,halos,motes,seagulls,petals,smoke,sunbeams);
  const pool=fountainPlacement, basinSize=ASSETS.fountain.size;
  const fountain=createFountainWater(pool.x,terrain(pool.x,pool.z).y,pool.z,basinSize[0]*pool.scale,basinSize[2]*pool.scale*pool.stretch[1],{
    reflectLayer:REFLECT_LAYER,
    onReflect:(on)=>sky.setReflectMode(on),
  });
  const waterfall=createWaterfallWater();
  const moon=moonPlacement, [mw,md,mh]=ASSETS.crescent.size.map((size,i)=>size*moon.scale*moon.stretch[i]);
  const moonBounds=new T.Box3(new T.Vector3(moon.x-mw/2,moon.y,moon.z-md/2),new T.Vector3(moon.x+mw/2,moon.y+mh,moon.z+md/2));
  const boxes:IslandCollider[]=[], planterPlants:Placement[]=[], structures=scarps.map(scarp=>scarp.geometry), vegetation:Vegetation[]=[];
  const gazeboFloors:ReturnType<typeof gazeboFloor>[]=[];
  const lagoon=lagoonBotanics(), walkways=cottageWalkways(), stonework=plazaStonework(boxes,planterPlants,phoneDevice), banners=islandBanners();
  for(const made of [stonework,walkways,banners]){weather(made,ground.maps.grain);applyGenshinNPR(made,'arch');}
  if(coarseDevice)walkways.castShadow=false;
  water.layers.set(CLUTTER_LAYER);
  lagoon.traverse(o=>{if(o instanceof T.Mesh)o.layers.set(CLUTTER_LAYER);});
  walkways.layers.set(CLUTTER_LAYER);
  stonework.traverse(o=>{if(o instanceof T.Mesh)o.layers.enable(REFLECT_LAYER);});
  banners.traverse(o=>{if(o instanceof T.Mesh)o.layers.enable(REFLECT_LAYER);});
  group.add(sky.mesh,...pieces,...scarps,water,fountain.group,stonework,lagoon,banners,walkways);
  for(const part of [stonework,lagoon,fountain.group,walkways,...banners.children])ranges.set(part,STREET_DETAIL);
  const officialCanopies: { bounds:T.Box3; meshes:{ mesh:T.Mesh; solid:T.Material|T.Material[]; fade:T.Material|T.Material[] }[] }[]=[];
  const sharedCanopyFade=new Map<T.Material,T.Material>();
  const getCanopyFade=(m:T.Material)=>{
    let cached=sharedCanopyFade.get(m);
    if(!cached){cached=seeThrough(m,.22);sharedCanopyFade.set(m,cached);}
    return cached;
  };
  type Tile = { group:T.Group; x:number; z:number; box:T.Box3 };
  // Distant props dissolve through a 4x4 Bayer screen door over their band and keep their real size (never shrinking
  // into or growing out of the ground). Only the props inside the band are drawn with the door (drawNearby), so a
  // tile GPU keeps its hidden-surface savings on everything nearer.
  const midFade=new T.Vector2(...detail.middle), detailFade=new T.Vector2(...detail.small);
  const structureFade=detail.structure?new T.Vector2(...detail.structure):null;
  const bandOf=(id:AssetId)=>landmarkAssets.has(id)?undefined:structureFade&&stoneworkAssets.has(id)?structureFade
    :skylineAssets.has(id)?undefined:midRangeAssets.has(id)?midFade:detailFade;
  const fadeFocus={value:new T.Vector3(SPAWN[0],0,SPAWN[1])}, fadeReach={value:1};
  const petSight={value:new T.Vector3(0,-1e4,0)};
  const flowering=detailFade.clone();
  const fadeVariants=new Map<T.Material,Map<string,T.Material>>();
  /**
   * `source` drawn for a prop with the `range` band: `door` dissolves it by distance through the screen door; without
   * it the material is the prop's own, but for flowers, which still bow out of the line between camera and pet.
   */
  function fadeVariant(source:T.Material, range:T.Vector2, door:boolean) {
    if(!door&&range!==flowering)return source;
    let byRange=fadeVariants.get(source);
    if(!byRange){byRange=new Map();fadeVariants.set(source,byRange);}
    const kind=(range===flowering?'f':range===midFade?'m':range===detailFade?'d':'s')+(door?'+':'');
    let variant=byRange.get(kind);
    if(variant)return variant;
    const material=source.clone(), base=source.onBeforeCompile, baseKey=source.customProgramCacheKey();
    material.onBeforeCompile=(shader,renderer)=>{
      base.call(material,shader,renderer);
      shader.uniforms.petSight=petSight;
      shader.uniforms.fadeFocus=fadeFocus;shader.uniforms.fadeReach=fadeReach;shader.uniforms.fadeRange={value:range};
      if(range===flowering){shader.uniforms.flowerNight=SEA_VIEW.dark;shader.uniforms.flowerDusk=SEA_VIEW.dusk;}
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform vec3 petSight; uniform vec3 fadeFocus; uniform float fadeReach; uniform vec2 fadeRange;'+(door?'\nvarying float vFadeVis;':''))
        .replace('#include <begin_vertex>',`#include <begin_vertex>
        {
          #ifdef USE_INSTANCING
            vec3 fadeOrigin=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
          #else
            vec3 fadeOrigin=(modelMatrix*vec4(0.,0.,0.,1.)).xyz;
          #endif
          ${range===flowering?`
          vec3 sight=petSight-cameraPosition;
          vec3 delta=fadeOrigin+vec3(0.,.45,0.)-cameraPosition;
          float u=clamp(dot(delta,sight)/max(dot(sight,sight),.01),0.,1.);
          float proximity=length(delta-sight*u);
          transformed.y*=mix(.24,1.,smoothstep(.45,1.18,proximity));`:''}
          float fadeVis=1.-smoothstep(fadeRange.x*fadeReach,fadeRange.y*fadeReach,distance(fadeOrigin.xz,fadeFocus.xz));
          ${door?'vFadeVis=fadeVis;':''}
        }`);
      if(door){
        shader.fragmentShader=shader.fragmentShader
          .replace('#include <common>','#include <common>\nvarying float vFadeVis;\n'+BAYER_DITHER_GLSL)
          .replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
            if(vFadeVis<0.995 && vFadeVis<genshinBayer4(gl_FragCoord.xy)) discard;`);
      }
      if(range===flowering){
        shader.fragmentShader=shader.fragmentShader
          .replace('#include <common>','#include <common>\nuniform float flowerNight,flowerDusk;')
          .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(normal*.48+mat3(viewMatrix)*vec3(0.,1.,0.)*.52);')
          .replace('#include <opaque_fragment>',`
            float fLuma=dot(outgoingLight,vec3(.3,.59,.11));
            outgoingLight=mix(outgoingLight,vec3(fLuma)*vec3(.82,.92,1.12),flowerNight*.42);
            outgoingLight*=mix(vec3(1.),vec3(.50,.60,.78),flowerNight);
            outgoingLight+=diffuseColor.rgb*vec3(.04,.08,.15)*flowerNight;
            outgoingLight+=diffuseColor.rgb*vec3(.14,.08,.03)*flowerDusk;
            #include <opaque_fragment>`);
      }
    };
    material.customProgramCacheKey=()=>baseKey+(door?'|dither-fade':'')+(range===flowering?'|flowers':'');
    byRange.set(kind,material);
    return material;
  }
  /** A non-instanced prop is drawn through the door throughout; batches get a separate band (drawNearby). */
  function fadeWithDistance(object:T.Object3D, range:T.Vector2, door:boolean) {
    object.traverse(node=>{
      if(!(node instanceof T.Mesh))return;
      node.material=Array.isArray(node.material)?node.material.map(m=>fadeVariant(m,range,door)):fadeVariant(node.material,range,door);
    });
  }
  // One batch spans the whole map, so its faraway props are left out of the draw: past the end of their band they
  // have dissolved and would only cost vertices. Those inside the band are moved to `band`, drawn through the door;
  // the rest stay in `mesh` with their own opaque material.
  type FadeBatch = { mesh:T.InstancedMesh; band:T.InstancedMesh; range:T.Vector2; all:Float32Array; colors:Float32Array|null; membership:Uint8Array };
  let fadeBatches:FadeBatch[]=[];
  // Props well outside the view are skipped too, except around the player, where shadows and
  // a quick turn need them. Wide >180° front hemisphere on desktop guarantees zero edge pop-in on fast turns.
  const surround=coarseDevice?42:62, cone=coarseDevice?.12:-.08;
  let aimX=0, aimZ=0, nearX=SPAWN[0], nearZ=SPAWN[1];
  function drawNearby(x:number,z:number,overview:boolean) {
    nearX=x;nearZ=z;rangesDirty=true;
    fadeBatches=fadeBatches.filter(batch=>batch.mesh.parent);
    // The door starts 4 m before the band, as the pet moves up to 2 m between lists and the band eases with height.
    const solidReach=Math.min(reach,fadeReach.value);
    for(const batch of fadeBatches){
      const {mesh,band,all,colors}=batch, total=all.length/16, limit=overview?Infinity:batch.range.y*cullReach()+3;
      const solid=overview?Infinity:Math.max(0,batch.range.x*solidReach-4);
      // Turning away from a caster must not remove its shadow on the next redraw.
      const keep=mesh.castShadow?(coarseDevice?54:66):surround;
      const near=mesh.instanceMatrix.array as Float32Array, far=band.instanceMatrix.array as Float32Array;
      let count=0,banded=0,nearChanged=false,farChanged=false;
      for(let i=0;i<total;i++){
        const at=i*16;
        const dx=all[at+12]-x,dz=all[at+14]-z,away=dx*dx+dz*dz;
        const omit=away>limit*limit||!overview&&away>keep*keep&&dx*aimX+dz*aimZ<cone*Math.sqrt(away);
        const next=omit?0:(!overview&&joinBands||away>solid*solid)?2:1,old=batch.membership[i];
        if(old!==next){
          nearChanged ||= old===1||next===1;
          farChanged ||= old===2||next===2;
          batch.membership[i]=next;
        }
        if(!next)continue;
        // The prefix up to the first membership change is already in the right slots.
        const inBand=next===2,k=inBand?banded++:count++;
        if(!(inBand?farChanged:nearChanged))continue;
        const out=inBand?far:near;
        for(let j=0;j<16;j++)out[k*16+j]=all[at+j];
        if(colors)(inBand?band:mesh).instanceColor!.setXYZ(k,colors[i*3],colors[i*3+1],colors[i*3+2]);
      }
      if(!nearChanged&&!farChanged)continue;
      for(const [m,n,changed] of [[mesh,count,nearChanged],[band,banded,farChanged]] as const){
        if(!changed)continue;
        m.count=n;
        if(!n)continue;
        m.instanceMatrix.clearUpdateRanges();m.instanceMatrix.addUpdateRange(0,n*16);m.instanceMatrix.needsUpdate=true;
        if(m.instanceColor){m.instanceColor.clearUpdateRanges();m.instanceColor.addUpdateRange(0,n*3);m.instanceColor.needsUpdate=true;}
        m.computeBoundingSphere();
      }
    }
  }
  const skylineTiles=new Map<string,Tile>(), midTiles=new Map<string,Tile>(), detailTiles=new Map<string,Tile>(), structureTiles=new Map<string,Tile>();
  const tileFor=(p:Pick<Placement,'x'|'z'>, id:AssetId)=>{
    const range=bandOf(id);
    const isSky=!range;
    const store=isSky?skylineTiles:range===structureFade?structureTiles:range===midFade?midTiles:detailTiles;
    const prefix=isSky?'s:':range===structureFade?'r:':range===midFade?'m:':'d:';
    // Tiles only bound frustum and fade culling now. Larger tiles keep Safari's
    // per-draw cost down: each repeated prop is a few instanced draws island-wide.
    const grove=ASSETS[id].shape==='leaf'||id==='pine';
    // Individual tree culling lets the desktop combine nearby groves without drawing the entire tile.
    const step=grove?CHUNK*(coarseDevice?10:5):isSky?CHUNK*5:CHUNK*16;
    const x=Math.floor(p.x/step)*step,z=Math.floor(p.z/step)*step,key=prefix+step+':'+x+':'+z;
    if(!store.has(key)){const tile=new T.Group();tile.name='objects-'+key;store.set(key,{group:tile,x:x+step*.5,z:z+step*.5,box:new T.Box3()});group.add(tile);}
    return store.get(key)!.group;
  };
  const fadeMaterial=new T.MeshStandardMaterial({vertexColors:true,transparent:true,opacity:.22,depthWrite:false,roughness:.9});
  const solidMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:.86});
  const stoneFaces=new T.MeshStandardMaterial({vertexColors:true,roughness:.92});
  stoneFaces.onBeforeCompile=shader=>{
    shader.uniforms.stoneGrain={value:textures.rock};
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 stonePosition;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        #ifdef USE_INSTANCING
          stonePosition=(instanceMatrix*vec4(transformed,1.)).xyz;
        #else
          stonePosition=transformed;
        #endif`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 stonePosition; uniform sampler2D stoneGrain;')
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec2 stoneUV=vec2(stonePosition.x+stonePosition.z*.65,stonePosition.y)*vec2(.46,.61);
        float mottling=texture2D(stoneGrain,stoneUV).r;
        float layer=sin(stonePosition.y*3.3+sin(stonePosition.x*.44+stonePosition.z*.29)*.87);
        diffuseColor.rgb*=.88+.30*mottling+.041*layer;`);
  };
  const board=new T.MeshStandardMaterial({map:textures.wood,color:0xf7dac1,roughness:.83,side:T.DoubleSide});
  const flagStone=new T.MeshStandardMaterial({map:textures.stone,color:0xffe1b6,roughness:.83});
  const foundationMaterial=new T.MeshStandardMaterial({name:'Foundation stone',map:createLimestoneMasonryTexture(),vertexColors:true,roughness:.90});
  const batch=new Map<AssetId,Placement[]>();
  const usesOfficialMarketSign = approved.has('market-sign') || deferred.has('market-sign');
  const add=(p:Placement)=>{
    const list=batch.get(p.id)??[];list.push(p);batch.set(p.id,list);
  };
  for(const [index,p] of objects.entries()) {
    if(p.id==='market-sign' && !usesOfficialMarketSign && trials.some(trial=>trial.id==='wooden-signpost'))continue;
    if(index>=authoredObjectCount && trials.some(({placement,size})=>
      Math.hypot(p.x-placement.x,p.z-placement.z)<Math.max(size.x,size.z)*.5+ASSETS[p.id].size[0]*(p.scale??1)*.42))continue;
    add(p);
  }
  // Low flower banks at the ends of the plaza walk and under cottage fences.
  for(const side of [-1,1]){
    for(const [i,[dx,z,scale]] of [[3.46,117.7,1.28],[3.04,118.15,1.18],[2.65,118.63,.98],[3.9,117.39,1.46],[3.19,117.46,1.10],[4.24,116.98,1.16],[2.29,119.02,.86],[3.64,118.14,1.04],[4.5,117.25,.81],[4.17,117.54,.86],[3.11,118.49,.8],[2.41,118.33,.69],[2.58,119.03,.77],[3.7,117.23,.89]].entries()){
      const id=(['hydrangea','lavender','daisy','shrub','daisy','lavender','daisy','hydrangea','daisy','hydrangea','shrub','daisy','hydrangea','shrub'] as const)[i];
      add({id,x:121+dx*side,y:4.46-side*.061,z:z+side*.075,scale:scale*.91,yaw:i*2.4+side});
    }
    for(const plot of cottagePlots){
      const depth=ASSETS[plot.id].size[1]*plot.scale*plot.stretch[2]*.5;
      for(let i=0;i<10;i++){
        const [x,z]=cottageLocation(plot,side*(2.95+i*.36),depth+1.05+Math.sin(i*2.4)*.36);
        add({id:(['lavender','shrub','daisy','hydrangea'] as const)[i%4],x,z,scale:.87+.31*Math.cos(i*1.76),yaw:i*2.4});
      }
    }
  }
  for(const o of litPlots){
    if(!['pine','pink-tree','green-tree','gold-tree'].includes(o.id)||o.z<110||o.z>170||o.x<100||o.x>186)continue;
    for(let j=0;j<5;j++){
      const angle=j*2.4+o.x,r=.79+.26*Math.sin(j);
      add({id:j%2?'shrub':j===2?'hydrangea':'daisy',x:o.x+Math.cos(angle)*r,z:o.z+Math.sin(angle)*r,yaw:angle,scale:.83+.17*Math.cos(angle)});
    }
  }
  // Painterly official GLB flower pots & coastal herb/hydrangea clusters bordering Tangerine Market & Starsail Harbour.
  for(const [i,[px,pz]] of [[60.2,67.6],[67.4,67.4],[75.8,67.2],[53.2,60.2],[138.8,236.8],[153.2,236.8],[138.4,254.2],[153.6,254.2]].entries()){
    add({id:'flower-pot',x:px,z:pz,yaw:i*1.3,scale:1.18});
    add({id:i%2?'hydrangea':'lavender',x:px+(i%2?.48:-.48),z:pz+.25,yaw:i*2.1,scale:.95});
  }
  planterPlants.forEach(add);
  function registerTrial({id:trialId,placement,object,size}:TrialModel){
    if(trialId==='wooden-signpost' && usesOfficialMarketSign)return;
    object.traverse(child=>{if(child instanceof T.Mesh){child.layers.set(CLUTTER_LAYER);if(coarseDevice && size.y<=1.45)child.castShadow=false;}});
    applyGenshinNPR(object,placement.source.startsWith('npc_done/')?'actor':'prop');
    group.add(object);dynamicRoots.add(object);
    const {x,z,yaw,collider}=placement;
    if(!collider)return;
    const actor=placement.source.startsWith('npc_done/');
    if(actor)residents.push(object);
    else ranges.set(object,STREET_DETAIL);
    const h=size.y;
    const w=size.x*(actor ? .92 : .96),d=size.z*(actor ? .90 : .96);
    const shape=collider==='round'?'round':undefined;
    const walkable=trialId==='stone-platform';
    const bh=walkable ? h : (trialId==='stone-fountain' ? Math.max(h,2.8) : Math.max(h,1.9));
    const box:IslandCollider={x,z,y:object.position.y+bh/2,yaw,w,h:bh,d,shape,walkable,noCamera:true,dynamic:actor&&placement.wander?trialId:undefined};
    boxes.push(box);
    return box;
  }
  trials.forEach(registerTrial);
  const bySpan=[
    {a:'west-north',b:'west-south',c:'west-crown',id:'west-bridge',rail:'west-rail',post:'west-post'},
    {a:'east-north',b:'east-south',c:'east-crown',id:'east-bridge',rail:'east-rail',post:'east-post'},
  ] as const;
  for(const item of bySpan) {
    const a=nodes[item.a],b=nodes[item.b],c=nodes[item.c];
    const yaw=Math.atan2(b.at[0]-a.at[0],b.at[1]-a.at[1]);
    const span=Math.hypot(a.at[0]-b.at[0],a.at[1]-b.at[1]);
    // Dressed stone bridges anchor slightly below the tide line and align their
    // cornice caps directly beneath the two sloped deck halves.
    const dressed=approved.has(item.id);
    const heightScale=item.id==='west-bridge'?1.19:1.10;
    add({id:item.id,x:(a.at[0]+b.at[0])/2,z:(a.at[1]+b.at[1])/2,y:dressed?-.04:c.y-ASSETS[item.id].size[2]-.25,yaw,
      stretch:[1,dressed?heightScale:1,span/ASSETS[item.id].size[1]]});
  }
  const dockPrimitives=approved.has('dock-deck')?extractDockPrimitives(approved.get('dock-deck')!.model):null;
  const dockJoints=new Set<object>();
  const dockBatches=new Map<T.Material,T.BufferGeometry[]>();
  for(const trail of trails.filter(t=>t.deck)) {
    const a=trail.a.at,b=trail.b.at,dx=b[0]-a[0],dz=b[1]-a[1],distance=Math.hypot(dx,dz);
    const yaw=Math.atan2(dx,dz), nx=-dz/distance,nz=dx/distance;
    const wood=trail.surface==='wood';
    const assembly=wood?null:trail.a.at[0]<90?bySpan[0]:bySpan[1];
    const shape=deckGeometry(trail,.025);structures.push(shape);
    if(wood && dockPrimitives) {
      appendMiteredDockSpan(trail,dockPrimitives,dockJoints,dockBatches);
    } else {
      const paved=new T.Mesh(shape,wood?board:flagStone);paved.receiveShadow=true;group.add(paved);ranges.set(paved,STREET_DETAIL);
      if(wood){const edge=new T.Mesh(dockEdge(shape),board);edge.receiveShadow=true;group.add(edge);ranges.set(edge,STREET_DETAIL);}
    }
    if(wood && dockPrimitives) {
      const {aEdge:pAEdge,bEdge:pBEdge}=deckMiter(trail,-.09);
      const skipStart=trails.some(t=>t.deck&&t.surface==='wood'&&t.b===trail.a);
      for(const side of [-1,1]) {
        const ax=a[0]+pAEdge[0]*side, az=a[1]+pAEdge[1]*side;
        const bx=b[0]+pBEdge[0]*side, bz=b[1]+pBEdge[1]*side;
        const edx=bx-ax, edz=bz-az, edgeLen=Math.hypot(edx,edz);
        const edgeYaw=Math.atan2(edx,edz), nEdge=Math.max(1,Math.round(edgeLen/2.7));
        const rise=trail.b.y-trail.a.y;
        const bayRun=Math.hypot(edgeLen,rise)/nEdge;
        for(let i=0;i<=nEdge;i++) {
          const t=i/nEdge, x=ax+edx*t, z=az+edz*t, y=trail.a.y+rise*t;
          if(!(skipStart && i===0)) add({id:'dock-post',x,z,y:y-.015,yaw:edgeYaw});
          if(i===nEdge)continue;
          const mid=t+.5/nEdge, mX=ax+edx*mid, mZ=az+edz*mid, mY=trail.a.y+rise*mid;
          add({id:'dock-rope',x:mX,z:mZ,y:mY+.49,yaw:edgeYaw-Math.PI/2,
            roll:Math.atan2(rise,edgeLen),stretch:[bayRun/ASSETS['dock-rope'].size[0],1,1]});
          boxes.push({x:mX,y:mY+.92,z:mZ,w:.22,h:1.84,d:edgeLen/nEdge+.12,yaw:edgeYaw,noCamera:true});
        }
      }
      continue;
    }
    const n=Math.ceil(distance/(wood?2.7:2.45));
    for (const side of [-1,1]) {
      const offset=(trail.width/2+.105)*side;
      for(let i=0;i<=n;i++) {
        const t=i/n, x=a[0]+dx*t+nx*offset,z=a[1]+dz*t+nz*offset,y=trailHeight(trail,t);
        if(i===0 || i===n || wood) {
          const crownNode=assembly?nodes[assembly.c]:undefined;
          const dressedPost=!!assembly&&approved.has(assembly.post);
          // Two bridge grades meet at the crown. Use one terminal centered
          // between the two rail axes instead of centering a post per grade.
          if(dressedPost&&crownNode&&i===n&&trail.b===crownNode){
            const other=(trail.a===nodes[assembly.a]?nodes[assembly.b]:nodes[assembly.a]).at;
            const hdx=other[0]-b[0],hdz=other[1]-b[1],length=Math.hypot(hdx,hdz);
            add({id:assembly.post,x:b[0]+(nx-hdz/length)*offset*.5,
              z:b[1]+(nz+hdx/length)*offset*.5,y:y-.067,yaw:yaw*.5+Math.atan2(hdx,hdz)*.5});
          } else if(!(dressedPost&&crownNode&&i===0&&trail.a===crownNode)){
            add({id:assembly?.post??'dock-post',x,z,y:y-(dressedPost?.067:.1),yaw});
          }
        }
        if(i===n)continue;
        const middle=t+.5/n, mX=a[0]+dx*middle+nx*offset,mZ=a[1]+dz*middle+nz*offset,mY=trailHeight(trail,middle);
        const rail=assembly?.rail??'dock-rope';
        if((rail==='west-rail'||rail==='east-rail')&&approved.has(rail)) {
          // The sill follows the exact grade of each deck half and meets its
          // neighbour at the module joint instead of bridging it horizontally.
          const rise=trail.b.y-trail.a.y;
          const run=Math.hypot(distance,rise)/n;
          add({id:rail,x:mX,z:mZ,y:mY-.012,yaw:yaw-Math.PI/2,
            roll:Math.atan2(rise,distance),stretch:[(run-.008)/ASSETS[rail].size[0],1,1]});
        } else add({id:rail,x:mX,z:mZ,y:mY+(wood?.41:.015),yaw:yaw-Math.PI/2});
        boxes.push({x:mX,y:mY+.92,z:mZ,w:.19,h:1.84,d:distance/n+.16,yaw,noCamera:true});
      }
    }
  }
  // One mesh for each stretch of the shore: as one for the whole island its 58,000 triangles were drawn in every view.
  for(const [mat,geos] of dockBatches){
    const stretches=new Map<string,T.BufferGeometry[]>(),middle=new T.Vector3();
    for(const geo of geos){
      geo.computeBoundingBox();geo.boundingBox!.getCenter(middle);
      const key=Math.floor(middle.x/40)+':'+Math.floor(middle.z/40),own=stretches.get(key);
      if(own)own.push(geo);else stretches.set(key,[geo]);
    }
    for(const own of stretches.values()){
      const merged=mergeGeometries(own,false);
      if(!merged)continue;
      const mesh=new T.Mesh(merged,mat);mesh.name='dock-spans';mesh.castShadow=!coarseDevice;mesh.receiveShadow=true;group.add(mesh);
      ranges.set(mesh,STREET_DETAIL);
    }
    geos.forEach(g=>g.dispose());
  }
  const landingStone=new T.MeshStandardMaterial({name:'Landing stone',color:0xf4e2c8,roughness:.86,map:ground.maps.slab[0].clone()});
  const railStone=new T.MeshStandardMaterial({color:0xf4d6b2,roughness:.83});
  // Smooth 16-sided sculpted limestone balusters + rounded finial spheres on rail ends.
  const balusterGeometry=new T.LatheGeometry([
    [.153,0],[.153,.10],[.082,.23],[.122,.37],[.083,.50],[.168,.66],[.168,.72]
  ].map(([r,y])=>new T.Vector2(r,y)),16);
  const landings=new Set<TerrainNode>();
  const balusterOffsets:[number,number,number][]=[];
  const curbMat=new T.MeshStandardMaterial({color:0xd7b69a,side:T.DoubleSide,roughness:.93});
  const curbGeos:T.BufferGeometry[]=[], railGeos:T.BufferGeometry[]=[];
  type TerrainNode=(typeof staircase)[number]['a'];
  for (const {a,b,rise,modules:count,width,length,pad} of staircase) {
    const dx=b.at[0]-a.at[0],dz=b.at[1]-a.at[1],yaw=Math.atan2(dx,dz);
    const run=length-2*pad;
    for(let i=0;i<count;i++){
      const t=(pad+(i+.5)/count*run)/length,x=a.at[0]+dx*t,z=a.at[1]+dz*t;
      add({id:'summit-steps',x,z,y:a.y+rise*i/count,yaw:yaw+Math.PI,
        stretch:[width/ASSETS['summit-steps'].size[0],rise/count/ASSETS['summit-steps'].size[2],run/count/ASSETS['summit-steps'].size[1]]});
    }
    const along=(width+.08)*.5, nx=-dz/length*along,nz=dx/length*along;
    const values:number[]=[], indices:number[]=[];
    for(const [i,t] of stairLevels({a,b,rise,modules:count,width,length,pad}).entries()){
      const ay=(i<2?a.y:b.y)+.012,x=a.at[0]+dx*t,z=a.at[1]+dz*t;
      values.push(x+nx,ay,z+nz,x-nx,ay,z-nz);
      if(i<3)indices.push(i*2,i*2+2,i*2+1,i*2+1,i*2+2,i*2+3);
    }
    const slope=new T.BufferGeometry();
    slope.setAttribute('position',new T.Float32BufferAttribute(values,3));slope.setIndex(indices);
    structures.push(slope);
    for(const side of [-1,1]){
      const posts:number[]=[], quads=[0,1,2,1,3,2];
      for(const i of [1,2]){
        const x=values[i*6+(side===1?0:3)],y=values[i*6+1],z=values[i*6+2+(side===1?0:3)];
        posts.push(x,y+.035,z,x,y-.79,z);
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(posts,3));g.setIndex(quads);g.computeVertexNormals();
      curbGeos.push(normalizeForMerge(g));g.dispose();
      const railPoints:T.Vector3[]=[];
      const lengthOfRail=run-.44,count=Math.ceil(lengthOfRail/.69);
      for(let i=0;i<=count;i++){
        const t=(pad+.22+i*lengthOfRail/count)/length;
        const x=a.at[0]+dx*t+side*nx*1.06,z=a.at[1]+dz*t+side*nz*1.06;
        const y=a.y+rise*(t*length-pad)/run;
        railPoints.push(new T.Vector3(x,y+.77,z));
        balusterOffsets.push([x,y+.035,z]);
      }
      const railG=new T.TubeGeometry(new T.CatmullRomCurve3(railPoints),count*2,.105,12);
      railGeos.push(normalizeForMerge(railG));railG.dispose();
      // Smooth carved limestone finial spheres capping each staircase rail end.
      for(const endPt of [railPoints[0],railPoints[railPoints.length-1]]){
        const cap=new T.SphereGeometry(.145,12,10).translate(endPt.x,endPt.y+.04,endPt.z);
        railGeos.push(normalizeForMerge(cap));cap.dispose();
      }
    }
    landings.add(a);landings.add(b);
  }
  if(curbGeos.length){
    const mergedCurbs=mergeGeometries(curbGeos,false);curbGeos.forEach(g=>g.dispose());
    if(mergedCurbs){const m=new T.Mesh(mergedCurbs,curbMat);m.name='stair-curbs';m.receiveShadow=true;applyGenshinNPR(m,'arch');group.add(m);}
  }
  if(railGeos.length){
    const mergedRails=mergeGeometries(railGeos,false);railGeos.forEach(g=>g.dispose());
    if(mergedRails){const m=new T.Mesh(mergedRails,railStone);m.name='stair-rails';m.castShadow=!coarseDevice;m.receiveShadow=true;applyGenshinNPR(m,'arch');group.add(m);}
  }
  if(balusterOffsets.length){
    const balusters=new T.InstancedMesh(balusterGeometry,railStone,balusterOffsets.length);
    balusters.name='stair-balusters';
    const bp=new T.Object3D();
    balusterOffsets.forEach(([x,y,z],i)=>{bp.position.set(x,y,z);bp.updateMatrix();balusters.setMatrixAt(i,bp.matrix);});
    balusters.receiveShadow=true;balusters.castShadow=false;balusters.computeBoundingSphere();
    applyGenshinNPR(balusters,'arch');
    group.add(balusters);
  }
  const landingGeos:T.BufferGeometry[]=[];
  // Grounded 24-sided carved limestone plinth extending smoothly into the hillside so stair landings never float.
  const baseLanding=new T.CylinderGeometry(STAIR_LANDING_RADIUS,STAIR_LANDING_RADIUS+.32,2.4,24);
  for(const node of landings){
    const lg=normalizeForMerge(baseLanding);
    lg.translate(node.at[0],node.y-1.19,node.at[1]);
    landingGeos.push(lg);
    structures.push(new T.CircleGeometry(STAIR_LANDING_RADIUS,16).rotateX(-Math.PI/2).translate(node.at[0],node.y+.012,node.at[1]));
  }
  baseLanding.dispose();
  if(landingGeos.length){
    const mergedLandings=mergeGeometries(landingGeos,false);landingGeos.forEach(g=>g.dispose());
    if(mergedLandings){const m=new T.Mesh(mergedLandings,landingStone);m.name='stair-landings';m.receiveShadow=true;m.castShadow=false;applyGenshinNPR(m,'arch');group.add(m);}
  }
  // Record only the procedural scenery that will be upgraded after entry.
  type RenderedAsset = { visuals: T.Object3D[]; colliders: IslandCollider[]; vegetation: Vegetation[] };
  const treeLevels=new Map<T.BufferGeometry,ReturnType<typeof groveLevels>>();
  const groves:ReturnType<typeof distributeGrove>[]=[];
  // A distant house is one shape in one paint (far-house.ts).
  const farHouses:{near:T.Object3D[];far:T.Object3D;spots:readonly Placement[];away:boolean;size:number}[]=[];
  const spanOf=(id:AssetId)=>Math.max(...ASSETS[id].size);
  const farShapes=new Map<AssetId,T.Mesh|null>();
  function farShape(id:AssetId,model:T.Object3D){
    let made=farShapes.get(id);
    if(made!==undefined)return made;
    if(/^harbour-house/.test(id)){
      // Three materials at most, with windows that light up of themselves: the likeness is the house as it is, with less
      // in it to draw.
      const all=new T.Mesh();let before=0,after=0;
      for(const {geometry,material} of officialInstanceSources(model,id,sky.clock)){
        const less=coarser(geometry,(ASSETS[id].size[2])/64);
        before+=geometry.index?.count??geometry.getAttribute('position').count;after+=less.index?.count??less.getAttribute('position').count;
        if(less!==geometry)geometry.dispose();
        all.add(new T.Mesh(less,material));
      }
      made=after<before*.75?all:null;
      if(!made)all.traverse(o=>{if(o!==all&&o instanceof T.Mesh)o.geometry.dispose();});
      farShapes.set(id,made);
      return made;
    }
    const parts:{geometry:T.BufferGeometry;material:T.Material|T.Material[]}[]=[];
    model.updateMatrixWorld(true);
    model.traverse(node=>{if(node instanceof T.Mesh&&!litPart(id,node))parts.push({geometry:node.geometry.clone().applyMatrix4(node.matrixWorld),material:node.material});});
    const geometry=parts.length>=(farLandmarks.has(id)?3:5)?farHouse(parts,material=>finishType(material.name)):undefined;
    for(const part of parts)part.geometry.dispose();
    if(!geometry)made=null;
    else {
      const material=new T.MeshStandardMaterial({name:'Far stucco',vertexColors:true,roughness:.86});
      material.userData.farHouse=true;
      // A landmark is known by its doors and arches, and has little to spare as it is.
      const less=farLandmarks.has(id)&&spanOf(id)>5?geometry:coarser(geometry,grain(geometry,74));if(less!==geometry)geometry.dispose();
      made=new T.Mesh(less,material);
      weather(made,ground.maps.grain);housing.dress(made,id);
      if(farLandmarks.has(id))applyGenshinNPR(made,'arch');
    }
    farShapes.set(id,made);
    return made;
  }
  /** Not houses, yet seven to thirteen materials each, and seen from the far side of the bay. */
  const farLandmarks=new Set<AssetId>(['gazebo','flower-arch','orrery','observatory','sailboat','parasol','market-stall','market-canopy']);
  /** Windows and lamps of those keep their own material, for their light in the evening. */
  const litPart=(id:AssetId,node:T.Mesh)=>farLandmarks.has(id)&&!Array.isArray(node.material)&&!!node.material.userData.windowLight;
  /**
   * A cottage close by: its brass, iron, soil, leaves and plain trim have a colour each and no picture, yet were an
   * order each. On a tablet or phone they become one shape with those colours in its corners; walls, roof, timber,
   * windows and lamps keep their own materials.
   */
  function joinPlain(id:AssetId,model:T.Object3D){
    const plain:T.Mesh[]=[];model.updateMatrixWorld(true);
    model.traverse(node=>{
      if(!(node instanceof T.Mesh)||node instanceof T.InstancedMesh||Array.isArray(node.material)||litPart(id,node))return;
      const m=node.material as T.MeshStandardMaterial;
      if(m.isMeshStandardMaterial&&!m.map&&!m.transparent&&!m.alphaTest&&!m.emissive.getHex()&&!m.emissiveMap&&!/glass|glow/i.test(m.name))plain.push(node);
    });
    if(plain.length<3)return;
    const parts=plain.map(node=>({geometry:node.geometry.clone().applyMatrix4(node.matrixWorld),material:node.material as T.Material}));
    const geometry=farHouse(parts,material=>finishType(material.name));
    for(const part of parts)part.geometry.dispose();
    if(!geometry)return;
    const material=new T.MeshStandardMaterial({name:'Plain trim',vertexColors:true,roughness:.6,side:T.DoubleSide});
    material.userData.farHouse=true;
    const joined=new T.Mesh(geometry,material);joined.name='plain-trim';
    weather(joined,ground.maps.grain);housing.dress(joined,id);
    if(farLandmarks.has(id))applyGenshinNPR(joined,'arch');
    for(const node of plain){node.removeFromParent();node.geometry.dispose();(node.material as T.Material).dispose();}
    joined.applyMatrix4(model.matrixWorld.clone().invert());
    model.add(joined);
  }
  function pairFar(id:AssetId,near:T.Object3D[],far:T.Object3D,spots:readonly Placement[]){
    // The likeness has the house's own shape, so its shadow is the same: none changes when they are swapped.
    const casts=!noShadowAssets.has(id)&&!(coarseDevice&&coarseNoShadowAssets.has(id));
    far.name='far-house';far.visible=false;far.traverse(o=>{o.castShadow=casts;o.receiveShadow=true;});
    farHouses.push({near,far,spots,away:false,size:spanOf(id)});
    // Batches of houses join their tile's near list after this; they join `paired` as they do.
    for(const part of near)paired.add(part);paired.add(far);
  }
  /**
   * Which houses are far enough for their likeness; showLooks swaps them. The smaller the screen the nearer that is,
   * and a device late for want of processor time takes it nearer still: a house is eleven to sixteen orders, its
   * likeness one. A stall or a boat is swapped nearer than a house, and one straight below a pet high up in the air is
   * as far off as one across the bay.
   */
  function swapFarHouses(x:number,z:number,overview:boolean,height:number){
    let changed=false;
    const base=!coarseDevice&&!reducedScenery?126:(phoneDevice?56:70)*(reducedScenery?SPARE_HOUSES[sparer]:1);
    for(const house of farHouses){
      let distance=Infinity;
      for(const spot of house.spots)distance=Math.min(distance,Math.hypot(spot.x-x,spot.z-z,Math.max(0,height-(spot.y??terrain(spot.x,spot.z).y)-6)));
      const leave=base*Math.max(!coarseDevice&&!reducedScenery?.9:.65,Math.min(1.3,house.size/8));
      const away=!overview&&distance>(house.away?leave-8:leave);
      if(away!==house.away){house.away=away;changed=true;}
    }
    return changed;
  }
  const lessTrunks = new WeakSet<object>();
  const provisional = new Map<AssetId, RenderedAsset>();
  const foundationGeos:T.BufferGeometry[]=[];
  function fitOfficialPlacements(id: AssetId, anchors: Placement[]) {
    const fits = placementFits[id];
    return fits ? anchors.map(p => {
      const fit = fits.find(({from}) => Math.abs(p.x-from[0])<.02 && Math.abs(p.z-from[1])<.02);
      return fit ? {...p,x:fit.to[0],z:fit.to[1],scale:fit.scale??p.scale} : p;
    }) : anchors;
  }
  function placeAsset(id: AssetId, anchors: Placement[], replace?: Appearance, capture?: T.Object3D[]) {
    if(id==='windmill-sails'&&!replace)return; // no stand-in while it streams
    const tileShape=tileBindings();
    const asset:Asset=ASSETS[id];
    const fadeRange = bandOf(id);
    const put = (parent: T.Group, object: T.Object3D) => {
      let band:T.InstancedMesh|undefined;
      if(fadeRange && parent!==group){
        const range=['shrub','hydrangea','lavender','daisy'].includes(id)?flowering:fadeRange;
        if(object instanceof T.InstancedMesh){
          // Its own material near; a twin batch sharing the shape carries the props inside the band, through the door.
          band=new T.InstancedMesh(object.geometry,Array.isArray(object.material)?object.material.map(m=>fadeVariant(m,range,true)):fadeVariant(object.material,range,true),object.count);
          band.name=object.name+'-band';band.layers.mask=object.layers.mask;band.renderOrder=object.renderOrder;
          band.castShadow=object.castShadow;band.receiveShadow=object.receiveShadow;band.count=0;
          band.instanceMatrix.setUsage(T.DynamicDrawUsage);object.instanceMatrix.setUsage(T.DynamicDrawUsage);
          if(object.instanceColor){band.instanceColor=new T.InstancedBufferAttribute(new Float32Array(object.instanceColor.array.length),3).setUsage(T.DynamicDrawUsage);object.instanceColor.setUsage(T.DynamicDrawUsage);}
          fadeWithDistance(object,range,false);
          fadeBatches.push({mesh:object,band,range:fadeRange,all:(object.instanceMatrix.array as Float32Array).slice(),
            colors:object.instanceColor?(object.instanceColor.array as Float32Array).slice():null,membership:new Uint8Array(object.count).fill(1)});
        }else fadeWithDistance(object,range,true);
      }
      // Fading props can be skipped even at full quality once the shader
      // has shrunk them away. Taller navigation landmarks keep a longer range.
      if(id!=='windmill'&&id!=='windmill-sails'&&id!=='lighthouse'){
        ranges.set(object,fadeRange?{distance:fadeRange.y,fades:true}:{distance:landmarkAssets.has(id)?108:PROP_RANGE});
        if(band)ranges.set(band,{distance:fadeRange!.y,fades:true});
      }
      parent.add(object);
      capture?.push(object);
      if(band){parent.add(band);capture?.push(band);}
    };
    const fitted=replace?.official ? fitOfficialPlacements(id,anchors) : anchors;
    const previewGazebo=id==='gazebo'&&replace?.preview;
    const placements=previewGazebo?fitted.map(p=>({...p,y:(p.y??terrain(p.x,p.z).y)-.34,yaw:p.yaw+.38})):fitted;
    const model=replace?.model ?? makeModel(id);
    if(replace?.official){
      if(asset.shape==='cottage')housing.dress(model,id);
      else {
        lightWindows(model);dressArchitecture(model,id,SEA_VIEW);
        if(!treeFoliageAssets.has(id)&&id!=='shore-rock'&&id!=='cliff-rock'&&!['shrub','hydrangea','lavender','daisy'].includes(id)){
          applyGenshinNPR(model,['observatory','gazebo','moon','basin','bridge','arch','steps','rail'].includes(asset.shape)?'arch':'prop');
        }
      }
    }
    if(coarseDevice&&replace?.official&&(asset.shape==='cottage'&&!/^harbour/.test(id)||id==='flower-arch'||id==='orrery'))joinPlain(id,model);
    const stoneBatches=(id==='shore-rock'||id==='cliff-rock')&&replace?.official?rockInstanceSources(model,id,rock,detail.rockRelief):undefined;
    const officialBatches=!stoneBatches&&replace?.official&&instancedOfficialAssets.has(id)&&placements.length>=2
      ? officialInstanceSources(model,id,sky.clock) : undefined;
    const castShadow=!noShadowAssets.has(id) && !(coarseDevice && coarseNoShadowAssets.has(id)) && (asset.size[2]>.70||id==='village-fence');
    const farModel=replace?.official&&(asset.shape==='cottage'&&!/^harbour/.test(id)||farLandmarks.has(id)||/^harbour-house/.test(id))?farShape(id,model):null;
    const direct=!stoneBatches&&!officialBatches&&replace&&(replace.official||replace.preview||['cottage','observatory','gazebo','moon','basin','boat','cascade','orrery','bridge'].includes(asset.shape));
    const transform=new T.Object3D();
    if(previewGazebo) {
      for(const p of placements) {
        const scale=p.scale??1,[sx,sy,sz]=p.stretch??[1,1,1],base=p.y??terrain(p.x,p.z).y;
        const rise=sy*scale, width=sx*scale, depth=sz*scale;
        // Local profile sampled from the Tripo plinth and column bases.
        const rows=[[2.93,0],[2.73,.255],[2.52,.442],[2.30,.611]]
          .map(([radius,y])=>({radius:radius*Math.min(width,depth),y:base+y*rise}));
        rows[0].y=terrain(p.x,p.z).y;
        const platform=gazeboRamp(rows,p.x,p.z);
        gazeboFloors.push(platform);structures.push(platform.ramp);
        for(const column of [22,69,111,155,202,248,292,336]) {
          const angle=T.MathUtils.degToRad(column);
          const x=Math.sin(angle)*1.93*width,z=Math.cos(angle)*1.93*depth;
          const c=Math.cos(p.yaw),s=Math.sin(p.yaw),height=2.42*rise;
          boxes.push({x:p.x+x*c+z*s,z:p.z-x*s+z*c,y:base+.61*rise+height/2,
            w:.47*width,d:.47*depth,h:height,yaw:p.yaw,shape:'round',noCamera:true});
        }
      }
    } else if(id==='gazebo'){
      const reference=model.getObjectByName('gazebo-platform')?model:makeModel(id);
      reference.updateMatrixWorld(true);
      for(const p of placements){
        transform.position.set(p.x,p.y??terrain(p.x,p.z).y,p.z);
        transform.rotation.y=p.yaw;transform.scale.set(...p.stretch??[1,1,1]).multiplyScalar(p.scale??1);transform.updateMatrix();
        for(const name of ['gazebo-platform','gazebo-columns']){
          const part=reference.getObjectByName(name);
          if(!part)continue;
          const solid=solidModelPart(part,transform.matrix);
          if(name==='gazebo-platform'){
            const platform=gazeboFloor(solid,p.x,p.z);
            gazeboFloors.push(platform);structures.push(platform.ramp);solid.dispose();
          }else structures.push(solid);
        }
      }
      const platform=model.getObjectByName('gazebo-platform');
      if(replace?.official&&platform instanceof T.Mesh)faceGazebo(platform,ground.maps.grain);
      if(reference!==model)reference.traverse(node=>{if(node instanceof T.Mesh)node.geometry.dispose();});
    }
    const buckets=new Map<T.Group,Placement[]>();
    if(!direct) {
      if(unifiedClusterAssets.has(id) && placements.length) {
        // One batch for each place they stand at (the market, the harbour): as one for both, half was always out of sight
        // and drawn all the same. Places nearer than this to one another stay together, to keep the draws few.
        const places:Placement[][]=[];
        for(const p of placements){
          const near=places.find(own=>own.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<46));
          if(near)near.push(p);else places.push([p]);
        }
        for(const own of places){
          let sx=0, sz=0;
          for(const p of own){sx+=p.x;sz+=p.z;}
          const tile=tileFor({x:sx/own.length,z:sz/own.length},id),there=buckets.get(tile);
          if(there)there.push(...own);else buckets.set(tile,own);
        }
      } else {
        for(const p of placements){const tile=tileFor(p,id),own=buckets.get(tile)??[];own.push(p);buckets.set(tile,own);}
      }
    }
    const plinthFootprint=asset.shape==='cottage'?extractPlinthFootprint(model):null;
    const isReflectLandmark=reflectAssets.has(id)||(!phoneDevice && id==='market-coral');
    // Build merged world-space limestone foundations for any sloped cottage/market building (works for both direct & instanced!)
    if(plinthFootprint){
      for(const p of placements){
        const baseY=p.y??terrain(p.x,p.z).y;
        const sc=p.scale??1, [sx,sy,sz]=p.stretch??[1,1,1];
        const minGround=minFootprintTerrainY(p,plinthFootprint);
        const dropWorld=baseY-minGround;
        if(dropWorld>.03){
          const dropLocal=(dropWorld+.85)/(sy*sc);
          const geo=buildFoundationGeometry(plinthFootprint,dropLocal,sx*sc,sy*sc,sz*sc);
          transform.position.set(p.x,baseY,p.z);
          transform.rotation.set(0,p.yaw,p.roll??0,'YXZ');
          transform.scale.set(sx,sy,sz).multiplyScalar(sc);
          transform.updateMatrix();
          geo.applyMatrix4(transform.matrix);
          foundationGeos.push(geo);
        }
      }
    }
    // Approved GLBs retain their authored PBR materials and textures.
    if(direct) for(const p of placements) {
      const pose=model.clone(true);
      const baseY=p.y??terrain(p.x,p.z).y;
      const sc=p.scale??1, [sx,sy,sz]=p.stretch??[1,1,1];
      pose.position.set(p.x,baseY,p.z);pose.rotation.set(0,p.yaw,p.roll??0,'YXZ');
      pose.scale.set(sx,sy,sz).multiplyScalar(sc);
      pose.traverse(child=>{
        if(child instanceof T.Mesh){
          child.castShadow=castShadow;child.receiveShadow=true;
          if(clutterAssets.has(id))child.layers.set(CLUTTER_LAYER);
          if(isReflectLandmark)child.layers.enable(REFLECT_LAYER);
        }
      });
      if(id==='gazebo'&&replace.official){
        // Use the centre of each of the ten posts for the whole shaft and
        // its trim. The floor, roof, shadow and physical collider stay solid.
        pose.getObjectByName('gazebo-columns')?.traverse(node=>{
          if(!(node instanceof T.Mesh))return;
          const source=node.material as T.Material;
          const m=node.material=source.clone();
          m.transparent=true;m.forceSinglePass=true;
          const key=source.customProgramCacheKey();
          m.customProgramCacheKey=()=>key+'|pavilion-sight';
          m.onBeforeCompile=(shader,renderer)=>{
            source.onBeforeCompile.call(m,shader,renderer);
            shader.uniforms.petSight=petSight;
            shader.vertexShader='uniform vec3 petSight; varying float columnAlpha;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
              float spacing=.62831853;
              float a=spacing*floor(atan(position.x,position.z)/spacing+.5);
              vec3 post=(modelMatrix*vec4(sin(a)*2.35,1.4,cos(a)*2.35,1.)).xyz;
              vec2 ray=petSight.xz-cameraPosition.xz;
              vec2 offset=post.xz-cameraPosition.xz;
              float u=clamp(dot(offset,ray)/max(dot(ray,ray),.001),0.,1.);
              float r=length(offset-u*ray);
              float altitude=abs(mix(cameraPosition.y,petSight.y,u)-post.y);
              columnAlpha=max(smoothstep(3.,3.6,altitude),smoothstep(.96,1.69,r));`);
            shader.fragmentShader='varying float columnAlpha;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',
              'if(columnAlpha<.01) discard; diffuseColor.a*=columnAlpha;\n#include <opaque_fragment>');
          };
        });
      }
      if(id==='waterfall'&&replace.official){
        waterfall.dress(pose);
        if(isReflectLandmark)pose.traverse(child=>{if(child instanceof T.Mesh)child.layers.enable(REFLECT_LAYER);});
        const bed=pose.getObjectByName('Cascade_bedrock_and_fractured_banks');
        if(bed){
          pose.updateMatrixWorld(true);
          structures.push(solidModelPart(bed,new T.Matrix4()));
        }
      }
      if(id==='windmill-sails'){
        // Turn about the hub, not the foot of the model.
        const hub=asset.size[2]/2;
        for(const part of pose.children)part.position.y-=hub;
        pose.position.y+=hub;spinners.push(pose);dynamicRoots.add(pose);
      }
      put(landmarkAssets.has(id)||id==='windmill-sails' ? group : tileFor(p,id), pose);
      if(farModel){
        const far=new T.Mesh<T.BufferGeometry,T.Material|T.Material[]>(farModel.geometry,farModel.material);
        pose.updateMatrixWorld(true);
        const home=pose.matrixWorld.clone().invert(),lit:T.Mesh[]=[];
        pose.traverse(node=>{if(node instanceof T.Mesh&&litPart(id,node))lit.push(node);});
        for(const node of lit){const own=new T.Mesh(node.geometry,node.material);own.applyMatrix4(home.clone().multiply(node.matrixWorld));far.add(own);}
        far.position.copy(pose.position);far.quaternion.copy(pose.quaternion);far.scale.copy(pose.scale);
        if(isReflectLandmark)far.traverse(o=>o.layers.enable(REFLECT_LAYER));
        put(landmarkAssets.has(id)?group:tileFor(p,id),far);pairFar(id,[pose],far,[p]);
      }
      if(id==='crescent')moonBounds.setFromObject(pose);
      const canopy=pose.getObjectByName('canopy');
      if(canopy) {
        const meshes: (typeof officialCanopies)[number]['meshes']=[];
        canopy.traverse(child=>{if(child instanceof T.Mesh)meshes.push({mesh:child,solid:child.material,fade:Array.isArray(child.material)?child.material.map(getCanopyFade):getCanopyFade(child.material)});});
        officialCanopies.push({bounds:new T.Box3().setFromObject(canopy),meshes});
      }
    }
    else if(officialBatches) {
      const isClutter=clutterAssets.has(id),farOf=new Map<T.Group,{far:T.InstancedMesh[];near:T.Object3D[]}>();
      if(farModel)for(const [tile,local] of buckets){
        const shapes=farModel.children.length?farModel.children as T.Mesh[]:[farModel],near:T.Object3D[]=[];
        const far=shapes.map(shape=>new T.InstancedMesh(tileShape(shape.geometry),shape.material,local.length));
        const one=far.length>1?new T.Group().add(...far):far[0];
        farOf.set(tile,{far,near});put(tile,one);pairFar(id,near,one,local);
      }
      for(const [tile,local] of buckets) for(const part of officialBatches) {
        const mesh=new T.InstancedMesh(tileShape(part.geometry),part.material,local.length);
        const leafStart=vegetation.length,pair=farOf.get(tile);
        if(pair){pair.near.push(mesh);paired.add(mesh);}
        mesh.name=id+(part.canopy?'-canopy':'');mesh.castShadow=castShadow;mesh.receiveShadow=true;
        if(isClutter)mesh.layers.set(CLUTTER_LAYER);
        for(const [i,p] of local.entries()) {
          transform.position.set(p.x,p.y??terrain(p.x,p.z).y,p.z);
          transform.rotation.set(0,p.yaw,p.roll??0,'YXZ');
          transform.scale.set(...p.stretch??[1,1,1]).multiplyScalar(p.scale??1);
          if(id==='pine'){
            transform.rotation.y+=Math.cos(p.x*1.2+p.z*7.1)*2.23;
            transform.scale.x*=1+.24*Math.sin(p.x*2+p.z*1.8);
            transform.scale.y*=1+.15*Math.sin(p.z*3.17);
          }
          if(asset.shape==='leaf'){
            transform.rotation.y=p.x===31&&p.z===83?.68:p.yaw+Math.sin(p.x*17.+p.z*3.7)*1.21;
            transform.scale.y*=1+.116*Math.sin(p.x*3.1+p.z*.78);
          }
          transform.updateMatrix();
          mesh.setMatrixAt(i,transform.matrix);
          pair?.far.forEach(one=>one.setMatrixAt(i,transform.matrix));
          if(id==='market-salmon' && p.x===64.8)for(const one of pair?[mesh,...pair.far]:[mesh])one.setColorAt(i,new T.Color(0xffc287));
          if(part.canopy && part.fadeMaterial) {
            const near=part.localCenter.clone().applyMatrix4(transform.matrix);
            const scaleMax=Math.max(...(p.stretch??[1,1,1]))*(p.scale??1);
            vegetation.push({near,radiusSq:(part.radius*Math.min(1.15,scaleMax))**2,chunk:mesh,instance:i,home:transform.matrix.clone(),fadeMaterial:part.fadeMaterial});
          }
        }
        mesh.computeBoundingSphere();put(tile, mesh);
        pair?.far.forEach(one=>one.computeBoundingSphere());
        if(asset.shape==='leaf'||id==='pine'){
          if(!treeLevels.has(part.geometry))treeLevels.set(part.geometry,groveLevels(part.geometry,part.canopy));
          const levels=treeLevels.get(part.geometry);
          if(levels&&coarseDevice&&!part.canopy&&!lessTrunks.has(levels)){lessTrunks.add(levels);const far=levels[1];(levels as unknown as T.BufferGeometry[])[1]=coarser(far,grain(far,14));}
          if(levels){
            const copies=levels.map((geometry,level)=>{
              const lod=new T.InstancedMesh(tileShape(geometry),part.material,local.length);
              lod.name=mesh.name+'-lod'+(level+1);
              lod.layers.mask=mesh.layers.mask;lod.count=0;
              // Every level casts: a change of level must never change a shadow (detail.ts).
              lod.castShadow=castShadow;lod.receiveShadow=true;
              put(tile,lod);
              return lod;
            });
            const tiers=[mesh,...copies];
            const doors=groveDoors(tiers,local.length);tile.add(...doors);
            groves.push(distributeGrove(tiers,doors,vegetation.slice(leafStart),slot=>faded.has(slot as Vegetation)));
          }
        }
      }
    }
    else if(stoneBatches) {
      const assignments=assignRockVariants(placements,stoneBatches.length);
      for(const [tile,local] of buckets) for(const [index,stone] of stoneBatches.entries()) {
        const rocks=local.filter(p=>assignments.get(p)===index);
        if(!rocks.length)continue;
        const instances=new T.InstancedMesh(tileShape(stone.geometry),stone.material,rocks.length);
        instances.name=stone.name;
        instances.castShadow=castShadow;
        instances.receiveShadow=true;
        instances.layers.set(CLUTTER_LAYER);
        for(const [i,p] of rocks.entries()) {
          const {x,y,z,yaw,stretch}=rockPlacement(id,p);
          transform.position.set(x,y,z);
          transform.quaternion.setFromAxisAngle(yaxis,yaw);
          transform.scale.set(...stretch).multiplyScalar(p.scale??1);
          transform.updateMatrix();
          instances.setMatrixAt(i,transform.matrix);
        }
        instances.computeBoundingSphere();
        put(tile, instances);
      }
    }
    else for(const canopy of [false,true]) {
      const geometry=flattened(model,canopy);
      if(!geometry)continue;
      const isClutter=clutterAssets.has(id);
      for(const [tile,local] of buckets) {
        const mesh=new T.InstancedMesh(tileShape(geometry),id==='shore-rock'||id==='cliff-rock'?stoneFaces:solidMaterial,local.length);
        mesh.name=id+(canopy?'-canopy':'');mesh.castShadow=castShadow;mesh.receiveShadow=true;
        if(isClutter)mesh.layers.set(CLUTTER_LAYER);
        for(const [i,p] of local.entries()) {
          transform.position.set(p.x,p.y??terrain(p.x,p.z).y,p.z);
          transform.rotation.set(0,p.yaw,p.roll??0,'YXZ');
          transform.scale.set(...p.stretch??[1,1,1]).multiplyScalar(p.scale??1);transform.updateMatrix();
          mesh.setMatrixAt(i,transform.matrix);
          if(canopy) vegetation.push({near:transform.position.clone().add(new T.Vector3(0,asset.size[2]*(p.scale??1)*.73,0)),radiusSq:2.35,chunk:mesh,instance:i,home:transform.matrix.clone(),fadeMaterial});
        }
        mesh.computeBoundingSphere();put(tile, mesh);
      }
    }
    if(!direct) model.traverse(o=>{
      if(!(o instanceof T.Mesh))return;
      o.geometry.dispose();
      if(!officialBatches) for(const m of Array.isArray(o.material)?o.material:[o.material]){
        if(m!==stoneBatches?.[0].material&&(replace || m instanceof T.MeshStandardMaterial&&m.emissiveIntensity===.2))m.dispose();
      }
    });
    if(id==='plaza-steps'){
      // Replace discrete riser cuboids with a continuous walkable ramp so pets
      // never snag on 15 cm step corners while visibleFoot preserves crisp tread height.
      for(const p of placements){
        const [sx,sy,sz]=p.stretch??[1,1,1], scale=p.scale??1;
        const [w,d,h]=asset.size;
        const width=w*sx*scale, depth=d*sz*scale, rise=h*sy*scale;
        const base=p.y??terrain(p.x,p.z).y;
        const halfW=width*.5, zFront=depth*.5+.14, zBack=-depth*.5-.06;
        const sin=Math.sin(p.yaw), cos=Math.cos(p.yaw);
        const corner=(lx:number,ly:number,lz:number):[number,number,number]=>[
          p.x+lx*cos+lz*sin, ly, p.z-lx*sin+lz*cos,
        ];
        const ramp=new T.BufferGeometry();
        ramp.setAttribute('position',new T.Float32BufferAttribute([
          ...corner(-halfW,base-.06,zFront), ...corner(halfW,base-.06,zFront),
          ...corner(-halfW,base+rise+.008,zBack), ...corner(halfW,base+rise+.008,zBack),
        ],3));
        ramp.setIndex([0,1,2, 1,3,2]);
        structures.push(ramp);
      }
    }
    if(id==='shore-rock'||id==='cliff-rock'){
      for(const p of placements){
        const fitted=stoneBatches?rockPlacement(id,p):undefined;
        const [sx,sy,sz]=fitted?.stretch??p.stretch??[1,1,1], scale=p.scale??1;
        const [w,d,h]=asset.size;
        const solidWidth=w*sx*scale*.72,solidDepth=d*sz*scale*.78,solidHeight=h*sy*scale*.82;
        const {x,y:base,z,yaw}=fitted??{x:p.x,y:p.y??terrain(p.x,p.z).y,z:p.z,yaw:p.yaw};
        const approach=nearestTrail(x,z);
        if(base+solidHeight<.3 || approach.distance<approach.trail.width/2+Math.max(solidWidth,solidDepth)/2+.4)continue;
        boxes.push({x,y:base+solidHeight/2,z,w:solidWidth,h:solidHeight,d:solidDepth,yaw,shape:'round',noCamera:id==='shore-rock'});
      }
    }
    if(id==='market-canopy'&&(replace?.official||capture)){
      for(const p of placements){
        const scale=p.scale??1,[ax,,az]=p.stretch??[1,1,1];
        const w=asset.size[0]*ax*scale,d=asset.size[1]*az*scale,base=p.y??terrain(p.x,p.z).y;
        const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
        for(const [mx,mz] of [[-0.482*w,0.4565*d],[0.482*w,0.4355*d],[0,-0.4565*d]] as const)
          boxes.push({x:p.x+mx*c+mz*s,y:base+1.4,z:p.z-mx*s+mz*c,w:.48,h:2.8,d:.48,yaw:p.yaw,shape:'round',noCamera:true});
      }
    }
    if(id==='flower-arch'){
      for(const p of placements){
        const base=p.y??terrain(p.x,p.z).y, c=Math.cos(p.yaw), s=Math.sin(p.yaw);
        for(const side of [-1,1])
          boxes.push({x:p.x+side*3.41*c,y:base+1.5,z:p.z-side*3.41*s,w:1.05,h:3.0,d:1.05,yaw:p.yaw,shape:'round',noCamera:true});
      }
    }
    if(id==='harbour-gate'){
      for(const p of placements){
        const base=p.y??terrain(p.x,p.z).y, c=Math.cos(p.yaw), s=Math.sin(p.yaw);
        for(const side of [-1,1])
          boxes.push({x:p.x+side*3.3*c,y:base+1.8,z:p.z-side*3.3*s,w:1.5,h:3.6,d:1.25,yaw:p.yaw,noCamera:true});
      }
    }
    if(id==='wish-lantern'){
      for(const p of placements){
        const base=p.y??terrain(p.x,p.z).y, c=Math.cos(p.yaw), s=Math.sin(p.yaw);
        boxes.push({x:p.x-.48*c,y:base+1.2,z:p.z+.48*s,w:.5,h:2.4,d:.5,yaw:p.yaw,shape:'round',noCamera:true});
      }
    }
    if(id==='flower-pot'){
      for(const p of placements){
        const sc=p.scale??1, base=p.y??terrain(p.x,p.z).y, diam=.54*sc;
        boxes.push({x:p.x,y:base+.82,z:p.z,w:diam,h:1.64,d:diam,yaw:p.yaw,shape:'round',noCamera:true});
      }
    }
    if(id==='parasol'){
      for(const p of placements){
        const sc=p.scale??1, base=p.y??terrain(p.x,p.z).y, diam=.68*sc;
        boxes.push({x:p.x,y:base+.95*sc,z:p.z,w:diam,h:1.90*sc,d:diam,yaw:p.yaw,shape:'round',noCamera:true});
      }
    }
    if(!asset.collision || id==='west-rail' || id==='east-rail')return;
    const isRail=id==='plaza-railing'||id==='summit-rail'||id==='village-fence';
    const blocksCamera=asset.shape==='cottage'||asset.shape==='observatory';
    const lowBox=asset.collision==='box'&&!isRail&&id!=='fountain'&&id!=='lamp'&&id!=='flower-bed'
      ? extractLowColliderBox(model,1.6) : null;
    for(const p of placements) {
      const scale=p.scale??1,[ax,ay,az]=p.stretch??[1,1,1];
      const w=asset.size[0]*ax,d=asset.size[1]*az,h=asset.size[2]*ay;
      const y=p.y??terrain(p.x,p.z).y;
      if(id==='fountain'){
        // Tall camera-transparent barrier prevents jumping pets from landing inside the fountain basin without snapping camera.
        const keepOut=3.4;
        boxes.push({x:p.x,y:y+keepOut*.5,z:p.z,w:w*scale*.995,d:d*scale*.995,h:keepOut,yaw:p.yaw,shape:'round',noCamera:true});
      } else if(id==='lamp'||id==='flower-bed'){
        const bh=id==='flower-bed'?1.80:h*scale;
        boxes.push({x:p.x,y:y+bh*.5,z:p.z,w:w*scale,d:d*scale,h:bh,yaw:p.yaw,shape:id==='lamp'?'round':undefined,noCamera:true});
      } else if(isRail){
        const rw=w*1.02*scale, rd=d*scale;
        boxes.push({x:p.x,y:y+.92,z:p.z,w:rw,h:1.84,d:rd,yaw:p.yaw,noCamera:true});
      } else if(asset.collision==='trunk'){
        const bh=h*.85*scale, diam=.66*scale;
        boxes.push({x:p.x,y:y+bh*.5,z:p.z,w:diam,h:bh,d:diam,yaw:p.yaw,shape:'round',noCamera:true});
      } else {
        const minGround=plinthFootprint?minFootprintTerrainY(p,plinthFootprint):y;
        const bottom=minGround<y-.03?minGround-.5:y;
        const bh=blocksCamera?h*scale:Math.max(h*scale,1.82);
        const top=y+bh;
        const bw=(lowBox?lowBox.w*ax*.98:w*.94)*scale;
        const bd=(lowBox?lowBox.d*az*.98:d*.94)*scale;
        const c=Math.cos(p.yaw), s=Math.sin(p.yaw);
        const lx=lowBox?lowBox.cx*ax*scale:0, lz=lowBox?lowBox.cz*az*scale:0;
        const bx=p.x+lx*c+lz*s, bz=p.z-lx*s+lz*c;
        const shape=id==='orrery'||id==='ship-wheel'||id==='lighthouse'||id==='windmill'?'round':undefined;
        boxes.push({x:bx,y:(top+bottom)*.5,z:bz,w:bw,h:top-bottom,d:bd,yaw:p.yaw,shape,noCamera:!blocksCamera});
      }
    }
  }
  function flushFoundations(capture?: T.Object3D[]) {
    if (!foundationGeos.length) return;
    const merged = mergeGeometries(foundationGeos, false);
    for (const geometry of foundationGeos.splice(0)) geometry.dispose();
    if (merged) {
      const mesh = new T.Mesh(merged, foundationMaterial);
      mesh.name = 'island-foundations';
      mesh.receiveShadow = true;
      group.add(mesh);
      capture?.push(mesh);
    }
  }
  for (const [id, anchors] of batch) {
    const model = approved.get(id) ?? sculpted.get(id);
    if (!deferred.has(id)) {
      placeAsset(id, anchors, model);
      continue;
    }
    flushFoundations();
    const boxStart = boxes.length, vegetationStart = vegetation.length;
    const visuals: T.Object3D[] = [];
    placeAsset(id, anchors, undefined, visuals);
    flushFoundations(visuals);
    provisional.set(id, { visuals, colliders: boxes.slice(boxStart), vegetation: vegetation.slice(vegetationStart) });
  }
  flushFoundations();
  // Cape, beach and plains use the same chunk meshes for visible ground and collision.
  const npcs=createNpcWanderSystem(trials,boxes);
  dynamicRoots.add(sky.mesh);dynamicRoots.add(fountain.group);
  scene.add(group);
  const faded = new Map<Vegetation,T.Mesh>();
  // A tree turned see-through for the camera must still shade the ground, or its whole shadow vanishes the next
  // time the shadow map is drawn. The sun gets the solid tree, drawn invisibly: no colour and no depth on screen,
  // but the shadow pass takes its leaf cut-out (map and alpha test) from these same settings.
  const unseen=new Map<T.Material,T.Material>();
  const unseenCopy=(m:T.Material)=>{
    let copy=unseen.get(m);
    if(!copy){copy=m.clone();copy.colorWrite=false;copy.depthWrite=false;unseen.set(m,copy);}
    return copy;
  };
  const shadeOf=(geometry:T.BufferGeometry,material:T.Material|T.Material[],source:T.Object3D)=>{
    const shade=new T.Mesh(geometry,Array.isArray(material)?material.map(unseenCopy):unseenCopy(material));
    shade.castShadow=true;shade.receiveShadow=false;shade.layers.mask=source.layers.mask;
    shade.customDepthMaterial=source.customDepthMaterial;shade.renderOrder=-1;
    return shade;
  };
  const rocked=new T.Matrix4(),rockBack=new T.Matrix4();
  const fadedShade = new Map<Vegetation,T.Mesh>();
  const officialShade = new Map<T.Mesh,T.Mesh>();
  const ray=new T.Line3(), closest=new T.Vector3(), canopyRay=new T.Ray(), hit=new T.Vector3();
  const fadedOfficial = new Set<(typeof officialCanopies)[number]>();
  /**
   * A canopy that comes between the camera and the pet thins out to a see-through copy, and back once it is out of
   * the way, through a door over CANOPY_SECONDS, as open-world games dissolve what stands before the player: never
   * from one frame to the next. Both looks are drawn only while it changes.
   */
  const CANOPY_SECONDS=.35;
  type Thinning={ghost:T.Mesh;glass:T.Material[];clear:number[];share:number;to:0|1};
  const thinning=new Map<Vegetation,Thinning>();
  /** One solid stand-in per tree, kept once made: the tree's own leaves, drawn through a door while the copy takes over. */
  const standIns=new Map<Vegetation,T.InstancedMesh>();
  function standIn(tree:Vegetation) {
    let solid=standIns.get(tree);
    if(!solid){
      const source=tree.chunk.geometry,shape=new T.BufferGeometry();
      for(const [name,attribute] of Object.entries(source.attributes))shape.setAttribute(name,attribute);
      shape.setIndex(source.index);shape.boundingBox=source.boundingBox;shape.boundingSphere=source.boundingSphere;
      shape.setAttribute('door',new T.InstancedBufferAttribute(new Float32Array([1,0]),2).setUsage(T.DynamicDrawUsage));
      solid=new T.InstancedMesh(shape,instanceDoor(tree.chunk.material as T.Material),1);
      solid.layers.mask=tree.chunk.layers.mask;solid.castShadow=false;solid.receiveShadow=true;solid.visible=false;
      standIns.set(tree,solid);
    }
    solid.setMatrixAt(0,tree.home);solid.instanceMatrix.needsUpdate=true;solid.computeBoundingSphere();
    if(!solid.parent)group.add(solid);
    return solid;
  }
  const glassOf=(material:T.Material|T.Material[])=>(Array.isArray(material)?material:[material]).map(m=>{const glass=m.clone();glass.opacity=0;return glass;});
  /** Official canopies: their own leaves go through a door (FADES), the see-through copies beside them. */
  const officialThin=new Map<(typeof officialCanopies)[number],{ghosts:T.Mesh[];glass:T.Material[][];clear:number[][]}>();
  let thinnedAt=0,pace=0;
  const lastEye=new T.Vector3(Infinity,0,0), wider=new T.Box3();
  function softenCanopies(eye:T.Vector3,subject:T.Vector3) {
    ray.set(eye,subject);
    const distance=eye.distanceToSquared(subject);
    const midX=(eye.x+subject.x)*.5, midZ=(eye.z+subject.z)*.5;
    const reach=Math.sqrt(distance)*.5+8;
    canopyRay.origin.copy(eye);
    canopyRay.direction.subVectors(subject,eye).normalize();
    const time=performance.now(),dt=Math.min(.1,Math.max(0,(time-thinnedAt)/1000));thinnedAt=time;
    // A canopy starts thinning before the camera reaches it, by as far as the camera goes while it thins and a little
    // more, so that the camera never finds itself inside solid leaves (a screen full of them for a frame or two). It
    // thickens again only once it is that far and a metre more out of the way.
    if(lastEye.x!==Infinity&&dt>0)pace+=(Math.min(30,eye.distanceTo(lastEye)/dt)-pace)*Math.min(1,dt*6);
    lastEye.copy(eye);
    const margin=1.5+pace*CANOPY_SECONDS*1.3;
    for(const tree of officialCanopies) {
      const wasFaded=fadedOfficial.has(tree);
      if(!wasFaded && (tree.bounds.max.x<midX-reach||tree.bounds.min.x>midX+reach||tree.bounds.max.z<midZ-reach||tree.bounds.min.z>midZ+reach))continue;
      wider.copy(tree.bounds).expandByScalar(margin+(wasFaded?1:0));
      const hidden=wider.containsPoint(eye) ||
        (canopyRay.intersectBox(wider,hit)!==null && eye.distanceToSquared(hit)<distance);
      if(hidden&&!wasFaded){
        fadedOfficial.add(tree);
        let thin=officialThin.get(tree);
        if(!thin){
          const glass=tree.meshes.map(leaf=>glassOf(leaf.fade));
          const clear=tree.meshes.map(leaf=>(Array.isArray(leaf.fade)?leaf.fade:[leaf.fade]).map(m=>m.opacity));
          const ghosts=tree.meshes.map((leaf,i)=>{
            const ghost=new T.Mesh(leaf.mesh.geometry,Array.isArray(leaf.fade)?glass[i]:glass[i][0]);
            ghost.matrixAutoUpdate=false;ghost.matrix.copy(leaf.mesh.matrix);ghost.layers.mask=leaf.mesh.layers.mask;ghost.castShadow=false;
            return ghost;
          });
          thin={ghosts,glass,clear};officialThin.set(tree,thin);
        }
        for(const [i,leaf] of tree.meshes.entries()){
          leaf.mesh.parent!.add(thin.ghosts[i]);thin.ghosts[i].updateMatrixWorld(true);
          if(leaf.mesh.castShadow){
            // Beside the leaves, not under them: they go out of sight, the shadow must not.
            const shade=shadeOf(leaf.mesh.geometry,leaf.solid,leaf.mesh);
            shade.matrixAutoUpdate=false;shade.matrix.copy(leaf.mesh.matrix);leaf.mesh.parent!.add(shade);shade.updateMatrixWorld(true);
            leaf.mesh.castShadow=false;officialShade.set(leaf.mesh,shade);
          }
          FADES.set(leaf.mesh,false,0,false,CANOPY_SECONDS);
        }
      }else if(wasFaded){
        for(const leaf of tree.meshes)FADES.set(leaf.mesh,!hidden,0,false,CANOPY_SECONDS);
      }
    }
    for(const tree of fadedOfficial){
      const thin=officialThin.get(tree)!;
      let shown=1;
      for(const [i,leaf] of tree.meshes.entries()){
        const s=FADES.share(leaf.mesh);shown=Math.min(shown,s);
        thin.glass[i].forEach((m,k)=>{m.opacity=thin.clear[i][k]*(1-s);});
        thin.ghosts[i].visible=s<.999;
      }
      if(shown>=1&&tree.meshes.every(leaf=>FADES.shows(leaf.mesh))){
        fadedOfficial.delete(tree);
        for(const [i,leaf] of tree.meshes.entries()){
          thin.ghosts[i].removeFromParent();
          if(officialShade.has(leaf.mesh)){officialShade.get(leaf.mesh)!.removeFromParent();officialShade.delete(leaf.mesh);leaf.mesh.castShadow=true;}
        }
      }
    }
    for(const tree of vegetation) {
      const isFaded=faded.has(tree);
      if(!isFaded && (Math.abs(tree.near.x-midX)>reach || Math.abs(tree.near.z-midZ)>reach || !tree.chunk.parent!.visible))continue;
      const inside=tree.instance>=0 && tree.chunk.parent!.visible && ray.closestPointToPoint(tree.near,true,closest).distanceTo(tree.near)<Math.sqrt(tree.radiusSq)+(margin+(isFaded?1:0))*(1-ray.closestPointToPointParameter(tree.near,true));
      if(inside && !isFaded) {
        const glass=glassOf(tree.fadeMaterial);
        const ghost=new T.Mesh(tree.chunk.geometry,Array.isArray(tree.fadeMaterial)?glass:glass[0]);
        ghost.castShadow=false;ghost.layers.mask=tree.chunk.layers.mask;
        ghost.matrix.copy(tree.home);ghost.matrixAutoUpdate=false;
        group.add(ghost);ghost.updateMatrixWorld(true);faded.set(tree,ghost);
        if(tree.chunk.castShadow){
          const shade=shadeOf(tree.chunk.geometry,tree.chunk.material,tree.chunk);
          shade.matrix.copy(tree.home);shade.matrixAutoUpdate=false;
          group.add(shade);shade.updateMatrixWorld(true);fadedShade.set(tree,shade);
        }
        tree.chunk.setMatrixAt(tree.instance,dynamicMatrix.makeScale(0,0,0));tree.chunk.instanceMatrix.needsUpdate=true;
        standIn(tree);
        thinning.set(tree,{ghost,glass,clear:(Array.isArray(tree.fadeMaterial)?tree.fadeMaterial:[tree.fadeMaterial]).map(m=>m.opacity),share:1,to:0});
      } else if(isFaded) {
        const thin=thinning.get(tree);
        if(thin){thin.to=inside?0:1;if(thin.to)standIn(tree);}
      }
    }
    for(const [tree,thin] of thinning){
      thin.share=thin.to?Math.min(1,thin.share+dt/CANOPY_SECONDS):Math.max(0,thin.share-dt/CANOPY_SECONDS);
      const s=thin.share*thin.share*(3-2*thin.share),solid=standIns.get(tree)!;
      (solid.geometry.getAttribute('door') as T.InstancedBufferAttribute).setXY(0,s,0).needsUpdate=true;
      solid.visible=s>.001;thin.ghost.visible=s<.999;
      thin.glass.forEach((m,i)=>{m.opacity=thin.clear[i]*(1-s);});
      if(thin.to&&thin.share>=1){
        // Solid again: the tree back among its own, the copy and its shadow gone.
        thinning.delete(tree);solid.visible=false;solid.removeFromParent();
        thin.ghost.removeFromParent();for(const m of thin.glass)m.dispose();
        faded.delete(tree);
        fadedShade.get(tree)?.removeFromParent();fadedShade.delete(tree);
        if(tree.instance>=0){tree.chunk.setMatrixAt(tree.instance,tree.home);tree.chunk.instanceMatrix.needsUpdate=true;}
      } else if(!thin.to&&thin.share<=0&&solid.parent)solid.removeFromParent();
    }
  }
  for(const part of group.children)if(part.name.startsWith('stair-'))ranges.set(part,STREET_DETAIL);
  freezeStatic();
  let reach=1,reducedScenery=false,sparer=0,reachAt=0,joinBands=false;
  /** Props are left out past the end of their fade; while the drawn reach eases after a change, the wider of the two. */
  const cullReach=()=>Math.max(reach,fadeReach.value<1e3?fadeReach.value:0);
  /** From high above, small things shrink away sooner: they are specks by then. */
  function showChunks(x:number,z:number,overview:boolean,force=false,height=0) {
    // Called with force after a jump to another place or a change of quality: there, everything is simply in place.
    const jump=force||overview!==lastChunkOverview||(x-lastChunkX)**2+(z-lastChunkZ)**2>400&&lastChunkX!==Infinity;
    if(jump){lookJump=true;rangesDirty=true;}
    fadeFocus.value.set(x,0,z);
    const near=Math.max(.22,Math.min(reducedScenery?SPARE_REACH[sparer]:detail.reach,1-(height-14)/46));
    if(Math.abs(near-reach)>.04||near>=detail.reach&&reach!==near){reach=near;force=true;}
    if(overview||jump)fadeReach.value=overview?1e4:reach;
    if(!force && overview===lastChunkOverview && (overview || (x-lastChunkX)**2+(z-lastChunkZ)**2+(height-lastChunkY)**2<4))return false;
    lastChunkX=x; lastChunkZ=z; lastChunkY=height; lastChunkOverview=overview;
    let changed=false;
    const cull=(tiles:Map<string,Tile>,limit:number)=>{
      const reach_=limit*cullReach();
      for(const tile of tiles.values()){
        const {min,max}=tile.box;
        const dx=Math.max(min.x-x,0,x-max.x), dz=Math.max(min.z-z,0,z-max.z);
        // Culled only past the fade end, where every prop in the tile has already shrunk away.
        const visible=overview||dx*dx+dz*dz<reach_*reach_;
        if(tile.group.visible!==visible){tile.group.visible=visible;changed=true;}
      }
    };
    for(const tile of skylineTiles.values())if(!tile.group.visible){tile.group.visible=true;changed=true;}
    cull(midTiles,midFade.y+2);
    cull(detailTiles,detailFade.y+2);
    if(structureFade)cull(structureTiles,structureFade.y+2);
    if(swapFarHouses(x,z,overview,height))rangesDirty=true;
    for(const grove of groves)grove.place(x,z,overview,reducedScenery?SPARE_TREES[sparer]:detail.trees,jump,coarseDevice?height:undefined);
    drawNearby(x,z,overview);
    // The static map skips limitScenery. Resolve both halves of every swap
    // now, including objects hidden by the compact view on the last frame.
    if(overview){
      beyond.clear();outside.length=0;
      lookJump=true;showLooks();
      for(const thing of afloat())FADES.set(thing,true,0,true);
    }
    return changed;
  }
  /** Follow the camera's heading; cheap to call every frame. */
  function aim(yaw:number) {
    const x=-Math.sin(yaw),z=-Math.cos(yaw);
    if(lastChunkOverview||x*aimX+z*aimZ>.975)return;
    aimX=x;aimZ=z;drawNearby(nearX,nearZ,false);
  }
  function gazeboTread(x:number,y:number,z:number) {
    for(const floor of gazeboFloors){
      const radius=Math.hypot(x-floor.x,z-floor.z);
      const tread=floor.steps.find(step=>radius<step.radius-.025&&Math.abs(step.y-y)<.25);
      if(tread)return tread.y;
    }
    return y;
  }
  /** The see-through leaves, which are otherwise first met with a tree in front of the camera. */
  function ghosts() {
    const all=new T.Group(), met=new Set<T.Material>();
    const add=(geometry:T.BufferGeometry,material:T.Material|T.Material[])=>{
      const list=Array.isArray(material)?material:[material];
      if(list.every(m=>met.has(m)))return;
      for(const m of list)met.add(m);
      all.add(new T.Mesh(geometry,material));
    };
    const unseenOf=(m:T.Material|T.Material[])=>Array.isArray(m)?m.map(unseenCopy):unseenCopy(m);
    const doors=new Set<T.Material>();
    for(const tree of vegetation){
      add(tree.chunk.geometry,tree.fadeMaterial);
      if(tree.chunk.castShadow)add(tree.chunk.geometry,unseenOf(tree.chunk.material));
      // The solid stand-in a thinning canopy goes out through.
      const door=instanceDoor(tree.chunk.material as T.Material);
      if(!doors.has(door)){
        doors.add(door);
        const shape=new T.BufferGeometry();
        for(const [name,attribute] of Object.entries(tree.chunk.geometry.attributes))shape.setAttribute(name,attribute);
        shape.setIndex(tree.chunk.geometry.index);
        shape.setAttribute('door',new T.InstancedBufferAttribute(new Float32Array([1,0]),2));
        const solid=new T.InstancedMesh(shape,door,1);solid.receiveShadow=true;solid.setMatrixAt(0,tree.home);
        all.add(solid);
      }
    }
    for(const tree of officialCanopies)for(const leaf of tree.meshes){
      add(leaf.mesh.geometry,leaf.fade);
      if(leaf.mesh.castShadow)add(leaf.mesh.geometry,unseenOf(leaf.solid));
    }
    // The shadow pass of the solid copies, too: the warm-up draws shadows with these in the scene.
    for(const mesh of all.children as T.Mesh[])if((Array.isArray(mesh.material)?mesh.material:[mesh.material]).some(m=>!m.colorWrite))mesh.castShadow=true;
    return all;
  }
  function canDressAsset(id: AssetId, actors: readonly { x: number; z: number; radius: number }[]) {
    const anchors = batch.get(id);
    const prior = provisional.get(id);
    if (!anchors || !prior || (!prior.colliders.length && id!=='cliff-rock')) return true;
    // Keep the current collider while an actor overlaps the authored footprint.
    // Approved GLBs may measure up to 12% more than the declared footprint.
    const [width, depth] = ASSETS[id].size;
    return !fitOfficialPlacements(id,anchors).some(anchor => {
      const rock = id==='cliff-rock' ? rockPlacement(id,anchor) : undefined;
      const p = rock ?? anchor;
      const [sx,,sz] = p.stretch ?? [1,1,1], scale = anchor.scale ?? 1;
      const angle = p.yaw, cos = Math.cos(angle), sin = Math.sin(angle);
      const halfWidth = Math.max(width*sx*scale*.56, id==='flower-arch' ? 4 : 0);
      const halfDepth = depth*sz*scale*.56;
      return actors.some(actor => {
        const dx = actor.x-p.x, dz = actor.z-p.z;
        return Math.abs(dx*cos-dz*sin) < halfWidth+actor.radius && Math.abs(dx*sin+dz*cos) < halfDepth+actor.radius;
      });
    });
  }
  function dressAsset(id: AssetId, appearance: Appearance, physics: {
    addObstacle(box: IslandCollider): void; removeObstacle(box: IslandCollider): void;
  }, ready: (roots: T.Object3D[]) => Promise<void>, shown: () => void) {
    const prior = provisional.get(id);
    const anchors = batch.get(id);
    if (!prior || !anchors) {
      disposeGroup(appearance.model);
      return;
    }
    const boxStart = boxes.length, visuals: T.Object3D[] = [];
    placeAsset(id, anchors, appearance, visuals);
    flushFoundations(visuals);
    for (const box of boxes.slice(boxStart)) physics.addObstacle(box);
    for (const box of prior.colliders) {
      physics.removeObstacle(box);
      boxes.splice(boxes.indexOf(box), 1);
    }
    for (const tree of prior.vegetation) {
      faded.get(tree)?.removeFromParent();
      faded.delete(tree);
      vegetation.splice(vegetation.indexOf(tree), 1);
    }
    npcs.refreshStaticObstacles();
    provisional.delete(id);
    freezeStatic();
    // The stand-in stays in view until the graphics card has everything it needs to draw the real thing.
    for (const root of visuals) root.visible = false;
    void ready(visuals).catch(() => {}).then(() => {
      for (const root of visuals) root.visible = true;
      // Procedural meshes only borrow the island's shared materials.
      const geometry = new Set<T.BufferGeometry>();
      for (const root of prior.visuals) {
        root.removeFromParent();
        root.traverse(object => {
          if (object instanceof T.InstancedMesh) object.dispose();
          if (object instanceof T.Mesh) geometry.add(object.geometry);
        });
      }
      geometry.forEach(mesh => mesh.dispose());
      shown();
    });
  }
  /** Once everything stands where it will stay: the walls under the sloped houses, one draw rather than one for each. */
  function joinFoundations() {
    if(provisional.size)return;
    const own=group.children.filter((o):o is T.Mesh=>o.name==='island-foundations');
    if(own.length<2)return;
    const merged=mergeGeometries(own.map(o=>o.geometry),false);
    if(!merged)return;
    for(const mesh of own){mesh.removeFromParent();mesh.geometry.dispose();}
    const all=new T.Mesh(merged,foundationMaterial);
    all.name='island-foundations';all.receiveShadow=true;group.add(all);freezeStatic();
  }
  registerVista(group,'town');
  return {group,pieces,structures,boxes,spinners,water,joinFoundations,fountain,waterfall,sky,npcs,moonBounds,ready:housing.ready,registerVista,
    limitScenery,restoreScenery,
    /** Once the seabed is there, the ground beneath the shelf only hides it: take those triangles out. */
    trimShelf(){
      for(const piece of pieces){
        const {geometry}=piece;
        const depth=geometry.getAttribute('altitude'),index=geometry.index!,kept:number[]=[];
        for(let i=0;i<index.count;i+=3){
          const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
          if(Math.max(depth.getX(a),depth.getX(b),depth.getX(c))>=-1.9)kept.push(a,b,c);
        }
        if(kept.length===index.count)continue;
        // The pets still walk and swim over the whole of it, so only the picture gets the shorter list.
        const drawn=new T.BufferGeometry();
        for(const [name,attribute] of Object.entries(geometry.attributes))drawn.setAttribute(name,attribute);
        drawn.setIndex(kept);drawn.boundingSphere=geometry.boundingSphere;drawn.boundingBox=geometry.boundingBox;
        structures.push(geometry);piece.geometry=drawn;
      }
    },
    frameScenery(camera:T.Camera,pet:{x:number;y:number;z:number},overview:boolean,level:number,still:boolean,initial=false,cpuLimited=false){
      const eye=camera.position,reduce=level>0,spare=Math.max(0,Math.min(2,level-1));
      // From a balloon more of the coastline and skyline is kept: the ranges a weak device keeps grow with the height,
      // a quarter at a time, each step faded in.
      const lift=Math.round((1+Math.max(0,eye.y-12)/10)*4)/4;
      if(lift!==rangeLift){rangeLift=lift;rangesDirty=true;}
      if(reducedScenery!==reduce||sparer!==spare){
        // The band's shader is opaque up close. On a CPU-bound visit at the
        // lowest level, send both parts together. Keep the two batches when
        // shading is the bottleneck, and hold the choice until the next level.
        joinBands=level===3&&cpuLimited;
        // Use the same transition as walking across the range boundary.
        reducedScenery=reduce;sparer=spare;rangesDirty=true;
        lastChunkX=Infinity;
      }
      // The player has not seen the full-detail calibration frames. Enter directly
      // at the selected reach instead of spending the first seconds fading down.
      if(initial)showChunks(pet.x,pet.z,overview,true,pet.y);
      const time=performance.now();
      // A tree that settles at a level can fill a batch that was empty, and an empty batch is left out of the draw until
      // the ranges are looked at again: without that look the tree would be missing until the pet next moves.
      for(const grove of groves)if(grove.step(time))rangesDirty=true;
      // The props' drawn reach follows the height and the quality over about half a second, never in a step.
      if(!overview&&fadeReach.value<1e3&&fadeReach.value!==reach){
        const easing=reducedScenery&&reach<fadeReach.value?150:400;
        fadeReach.value+=(reach-fadeReach.value)*Math.min(.35,(time-reachAt)/easing);
        // Repack once the transition ends, even for a stationary player. Otherwise the old,
        // wider band keeps drawing invisible props until the pet next travels two metres.
        if(Math.abs(fadeReach.value-reach)<.005){fadeReach.value=reach;lastChunkX=Infinity;}
      }
      reachAt=time;
      halos.visible=!overview&&SEA_VIEW.dark.value+SEA_VIEW.rain.value+SEA_VIEW.dusk.value>.01;
      // Over the Snow Kingdom the same clouds bring snow (snow/weather.ts).
      rain.visible=!overview&&!still&&eye.x<284&&rain.material.uniforms.rain.value>.01;
      motes.visible=!overview&&!still&&eye.y<36&&eye.y>.15;
      seagulls.visible=!still;
      // Each of these has faded away by itself before its line: petals past 48 m, sunbeams by 52 m up.
      petals.visible=!overview&&!still&&eye.y<60&&eye.y>.15;
      smoke.visible=!overview&&!still&&eye.y>.15;
      sunbeams.visible=!overview&&!still&&eye.y<52&&eye.y>.15;
      petSight.value.set(pet.x,overview?-1e4:pet.y+.51,pet.z);
      grass.update(camera,pet,overview,level,still,initial);
      const glow=1-T.MathUtils.smoothstep(eye.distanceTo(orrery.position),170,220);
      (orrery.userData.fade as {value:number}).value=glow;orrery.visible=!overview&&glow>0;
    },
    /** Rock the leaves of the tree that stands here, about its foot; 0 puts them back. One thinned out before the camera stays still. */
    sway(x:number,z:number,tilt:number) {
      for(const tree of vegetation){
        const e=tree.home.elements;
        if(tree.instance<0||faded.has(tree)||Math.abs(e[12]-x)>1.2||Math.abs(e[14]-z)>1.2)continue;
        tree.chunk.setMatrixAt(tree.instance,tilt?dynamicMatrix.makeTranslation(e[12],e[13],e[14]).multiply(rocked.makeRotationZ(tilt)).multiply(rockBack.makeTranslation(-e[12],-e[13],-e[14])).multiply(tree.home):tree.home);tree.chunk.instanceMatrix.needsUpdate=true;
      }
    },mow:grass.mow,gazeboTread,softenCanopies,showChunks,aim,ghosts,canDressAsset,dressAsset,
    addResidents(models:TrialModel[],addObstacle:(box:IslandCollider)=>void) {
      for(const model of models) {
        const box=registerTrial(model);
        if(box)addObstacle(box);
      }
      npcs.addResidents(models);
    },
    finish() {
    for(const {view} of vistas)view.clear();
    instances.clear();
    housing.dispose();
    fountain.release();
    sky.release();
    npcs.release();
    const geometry=new Set<T.BufferGeometry>(), materials=new Set<T.Material>([fadeMaterial,solidMaterial,stoneFaces,rock,board,flagStone,foundationMaterial,terrainMaterial,water.material]);
    group.traverse(o=>{if(o instanceof T.Mesh||o instanceof T.Points){geometry.add(o.geometry); for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);}});
    for(const tree of officialCanopies)for(const leaf of tree.meshes)
      for(const m of [...(Array.isArray(leaf.solid)?leaf.solid:[leaf.solid]),...(Array.isArray(leaf.fade)?leaf.fade:[leaf.fade])])materials.add(m);
    for(const tree of vegetation)for(const m of Array.isArray(tree.fadeMaterial)?tree.fadeMaterial:[tree.fadeMaterial])materials.add(m);
    for(const byRange of fadeVariants.values())for(const m of byRange.values())materials.add(m);
    structures.forEach(g=>geometry.add(g));
    geometry.forEach(g=>g.dispose());
    for(const m of materials) {
      for(const v of Object.values(m))if(v instanceof T.Texture)v.dispose();
      m.dispose();
    }
    for(const t of Object.values(textures))t.dispose();
    art.water?.dispose();
    water.material.uniforms.foam.value?.dispose();group.removeFromParent();
  }};
}

export function overviewCamera(aspect:number) {
  // Steep enough that the harbour in front never hides the first island behind it.
  // From far off, so that the Future City in front is drawn no larger than the town behind it.
  // An upright phone looks down more steeply, which spreads the islands over its height.
  const pitch=aspect<.8?1.16:.86,distance=620;
  const camera=new T.PerspectiveCamera(40,aspect,150,2600), focus=new T.Vector3(WIDTH/2,3,DEPTH/2), point=new T.Vector3();
  const outline=[...COASTS.flatMap(coast=>coast.map(([x,z])=>[x,0,z] as const)),[184,30,30],[65,14,34],[184,26,238],[-34,4,238],[22,4,294],[-7,62,272],
    // A wide screen has room for the near shore of the Snow Kingdom.
    ...(aspect>1.15?[[350,0,110],[350,0,215]]:[]) as [number,number,number][]] as const;
  // Frame the coastlines and the Future City whatever the shape of the screen.
  for(let pass=0;pass<7;pass++){
    camera.position.set(focus.x,focus.y+Math.sin(pitch)*distance,focus.z+Math.cos(pitch)*distance);
    camera.lookAt(focus);camera.updateMatrixWorld();camera.updateProjectionMatrix();
    let left=Infinity,right=-Infinity,low=Infinity,high=-Infinity;
    for(const [x,y,z] of outline){
      point.set(x,y,z).project(camera);
      left=Math.min(left,point.x);right=Math.max(right,point.x);low=Math.min(low,point.y);high=Math.max(high,point.y);
    }
    const half=Math.tan(T.MathUtils.degToRad(camera.fov)/2);
    focus.x+=(left+right)/2*half*aspect*distance;
    // The place buttons run along the bottom edge; the quest signs stand above the town's far end, under the top buttons.
    focus.z-=((low+high)/2-.01)*half*distance/Math.sin(pitch);
    camera.fov=T.MathUtils.radToDeg(2*Math.atan(half*Math.max((right-left)/1.88,(high-low)/1.45)));
  }
  camera.updateProjectionMatrix();camera.updateMatrixWorld();return camera;
}
