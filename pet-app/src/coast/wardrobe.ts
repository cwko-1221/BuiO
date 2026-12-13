import fits from './gear-fit.json';
import { hasWalker, walkerModelId } from './pet-model-ids';

export const styles3d = [
  ['01','海岸探險帽','Explorer cap'],['02','月牙葉冠','Moon tiara'],
  ['04','月影半面罩','Moon mask'],['05','海岸領巾','Coastal scarf'],
  ['06','月光吊墜項圈','Moon collar'],['07','海岸雙扣護胸','Chest guard'],
  ['08','星光背心胸片','Star bib'],['09','海岸雙側鞍袋','Saddlebags'],
  ['10','月光短翼背飾','Fairy wings'],['11','海玻璃貝殼','Sea shell'],['12','月灣星晶','Star crystal']
];
export type Fit = { center:number[], size:number[], bone?:string, offset?:number, pitch?:number, wrap?:boolean, flare?:number, mask?:boolean, crown?:boolean, pad?:boolean, radius?:number };
/** The places measured on one 3D model; several species may share it. */
export function gearFits(modelId:string): Record<string,Fit> | undefined {
  return (fits as Record<string,Record<string,Fit>>)[modelId];
}
export function wardrobe(species:string): Record<string,Fit> | undefined {
  return hasWalker(species) ? gearFits(walkerModelId(species)) : undefined;
}
