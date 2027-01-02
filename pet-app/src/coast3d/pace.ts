import { walkerModelId } from '../coast/pet-model-ids';

/** How fast each pet strolls and runs, in metres a second. Walking is a stroll and running is quick; the light-footed ones are quicker at both. */
const PACES:Readonly<Record<string,readonly [walk:number,run:number]>>={
  rabbit:[2.52,7.0],'star-cat':[2.45,6.8],kitten:[2.45,6.8],goat:[2.41,6.7],
  'blue-puppy':[2.37,6.6],'golden-pup':[2.37,6.5],'sunny-golden':[2.37,6.5],'ice-dragon':[2.37,6.6],'demon-warrior':[2.37,6.6],
  'fantasy-dragon':[2.29,6.4],hamster:[2.29,6.4],'butterfly-fairy':[2.29,6.3],'angelic-warrior':[2.15,6.3],'anime-fox-girl':[2.05,5.5],'circus-clown':[2.29,6.3],'executive-suit':[2.26,6.2],
  blue:[2.22,6.1],pig:[2.14,5.9],'rosy-pig':[2.14,5.9],panda:[2.1,5.8],penguin:[2.07,5.7],seal:[2.07,5.6],turtle:[1.99,5.4],
};
export const paceOf=(petId:string)=>{const [walk,run]=PACES[petId]??PACES[walkerModelId(petId)]??[2.29,6.3];return {walk,run};};
