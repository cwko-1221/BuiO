import * as T from 'three';
import { SEA_VIEW } from './terrain';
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
      texture.flipY=false;texture.anisotropy=8;texture.minFilter=T.LinearMipmapLinearFilter;texture.userData.sharedAtlas=true;
    }
    map.colorSpace=glow.colorSpace=T.SRGBColorSpace;
    const material=new T.MeshStandardMaterial({name:'HarbourAtlas',map,vertexColors:true,roughness:1,metalness:1,
      roughnessMap:surface,metalnessMap:surface,emissive:0xffffff,emissiveMap:glow});
    // Gate harbour lantern emission by time of day so midday lanterns stay soft cream glass and ignite warmly at dusk/night!
    const base=material.onBeforeCompile, baseKey=material.customProgramCacheKey();
    material.onBeforeCompile=(shader,renderer)=>{
      base.call(material,shader,renderer);
      shader.uniforms.harbourDusk=SEA_VIEW.dusk;
      shader.uniforms.harbourDark=SEA_VIEW.dark;
      shader.uniforms.harbourRain=SEA_VIEW.rain;
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>','#include <common>\nuniform float harbourDusk,harbourDark,harbourRain;')
        .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance*=clamp(harbourDark*1.32+harbourDusk*.78+harbourRain*.22,0.,1.35);');
    };
    material.customProgramCacheKey=()=>baseKey+'|harbour-time-glow';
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
