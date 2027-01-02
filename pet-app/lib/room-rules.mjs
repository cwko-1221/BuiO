/**
 * How furniture may stand in a room. The game and the server both use this file, so they cannot disagree.
 * Positions are the near corner of a piece in cells and move in half steps. `rotation` turns a piece; for a wall
 * piece it is the wall instead (0 back, 90 right, 180 front, 270 left), `x` runs along that wall and `y` is the height.
 */
import pieces from './room-pieces.json' with { type: 'json' };

export const MAX_PLACED = 80, STEP = .5, WALL_ROWS = 4;
/** The house grows as its loans are paid off. */
export const ROOM_SIZES = [{ w: 14, d: 10 }, { w: 16, d: 12 }, { w: 18, d: 14 }];
/** Rooms have two windows at the back and one to each side; nothing hangs across them. */
export const WINDOW = { half: 1.25, rows: [0, 3] };

export const modelIdOf = itemId => String(itemId).replace('-furniture-', '-');
export const pieceOf = itemId => pieces[modelIdOf(itemId)];
export const turned = (fp, rotation) => rotation % 180 ? [fp[1], fp[0]] : fp;
const snap = v => Math.round(v / STEP) * STEP;
const meets = (a, b) => a.x < b.x + b.w - .01 && b.x < a.x + a.w - .01 && a.y < b.y + b.h - .01 && b.y < a.y + a.h - .01;
export const wallLength = (size, rotation) => rotation % 180 ? size.d : size.w;
export const windowsOn = (size, rotation) => rotation === 0 ? [size.w * .25, size.w * .75] : rotation === 180 ? [] : [size.d * .42];
/** The door is in the middle of the front wall, with a mat before it that has to stay clear. */
export const doorMat = size => ({ x: size.w / 2 - 1, y: size.d - 1, w: 2, h: 1 });

export function boxOf(p) {
  const piece = pieceOf(p.itemId), [w, h] = p.layer === 'wall' ? [piece.fp[0], 1] : turned(piece.fp, p.rotation);
  return { x: p.x, y: p.y, w, h };
}
/** The part of a table top that can carry things, in room cells. */
export function topOf(p) {
  const piece = pieceOf(p.itemId); if (!piece?.surf) return null;
  const b = boxOf(p); if (!piece.area) return { x: b.x, y: b.y, w: b.w, h: b.h, height: piece.surf };
  let [x0, z0, x1, z1] = piece.area; for (let r = 0; r < p.rotation; r += 90) [x0, z0, x1, z1] = [-z1, x0, -z0, x1];
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2; return { x: cx + x0 - .12, y: cy + z0 - .12, w: x1 - x0 + .24, h: z1 - z0 + .24, height: piece.surf };
}
export const hostOf = (p, placed) => {
  const b = boxOf(p), cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  return placed.find(q => { if (q === p || q.layer !== 'furniture') return false; const t = topOf(q); return t && cx > t.x + .15 && cx < t.x + t.w - .15 && cy > t.y + .15 && cy < t.y + t.h - .15; });
};
/** Why a piece cannot stand where it is, or null when it can. `placed` is everything else in the room. */
export function clash(p, placed, size) {
  const piece = pieceOf(p.itemId); if (!piece) return 'unknown';
  const b = boxOf(p);
  if (p.layer === 'wall') {
    if (piece.layer !== 'wall') return 'layer';
    const long = wallLength(size, p.rotation); if (b.x < 0 || b.x + b.w > long || p.y < 0 || p.y > WALL_ROWS - 1) return 'outside';
    const mid = b.x + b.w / 2, reach = WINDOW.half + b.w / 2 - .2;
    if (windowsOn(size, p.rotation).some(at => Math.abs(at - mid) < reach) || p.rotation === 180 && Math.abs(size.w / 2 - mid) < 1.1 + b.w / 2) return 'window';
    return placed.some(q => q.layer === 'wall' && q.rotation === p.rotation && Math.abs(q.y - p.y) < 1.5 && meets({ ...b, y: 0, h: 1 }, { ...boxOf(q), y: 0, h: 1 })) ? 'taken' : null;
  }
  if (piece.layer === 'wall') return 'layer';
  if (b.x < 0 || b.y < 0 || b.x + b.w > size.w || b.y + b.h > size.d) return 'outside';
  if (p.layer === 'rug') return piece.layer !== 'rug' ? 'layer' : null;
  if (piece.layer === 'rug') return 'layer';
  if (p.layer === 'surface') {
    if (!piece.small) return 'layer';
    if (!hostOf(p, placed)) return 'floating';
    const tight = { x: b.x + .2, y: b.y + .2, w: b.w - .4, h: b.h - .4 };
    return placed.some(q => q.layer === 'surface' && meets(tight, boxOf(q))) ? 'taken' : null;
  }
  if (meets(b, doorMat(size))) return 'door';
  return placed.some(q => q.layer === 'furniture' && meets(b, boxOf(q))) ? 'taken' : null;
}
/** Which layer a floor piece belongs to at its present spot: small things stand on a table when there is one under them. */
export function layerAt(p, placed) {
  const piece = pieceOf(p.itemId); if (piece.layer !== 'furniture') return piece.layer;
  return piece.small && hostOf({ ...p, layer: 'surface' }, placed) ? 'surface' : 'furniture';
}
/** Rugs may overlap in the game's usual way: the later one lies on top. */
export function nearestSpot(p, placed, size) {
  const [w, h] = p.layer === 'wall' ? [pieceOf(p.itemId).fp[0], 1] : turned(pieceOf(p.itemId).fp, p.rotation);
  const long = p.layer === 'wall' ? wallLength(size, p.rotation) : size.w, deep = p.layer === 'wall' ? WALL_ROWS : size.d; let best = null, far = Infinity;
  for (let x = 0; x <= long - w; x += STEP) for (let y = 0; y <= deep - h; y += p.layer === 'wall' ? 1 : STEP) {
    const d = (x - p.x) ** 2 + (y - p.y) ** 2; if (d >= far) continue;
    const at = { ...p, x, y }; if (!clash(at, placed, size)) { best = at; far = d; }
  }
  return best;
}
/** Bring a saved arrangement, however old, into today's room. What finds no place goes back to storage. */
export function settle(list, size) {
  const placed = [], stored = [], order = { rug: 0, furniture: 1, surface: 2, wall: 3 }, seen = new Set();
  const rows = (Array.isArray(list) ? list : []).filter(p => p && pieceOf(p.itemId)).slice(0, MAX_PLACED).map((p, i) => {
    const piece = pieceOf(p.itemId), rotation = ((Math.round((Number(p.rotation) || 0) / 90) * 90) % 360 + 360) % 360; let id = String(p.id ?? i); while (seen.has(id)) id += '+'; seen.add(id);
    const layer = piece.layer === 'furniture' ? (p.layer === 'surface' && piece.small ? 'surface' : 'furniture') : piece.layer;
    return { id, itemId: p.itemId, x: snap(Number(p.x) || 0), y: layer === 'wall' ? Math.max(0, Math.min(WALL_ROWS - 1, Math.round(Number(p.y) || 0))) : snap(Number(p.y) || 0), rotation, layer };
  }).sort((a, b) => order[a.layer] - order[b.layer]);
  for (const p of rows) {
    if (!clash(p, placed, size)) { placed.push(p); continue; }
    let at = p.layer === 'surface' ? null : nearestSpot(p, placed, size);
    if (!at && p.layer === 'surface') at = nearestSpot({ ...p, layer: 'furniture' }, placed, size);
    if (!at && p.layer === 'wall') for (const rotation of [0, 270, 90, 180]) if (!at) at = nearestSpot({ ...p, rotation }, placed, size);
    if (at) placed.push(at); else stored.push(p);
  }
  return { placed, stored };
}
const refuse = (status, message) => { throw Object.assign(new Error(message), { status }); };
/** The server's check of an arrangement about to be saved. `owned` maps an item to how many there are. */
export function checkedLayout(list, owned, size, newId) {
  if (!Array.isArray(list) || list.length > MAX_PLACED) refuse(400, 'Room may contain at most 80 items');
  const used = new Map(), rows = list.map(p => {
    if (!p || !pieceOf(p.itemId) || !owned.has(p.itemId)) refuse(409, 'Furniture not owned');
    used.set(p.itemId, (used.get(p.itemId) || 0) + 1); if (used.get(p.itemId) > owned.get(p.itemId)) refuse(409, 'Too many copies of furniture placed');
    const x = Number(p.x), y = Number(p.y), rotation = Number(p.rotation) || 0, piece = pieceOf(p.itemId);
    if (!Number.isInteger(x / STEP) || !Number.isInteger(y / STEP) || ![0, 90, 180, 270].includes(rotation)) refuse(400, 'Furniture is outside the room grid');
    const layer = piece.layer === 'furniture' ? (p.layer === 'surface' ? 'surface' : 'furniture') : piece.layer;
    return { id: String(p.id || newId()).slice(0, 80), itemId: p.itemId, x, y, rotation, size: 0, layer };
  });
  for (const [i, p] of rows.entries()) {
    const why = clash(p, rows.filter((_, j) => j !== i), size); if (!why) continue;
    if (why === 'outside') refuse(400, 'Furniture footprint is outside the room grid'); refuse(409, 'Furniture footprints overlap');
  }
  return rows;
}
