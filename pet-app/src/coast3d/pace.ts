import { walkerModelId } from '../coast/pet-model-ids';

/** How fast each pet strolls and runs, in metres a second. Nobody is slow; the light-footed ones are quicker. */
const PACES:Readonly<Record<string,readonly [walk:number,run:number]>>={
  rabbit:[3.3,7.0],'star-cat':[3.2,6.8],kitten:[3.2,6.8],goat:[3.15,6.7],
  'blue-puppy':[3.1,6.6],'golden-pup':[3.1,6.5],'sunny-golden':[3.1,6.5],'ice-dragon':[3.1,6.6],'demon-warrior':[3.1,6.6],
  'fantasy-dragon':[3.0,6.4],hamster:[3.0,6.4],'butterfly-fairy':[3.0,6.3],'circus-clown':[3.0,6.3],'executive-suit':[2.95,6.2],
  blue:[2.9,6.1],pig:[2.8,5.9],'rosy-pig':[2.8,5.9],panda:[2.75,5.8],penguin:[2.7,5.7],seal:[2.7,5.6],turtle:[2.6,5.4],
};
export const paceOf=(petId:string)=>{const [walk,run]=PACES[walkerModelId(petId)]??[3,6.3];return {walk,run};};
