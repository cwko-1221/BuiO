import * as T from 'three';

/**
 * Three.js works out where every object is for every picture, seen or not. This world holds some 3,000 of them, most
 * of them hidden (the sea from the town, quest props) or standing still, which a school computer feels in each frame.
 * This scene leaves out what is hidden, until it shows, and what has not moved since the last picture.
 */
type Placed=T.Object3D&{placedAt?:number[]};
const usual=T.Object3D.prototype.updateMatrixWorld;

function moved(node:Placed) {
  const p=node.position,q=node.quaternion,s=node.scale,was=node.placedAt;
  if(!was){node.placedAt=[p.x,p.y,p.z,q.x,q.y,q.z,q.w,s.x,s.y,s.z];return true;}
  if(was[0]===p.x&&was[1]===p.y&&was[2]===p.z&&was[3]===q.x&&was[4]===q.y&&was[5]===q.z&&was[6]===q.w&&was[7]===s.x&&was[8]===s.y&&was[9]===s.z)return false;
  was[0]=p.x;was[1]=p.y;was[2]=p.z;was[3]=q.x;was[4]=q.y;was[5]=q.z;was[6]=q.w;was[7]=s.x;was[8]=s.y;was[9]=s.z;
  return true;
}
function walk(node:T.Object3D,force:boolean) {
  // Skinned shapes, cameras and the island keep rules of their own.
  if(node.updateMatrixWorld!==usual){node.updateMatrixWorld(force);return;}
  if(node.matrixAutoUpdate&&moved(node))node.updateMatrix();
  if(node.matrixWorldNeedsUpdate||force){
    if(node.matrixWorldAutoUpdate){
      if(node.parent)node.matrixWorld.multiplyMatrices(node.parent.matrixWorld,node.matrix);
      else node.matrixWorld.copy(node.matrix);
    }
    node.matrixWorldNeedsUpdate=false;force=true;
  }
  for(const child of node.children){
    if(child.visible||(child as T.Bone).isBone)walk(child,force);
    else if(force)child.matrixWorldNeedsUpdate=true;
  }
}

/**
 * Bones move a shape but are never drawn themselves. With nothing hanging from them they are marked hidden, so that
 * three.js does not look through some 25 of them for every resident in every picture; walk() still moves them.
 * Only for a figure that is given nothing to hold later on.
 */
export function restBones(root:T.Object3D) {
  root.traverse(node=>{
    if(!(node as T.Bone).isBone||(node.parent as T.Bone|null)?.isBone)return;
    let bare=true;
    node.traverse(part=>{if((part as T.Mesh).isMesh||(part as T.Points).isPoints||(part as T.Sprite).isSprite||(part as T.Light).isLight)bare=false;});
    if(bare)node.visible=false;
  });
}

export class CoastScene extends T.Scene {
  override updateMatrixWorld(force=false) {
    if(force){super.updateMatrixWorld(true);return;}
    for(const child of this.children)if(child.visible)walk(child,false);
  }
}
