// Packs drawn sprites into atlases the games load. pack(game, { atlas: [names or patterns] }, scales) -> sizes; frames keep their untrimmed box, so animation does not jump.
import fs from 'node:fs'; import path from 'node:path'; import sharp from 'sharp';
export async function pack(game, atlases, { scale = {}, tone = {}, quality = 86, width = 2048 } = {}) {
  const src = path.resolve('arcade-app/art', game), out = path.resolve('arcade-app/public/games', game, 'assets'); fs.mkdirSync(out, { recursive: true });
  const files = fs.readdirSync(src).filter(f => f.endsWith('.png')).map(f => f.slice(0, -4)), sizes = {};
  for (const [atlas, wanted] of Object.entries(atlases)) {
    const names = files.filter(name => wanted.some(w => (w instanceof RegExp ? w.test(name) : w === name))), parts = [];
    for (const name of names) {
      const k = Object.entries(scale).find(([p]) => new RegExp(p).test(name))?.[1] ?? 1, meta = await sharp(path.join(src, name + '.png')).metadata(), W = Math.round(meta.width * k), H = Math.round(meta.height * k);
      const { data, info } = await sharp(path.join(src, name + '.png')).resize(W, H).modulate(tone[name] || {}).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      let x0 = W, y0 = H, x1 = -1, y1 = -1; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (data[(y * W + x) * 4 + 3] > 6) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const w = x1 - x0 + 1, h = y1 - y0 + 1; parts.push({ name, W, H, x0, y0, w, h, input: await sharp(data, { raw: info }).extract({ left: x0, top: y0, width: w, height: h }).png().toBuffer() });
    }
    parts.sort((a, b) => b.h - a.h || b.w - a.w); let x = 2, y = 2, row = 0, wide = 0;
    for (const p of parts) { if (x + p.w + 2 > width) { x = 2; y += row + 4; row = 0; } p.x = x; p.y = y; x += p.w + 4; row = Math.max(row, p.h); wide = Math.max(wide, x); }
    const height = y + row + 2; if (height > 2048) throw new Error(`${atlas} is ${height} high`);
    const image = sharp({ create: { width: Math.min(width, wide + 2), height, channels: 4, background: '#0000' } }).composite(parts.map(p => ({ input: p.input, left: p.x, top: p.y }))); const file = path.join(out, atlas + '.webp');
    await image.webp({ quality, alphaQuality: 92, smartSubsample: true, effort: 5 }).toFile(file);
    fs.writeFileSync(path.join(out, atlas + '.json'), JSON.stringify({ frames: Object.fromEntries(parts.map(p => [p.name, { frame: { x: p.x, y: p.y, w: p.w, h: p.h }, rotated: false, trimmed: true, spriteSourceSize: { x: p.x0, y: p.y0, w: p.w, h: p.h }, sourceSize: { w: p.W, h: p.H } }])), meta: { image: atlas + '.webp', size: { w: Math.min(width, wide + 2), h: height }, scale: '1' } }));
    sizes[atlas] = `${parts.length} in ${Math.min(width, wide + 2)}x${height}, ${Math.round(fs.statSync(file).size / 1024)} KB`;
  }
  return sizes;
}
