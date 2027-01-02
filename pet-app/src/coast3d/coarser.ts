import * as T from 'three';

/**
 * The same shape with fewer triangles, for a likeness seen from afar: corners within a cell of one another move to
 * one place, and the triangles that leaves without any area are dropped. Every corner keeps its own colour, direction
 * and place in the picture, so walls, roofs and painted trim stay apart. `cell` is in the shape's own units; see grain().
 * The shape itself comes back when there is little to be gained.
 */
export function coarser(source:T.BufferGeometry, cell:number):T.BufferGeometry {
  const at=source.getAttribute('position'),index=source.index,total=index?index.count:at.count;
  const cells=new Map<string,number>(),home=new Uint32Array(at.count),sums:number[]=[];
  for(let i=0;i<at.count;i++){
    const x=at.getX(i),y=at.getY(i),z=at.getZ(i),key=Math.round(x/cell)+','+Math.round(y/cell)+','+Math.round(z/cell);
    let k=cells.get(key);
    if(k===undefined){k=cells.size;cells.set(key,k);sums.push(0,0,0,0);}
    home[i]=k;sums[k*4]+=x;sums[k*4+1]+=y;sums[k*4+2]+=z;sums[k*4+3]++;
  }
  const kept:number[]=[],place=new Map<number,number>(),seen=new Set<string>();
  for(let i=0;i<total;i+=3){
    const a=index?index.getX(i):i,b=index?index.getX(i+1):i+1,c=index?index.getX(i+2):i+2,p=home[a],q=home[b],r=home[c];
    if(p===q||q===r||p===r)continue;
    // Two faces fallen onto the same three corners the same way round are one.
    const least=Math.min(p,q,r),key=least===p?p+','+q+','+r:least===q?q+','+r+','+p:r+','+p+','+q;
    if(seen.has(key))continue;
    seen.add(key);
    for(const v of [a,b,c]){if(!place.has(v))place.set(v,place.size);kept.push(place.get(v)!);}
  }
  if(!kept.length||kept.length>total*.8)return source;
  const made=new T.BufferGeometry(),corners=[...place.keys()];
  for(const [name,from] of Object.entries(source.attributes)){
    const size=from.itemSize;
    if(name==='position'){
      const to=new Float32Array(corners.length*3);
      corners.forEach((v,i)=>{const k=home[v]*4,n=sums[k+3];to[i*3]=sums[k]/n;to[i*3+1]=sums[k+1]/n;to[i*3+2]=sums[k+2]/n;});
      made.setAttribute(name,new T.BufferAttribute(to,3));
      continue;
    }
    if(from instanceof T.BufferAttribute){
      const kind=from.array.constructor as new(length:number)=>typeof from.array,to=new kind(corners.length*size);
      corners.forEach((v,i)=>{for(let c=0;c<size;c++)to[i*size+c]=from.array[v*size+c];});
      made.setAttribute(name,new T.BufferAttribute(to,size,from.normalized));
    }else{
      const to=new Float32Array(corners.length*size);
      corners.forEach((v,i)=>{for(let c=0;c<size;c++)to[i*size+c]=from.getComponent(v,c);});
      made.setAttribute(name,new T.BufferAttribute(to,size));
    }
  }
  made.setIndex(kept);made.computeBoundingBox();made.computeBoundingSphere();
  return made;
}

/** A cell such that the shape is at most `parts` of them along its longest side. */
export function grain(shape:T.BufferGeometry, parts:number) {
  if(!shape.boundingBox)shape.computeBoundingBox();
  const size=shape.boundingBox!.getSize(new T.Vector3());
  return Math.max(size.x,size.y,size.z,1e-6)/parts;
}
