import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve('pokemon-rpg-app');
const WORLD_DIR = path.join(ROOT, 'public/assets/overhaul/world');
const THEME_DIR = path.join(WORLD_DIR, 'themes');
const LANDMARK_DIR = path.join(WORLD_DIR, 'landmarks');
const OUT_DIR = path.join(ROOT, 'art-sources/overhaul/world-adventure-v1');

const CELL = 256;
const SHEET = CELL * 5; // 1280x1280

const cache = new Map();

async function loadPiece(relPath, mod = null) {
  const key = `${relPath}:${JSON.stringify(mod)}`;
  if (cache.has(key)) return cache.get(key);
  const fullPath = path.isAbsolute(relPath) ? relPath : path.join(WORLD_DIR, relPath);
  let pipeline = sharp(fullPath).ensureAlpha();
  if (mod) {
    if (mod.flip) pipeline = pipeline.flop();
    if (mod.brightness || mod.saturation || mod.hue) {
      pipeline = pipeline.modulate({
        brightness: mod.brightness ?? 1,
        saturation: mod.saturation ?? 1,
        hue: mod.hue ?? 0,
      });
    }
  }
  const { data, info } = await pipeline.raw().toBuffer({ resolveWithObject: true });
  const res = { data, width: info.width, height: info.height };
  cache.set(key, res);
  return res;
}

async function renderCell(layers) {
  // Create transparent cell canvas
  const base = sharp({
    create: {
      width: CELL,
      height: CELL,
      channels: 4,
      background: { r: 255, g: 255, b: 255, alpha: 0 },
    },
  });

  const composites = [];
  for (const layer of layers) {
    const piece = await loadPiece(layer.src, layer.mod);
    const maxW = Math.round(CELL * (layer.w || 0.72));
    const maxH = Math.round(CELL * (layer.h || 0.72));
    const scale = Math.min(maxW / piece.width, maxH / piece.height);
    const w = Math.max(8, Math.round(piece.width * scale));
    const h = Math.max(8, Math.round(piece.height * scale));
    const buf = await sharp(piece.data, {
      raw: { width: piece.width, height: piece.height, channels: 4 },
    })
      .resize(w, h, { fit: 'fill' })
      .png()
      .toBuffer();

    const cx = Math.round(CELL * (layer.x ?? 0.5));
    const by = Math.round(CELL * (layer.y ?? 0.88));
    const left = Math.max(4, Math.min(CELL - w - 4, Math.round(cx - w / 2)));
    const top = Math.max(4, Math.min(CELL - h - 4, Math.round(by - h)));
    composites.push({ input: buf, left, top });
  }

  return base.composite(composites).png().toBuffer();
}

const lm = (zone, n) => `landmarks/${zone}-landmark-${String(n).padStart(2, '0')}-v1.webp`;
const th = (zone, n) => `themes/${zone}-${String(n).padStart(2, '0')}-v1.webp`;

const COAST_MOD = { brightness: 1.05, saturation: 0.92, hue: 12 };
const CANYON_MOD = { brightness: 0.94, saturation: 1.12, hue: -22 };
const TWILIGHT_MOD = { brightness: 0.92, saturation: 0.82, hue: 195 };

const RECIPES = {
  coast: [
    // 1. Whitewashed coastal harbor master cottage
    [
      { src: lm('dawnleaf', 2), w: 0.78, h: 0.78, x: 0.48, y: 0.88, mod: COAST_MOD },
      { src: th('coast', 12), w: 0.34, h: 0.34, x: 0.78, y: 0.92 },
      { src: th('coast', 16), w: 0.22, h: 0.34, x: 0.20, y: 0.90 },
    ],
    // 2. Beach lifeguard & tide-watch tower
    [
      { src: lm('meadow', 7), w: 0.76, h: 0.82, x: 0.50, y: 0.90, mod: COAST_MOD },
      { src: th('coast', 19), w: 0.28, h: 0.38, x: 0.22, y: 0.92 },
      { src: th('coast', 11), w: 0.28, h: 0.26, x: 0.78, y: 0.92 },
    ],
    // 3. Seaside gazebo pavilion
    [
      { src: lm('dawnleaf', 4), w: 0.78, h: 0.82, x: 0.50, y: 0.90, mod: { brightness: 1.06, saturation: 0.95, hue: 35 } },
      { src: th('coast', 16), w: 0.22, h: 0.34, x: 0.20, y: 0.92 },
      { src: th('coast', 7), w: 0.26, h: 0.20, x: 0.78, y: 0.93 },
    ],
    // 4. Wooden harbor pier jetty platform
    [
      { src: lm('mosswood', 18), w: 0.84, h: 0.68, x: 0.50, y: 0.88, mod: COAST_MOD },
      { src: th('coast', 11), w: 0.28, h: 0.28, x: 0.24, y: 0.90 },
      { src: th('coast', 18), w: 0.26, h: 0.26, x: 0.74, y: 0.90 },
    ],
    // 5. Salvage boat rib & anchor dock
    [
      { src: th('coast', 17), w: 0.82, h: 0.56, x: 0.50, y: 0.92 },
      { src: th('coast', 13), w: 0.68, h: 0.62, x: 0.46, y: 0.84 },
      { src: th('coast', 14), w: 0.36, h: 0.36, x: 0.76, y: 0.90 },
      { src: th('coast', 23), w: 0.34, h: 0.34, x: 0.24, y: 0.88 },
    ],
    // 6. Seaside fish & shell market stall
    [
      { src: lm('dawnleaf', 7), w: 0.76, h: 0.78, x: 0.46, y: 0.88, mod: { brightness: 1.02, saturation: 0.95, hue: 195 } },
      { src: th('coast', 12), w: 0.36, h: 0.36, x: 0.78, y: 0.92 },
      { src: th('coast', 20), w: 0.36, h: 0.32, x: 0.20, y: 0.92 },
    ],
    // 7. Monumental ship anchor on sandstone plinth
    [
      { src: lm('dawnleaf', 15), w: 0.74, h: 0.68, x: 0.50, y: 0.92, mod: COAST_MOD },
      { src: th('coast', 14), w: 0.50, h: 0.50, x: 0.52, y: 0.76 },
      { src: th('coast', 11), w: 0.28, h: 0.26, x: 0.22, y: 0.92 },
    ],
    // 8. Coastal tide-gauge clock & bell tower
    [
      { src: lm('dawnleaf', 6), w: 0.62, h: 0.86, x: 0.48, y: 0.90, mod: COAST_MOD },
      { src: th('coast', 21), w: 0.30, h: 0.38, x: 0.74, y: 0.88 },
      { src: th('coast', 5), w: 0.28, h: 0.34, x: 0.24, y: 0.90 },
    ],
    // 9. Shipwrecked prow & coral reef outcrop
    [
      { src: 'shore-rocks-v1.webp', w: 0.82, h: 0.62, x: 0.52, y: 0.88 },
      { src: th('coast', 13), w: 0.62, h: 0.58, x: 0.42, y: 0.84 },
      { src: th('coast', 22), w: 0.34, h: 0.28, x: 0.76, y: 0.92 },
      { src: th('coast', 6), w: 0.24, h: 0.22, x: 0.24, y: 0.93 },
    ],
    // 10. Beach cabana counter hut
    [
      { src: lm('dawnleaf', 9), w: 0.76, h: 0.76, x: 0.48, y: 0.88, mod: COAST_MOD },
      { src: th('coast', 20), w: 0.36, h: 0.32, x: 0.78, y: 0.92 },
      { src: th('coast', 16), w: 0.22, h: 0.34, x: 0.20, y: 0.92 },
    ],
    // 11. Twin coconut palm oasis grove
    [
      { src: 'palm-v1.webp', w: 0.62, h: 0.86, x: 0.36, y: 0.90 },
      { src: 'palm-v1.webp', w: 0.56, h: 0.78, x: 0.68, y: 0.88, mod: { flip: true } },
      { src: th('coast', 9), w: 0.48, h: 0.34, x: 0.50, y: 0.93 },
      { src: th('coast', 8), w: 0.30, h: 0.26, x: 0.22, y: 0.92 },
    ],
    // 12. Drying fishing net & trap rack
    [
      { src: lm('mosswood', 7), w: 0.76, h: 0.76, x: 0.48, y: 0.88, mod: COAST_MOD },
      { src: th('coast', 10), w: 0.46, h: 0.46, x: 0.68, y: 0.92 },
      { src: th('coast', 20), w: 0.36, h: 0.32, x: 0.24, y: 0.92 },
    ],
    // 13. Sandstone sea-wall arch gate
    [
      { src: lm('mosswood', 3), w: 0.78, h: 0.82, x: 0.50, y: 0.90, mod: { brightness: 1.12, saturation: 0.75, hue: -25 } },
      { src: th('coast', 16), w: 0.22, h: 0.34, x: 0.20, y: 0.92 },
      { src: th('coast', 16), w: 0.22, h: 0.34, x: 0.80, y: 0.92 },
    ],
    // 14. Natural coastal rock tidepool basin
    [
      { src: lm('meadow', 12), w: 0.82, h: 0.66, x: 0.50, y: 0.88, mod: { brightness: 1.04, saturation: 1.08, hue: 15 } },
      { src: th('coast', 15), w: 0.38, h: 0.32, x: 0.76, y: 0.90 },
      { src: th('coast', 7), w: 0.28, h: 0.22, x: 0.24, y: 0.92 },
    ],
    // 15. Beachside parasol picnic deck
    [
      { src: th('coast', 17), w: 0.82, h: 0.54, x: 0.50, y: 0.93 },
      { src: lm('dawnleaf', 16), w: 0.72, h: 0.74, x: 0.50, y: 0.88, mod: { brightness: 1.04, saturation: 0.96, hue: 180 } },
      { src: th('coast', 18), w: 0.26, h: 0.24, x: 0.78, y: 0.92 },
    ],
    // 16. Harbor cargo wagon & crate depot
    [
      { src: lm('meadow', 10), w: 0.78, h: 0.76, x: 0.46, y: 0.88, mod: COAST_MOD },
      { src: th('coast', 12), w: 0.38, h: 0.38, x: 0.78, y: 0.92 },
      { src: th('coast', 11), w: 0.28, h: 0.26, x: 0.20, y: 0.92 },
    ],
    // 17. Lighthouse keeper's stone watch alcove
    [
      { src: lm('dawnleaf', 21), w: 0.80, h: 0.68, x: 0.50, y: 0.88, mod: COAST_MOD },
      { src: th('coast', 5), w: 0.32, h: 0.40, x: 0.50, y: 0.86 },
      { src: th('coast', 16), w: 0.22, h: 0.34, x: 0.22, y: 0.92 },
      { src: th('coast', 21), w: 0.28, h: 0.36, x: 0.78, y: 0.92 },
    ],
    // 18. Sandstone compass-rose plaza medallion
    [
      { src: lm('dawnleaf', 24), w: 0.86, h: 0.68, x: 0.50, y: 0.90, mod: COAST_MOD },
      { src: th('coast', 11), w: 0.26, h: 0.24, x: 0.20, y: 0.78 },
      { src: th('coast', 11), w: 0.26, h: 0.24, x: 0.80, y: 0.78 },
    ],
    // 19. Timber footbridge boardwalk crossing
    [
      { src: lm('meadow', 19), w: 0.82, h: 0.68, x: 0.50, y: 0.88, mod: COAST_MOD },
      { src: th('coast', 8), w: 0.30, h: 0.26, x: 0.20, y: 0.92 },
      { src: th('coast', 7), w: 0.26, h: 0.20, x: 0.80, y: 0.93 },
    ],
    // 20. Driftwood beach shelter & campfire circle
    [
      { src: lm('meadow', 23), w: 0.82, h: 0.74, x: 0.50, y: 0.88, mod: COAST_MOD },
      { src: th('coast', 9), w: 0.42, h: 0.30, x: 0.24, y: 0.92 },
      { src: th('coast', 18), w: 0.26, h: 0.24, x: 0.78, y: 0.92 },
    ],
    // 21. Maritime signal bell pavilion
    [
      { src: lm('meadow', 24), w: 0.64, h: 0.82, x: 0.50, y: 0.90, mod: COAST_MOD },
      { src: th('coast', 11), w: 0.28, h: 0.26, x: 0.24, y: 0.92 },
      { src: th('coast', 25), w: 0.28, h: 0.34, x: 0.76, y: 0.92 },
    ],
    // 22. Harbor barrel & lobster trap depot
    [
      { src: lm('meadow', 20), w: 0.76, h: 0.76, x: 0.46, y: 0.88, mod: COAST_MOD },
      { src: th('coast', 20), w: 0.38, h: 0.34, x: 0.78, y: 0.92 },
      { src: th('coast', 23), w: 0.32, h: 0.32, x: 0.20, y: 0.90 },
    ],
    // 23. Sea-wave shrine pavilion
    [
      { src: lm('meadow', 5), w: 0.76, h: 0.80, x: 0.50, y: 0.88, mod: { brightness: 1.06, saturation: 0.88, hue: 160 } },
      { src: th('coast', 25), w: 0.28, h: 0.34, x: 0.22, y: 0.92 },
      { src: th('coast', 16), w: 0.22, h: 0.34, x: 0.78, y: 0.92 },
    ],
    // 24. Coastal pergola rest shelter
    [
      { src: lm('dawnleaf', 17), w: 0.78, h: 0.78, x: 0.50, y: 0.88, mod: COAST_MOD },
      { src: th('coast', 10), w: 0.38, h: 0.38, x: 0.78, y: 0.92 },
      { src: th('coast', 24), w: 0.34, h: 0.26, x: 0.24, y: 0.93 },
    ],
    // 25. Palm & sea-rock headland outcrop
    [
      { src: 'shore-rocks-v1.webp', w: 0.78, h: 0.58, x: 0.54, y: 0.90 },
      { src: 'palm-v1.webp', w: 0.58, h: 0.84, x: 0.38, y: 0.88 },
      { src: th('coast', 1), w: 0.36, h: 0.28, x: 0.74, y: 0.92 },
      { src: th('coast', 25), w: 0.26, h: 0.32, x: 0.22, y: 0.92 },
    ],
  ],

  canyon: [
    // 1. Heavy timber mine-shaft headframe tower
    [
      { src: lm('meadow', 7), w: 0.76, h: 0.82, x: 0.46, y: 0.88, mod: CANYON_MOD },
      { src: th('canyon', 16), w: 0.42, h: 0.38, x: 0.76, y: 0.92 },
      { src: th('canyon', 14), w: 0.26, h: 0.24, x: 0.20, y: 0.92 },
    ],
    // 2. Crimson martial arts dojo gate archway
    [
      { src: lm('meadow', 3), w: 0.82, h: 0.80, x: 0.50, y: 0.88, mod: { brightness: 0.86, saturation: 1.35, hue: -28 } },
      { src: th('canyon', 21), w: 0.30, h: 0.26, x: 0.20, y: 0.92 },
      { src: th('canyon', 21), w: 0.30, h: 0.26, x: 0.80, y: 0.92 },
    ],
    // 3. Blacksmith forge & smelter shed
    [
      { src: lm('mosswood', 21), w: 0.76, h: 0.76, x: 0.46, y: 0.88, mod: CANYON_MOD },
      { src: th('canyon', 21), w: 0.36, h: 0.28, x: 0.78, y: 0.92 },
      { src: th('canyon', 16), w: 0.38, h: 0.36, x: 0.22, y: 0.92 },
    ],
    // 4. Expedition command shelter pavilion
    [
      { src: lm('meadow', 4), w: 0.80, h: 0.76, x: 0.48, y: 0.88, mod: CANYON_MOD },
      { src: th('canyon', 4), w: 0.56, h: 0.48, x: 0.52, y: 0.92 },
      { src: th('canyon', 19), w: 0.26, h: 0.22, x: 0.20, y: 0.93 },
    ],
    // 5. Natural red-sandstone arch formation
    [
      { src: lm('mosswood', 3), w: 0.80, h: 0.82, x: 0.50, y: 0.90, mod: { brightness: 0.98, saturation: 1.35, hue: -75 } },
      { src: th('canyon', 10), w: 0.44, h: 0.34, x: 0.22, y: 0.92 },
      { src: th('canyon', 7), w: 0.40, h: 0.32, x: 0.78, y: 0.92 },
    ],
    // 6. Double ore-cart & timber bumper station
    [
      { src: th('canyon', 15), w: 0.68, h: 0.74, x: 0.36, y: 0.88 },
      { src: th('canyon', 16), w: 0.46, h: 0.42, x: 0.62, y: 0.90 },
      { src: th('canyon', 16), w: 0.40, h: 0.36, x: 0.30, y: 0.93, mod: { flip: true } },
      { src: th('canyon', 20), w: 0.34, h: 0.28, x: 0.80, y: 0.93 },
    ],
    // 7. Canyon cliffside watchtower deck
    [
      { src: lm('mosswood', 4), w: 0.80, h: 0.78, x: 0.50, y: 0.88, mod: CANYON_MOD },
      { src: th('canyon', 22), w: 0.28, h: 0.38, x: 0.20, y: 0.92 },
      { src: th('canyon', 18), w: 0.28, h: 0.32, x: 0.80, y: 0.92 },
    ],
    // 8. Twin basalt brazier pillars
    [
      { src: th('canyon', 17), w: 0.72, h: 0.52, x: 0.50, y: 0.92 },
      { src: th('canyon', 8), w: 0.42, h: 0.58, x: 0.26, y: 0.86 },
      { src: th('canyon', 8), w: 0.42, h: 0.58, x: 0.74, y: 0.86, mod: { flip: true } },
      { src: th('canyon', 21), w: 0.34, h: 0.28, x: 0.50, y: 0.88 },
    ],
    // 9. Geothermal mineral hot-spring rock pool
    [
      { src: lm('mosswood', 6), w: 0.80, h: 0.78, x: 0.50, y: 0.88, mod: { brightness: 0.96, saturation: 1.15, hue: -55 } },
      { src: th('canyon', 23), w: 0.44, h: 0.36, x: 0.78, y: 0.92 },
      { src: th('canyon', 9), w: 0.32, h: 0.24, x: 0.22, y: 0.92 },
    ],
    // 10. Martial arts wooden training post & rack
    [
      { src: lm('meadow', 9), w: 0.70, h: 0.74, x: 0.56, y: 0.88, mod: CANYON_MOD },
      { src: lm('mosswood', 24), w: 0.46, h: 0.68, x: 0.28, y: 0.90, mod: CANYON_MOD },
      { src: th('canyon', 21), w: 0.30, h: 0.24, x: 0.76, y: 0.92 },
    ],
    // 11. Basalt column & magma-vein monoliths
    [
      { src: lm('meadow', 18), w: 0.78, h: 0.76, x: 0.50, y: 0.88, mod: { brightness: 0.72, saturation: 0.85, hue: -60 } },
      { src: th('canyon', 23), w: 0.46, h: 0.38, x: 0.74, y: 0.92 },
      { src: th('canyon', 8), w: 0.36, h: 0.48, x: 0.24, y: 0.90 },
    ],
    // 12. Geology assay pavilion & specimen desk
    [
      { src: lm('mosswood', 12), w: 0.78, h: 0.78, x: 0.50, y: 0.88, mod: { brightness: 0.95, saturation: 1.25, hue: -70 } },
      { src: th('canyon', 20), w: 0.36, h: 0.30, x: 0.78, y: 0.92 },
      { src: th('canyon', 6), w: 0.26, h: 0.22, x: 0.22, y: 0.92 },
    ],
    // 13. Stepped red-stone dojo forecourt dais
    [
      { src: lm('mosswood', 14), w: 0.80, h: 0.78, x: 0.50, y: 0.88, mod: { brightness: 0.96, saturation: 1.3, hue: -72 } },
      { src: th('canyon', 21), w: 0.30, h: 0.24, x: 0.20, y: 0.92 },
      { src: th('canyon', 21), w: 0.30, h: 0.24, x: 0.80, y: 0.92 },
    ],
    // 14. Canyon suspension bridgehead
    [
      { src: lm('mosswood', 10), w: 0.84, h: 0.70, x: 0.50, y: 0.88, mod: CANYON_MOD },
      { src: th('canyon', 7), w: 0.40, h: 0.32, x: 0.22, y: 0.92 },
      { src: th('canyon', 18), w: 0.28, h: 0.32, x: 0.80, y: 0.92 },
    ],
    // 15. Volcanic obelisk & sundial plinth
    [
      { src: lm('mosswood', 13), w: 0.78, h: 0.72, x: 0.50, y: 0.88, mod: { brightness: 0.92, saturation: 1.25, hue: -70 } },
      { src: th('canyon', 5), w: 0.34, h: 0.36, x: 0.50, y: 0.72 },
      { src: th('canyon', 20), w: 0.34, h: 0.28, x: 0.78, y: 0.92 },
    ],
    // 16. Dojo fire shrine pavilion
    [
      { src: lm('meadow', 5), w: 0.76, h: 0.80, x: 0.50, y: 0.88, mod: { brightness: 0.90, saturation: 1.35, hue: -55 } },
      { src: th('canyon', 21), w: 0.30, h: 0.24, x: 0.22, y: 0.92 },
      { src: th('canyon', 18), w: 0.28, h: 0.32, x: 0.78, y: 0.92 },
    ],
    // 17. Heavy ore-crusher & winch station
    [
      { src: lm('meadow', 20), w: 0.76, h: 0.76, x: 0.46, y: 0.88, mod: CANYON_MOD },
      { src: th('canyon', 16), w: 0.42, h: 0.38, x: 0.78, y: 0.92 },
      { src: th('canyon', 14), w: 0.26, h: 0.24, x: 0.20, y: 0.92 },
    ],
    // 18. Red-rock dolmen cavern shelter
    [
      { src: lm('mosswood', 22), w: 0.80, h: 0.74, x: 0.50, y: 0.88, mod: { brightness: 0.96, saturation: 1.35, hue: -72 } },
      { src: th('canyon', 10), w: 0.42, h: 0.34, x: 0.78, y: 0.92 },
      { src: th('canyon', 13), w: 0.30, h: 0.28, x: 0.20, y: 0.92 },
    ],
    // 19. Expedition bonfire hearth & log circle
    [
      { src: lm('mosswood', 17), w: 0.82, h: 0.70, x: 0.50, y: 0.88, mod: { brightness: 0.95, saturation: 1.25, hue: -65 } },
      { src: th('canyon', 21), w: 0.34, h: 0.28, x: 0.50, y: 0.84 },
      { src: th('canyon', 19), w: 0.26, h: 0.22, x: 0.78, y: 0.92 },
    ],
    // 20. Timber corral & ore-wagon depot
    [
      { src: lm('meadow', 13), w: 0.80, h: 0.68, x: 0.48, y: 0.88, mod: CANYON_MOD },
      { src: th('canyon', 16), w: 0.44, h: 0.40, x: 0.64, y: 0.90 },
      { src: th('canyon', 14), w: 0.26, h: 0.24, x: 0.22, y: 0.92 },
    ],
    // 21. Giant amber & copper fire-crystal outcrop
    [
      { src: 'crystal-v1.webp', w: 0.66, h: 0.66, x: 0.46, y: 0.88, mod: { brightness: 1.02, saturation: 1.4, hue: -145 } },
      { src: th('canyon', 20), w: 0.44, h: 0.36, x: 0.74, y: 0.92 },
      { src: th('canyon', 23), w: 0.46, h: 0.38, x: 0.26, y: 0.92 },
    ],
    // 22. Canyon water-cistern & stone well
    [
      { src: lm('dawnleaf', 10), w: 0.72, h: 0.78, x: 0.46, y: 0.88, mod: CANYON_MOD },
      { src: th('meadow', 23), w: 0.44, h: 0.28, x: 0.76, y: 0.92, mod: CANYON_MOD },
      { src: th('canyon', 19), w: 0.26, h: 0.22, x: 0.22, y: 0.92 },
    ],
    // 23. Guardian stone statue on red plinth
    [
      { src: lm('mosswood', 5), w: 0.72, h: 0.82, x: 0.50, y: 0.88, mod: { brightness: 0.95, saturation: 1.3, hue: -70 } },
      { src: th('canyon', 8), w: 0.32, h: 0.44, x: 0.22, y: 0.90 },
      { src: th('canyon', 21), w: 0.30, h: 0.24, x: 0.78, y: 0.92 },
    ],
    // 24. Ruined canyon stone colonnade
    [
      { src: lm('mosswood', 9), w: 0.76, h: 0.80, x: 0.50, y: 0.88, mod: { brightness: 0.96, saturation: 1.3, hue: -72 } },
      { src: th('canyon', 10), w: 0.42, h: 0.34, x: 0.22, y: 0.92 },
      { src: th('canyon', 18), w: 0.28, h: 0.32, x: 0.78, y: 0.92 },
    ],
    // 25. Canyon juniper & volcanic red-rock outcrop
    [
      { src: 'juniper-v1.webp', w: 0.68, h: 0.78, x: 0.42, y: 0.88 },
      { src: th('canyon', 10), w: 0.48, h: 0.38, x: 0.72, y: 0.90 },
      { src: th('canyon', 23), w: 0.44, h: 0.36, x: 0.28, y: 0.92 },
      { src: th('canyon', 1), w: 0.32, h: 0.28, x: 0.76, y: 0.93 },
    ],
  ],

  twilight: [
    // 1. Grand astral stone temple archway
    [
      { src: th('twilight', 14), w: 0.72, h: 0.56, x: 0.50, y: 0.92 },
      { src: lm('mosswood', 3), w: 0.78, h: 0.82, x: 0.50, y: 0.88, mod: TWILIGHT_MOD },
      { src: th('twilight', 7), w: 0.32, h: 0.36, x: 0.20, y: 0.92 },
      { src: th('twilight', 7), w: 0.32, h: 0.36, x: 0.80, y: 0.92, mod: { flip: true } },
    ],
    // 2. Octagonal moonlit temple gazebo
    [
      { src: lm('dawnleaf', 4), w: 0.78, h: 0.82, x: 0.50, y: 0.88, mod: TWILIGHT_MOD },
      { src: th('twilight', 12), w: 0.22, h: 0.36, x: 0.20, y: 0.92 },
      { src: th('twilight', 12), w: 0.22, h: 0.36, x: 0.80, y: 0.92 },
    ],
    // 3. Celestial sundial & astrolabe plinth
    [
      { src: lm('dawnleaf', 15), w: 0.76, h: 0.76, x: 0.50, y: 0.88, mod: TWILIGHT_MOD },
      { src: th('twilight', 7), w: 0.32, h: 0.36, x: 0.22, y: 0.92 },
      { src: th('twilight', 18), w: 0.26, h: 0.34, x: 0.78, y: 0.92 },
    ],
    // 4. Towering starlight amethyst crystal cluster
    [
      { src: th('twilight', 14), w: 0.74, h: 0.58, x: 0.50, y: 0.92 },
      { src: 'crystal-v1.webp', w: 0.68, h: 0.72, x: 0.48, y: 0.86 },
      { src: th('twilight', 7), w: 0.36, h: 0.40, x: 0.76, y: 0.90 },
      { src: th('twilight', 16), w: 0.30, h: 0.24, x: 0.24, y: 0.92 },
    ],
    // 5. Ruined temple fluted colonnade
    [
      { src: 'woodland-ruin-v1.webp', w: 0.84, h: 0.78, x: 0.50, y: 0.88, mod: { brightness: 0.92, saturation: 0.78, hue: 190 } },
      { src: th('twilight', 8), w: 0.36, h: 0.52, x: 0.22, y: 0.90 },
      { src: th('twilight', 18), w: 0.26, h: 0.34, x: 0.78, y: 0.92 },
    ],
    // 6. Sacred starry reflecting font
    [
      { src: lm('dawnleaf', 11), w: 0.76, h: 0.76, x: 0.50, y: 0.88, mod: TWILIGHT_MOD },
      { src: th('twilight', 21), w: 0.26, h: 0.26, x: 0.22, y: 0.92 },
      { src: th('twilight', 7), w: 0.30, h: 0.34, x: 0.78, y: 0.92 },
    ],
    // 7. Elevated stone observatory altar
    [
      { src: lm('mosswood', 13), w: 0.78, h: 0.72, x: 0.50, y: 0.88, mod: TWILIGHT_MOD },
      { src: th('twilight', 5), w: 0.32, h: 0.44, x: 0.50, y: 0.72 },
      { src: th('twilight', 12), w: 0.22, h: 0.36, x: 0.20, y: 0.92 },
      { src: th('twilight', 12), w: 0.22, h: 0.36, x: 0.80, y: 0.92 },
    ],
    // 8. Twin temple lantern pillars & threshold
    [
      { src: lm('mosswood', 16), w: 0.80, h: 0.78, x: 0.50, y: 0.88, mod: TWILIGHT_MOD },
      { src: th('twilight', 14), w: 0.56, h: 0.44, x: 0.50, y: 0.92 },
      { src: th('twilight', 7), w: 0.30, h: 0.34, x: 0.80, y: 0.92 },
    ],
    // 9. Ancient stone archive colonnade
    [
      { src: lm('mosswood', 9), w: 0.76, h: 0.82, x: 0.50, y: 0.88, mod: TWILIGHT_MOD },
      { src: th('twilight', 22), w: 0.32, h: 0.42, x: 0.50, y: 0.88 },
      { src: th('twilight', 6), w: 0.26, h: 0.20, x: 0.50, y: 0.72 },
    ],
    // 10. Ornate arched stone footbridge
    [
      { src: lm('dawnleaf', 19), w: 0.82, h: 0.70, x: 0.50, y: 0.88, mod: TWILIGHT_MOD },
      { src: th('twilight', 12), w: 0.22, h: 0.36, x: 0.20, y: 0.92 },
      { src: th('twilight', 15), w: 0.34, h: 0.30, x: 0.80, y: 0.92 },
    ],
    // 11. Stepped astral seal dais
    [
      { src: lm('dawnleaf', 24), w: 0.86, h: 0.68, x: 0.50, y: 0.90, mod: TWILIGHT_MOD },
      { src: th('twilight', 12), w: 0.22, h: 0.36, x: 0.18, y: 0.80 },
      { src: th('twilight', 12), w: 0.22, h: 0.36, x: 0.82, y: 0.80 },
      { src: th('twilight', 11), w: 0.24, h: 0.26, x: 0.50, y: 0.78 },
    ],
    // 12. Scholar's sanctuary pavilion
    [
      { src: lm('mosswood', 12), w: 0.78, h: 0.78, x: 0.50, y: 0.88, mod: TWILIGHT_MOD },
      { src: th('twilight', 12), w: 0.22, h: 0.36, x: 0.20, y: 0.92 },
      { src: th('twilight', 18), w: 0.26, h: 0.34, x: 0.80, y: 0.92 },
    ],
    // 13. Celestial guardian statue on marble pedestal
    [
      { src: lm('mosswood', 5), w: 0.72, h: 0.82, x: 0.50, y: 0.88, mod: TWILIGHT_MOD },
      { src: th('twilight', 8), w: 0.34, h: 0.48, x: 0.20, y: 0.90 },
      { src: th('twilight', 11), w: 0.26, h: 0.28, x: 0.78, y: 0.92 },
    ],
    // 14. Crescent stone amphitheater bench
    [
      { src: lm('dawnleaf', 21), w: 0.82, h: 0.68, x: 0.50, y: 0.88, mod: TWILIGHT_MOD },
      { src: th('twilight', 18), w: 0.26, h: 0.34, x: 0.20, y: 0.92 },
      { src: th('twilight', 18), w: 0.26, h: 0.34, x: 0.80, y: 0.92 },
    ],
    // 15. Twin crystal obelisk pylons
    [
      { src: lm('meadow', 18), w: 0.78, h: 0.76, x: 0.50, y: 0.88, mod: TWILIGHT_MOD },
      { src: 'crystal-v1.webp', w: 0.44, h: 0.48, x: 0.24, y: 0.90 },
      { src: 'crystal-v1.webp', w: 0.44, h: 0.48, x: 0.76, y: 0.90, mod: { flip: true } },
    ],
    // 16. Grand temple staircase flight
    [
      { src: lm('mosswood', 14), w: 0.80, h: 0.78, x: 0.50, y: 0.88, mod: TWILIGHT_MOD },
      { src: th('twilight', 12), w: 0.22, h: 0.36, x: 0.18, y: 0.92 },
      { src: th('twilight', 12), w: 0.22, h: 0.36, x: 0.82, y: 0.92 },
    ],
    // 17. Moonlit cascading spring basin
    [
      { src: lm('mosswood', 6), w: 0.80, h: 0.78, x: 0.50, y: 0.88, mod: TWILIGHT_MOD },
      { src: th('twilight', 21), w: 0.26, h: 0.26, x: 0.20, y: 0.92 },
      { src: th('twilight', 7), w: 0.32, h: 0.36, x: 0.80, y: 0.92 },
    ],
    // 18. Sanctuary stone gate pillars & balustrade
    [
      { src: lm('dawnleaf', 22), w: 0.82, h: 0.74, x: 0.50, y: 0.88, mod: TWILIGHT_MOD },
      { src: th('twilight', 12), w: 0.22, h: 0.36, x: 0.20, y: 0.92 },
      { src: th('twilight', 16), w: 0.28, h: 0.22, x: 0.80, y: 0.92 },
    ],
    // 19. Sacred silver-leaf moon tree
    [
      { src: lm('mosswood', 25), w: 0.78, h: 0.84, x: 0.50, y: 0.88, mod: { brightness: 1.05, saturation: 0.72, hue: 185 } },
      { src: th('twilight', 7), w: 0.34, h: 0.38, x: 0.24, y: 0.92 },
      { src: th('twilight', 16), w: 0.30, h: 0.24, x: 0.76, y: 0.92 },
    ],
    // 20. Sanctuary bell & chime frame
    [
      { src: lm('meadow', 24), w: 0.64, h: 0.82, x: 0.50, y: 0.90, mod: TWILIGHT_MOD },
      { src: th('twilight', 22), w: 0.30, h: 0.38, x: 0.22, y: 0.92 },
      { src: th('twilight', 11), w: 0.26, h: 0.28, x: 0.78, y: 0.92 },
    ],
    // 21. Stone offering altar & urn court
    [
      { src: lm('mosswood', 22), w: 0.80, h: 0.74, x: 0.50, y: 0.88, mod: TWILIGHT_MOD },
      { src: th('twilight', 11), w: 0.28, h: 0.30, x: 0.50, y: 0.88 },
      { src: th('twilight', 18), w: 0.26, h: 0.34, x: 0.20, y: 0.92 },
      { src: th('twilight', 18), w: 0.26, h: 0.34, x: 0.80, y: 0.92 },
    ],
    // 22. Ruined stone wishing well
    [
      { src: lm('mosswood', 20), w: 0.76, h: 0.72, x: 0.50, y: 0.88, mod: TWILIGHT_MOD },
      { src: th('twilight', 15), w: 0.34, h: 0.30, x: 0.22, y: 0.92 },
      { src: th('twilight', 23), w: 0.36, h: 0.28, x: 0.76, y: 0.93 },
    ],
    // 23. Canopied starlight shrine pavilion
    [
      { src: lm('meadow', 5), w: 0.76, h: 0.80, x: 0.50, y: 0.88, mod: TWILIGHT_MOD },
      { src: th('twilight', 5), w: 0.30, h: 0.42, x: 0.50, y: 0.82 },
      { src: th('twilight', 12), w: 0.22, h: 0.36, x: 0.20, y: 0.92 },
    ],
    // 24. Twin toro lanterns & mossy steps
    [
      { src: lm('meadow', 21), w: 0.80, h: 0.74, x: 0.50, y: 0.88, mod: TWILIGHT_MOD },
      { src: th('twilight', 16), w: 0.28, h: 0.22, x: 0.22, y: 0.93 },
      { src: th('twilight', 7), w: 0.30, h: 0.34, x: 0.78, y: 0.92 },
    ],
    // 25. Ancient moon-tree & stone seat sanctuary
    [
      { src: lm('dawnleaf', 25), w: 0.82, h: 0.84, x: 0.50, y: 0.90, mod: TWILIGHT_MOD },
      { src: th('twilight', 7), w: 0.30, h: 0.34, x: 0.20, y: 0.92 },
      { src: th('twilight', 12), w: 0.22, h: 0.36, x: 0.80, y: 0.92 },
    ],
  ],
};

async function trimTransparentAndSave(cellPngBuf, outWebpPath) {
  const { data, info } = await sharp(cellPngBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  let minX = W, minY = H, maxX = -1, maxY = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const a = data[(y * W + x) * 4 + 3];
      if (a > 16) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    minX = 0; minY = 0; maxX = W - 1; maxY = H - 1;
  } else {
    minX = Math.max(0, minX - 2);
    minY = Math.max(0, minY - 2);
    maxX = Math.min(W - 1, maxX + 2);
    maxY = Math.min(H - 1, maxY + 2);
  }
  const trimW = maxX - minX + 1;
  const trimH = maxY - minY + 1;
  await sharp(cellPngBuf)
    .extract({ left: minX, top: minY, width: trimW, height: trimH })
    .webp({ quality: 92, alphaQuality: 96 })
    .toFile(outWebpPath);
  return { width: trimW, height: trimH };
}

async function main() {
  const atlasPath = path.join(ROOT, 'src/data/landmarkAtlas.mjs');
  let existingAtlas = {};
  if (fs.existsSync(atlasPath)) {
    const mod = await import('file://' + atlasPath.replace(/\\/g, '/') + '?t=' + Date.now());
    existingAtlas = { ...mod.LANDMARK_ATLAS };
  }
  for (const [zone, cells] of Object.entries(RECIPES)) {
    const composites = [];
    existingAtlas[zone] = [];
    for (let idx = 0; idx < 25; idx++) {
      const r = Math.floor(idx / 5);
      const c = idx % 5;
      const cellBuf = await renderCell(cells[idx]);
      composites.push({ input: cellBuf, left: c * CELL, top: r * CELL });
      const fileName = `${zone}-landmark-${String(idx + 1).padStart(2, '0')}-v1.webp`;
      const outWebp = path.join(LANDMARK_DIR, fileName);
      const dims = await trimTransparentAndSave(cellBuf, outWebp);
      existingAtlas[zone].push({
        src: `/pokemon-rpg/assets/overhaul/world/landmarks/${fileName}`,
        width: dims.width,
        height: dims.height,
      });
    }
    const outPath = path.join(OUT_DIR, `${zone}-landmarks-5x5-v1.png`);
    await sharp({
      create: {
        width: SHEET,
        height: SHEET,
        channels: 4,
        background: { r: 255, g: 255, b: 255, alpha: 255 },
      },
    })
      .composite(composites)
      .png()
      .toFile(outPath);
    console.log(`Built 5x5 landmark sheet & 25 transparent webp sprites: ${zone}`);
  }
  const code = `// 150 built-in ImageGen regional architectural & landmark setpieces (6 x 5x5 sheets).\nexport const LANDMARK_ATLAS = ${JSON.stringify(existingAtlas, null, 2)};\n`;
  fs.writeFileSync(atlasPath, code, 'utf8');
  console.log(`Updated ${atlasPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
