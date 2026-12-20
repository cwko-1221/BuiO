import * as T from 'three';
import type { SnowFinishes } from './finishes';

/** One shape of the kit: its geometry for each surface it is made of, and where it turns about. */
export type KitPart={geometry:T.BufferGeometry;kind:string;at:readonly [number,number,number]};
export type Kit=ReadonlyMap<string,readonly KitPart[]>;
const WHITE=new T.Color(1,1,1);

/** Many of one thing, however many surfaces it has: one draw for each surface. Colours fall on its plain parts only. */
export class Herd {
  readonly group=new T.Group();
  private readonly meshes:{mesh:T.InstancedMesh;plain:boolean}[];
  constructor(kit:Kit,name:string,finishes:SnowFinishes,private readonly most:number,shadow=false) {
    const parts=kit.get(name);if(!parts)throw Error('Snow Kingdom kit has no '+name);
    this.group.name='snow-'+name;
    this.meshes=parts.map(({geometry,kind})=>{
      const mesh=new T.InstancedMesh(geometry,finishes.kinds.get(kind)??finishes.kinds.get('')!,most);
      mesh.name='snow-'+name+(kind&&'-'+kind);mesh.count=0;mesh.frustumCulled=false;mesh.castShadow=shadow&&kind!=='glass';mesh.receiveShadow=true;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      for(let i=0;i<most;i++)mesh.setColorAt(i,WHITE);
      this.group.add(mesh);return {mesh,plain:kind===''};
    });
  }
  set(i:number,matrix:T.Matrix4){if(i<this.most)for(const {mesh} of this.meshes)mesh.setMatrixAt(i,matrix);}
  tint(i:number,colour:T.Color){if(i<this.most)for(const {mesh,plain} of this.meshes)if(plain)mesh.setColorAt(i,colour);}
  /** How many there are now; everything set since is sent. */
  show(count:number,colours=false) {
    for(const {mesh} of this.meshes){mesh.count=Math.min(count,this.most);mesh.instanceMatrix.needsUpdate=true;if(colours&&mesh.instanceColor)mesh.instanceColor.needsUpdate=true;}
  }
  release(){this.group.removeFromParent();for(const {mesh} of this.meshes)mesh.dispose();}
}
