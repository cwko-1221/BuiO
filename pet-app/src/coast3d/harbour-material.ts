import * as T from 'three';
import colorUrl from './harbour/harbour-color.webp?url';
import surfaceUrl from './harbour/harbour-orm.webp?url';
import glowUrl from './harbour/harbour-emissive.webp?url';

/** Every Starsail Harbour model shares this one material, so a whole building is a single draw. */
let shared:Promise<T.MeshStandardMaterial>|undefined;
export function harbourMaterial() {
  shared??=(async()=>{
    const loader=new T.TextureLoader();
    const [map,surface,glow]=await Promise.all([colorUrl,surfaceUrl,glowUrl].map(url=>loader.loadAsync(url)));
    for(const texture of [map,surface,glow]){
      texture.flipY=false;texture.anisotropy=4;texture.userData.sharedAtlas=true;
    }
    map.colorSpace=glow.colorSpace=T.SRGBColorSpace;
    const material=new T.MeshStandardMaterial({name:'HarbourAtlas',map,vertexColors:true,roughness:1,metalness:1,
      roughnessMap:surface,metalnessMap:surface,emissive:0xffffff,emissiveMap:glow});
    // Leaving the island releases the GPU copies; the next visit starts afresh.
    material.addEventListener('dispose',()=>{shared=undefined;});
    return material;
  })().catch(error=>{shared=undefined;throw error;});
  return shared;
}
export async function dressHarbourModel(scene:T.Object3D) {
  const meshes:T.Mesh[]=[];
  scene.traverse(node=>{if(node instanceof T.Mesh&&!Array.isArray(node.material)&&node.material.name==='HarbourAtlas')meshes.push(node);});
  if(!meshes.length)return;
  const material=await harbourMaterial();
  for(const mesh of meshes){(mesh.material as T.Material).dispose();mesh.material=material;}
}
