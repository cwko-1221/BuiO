import test from 'node:test'; import assert from 'node:assert/strict';
import { ROOM_SIZES, boxOf, checkedLayout, clash, doorMat, hostOf, layerAt, pieceOf, settle, topOf } from '../lib/room-rules.mjs';
import pieces from '../lib/room-pieces.json' with { type: 'json' };
const size = ROOM_SIZES[0], at = (itemId, x, y, rotation = 0, layer = pieceOf(itemId).layer) => ({ id: itemId + x + y, itemId, x, y, rotation, layer });

test('every piece in the catalogue has a model and a footprint', async () => {
  const { createRequire } = await import('node:module'); const { catalog } = createRequire(import.meta.url)('../lib/catalog.js');
  for (const item of catalog.furniture) { const piece = pieceOf(item.id); assert.ok(piece, item.id); assert.ok(piece.fp[0] >= 1 && piece.fp[1] >= 1); assert.equal(item.layer, piece.layer, item.id); assert.deepEqual(item.footprint, piece.fp, item.id); }
  assert.ok(Object.keys(pieces).length >= 137);
});
test('a piece turned on its side takes the turned floor', () => { assert.deepEqual(boxOf(at('cloud-loft-furniture-1', 2, 2, 90)), { x: 2, y: 2, w: 2, h: 3 }); });
test('small things stand on a table and need one', () => {
  const table = at('life-table', 4, 4), lamp = at('sunny-oak-furniture-5', 4.5, 4.5, 0, 'surface');
  assert.equal(clash(lamp, [table], size), null); assert.equal(hostOf(lamp, [table]), table); assert.equal(clash(lamp, [], size), 'floating'); assert.equal(layerAt(lamp, [table]), 'surface'); assert.equal(layerAt(lamp, []), 'furniture'); assert.ok(topOf(table).height > .5);
});
test('the door mat stays clear, except for rugs', () => { const m = doorMat(size); assert.equal(clash(at('life-chair', m.x, m.y), [], size), 'door'); assert.equal(clash(at('life-rug-paw', m.x - 1, m.y - 2), [], size), null); });
test('walls keep their windows free and may be any side', () => {
  assert.equal(clash(at('sunny-oak-furniture-7', 3, 1), [], size), 'window'); assert.equal(clash(at('sunny-oak-furniture-7', 6.5, 1), [], size), null); assert.equal(clash(at('sunny-oak-furniture-7', 8, 1, 90), [], size), null); assert.equal(clash(at('sunny-oak-furniture-7', 9.5, 1, 90), [], size), 'outside');
});
test('an old arrangement settles without overlaps and loses nothing that fits', () => {
  const old = [['sunny-oak-furniture-1', 0, 1], ['sunny-oak-furniture-3', 3, 1], ['sunny-oak-furniture-5', 0, 3], ['sunny-oak-furniture-7', 1, 0], ['sunny-oak-furniture-2', 4, 4], ['sunny-oak-furniture-9', 6, 7], ['cloud-loft-furniture-1', 0, 1], ['forest-treehouse-furniture-6', 12, 8]].map(([i, x, y]) => ({ ...at(i, x, y), size: 2 }));
  const { placed, stored } = settle(old, size); assert.equal(stored.length, 0); assert.equal(placed.length, old.length);
  for (const [i, p] of placed.entries()) assert.equal(clash(p, placed.filter((_, j) => i !== j), size), null, p.itemId); assert.deepEqual(settle(placed, size).placed, placed);
});
test('the server refuses overlaps, borrowed furniture and odd positions', () => {
  const owned = new Map([['life-chair', 1], ['life-table', 1]]), ok = [at('life-chair', 1, 1), at('life-table', 3, 3)], id = () => 'x';
  assert.equal(checkedLayout(ok, owned, size, id).length, 2); assert.throws(() => checkedLayout([ok[0], at('life-table', .5, .5)], owned, size, id), /overlap/); assert.throws(() => checkedLayout([at('life-bed', 1, 1)], owned, size, id), /not owned/);
  assert.throws(() => checkedLayout([ok[0], at('life-chair', 6, 6)], owned, size, id), /Too many/); assert.throws(() => checkedLayout([at('life-chair', 1.25, 1)], owned, size, id), /grid/); assert.throws(() => checkedLayout([at('life-chair', 13.5, 1)], owned, size, id), /outside/);
});
