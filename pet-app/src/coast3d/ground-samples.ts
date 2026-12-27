import { DEPTH, WIDTH, terrain } from './island';

const COUNT = (WIDTH + 1) * (DEPTH + 1);

/** Sample the town once for the visible ground, collision, shoreline and fast
 * height lookups. Preserve double precision until normals have been computed. */
export function sampleGround() {
  const y = new Float64Array(COUNT), edges = new Float32Array(COUNT), blend = new Float32Array(COUNT * 4);
  for (let z = 0, i = 0; z <= DEPTH; z++) for (let x = 0; x <= WIDTH; x++, i++) {
    const v = terrain(x, z, true);
    y[i] = v.y;
    edges[i] = v.edge;
    blend[4*i] = v.soil;
    blend[4*i+1] = v.stone;
    blend[4*i+2] = v.sand;
    blend[4*i+3] = v.rock;
  }
  return { y, edges, blend };
}
export type GroundSamples = ReturnType<typeof sampleGround>;
