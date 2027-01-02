import * as T from 'three';
import { shore, terrain } from '../island';
import { snowEdge } from '../snow/lie';
import { SEA_ORIGIN, WORLD } from './realm';

export const MIDDLE=[SEA_ORIGIN.x+80,SEA_ORIGIN.z+80] as const, GARDEN=62, FLOOR=SEA_ORIGIN.y+4.5;

/** The open sea floor: the island's own shelf, then a slope down to the sand that the garden lies in. */
export function seabed(x:number,z:number) {
  const town=shore(x,z),snow=x>250?snowEdge(x,z)*.8:-999,edge=Math.max(town,snow);
  if(snow>=0)return .6;
  if(edge>=0)return Math.min(1.4,terrain(Math.max(0,Math.min(240,x)),Math.max(0,Math.min(288,z))).y);
  const shelf=edge>-9?edge*.3:-2.7+(edge+9)*(.72+.16*Math.sin(x*.07)*Math.cos(z*.06));
  const dunes=1.3*Math.sin(x*.075+Math.sin(z*.05)*1.6)*Math.cos(z*.062+x*.021)+.5*Math.sin(x*.21-z*.17);
  const far=Math.hypot(x-MIDDLE[0],z-MIDDLE[1])-GARDEN, open=Math.max(0,Math.min(1,(far-1.5)/16)), deep=FLOOR+dunes*open*open*(3-2*open);
  // Rounded where the slope meets the sand.
  const gap=shelf-deep, lie=gap>4?shelf:gap<-4?deep:deep+(gap+4)*(gap+4)/16;
  // The garden's edge is level, so the two floors meet without a step.
  const join=Math.max(0,Math.min(1,far/13));
  return FLOOR+(lie-FLOOR)*join*join*(3-2*join);
}

export function floorGrid(step:number){
  const across=Math.ceil((WORLD[2]-WORLD[0]+48)/step), down=Math.ceil((WORLD[3]-WORLD[1]+48)/step);
  return {across,down,step,x0:WORLD[0]-24,z0:WORLD[1]-24,points:(across+1)*(down+1)};
}

const sand=['#c9cfc4','#efe3c4','#a3bfc2','#a3b1b4','#d2d4c4'].map(hex=>new T.Color(hex));
const tone=new T.Color();

/** Identical on the build machine and the fallback path. Only height and
 * paint need baking. Positions, UVs, normals and indices are reconstructed. */
export function sampleFloor(x:number,z:number,paint:Uint8Array,offset:number){
  const y=seabed(x,z),rim=Math.hypot(x-MIDDLE[0],z-MIDDLE[1])-GARDEN;
  const t=.5+.5*Math.sin(x*.16+Math.sin(z*.11)*2)*Math.cos(z*.14), steep=Math.min(1,Math.abs(seabed(x+1,z)-y)+Math.abs(seabed(x,z+1)-y));
  tone.copy(sand[0]).lerp(sand[1],t).lerp(sand[2],.4*(.5+.5*Math.sin(x*.05-z*.07))).lerp(sand[3],Math.max(0,steep-.45)*1.4).lerp(sand[4],Math.max(0,1-Math.max(0,rim)/10));
  paint.set([Math.sqrt(tone.r)*255,Math.sqrt(tone.g)*255,Math.sqrt(tone.b)*255,0],offset);
  return y-(rim<-.5?.24:rim<2.6?.14:0);
}

export function bakeFloor(){
  const {across,down,x0,z0,step,points}=floorGrid(3.2);
  const bytes=new Uint8Array(points*8), heights=new Float32Array(bytes.buffer,0,points);
  for(let j=0,n=0;j<=down;j++)for(let k=0;k<=across;k++,n++){
    heights[n]=sampleFloor(x0+k*step,z0+j*step,bytes,(points+n)*4);
  }
  return bytes;
}
