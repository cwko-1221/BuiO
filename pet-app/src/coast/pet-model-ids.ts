const pets: Record<string, string> = {
  'starpatch-cat': 'star-cat', 'cloud-ear-dog': 'blue-puppy', 'golden-retriever-dog': 'golden-pup',
  'sunny-golden-retriever': 'sunny-golden', 'butterfly-fairy': 'butterfly-fairy',
  'demon-warrior': 'demon-warrior', 'fantasy-dragon': 'fantasy-dragon', 'ice-dragon': 'ice-dragon',
  'executive-suit': 'executive-suit', 'circus-clown': 'circus-clown',
  'angelic-warrior': 'angelic-warrior', 'anime-fox-girl': 'anime-fox-girl',
  'wooden-humanoid': 'wooden-humanoid', 'skeleton-warrior': 'skeleton-warrior', 'mystic-hooded': 'mystic-hooded',
  'pudding-pig': 'pig', 'rosy-pig': 'rosy-pig', 'crescent-rabbit': 'rabbit', 'spark-hamster': 'hamster',
  'thunderhorn-goat': 'goat', 'coral-seal': 'seal', 'snowfeather-penguin': 'penguin', 'mossback-turtle': 'turtle',
  'bubble-otter': 'blue', 'leaftail-fox': 'kitten', 'bamboo-panda': 'panda',
};

const COAST_HEIGHTS: Record<string, number> = {
  'butterfly-fairy': 1.65,
  'demon-warrior': 1.70,
  'fantasy-dragon': 1.85,
  'ice-dragon': 2.00,
  'executive-suit': 1.68,
  'circus-clown': 1.72,
  'angelic-warrior': 1.72,
  'anime-fox-girl': 1.65,
  'wooden-humanoid': 1.62,
  'skeleton-warrior': 1.68,
  'mystic-hooded': 1.74,
};

const FLYING_PETS = new Set<string>([
  'butterfly-fairy',
  'fantasy-dragon',
  'ice-dragon',
  'angelic-warrior',
]);

export function hasWalker(petId: string) {
  return Object.hasOwn(pets, petId);
}

export function walkerModelId(petId: string) {
  return hasWalker(petId) ? pets[petId] : 'golden-pup';
}

export function coastWalkerHeight(petId: string) {
  const id = hasWalker(petId) ? pets[petId] : petId;
  return COAST_HEIGHTS[id] ?? 1;
}

export function canFlyPet(petId: string) {
  const id = hasWalker(petId) ? pets[petId] : petId;
  return FLYING_PETS.has(id) || FLYING_PETS.has(petId);
}
