import * as T from 'three';

/**
 * A house close by is eleven to sixteen materials, and so as many orders to the graphics card; across the bay it is a
 * few dozen pixels and still as many. This makes one shape of it all, its paint read from the pictures into the corners.
 * `finishOf` tells the house shader what each part is made of, so lamplit windows still glow.
 */
export function farHouse(parts:readonly {geometry:T.BufferGeometry;material:T.Material|T.Material[]}[], finishOf:(material:T.Material)=>number) {
  const at:number[]=[],up:number[]=[],paint:number[]=[],finish:number[]=[],index:number[]=[];
  const p=new T.Vector3(),uv=new T.Vector2(),tint=new T.Color(),own=new T.Color();
  for(const {geometry,material:all} of parts){
    const groups=Array.isArray(all)?geometry.groups:[{start:0,count:Infinity,materialIndex:0}];
    for(const group of groups){
      const material=(Array.isArray(all)?all[group.materialIndex!]:all) as T.MeshStandardMaterial;
      const {position,normal,uv:uvs,color}=geometry.attributes,picture=material.map?sampler(material.map):undefined;
      if(!position||!normal)return;
      const base=at.length/3,kind=finishOf(material);
      for(let i=0;i<position.count;i++){
        p.fromBufferAttribute(position,i);at.push(p.x,p.y,p.z);
        p.fromBufferAttribute(normal,i);up.push(p.x,p.y,p.z);
        tint.copy(material.color);
        if(picture&&uvs)tint.multiply(picture(uv.fromBufferAttribute(uvs as T.BufferAttribute,i),own));
        if(material.vertexColors&&color)tint.multiply(own.setRGB(color.getX(i),color.getY(i),color.getZ(i)));
        paint.push(tint.r,tint.g,tint.b);finish.push(kind);
      }
      const source=geometry.index,total=source?source.count:position.count;
      for(let i=group.start;i<Math.min(total,group.start+group.count);i++)index.push(base+(source?source.getX(i):i));
    }
  }
  const made=new T.BufferGeometry();
  made.setAttribute('position',new T.Float32BufferAttribute(at,3));
  made.setAttribute('normal',new T.Float32BufferAttribute(up,3));
  made.setAttribute('color',new T.Float32BufferAttribute(paint,3));
  made.setAttribute('finishAt',new T.Float32BufferAttribute(finish,1));
  made.setIndex(index);made.computeBoundingSphere();
  return made;
}

const samplers=new WeakMap<T.Texture,((uv:T.Vector2,out:T.Color)=>T.Color)|null>();
/** Colours of a picture as seen from afar: shrunk until each corner of a wall finds its broad tone. */
function sampler(map:T.Texture) {
  const known=samplers.get(map);
  if(known!==undefined)return known??undefined;
  const size=32,canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  let pixels:Uint8ClampedArray|undefined;
  try {ctx!.imageSmoothingQuality='high';ctx!.drawImage(map.image as CanvasImageSource,0,0,size,size);pixels=ctx!.getImageData(0,0,size,size).data;} catch {/* no picture yet: plain paint */}
  if(!pixels){samplers.set(map,null);return;}
  const data=pixels,wrap=(v:number)=>Math.min(size-1,Math.floor((v-Math.floor(v))*size));
  if(map.matrixAutoUpdate)map.updateMatrix();
  const read=(uv:T.Vector2,out:T.Color)=>{
    uv.applyMatrix3(map.matrix);
    const i=(wrap(map.flipY?1-uv.y:uv.y)*size+wrap(uv.x))*4;
    return out.setRGB(data[i]/255,data[i+1]/255,data[i+2]/255,T.SRGBColorSpace);
  };
  samplers.set(map,read);
  return read;
}
