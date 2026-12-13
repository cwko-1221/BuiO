import * as T from 'three';
import { loadWalker } from './pet-model';

export async function drawOutfit(image:HTMLImageElement, species:string, outfit:string[]) {
  if (!image.isConnected) return;
  const walker=await loadWalker(species,1,undefined,'Walk',outfit);
  let renderer:T.WebGLRenderer|undefined;
  try {
    await walker.gearReady;
    if (!image.isConnected) return;
    renderer=new T.WebGLRenderer({alpha:true,antialias:true});
    renderer.setSize(420,420);
    const scene=new T.Scene();
    const light=new T.DirectionalLight(0xffeedc,2.3);
    light.position.set(-3,5,4);
    scene.add(walker.pivot,light,new T.HemisphereLight(0xfff8ef,0xaca5ca,2));
    const h=outfit.some(id=>id==='gear-11'||id==='gear-12')?.95:.72;
    const camera=new T.OrthographicCamera(-h,h,h,-h,.01,20);
    camera.position.set(1.7,1.5,4);
    camera.lookAt(0,.55,0);
    walker.update(.016,false,0);
    renderer.render(scene,camera);
    image.src=renderer.domElement.toDataURL();
  } finally {
    renderer?.dispose();
    renderer?.forceContextLoss();
    walker.release();
  }
}
