import type { DeviceTier } from './device';

/**
 * How far the coast keeps each kind of thing, per device: the one place these distances live.
 *
 * The rules, as open worlds keep them:
 * - Nothing shrinks, grows or appears in one frame. A prop at the end of its reach dissolves through a fine screen
 *   door over its band (world.ts: only props inside the band are drawn with the door, so an iPad pays for it on the
 *   far ring alone); a thing swapped for another (a tree's level, a house and its far likeness) crosses over through
 *   fade.ts in 0.7 s.
 * - Shadows do not depend on a level of detail: every level of a tree casts, so a change of level never changes a
 *   shadow. The shadow map's own edge fades (genshin-npr.ts).
 * - A device that cannot afford the reach gets a shorter one, never a different kind of transition.
 *
 * Distances are metres at ground level; `reach` scales the props' bands (and shrinks further from high above).
 */
export interface DetailProfile {
  /** Flowers, pots, carts and other small props: where they start and finish dissolving. */
  small: readonly [number, number];
  /** Benches, lanterns, fences, signs. */
  middle: readonly [number, number];
  /** Rocks, stairs, rails, lamps and decks: drawn island-wide where null. */
  structure: readonly [number, number] | null;
  /** A tree's near level ends, then its middle level (metres per unit of tree size). */
  trees: readonly [number, number];
  /** The three rings of grass blades. */
  grass: readonly [number, number, number];
  /** Scale on the props' bands at ground level. */
  reach: number;
  /** Rock faces split for their strata relief (2-3x the triangles). */
  rockRelief: boolean;
}

const COMPUTER: DetailProfile = {
  small: [92, 130], middle: [128, 172], structure: null, trees: [70, 138], grass: [30, 56, 98], reach: 1, rockRelief: true,
};
// An iPad 9 dropped frames at its fewest pixels with the computer's reach: +45% triangles that no pixel budget removes.
const TABLET: DetailProfile = {
  small: [72, 90], middle: [100, 125], structure: [112, 144], trees: [14, 40], grass: [13, 23, 36], reach: .76, rockRelief: false,
};
const PHONE: DetailProfile = {
  small: [62, 82], middle: [88, 112], structure: [100, 128], trees: [14, 40], grass: [13, 23, 36], reach: .76, rockRelief: false,
};

export function detailFor(tier: DeviceTier): DetailProfile {
  return tier === 'desktop' ? COMPUTER : tier === 'phone' ? PHONE : TABLET;
}
/** The trees a struggling device falls back to (the governor's fewest pixels, a weak computer). */
export const SPARE_TREES = [[10, 28], [7, 20], [5, 15]] as const;
