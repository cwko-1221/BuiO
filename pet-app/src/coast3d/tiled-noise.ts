/** The same lattice point is shared by thousands of cloud and fountain texels.
 * Keep its original double precision until the texture is quantised. Grids are
 * local to one texture build, without retaining any images between visits. */
const wrap = (i: number, n: number) => i >= 0 && i < n ? i : ((i % n) + n) % n;

function hash(x: number, y: number, seed: number) {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function tiledNoise(period: number, seed: number) {
  // Repeat the first row and column at the far edges for interpolation.
  const stride = period + 1, grid = new Float64Array(stride * stride);
  for (let y = 0; y <= period; y++) {
    for (let x = 0; x <= period; x++) grid[y * stride + x] = hash(x % period, y % period, seed);
  }
  return (u: number, v: number) => {
    const fx = u * period, fy = v * period;
    const ix = Math.floor(fx), iy = Math.floor(fy);
    const tx = fx - ix, ty = fy - iy;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    // Warped cirrus coordinates also sample negative and repeated tiles.
    const i = wrap(iy, period) * stride + wrap(ix, period);
    const a = grid[i], b = grid[i + 1], c = grid[i + stride], d = grid[i + stride + 1];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}

/** Inverted Worley noise. Pad the grid by one cell on each side so every
 * sample in the cloud atlas has its full 3 by 3 neighbourhood at the seam. */
export function cloudBillows(cells: number, seed: number) {
  const stride = cells + 2;
  const px = new Float64Array(stride * stride), py = new Float64Array(stride * stride);
  for (let y = -1; y <= cells; y++) for (let x = -1; x <= cells; x++) {
    const i = (y + 1) * stride + x + 1;
    const cx = wrap(x, cells), cy = wrap(y, cells);
    px[i] = x + 0.15 + 0.70 * hash(cx, cy, seed);
    py[i] = y + 0.15 + 0.70 * hash(cx, cy, seed + 19.3);
  }
  return (u: number, v: number) => {
    const fx = (u - Math.floor(u)) * cells, fy = (v - Math.floor(v)) * cells;
    let row = Math.floor(fy) * stride + Math.floor(fx), minD2 = 9;
    for (let dy = 0; dy < 3; dy++, row += stride) {
      for (let i = row; i < row + 3; i++) {
        const dx = fx - px[i], dz = fy - py[i];
        const d2 = dx * dx + dz * dz;
        if (d2 < minD2) minD2 = d2;
      }
    }
    return Math.max(0, 1 - Math.sqrt(minD2) * 1.12);
  };
}
