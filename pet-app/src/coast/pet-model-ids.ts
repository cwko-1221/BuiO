const pets: Record<string, string> = {
  'starpatch-cat': 'star-cat', 'cloud-ear-dog': 'blue-puppy', 'golden-retriever-dog': 'golden-pup',
  'sunny-golden-retriever': 'sunny-golden',
  'pudding-pig': 'pig', 'rosy-pig': 'rosy-pig', 'crescent-rabbit': 'rabbit', 'spark-hamster': 'hamster',
  'thunderhorn-goat': 'goat', 'coral-seal': 'seal', 'snowfeather-penguin': 'penguin', 'mossback-turtle': 'turtle',
  'bubble-otter': 'blue', 'leaftail-fox': 'kitten', 'bamboo-panda': 'panda',
};

export function hasWalker(petId: string) {
  return Object.hasOwn(pets, petId);
}

export function walkerModelId(petId: string) {
  return hasWalker(petId) ? pets[petId] : 'golden-pup';
}
