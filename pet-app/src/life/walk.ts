/** Finding a way round furniture and trees: A* over a half-cell grid, then straightened. */
export type Spot = { x: number; z: number };
export function findWay(from: Spot, to: Spot, free: (x: number, z: number) => boolean, bounds: { x0: number; z0: number; x1: number; z1: number }, step = .5, limit = 5200): Spot[] {
  const nx = Math.round((bounds.x1 - bounds.x0) / step) + 1, nz = Math.round((bounds.z1 - bounds.z0) / step) + 1, ix = (x: number) => Math.max(0, Math.min(nx - 1, Math.round((x - bounds.x0) / step))), iz = (z: number) => Math.max(0, Math.min(nz - 1, Math.round((z - bounds.z0) / step)));
  const start = ix(from.x) + iz(from.z) * nx, gx = ix(to.x), gz = iz(to.z), cost = new Map([[start, 0]]), came = new Map<number, number>(), open: [number, number][] = [[0, start]], known = new Map<number, boolean>(), closed = new Set<number>();
  const ok = (i: number, j: number) => { const k = i + j * nx; let v = known.get(k); if (v === undefined) known.set(k, v = free(bounds.x0 + i * step, bounds.z0 + j * step)); return v; };
  let best = start, near = Infinity;
  while (open.length && closed.size < limit) {
    let m = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[m][0]) m = i; const [, k] = open.splice(m, 1)[0]; if (closed.has(k)) continue; closed.add(k); const i = k % nx, j = (k / nx) | 0, d = Math.hypot(i - gx, j - gz);
    if (d < near) { near = d; best = k; if (!d) break; }
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { if (!a && !b) continue; const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= nx || y >= nz || !ok(x, y) || a && b && !(ok(i + a, j) && ok(i, j + b))) continue; const n = x + y * nx, c = cost.get(k)! + (a && b ? 1.414 : 1); if (c < (cost.get(n) ?? Infinity) - 1e-6) { cost.set(n, c); came.set(n, k); open.push([c + Math.hypot(x - gx, y - gz), n]); } }
  }
  const way: Spot[] = []; for (let k: number | undefined = best; k !== undefined && k !== start; k = came.get(k)) way.unshift({ x: bounds.x0 + (k % nx) * step, z: bounds.z0 + ((k / nx) | 0) * step });
  if (near === 0 && way.length && free(to.x, to.z)) way[way.length - 1] = { ...to };
  const clear = (a: Spot, b: Spot) => { const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / .2); for (let i = 1; i < n; i++) if (!free(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n)) return false; return true; };
  const short: Spot[] = []; let at = from; for (let i = 0; i < way.length;) { let j = way.length - 1; while (j > i && !clear(at, way[j])) j--; short.push(at = way[j]); i = j + 1; } return short;
}
/** Step a round body, sliding along whatever is in the way. */
export function slide(p: Spot, dx: number, dz: number, free: (x: number, z: number) => boolean) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .12)); for (let i = 0; i < n; i++) { const x = p.x + dx / n, z = p.z + dz / n; if (free(x, z)) { p.x = x; p.z = z; } else if (free(x, p.z)) p.x = x; else if (free(p.x, z)) p.z = z; }
}
