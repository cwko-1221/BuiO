import fits from './gear-fit.json';
import { hasWalker, walkerModelId } from './pet-model-ids';

export const styles3d = [
  ['01','海岸探險帽','Explorer cap'],['02','月牙葉冠','Moon tiara'],
  ['04','月影半面罩','Moon mask'],['05','海岸領巾','Coastal scarf'],
  ['06','月光吊墜項圈','Moon collar'],['07','海岸雙扣護胸','Chest guard'],
  ['08','星光背心胸片','Star bib'],['09','海岸雙側鞍袋','Saddlebags'],
  ['10','月光短翼背飾','Fairy wings'],['11','海玻璃貝殼','Sea shell'],['12','月灣星晶','Star crystal'],
  ['13','草莓絲帶','Strawberry bow'],['14','海鹽小王冠','Sea-salt crown'],
  ['15','招福鈴','Lucky paw bell'],['16','深海水滴','Deep-sea drop'],
  ['17','天使之心','Angel heart'],['18','蘑菇小屋','Mushroom house'],
  ['19','螢火靈焰','Firefly flame'],['20','流星糖','Shooting-star candy']
];
export type Fit = { center:number[], size:number[], bone?:string, offset?:number, pitch?:number, yaw?:number, wrap?:boolean, flare?:number, mask?:boolean, crown?:boolean, pad?:boolean, radius?:number,
  /** The line of a collar round this pet's neck, and its cloth and edging colours. */ cord?:number[][], band?:number[],
  /** How far below the middle of the piece its seat lies. */ saddle?:number };
/** The places measured on one 3D model; several species may share it. */
export function gearFits(modelId:string): Record<string,Fit> | undefined {
  return (fits as Record<string,Record<string,Fit>>)[modelId];
}
export function wardrobe(species:string): Record<string,Fit> | undefined {
  return hasWalker(species) ? gearFits(walkerModelId(species)) : undefined;
}
