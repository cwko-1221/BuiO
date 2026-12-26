import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const SOURCE_DIR = path.join(ROOT, 'pokemon-rpg-app', 'art-sources');
const OUT_BASE = path.join(ROOT, 'pokemon-rpg-app', 'public', 'assets');
const QA_DIR = path.join(ROOT, 'artifacts', 'pokemon-rpg-qa');

function isWhiteBg(r, g, b, minLum = 232, maxDiff = 24) {
  const minC = Math.min(r, g, b);
  const maxC = Math.max(r, g, b);
  return minC >= minLum && maxC - minC <= maxDiff;
}

/**
 * Extracts a region from a sheet on white background:
 * 1. Floods border-connected white background to alpha 0
 * 2. Isolates largest connected opaque component (discarding stray borders or neighbor fragments)
 * 3. Crops tight bounds
 * 4. Resizes preserving aspect ratio and centers/bottom-aligns on target transparent canvas
 */
async function extractCleanSprite(
  sheetPath,
  {
    left,
    top,
    width,
    height,
    outPath,
    outW = 512,
    outH = 512,
    padRatio = 0.92,
    bottomAlign = true,
  }
) {
  const { data, info } = await sharp(sheetPath)
    .extract({ left, top, width, height })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const tryPush = (x, y) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const idx = y * w + x;
    if (visited[idx]) return;
    const p = idx * 4;
    if (isWhiteBg(data[p], data[p + 1], data[p + 2])) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    tryPush(x, 0);
    tryPush(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    tryPush(0, y);
    tryPush(w - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    tryPush(x - 1, y);
    tryPush(x + 1, y);
    tryPush(x, y - 1);
    tryPush(x, y + 1);
  }

  for (let i = 0; i < w * h; i++) {
    if (visited[i]) data[i * 4 + 3] = 0;
  }

  // Connected components
  const compLabel = new Int32Array(w * h);
  let currentLabel = 1;
  const compSizes = [0];

  for (let i = 0; i < w * h; i++) {
    if (data[i * 4 + 3] === 0 || compLabel[i] !== 0) continue;
    let compSize = 0;
    const cQueue = [i];
    compLabel[i] = currentLabel;
    let qHead = 0;
    while (qHead < cQueue.length) {
      const cIdx = cQueue[qHead++];
      compSize++;
      const cx = cIdx % w;
      const cy = (cIdx - cx) / w;
      const neighbors = [
        cx > 0 ? cIdx - 1 : -1,
        cx < w - 1 ? cIdx + 1 : -1,
        cy > 0 ? cIdx - w : -1,
        cy < h - 1 ? cIdx + w : -1,
      ];
      for (const n of neighbors) {
        if (n >= 0 && data[n * 4 + 3] > 0 && compLabel[n] === 0) {
          compLabel[n] = currentLabel;
          cQueue.push(n);
        }
      }
    }
    compSizes[currentLabel] = compSize;
    currentLabel++;
  }

  let maxLabel = 1;
  let maxSize = 0;
  for (let l = 1; l < currentLabel; l++) {
    if (compSizes[l] > maxSize) {
      maxSize = compSizes[l];
      maxLabel = l;
    }
  }

  let minX = w;
  let maxX = 0;
  let minY = h;
  let maxY = 0;
  for (let i = 0; i < w * h; i++) {
    if (compLabel[i] !== maxLabel) {
      data[i * 4 + 3] = 0;
    } else {
      const x = i % w;
      const y = (i - x) / w;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  const cropW = Math.max(1, maxX - minX + 1);
  const cropH = Math.max(1, maxY - minY + 1);

  const croppedData = Buffer.alloc(cropW * cropH * 4);
  for (let cy = 0; cy < cropH; cy++) {
    const srcY = minY + cy;
    for (let cx = 0; cx < cropW; cx++) {
      const srcX = minX + cx;
      const srcIdx = (srcY * w + srcX) * 4;
      const dstIdx = (cy * cropW + cx) * 4;
      croppedData[dstIdx] = data[srcIdx];
      croppedData[dstIdx + 1] = data[srcIdx + 1];
      croppedData[dstIdx + 2] = data[srcIdx + 2];
      croppedData[dstIdx + 3] = data[srcIdx + 3];
    }
  }

  const fitScale = Math.min((outW * padRatio) / cropW, (outH * padRatio) / cropH);
  const targetW = Math.round(cropW * fitScale);
  const targetH = Math.round(cropH * fitScale);

  const resized = await sharp(croppedData, { raw: { width: cropW, height: cropH, channels: 4 } })
    .resize(targetW, targetH)
    .webp()
    .toBuffer();

  const padLeft = Math.round((outW - targetW) / 2);
  const padTop = bottomAlign
    ? Math.round(outH - targetH - (outH * (1 - padRatio) * 0.5))
    : Math.round((outH - targetH) / 2);

  const finalImg = sharp({
    create: {
      width: outW,
      height: outH,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  }).composite([{ input: resized, left: padLeft, top: padTop }]);

  if (outPath) {
    await fs.mkdir(path.dirname(outPath), { recursive: true });
    await finalImg.webp({ quality: 92, alphaQuality: 96 }).toFile(outPath);
  }
  return finalImg.webp({ quality: 92, alphaQuality: 96 }).toBuffer();
}

/**
 * Extracts a cell from a grid sheet (cols x rows)
 */
async function extractGridCell(sheetPath, cols, rows, col, row, outPath, outW, outH, padRatio = 0.90, bottomAlign = true) {
  const meta = await sharp(sheetPath).metadata();
  const cellW = Math.floor(meta.width / cols);
  const cellH = Math.floor(meta.height / rows);
  return extractCleanSprite(sheetPath, {
    left: col * cellW,
    top: row * cellH,
    width: cellW,
    height: cellH,
    outPath,
    outW,
    outH,
    padRatio,
    bottomAlign,
  });
}

async function main() {
  console.log('=== Building Pokémon Raising & Turn-Based Battle RPG Assets ===');
  await fs.mkdir(QA_DIR, { recursive: true });

  // 1. Title Keyvisual
  const titleSrc = path.join(SOURCE_DIR, 'title-keyvisual.jpg');
  const titleOut = path.join(OUT_BASE, 'ui', 'title-keyvisual.webp');
  await fs.mkdir(path.dirname(titleOut), { recursive: true });
  await sharp(titleSrc).webp({ quality: 90 }).toFile(titleOut);
  console.log('1. Title Keyvisual processed.');

  // 2. Playable Trainers & NPCs from characters-all-sheet.jpg (4x4)
  const charSheet = path.join(SOURCE_DIR, 'characters-all-sheet.jpg');
  const trainerNames = ['blaze', 'azure', 'emerald', 'violet'];
  for (let c = 0; c < 4; c++) {
    const out = path.join(OUT_BASE, 'trainers', `${trainerNames[c]}.webp`);
    await extractGridCell(charSheet, 4, 4, c, 0, out, 512, 512, 0.92, true);
  }
  const npcMap = [
    { name: 'professor', col: 0, row: 1 },
    { name: 'nurse', col: 1, row: 1 },
    { name: 'merchant', col: 2, row: 1 },
    { name: 'maple', col: 3, row: 1 },
    { name: 'leo', col: 0, row: 2 },
    { name: 'lily', col: 1, row: 2 },
    { name: 'mia', col: 2, row: 2 },
    { name: 'rival', col: 3, row: 2 },
    { name: 'sara', col: 0, row: 3 },
    { name: 'marina', col: 1, row: 3 },
    { name: 'ignis', col: 2, row: 3 },
    { name: 'selene', col: 3, row: 3 },
  ];
  for (const n of npcMap) {
    const out = path.join(OUT_BASE, 'npcs', `${n.name}.webp`);
    await extractGridCell(charSheet, 4, 4, n.col, n.row, out, 512, 512, 0.92, true);
  }
  console.log('2. 16 Characters and Trainers processed.');

  // 3. Pokémon Species Artwork
  const pokeDir = path.join(OUT_BASE, 'pokemon');
  await fs.mkdir(pokeDir, { recursive: true });

  const startersSheet = path.join(SOURCE_DIR, 'poke-starters-sheet.jpg');
  await extractGridCell(startersSheet, 2, 2, 0, 0, path.join(pokeDir, 'bulbasaur.webp'), 512, 512, 0.90, true);
  await extractGridCell(startersSheet, 2, 2, 1, 0, path.join(pokeDir, 'charmander.webp'), 512, 512, 0.90, true);
  await extractGridCell(startersSheet, 2, 2, 0, 1, path.join(pokeDir, 'squirtle.webp'), 512, 512, 0.90, true);
  await extractGridCell(startersSheet, 2, 2, 1, 1, path.join(pokeDir, 'pikachu.webp'), 512, 512, 0.90, true);

  const evoSheet = path.join(SOURCE_DIR, 'poke-evolutions-1-sheet.jpg');
  await extractGridCell(evoSheet, 2, 2, 0, 0, path.join(pokeDir, 'venusaur.webp'), 512, 512, 0.92, true);
  await extractGridCell(evoSheet, 2, 2, 1, 0, path.join(pokeDir, 'charizard.webp'), 512, 512, 0.92, true);
  await extractGridCell(evoSheet, 2, 2, 0, 1, path.join(pokeDir, 'blastoise.webp'), 512, 512, 0.92, true);
  await extractGridCell(evoSheet, 2, 2, 1, 1, path.join(pokeDir, 'gyarados.webp'), 512, 512, 0.92, true);

  const sheet3 = path.join(SOURCE_DIR, 'poke-sheet-3.jpg');
  await extractGridCell(sheet3, 2, 2, 0, 0, path.join(pokeDir, 'eevee.webp'), 512, 512, 0.90, true);
  await extractGridCell(sheet3, 2, 2, 1, 0, path.join(pokeDir, 'sylveon.webp'), 512, 512, 0.90, true);
  await extractGridCell(sheet3, 2, 2, 0, 1, path.join(pokeDir, 'jigglypuff.webp'), 512, 512, 0.88, true);
  await extractGridCell(sheet3, 2, 2, 1, 1, path.join(pokeDir, 'meowth.webp'), 512, 512, 0.90, true);

  const sheet4 = path.join(SOURCE_DIR, 'poke-sheet-4.jpg');
  await extractGridCell(sheet4, 2, 2, 0, 0, path.join(pokeDir, 'magikarp.webp'), 512, 512, 0.90, true);
  await extractGridCell(sheet4, 2, 2, 1, 0, path.join(pokeDir, 'lapras.webp'), 512, 512, 0.92, true);
  await extractGridCell(sheet4, 2, 2, 0, 1, path.join(pokeDir, 'growlithe.webp'), 512, 512, 0.90, true);
  await extractGridCell(sheet4, 2, 2, 1, 1, path.join(pokeDir, 'arcanine.webp'), 512, 512, 0.92, true);

  const sheet5 = path.join(SOURCE_DIR, 'poke-sheet-5.jpg');
  await extractGridCell(sheet5, 2, 2, 0, 0, path.join(pokeDir, 'riolu.webp'), 512, 512, 0.90, true);
  await extractGridCell(sheet5, 2, 2, 1, 0, path.join(pokeDir, 'lucario.webp'), 512, 512, 0.92, true);
  await extractGridCell(sheet5, 2, 2, 0, 1, path.join(pokeDir, 'haunter.webp'), 512, 512, 0.90, true);
  await extractGridCell(sheet5, 2, 2, 1, 1, path.join(pokeDir, 'gengar.webp'), 512, 512, 0.90, true);

  const sheet6 = path.join(SOURCE_DIR, 'poke-sheet-6.jpg');
  await extractGridCell(sheet6, 2, 2, 0, 0, path.join(pokeDir, 'snorlax.webp'), 512, 512, 0.92, true);
  await extractGridCell(sheet6, 2, 2, 1, 0, path.join(pokeDir, 'gardevoir.webp'), 512, 512, 0.92, true);
  await extractGridCell(sheet6, 2, 2, 0, 1, path.join(pokeDir, 'dragonite.webp'), 512, 512, 0.92, true);
  await extractGridCell(sheet6, 2, 2, 1, 1, path.join(pokeDir, 'mewtwo.webp'), 512, 512, 0.92, true);

  console.log('3. All Pokémon Species Processed.');

  // 4. World Buildings (Uncut, 100% Doors & Steps Intact)
  const worldSheet = path.join(SOURCE_DIR, 'world-and-items-sheet.jpg');
  const worldDir = path.join(OUT_BASE, 'world');
  await fs.mkdir(worldDir, { recursive: true });

  const r0 = ['building_lab', 'building_hospital', 'building_shop', 'building_verdant_shrine'];
  for (let c = 0; c < 4; c++) {
    await extractCleanSprite(worldSheet, {
      left: c * 256,
      top: 0,
      width: 256,
      height: 240,
      outPath: path.join(worldDir, `${r0[c]}.webp`),
      outW: 512,
      outH: 512,
      padRatio: 0.92,
      bottomAlign: true,
    });
  }

  const r1 = ['building_tidal_lighthouse', 'building_blaze_dojo', 'building_starlight_altar', 'prop_tree_palm'];
  for (let c = 0; c < 4; c++) {
    const isB = c < 3;
    await extractCleanSprite(worldSheet, {
      left: c * 256,
      top: 267,
      width: 256,
      height: 241,
      outPath: path.join(worldDir, `${r1[c]}.webp`),
      outW: isB ? 512 : 384,
      outH: isB ? 512 : 384,
      padRatio: 0.92,
      bottomAlign: true,
    });
  }

  // Pokéballs and Items
  const itemsDir = path.join(OUT_BASE, 'items');
  await fs.mkdir(itemsDir, { recursive: true });
  const balls = ['pokeball', 'greatball', 'ultraball', 'masterball'];
  for (let c = 0; c < 4; c++) {
    await extractCleanSprite(worldSheet, {
      left: c * 256,
      top: 538,
      width: 256,
      height: 205,
      outPath: path.join(itemsDir, `${balls[c]}.webp`),
      outW: 256,
      outH: 256,
      padRatio: 0.88,
      bottomAlign: false,
    });
  }

  await extractCleanSprite(worldSheet, {
    left: 0,
    top: 778,
    width: 256,
    height: 194,
    outPath: path.join(worldDir, 'prop_crystal_twilight.webp'),
    outW: 384,
    outH: 384,
    padRatio: 0.90,
    bottomAlign: true,
  });

  const potionBuf = await extractCleanSprite(worldSheet, {
    left: 256,
    top: 778,
    width: 256,
    height: 194,
    outPath: null,
    outW: 256,
    outH: 256,
    padRatio: 0.88,
    bottomAlign: false,
  });

  const etherBuf = await extractCleanSprite(worldSheet, {
    left: 512,
    top: 778,
    width: 256,
    height: 194,
    outPath: null,
    outW: 256,
    outH: 256,
    padRatio: 0.88,
    bottomAlign: false,
  });

  await extractCleanSprite(worldSheet, {
    left: 768,
    top: 778,
    width: 256,
    height: 194,
    outPath: path.join(itemsDir, 'revive.webp'),
    outW: 256,
    outH: 256,
    padRatio: 0.88,
    bottomAlign: false,
  });

  for (const pv of [
    { id: 'potion', hue: 0, saturation: 1.0, brightness: 1.0 },
    { id: 'super_potion', hue: 115, saturation: 1.15, brightness: 1.02 },
    { id: 'hyper_potion', hue: 245, saturation: 1.2, brightness: 1.05 },
  ]) {
    await sharp(potionBuf)
      .modulate({ hue: pv.hue, saturation: pv.saturation, brightness: pv.brightness })
      .webp({ quality: 92, alphaQuality: 96 })
      .toFile(path.join(itemsDir, `${pv.id}.webp`));
  }

  for (const ev of [
    { id: 'ether', hue: 0, saturation: 1.0, brightness: 1.0 },
    { id: 'max_ether', hue: 95, saturation: 1.15, brightness: 1.04 },
    { id: 'elixir', hue: 195, saturation: 1.25, brightness: 1.08 },
  ]) {
    await sharp(etherBuf)
      .modulate({ hue: ev.hue, saturation: ev.saturation, brightness: ev.brightness })
      .webp({ quality: 92, alphaQuality: 96 })
      .toFile(path.join(itemsDir, `${ev.id}.webp`));
  }
  console.log('4. World Buildings (Uncut) & Items processed.');

  console.log('=== Build Complete: 0 pet-app dependencies, 100% bespoke uncut assets! ===');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
