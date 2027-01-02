// Run from the repository root. Tool dependencies are isolated from the game:
// npm install --prefix tmp/moonbay-kit @gltf-transform/core@4 @gltf-transform/functions@4
import {createRequire} from 'node:module';
import * as T from '../../pet-app/node_modules/three/build/three.module.js';
import path from 'node:path';
const require=createRequire(path.resolve('tmp/moonbay-kit/package.json'));
const {NodeIO,Document}=require('@gltf-transform/core');
const {dedup,prune}=require('@gltf-transform/functions');
export {T,Document};
export const io=new NodeIO().registerExtensions(require('@gltf-transform/extensions').ALL_EXTENSIONS),V=(...p)=>new T.Vector3(...p),C=c=>new T.Color(c),TAU=Math.PI*2;
export const models='pet-app/src/coast3d/models/';
let seed;
export const reset=n=>seed=n;
export const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
export const range=(a,b)=>a+(b-a)*rnd();
export class Batch{
  p=[];n=[];rgb=[];uv=[];ix=[];
  vertex(p,n,c,u=0,v=0){
    this.p.push(...p);this.n.push(...n);this.rgb.push(c.r,c.g,c.b);this.uv.push(u,v);return this.p.length/3-1;
  }
  quad(a,b,c,d){this.ix.push(a,b,d,d,b,c)}
  geo(g,c){
    const p=g.attributes.position,n=g.attributes.normal,offset=this.p.length/3;
    for(let i=0;i<p.count;i++){
      const v=V().fromBufferAttribute(p,i),normal=V().fromBufferAttribute(n,i);
      this.vertex(v,normal,typeof c==='function'?c(v,normal):C(c));
    }
    if(g.index)for(const i of g.index.array)this.ix.push(i+offset);
    else for(let i=0;i<p.count;i++)this.ix.push(i+offset);
    g.dispose();
  }
  attach(doc,name,parent,texture,mask=false){
    const buf=doc.getRoot().listBuffers()[0]||doc.createBuffer();
    const acc=(array,type)=>doc.createAccessor().setBuffer(buf).setArray(array).setType(type);
    const mat=doc.createMaterial(name).setMetallicFactor(0).setRoughnessFactor(name==='SeafrontGlass'?.26:.91).setDoubleSided(true);
    const prim=doc.createPrimitive().setMaterial(mat)
      .setIndices(acc(this.p.length/3>65535?new Uint32Array(this.ix):new Uint16Array(this.ix),'SCALAR'))
      .setAttribute('POSITION',acc(new Float32Array(this.p),'VEC3'))
      .setAttribute('NORMAL',acc(new Float32Array(this.n),'VEC3'))
      .setAttribute('COLOR_0',acc(new Uint8Array(this.rgb.map(v=>Math.max(0,Math.min(255,Math.round(v*255))))),'VEC3').setNormalized(true));
    if(texture){
      mat.setBaseColorTexture(doc.createTexture().setImage(texture).setMimeType('image/png'));
      prim.setAttribute('TEXCOORD_0',acc(new Float32Array(this.uv),'VEC2'));
    }
    if(mask)mat.setAlphaMode('MASK').setAlphaCutoff(.44);
    parent.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
  }
}
export async function save(doc,id){
  await doc.transform(prune({keepAttributes:true}),dedup());
  const data=await io.writeBinary(doc);
  await io.write(models+id+'.glb',doc);
  const tris=doc.getRoot().listMeshes().flatMap(m=>m.listPrimitives()).reduce((a,p)=>a+p.getIndices().getCount()/3,0);
  console.log(id,tris,'triangles',Math.round(data.length/1024),'KiB');
}
