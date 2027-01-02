export const CHARACTER_TINTS = Object.freeze({
  blue: 0xffffff,
  mint: 0x78e7bd,
  coral: 0xff9b9b,
  violet: 0xbca5ff,
});

export const ACCESSORY_IMAGES = Object.freeze({
  none: '',
  cap: '/game/images/v2/trinkets/cap.webp',
  crown: '/game/images/v2/trinkets/crown.webp',
  star: '/game/images/v2/trinkets/star.webp',
});

export function normaliseAvatar(raw = {}) {
  return {
    character: Object.hasOwn(CHARACTER_TINTS, raw.character) ? raw.character : 'blue',
    accessory: Object.hasOwn(ACCESSORY_IMAGES, raw.accessory) ? raw.accessory : 'none',
    // The pet is the server's answer about who this child is, not a choice made here, so it is
    // carried through untouched. The climber and trinket below it stay as the fallback for a child
    // who has not hatched one.
    pet: raw.pet?.atlas ? raw.pet : null,
  };
}

export function avatarTint(avatar) {
  return CHARACTER_TINTS[normaliseAvatar(avatar).character];
}

export function accessoryImage(avatar) {
  return ACCESSORY_IMAGES[normaliseAvatar(avatar).accessory];
}
