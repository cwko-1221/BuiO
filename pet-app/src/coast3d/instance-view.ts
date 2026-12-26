import * as T from 'three';

/** Three indexes WebGL vertex arrays by geometry and program. Two tiles with
 * the very same geometry but different instance matrices otherwise invalidate
 * each other's binding on every draw. Give each its own geometry id while the
 * immutable vertex and index buffers remain shared. Only use this within one
 * asset, whose tiles are all released together. */
export function tileBindings() {
  const taken=new Set<T.BufferGeometry>();
  return (source:T.BufferGeometry)=>{
    if(!taken.has(source)){taken.add(source);return source;}
    const shape=new T.BufferGeometry();
    shape.name=source.name;
    for(const [name,attr] of Object.entries(source.attributes))shape.setAttribute(name,attr);
    shape.setIndex(source.index);
    shape.groups=source.groups;
    shape.drawRange=source.drawRange;
    shape.boundingBox=source.boundingBox;
    shape.boundingSphere=source.boundingSphere;
    shape.morphAttributes=source.morphAttributes;
    shape.morphTargetsRelative=source.morphTargetsRelative;
    return shape;
  };
}

/** The follow camera eases its field of view every step out of the square. Rebuilding a whole
 * field for a tiny change in lens is expensive. A 1.5% change in either perspective scale
 * shifts that side plane by less than .008 radians (the largest change is at 45 degrees).
 * Compare to the lens at the last rebuild, so these sub-frame changes cannot accumulate. */
export function sameFraming(current:T.Matrix4,previous:T.Matrix4) {
  const a=current.elements,b=previous.elements;
  if(a[11]!==-1||a[8]||a[9])return current.equals(previous);
  for(let i=0;i<16;i++){
    if(a[i]===b[i])continue;
    if((i!==0&&i!==5)||Math.abs(a[i]-b[i])>.015*b[i])return false;
  }
  return true;
}

interface Batch {
  source:T.InstancedMesh;
  view?:T.InstancedMesh;
  epoch:number;
  count:number;
  version:number;
  colorVersion:number;
  selected:number;
  slots:Uint32Array;
  bounds:Float32Array;
}

/**
 * A single draw can cover 256 metres. Three tests the union of the instances, which often
 * intersects the camera even if no individual plant or tree does. Keep an optional camera-only
 * batch. Never reorder the source: shadows, maps and the canopy fades depend on its original slots.
 * Only stationary, ordinary island instances belong here. In particular the animated door batches
 * keep their own per-instance attributes.
 */
export class InstanceView {
  readonly group=new T.Group();
  private readonly batches:Batch[]=[];
  private readonly frustum=new T.Frustum();
  private readonly matrix=new T.Matrix4();
  private readonly sphere=new T.Sphere();
  private readonly eye=new T.Vector3(Infinity,0,0);
  private readonly rotation=new T.Quaternion();
  private readonly projection=new T.Matrix4();
  private epoch=0;

  constructor(){this.group.matrixAutoUpdate=false;this.group.visible=false;}

  add(source:T.InstancedMesh){
    const capacity=source.instanceMatrix.count;
    if(capacity<2||source.morphTexture||!source.frustumCulled||
      Object.values(source.geometry.attributes).some(a=>(a as T.InstancedBufferAttribute).isInstancedBufferAttribute))return;
    if(!source.geometry.boundingSphere)source.geometry.computeBoundingSphere();
    this.batches.push({source,epoch:-1,version:-1,colorVersion:-1,count:0,selected:0,
      slots:new Uint32Array(capacity),bounds:new Float32Array(capacity*4)});
  }

  /** The island's camera and static batches are in world space. The margin covers 0.75 m
   * of travel, .045 radians of rotation, .008 of lens change, and wind. */
  apply(camera:T.Camera,shadows:boolean,hide:(mesh:T.InstancedMesh)=>void){
    if(this.eye.distanceToSquared(camera.position)>.75*.75||Math.abs(this.rotation.dot(camera.quaternion))<.99975||
       !sameFraming(camera.projectionMatrix,this.projection)){
      this.eye.copy(camera.position);this.rotation.copy(camera.quaternion);this.projection.copy(camera.projectionMatrix);
      this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      this.epoch++;
    }
    for(const batch of this.batches){
      const mesh=batch.source;
      // Keep the original mesh for a shadow refresh and for any custom per-draw hooks (e.g. stencil fades).
      if(!mesh.visible||!mesh.count||shadows&&mesh.castShadow||!mesh.layers.test(camera.layers)||
        mesh.onBeforeRender!==T.Object3D.prototype.onBeforeRender)continue;
      if(!mesh.parent?.visible||!mesh.parent.parent?.visible)continue;
      if(batch.epoch!==this.epoch||batch.version!==mesh.instanceMatrix.version||batch.count!==mesh.count||
        batch.colorVersion!==(mesh.instanceColor?.version??-1))this.select(batch);
      if(batch.selected===mesh.count)continue;
      hide(mesh);
      if(batch.selected){
        const view=batch.view!;
        view.material=mesh.material;
        // Three also uses this centre for depth sorting, even when frustumCulled is false.
        if(!mesh.boundingSphere)mesh.computeBoundingSphere();
        view.boundingSphere=mesh.boundingSphere;
        this.group.children.push(view);
      }
    }
    this.group.visible=this.group.children.length>0;
  }

  private select(batch:Batch) {
    const {source,slots,bounds}=batch,colors=source.instanceColor;
    const moved=batch.version!==source.instanceMatrix.version||batch.count!==source.count;
    const dirty=moved||batch.colorVersion!==(colors?.version??-1);
    batch.epoch=this.epoch;batch.version=source.instanceMatrix.version;batch.colorVersion=colors?.version??-1;
    batch.count=source.count;
    let count=0,changed=dirty;
    for(let i=0;i<source.count;i++){
      const offset=i*4;
      if(moved){
        source.getMatrixAt(i,this.matrix);
        this.sphere.copy(source.geometry.boundingSphere!).applyMatrix4(this.matrix).applyMatrix4(source.matrixWorld);
        this.sphere.center.toArray(bounds,offset);bounds[offset+3]=this.sphere.radius;
      }else this.sphere.center.fromArray(bounds,offset);
      this.sphere.radius=bounds[offset+3]+1.4+.055*this.eye.distanceTo(this.sphere.center);
      if(!this.frustum.intersectsSphere(this.sphere))continue;
      if(slots[count]!==i){slots[count]=i;changed=true;}
      count++;
    }
    changed ||= count!==batch.selected;
    batch.selected=count;
    if(!count||count===source.count||!changed)return;
    if(!batch.view){
      const view=batch.view=new T.InstancedMesh(source.geometry,source.material,slots.length);
      view.matrixAutoUpdate=false;view.matrixWorldAutoUpdate=false;
      view.matrixWorld.copy(source.matrixWorld);
      view.frustumCulled=false;view.receiveShadow=source.receiveShadow;
      view.layers.mask=source.layers.mask;view.renderOrder=source.renderOrder;view.name=source.name;
      view.instanceMatrix.setUsage(T.DynamicDrawUsage);
    }
    const view=batch.view;
    view.count=count;
    if(colors&&!view.instanceColor)view.instanceColor=new T.InstancedBufferAttribute(new Float32Array(slots.length*3),3).setUsage(T.DynamicDrawUsage);
    for(let i=0;i<count;i++){
      const from=slots[i];
      source.getMatrixAt(from,this.matrix);view.setMatrixAt(i,this.matrix);
      if(colors)view.instanceColor!.copyAt(i,colors,from);
    }
    view.instanceMatrix.clearUpdateRanges();view.instanceMatrix.addUpdateRange(0,count*16);view.instanceMatrix.needsUpdate=true;
    if(view.instanceColor){
      view.instanceColor.clearUpdateRanges();view.instanceColor.addUpdateRange(0,count*3);view.instanceColor.needsUpdate=true;
    }
  }

  /** These are borrowed for one render only. They own instance buffers, never geometry or materials. */
  restore(){this.group.children.length=0;this.group.visible=false;}
  clear(){
    this.restore();
    for(const batch of this.batches)batch.view?.dispose();
    this.batches.length=0;
  }
}
