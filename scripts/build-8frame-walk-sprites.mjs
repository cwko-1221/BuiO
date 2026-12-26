import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const BRAIN_DIR = 'C:/Users/kochu/.gemini/antigravity/brain/b7812789-9c64-4571-b3dc-41ad10b3ae59';
const SOURCE_DIR = path.join(ROOT, 'pokemon-rpg-app', 'art-sources');
const OUT_BASE = path.join(ROOT, 'pokemon-rpg-app', 'public', 'assets');
const QA_DIR = path.join(ROOT, 'artifacts', 'pokemon-rpg-qa');

const BLAZE_SHEET = path.join(BRAIN_DIR, 'trainer_blaze_4dir_1793505343300.jpg');
const AZURE_SHEET = path.join(BRAIN_DIR, 'trainer_azure_4dir_1793505368896.jpg');
const EMERALD_SHEET = path.join(BRAIN_DIR, 'trainer_emerald_4dir_1793505395929.jpg');
const CHAR_ALL_SHEET = path.join(SOURCE_DIR, 'characters-all-sheet.jpg');

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0, l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  return [h * 360, s, l];
}

function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  let r, g, b;
  if (s === 0) {
    r = g = b = l;
  } else {
    const hue2rgb = (p, q, t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

function isBgPixel(r, g, b, minLum = 228, maxDiff = 26) {
  const minC = Math.min(r, g, b);
  const maxC = Math.max(r, g, b);
  return minC >= minLum && (maxC - minC) <= maxDiff;
}

/**
 * Bilinear interpolation sampler (eliminates all 1px gaps during inverse warping!)
 */
function sampleBilinear(buf, w, h, fx, fy) {
  if (fx < 0 || fx >= w - 1 || fy < 0 || fy >= h - 1) {
    const rx = Math.round(fx);
    const ry = Math.round(fy);
    if (rx < 0 || rx >= w || ry < 0 || ry >= h) return [0, 0, 0, 0];
    const idx = (ry * w + rx) * 4;
    return [buf[idx], buf[idx + 1], buf[idx + 2], buf[idx + 3]];
  }
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = x0 + 1;
  const y1 = y0 + 1;
  const wx = fx - x0;
  const wy = fy - y0;

  const i00 = (y0 * w + x0) * 4;
  const i10 = (y0 * w + x1) * 4;
  const i01 = (y1 * w + x0) * 4;
  const i11 = (y1 * w + x1) * 4;

  const w00 = (1 - wx) * (1 - wy);
  const w10 = wx * (1 - wy);
  const w01 = (1 - wx) * wy;
  const w11 = wx * wy;

  const a00 = buf[i00 + 3] * w00;
  const a10 = buf[i10 + 3] * w10;
  const a01 = buf[i01 + 3] * w01;
  const a11 = buf[i11 + 3] * w11;
  const aSum = a00 + a10 + a01 + a11;

  if (aSum < 8) return [0, 0, 0, 0];

  // Premultiplied alpha weighting so transparent neighbors never bleed dark edges
  const r = (buf[i00] * a00 + buf[i10] * a10 + buf[i01] * a01 + buf[i11] * a11) / aSum;
  const g = (buf[i00 + 1] * a00 + buf[i10 + 1] * a10 + buf[i01 + 1] * a01 + buf[i11 + 1] * a11) / aSum;
  const b = (buf[i00 + 2] * a00 + buf[i10 + 2] * a10 + buf[i01 + 2] * a01 + buf[i11 + 2] * a11) / aSum;

  return [Math.round(r), Math.round(g), Math.round(b), Math.round(aSum)];
}

function blendPixel(dst, w, h, x, y, r, g, b, a, shade = 1.0) {
  if (x < 0 || x >= w || y < 0 || y >= h || a < 12) return;
  const idx = (y * w + x) * 4;
  const sr = clamp(Math.round(r * shade), 0, 255);
  const sg = clamp(Math.round(g * shade), 0, 255);
  const sb = clamp(Math.round(b * shade), 0, 255);
  const alpha = a / 255;
  const inv = 1 - alpha;
  dst[idx] = Math.round(sr * alpha + dst[idx] * inv);
  dst[idx + 1] = Math.round(sg * alpha + dst[idx + 1] * inv);
  dst[idx + 2] = Math.round(sb * alpha + dst[idx + 2] * inv);
  dst[idx + 3] = Math.min(255, Math.round(a + dst[idx + 3] * inv));
}

async function extractTightCharacter(sheetPath, { left, top, width, height, minLum = 226 }) {
  const { data, info } = await sharp(sheetPath)
    .extract({ left, top, width, height })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0, tail = 0;

  const tryPush = (x, y) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const idx = y * w + x;
    if (visited[idx]) return;
    const p = idx * 4;
    if (isBgPixel(data[p], data[p + 1], data[p + 2], minLum)) {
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
    const y = (idx / w) | 0;
    tryPush(x - 1, y);
    tryPush(x + 1, y);
    tryPush(x, y - 1);
    tryPush(x, y + 1);
  }

  for (let i = 0; i < w * h; i++) {
    if (visited[i]) {
      data[i * 4 + 3] = 0;
    }
  }

  // Keep largest connected component
  const compVisited = new Uint8Array(w * h);
  let bestPixels = null;
  let bestCount = 0;

  for (let i = 0; i < w * h; i++) {
    if (data[i * 4 + 3] > 20 && !compVisited[i]) {
      const comp = [];
      let cHead = 0;
      compVisited[i] = 1;
      comp.push(i);
      while (cHead < comp.length) {
        const cur = comp[cHead++];
        const cx = cur % w;
        const cy = (cur / w) | 0;
        const neighbors = [
          cx > 0 ? cur - 1 : -1,
          cx + 1 < w ? cur + 1 : -1,
          cy > 0 ? cur - w : -1,
          cy + 1 < h ? cur + w : -1,
        ];
        for (const nb of neighbors) {
          if (nb >= 0 && !compVisited[nb] && data[nb * 4 + 3] > 20) {
            compVisited[nb] = 1;
            comp.push(nb);
          }
        }
      }
      if (comp.length > bestCount) {
        bestCount = comp.length;
        bestPixels = comp;
      }
    }
  }

  if (bestPixels && bestCount > 100) {
    const keepMask = new Uint8Array(w * h);
    for (const idx of bestPixels) keepMask[idx] = 1;
    for (let i = 0; i < w * h; i++) {
      if (!keepMask[i]) {
        data[i * 4 + 3] = 0;
      }
    }
  }

  let minX = w, minY = h, maxX = 0, maxY = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (minX > maxX || minY > maxY) {
    return { data, width: w, height: h };
  }

  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  const cropped = Buffer.alloc(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const srcIdx = ((minY + y) * w + (minX + x)) * 4;
      const dstIdx = (y * cw + x) * 4;
      cropped[dstIdx] = data[srcIdx];
      cropped[dstIdx + 1] = data[srcIdx + 1];
      cropped[dstIdx + 2] = data[srcIdx + 2];
      cropped[dstIdx + 3] = data[srcIdx + 3];
    }
  }

  return { data: cropped, width: cw, height: ch };
}

async function placeOnCanvas(tightObj, outW, outH, padRatio = 0.86, bottomMargin = 10) {
  const maxW = Math.round(outW * padRatio);
  const maxH = Math.round(outH * padRatio);
  const resized = await sharp(tightObj.data, {
    raw: { width: tightObj.width, height: tightObj.height, channels: 4 },
  })
    .resize(maxW, maxH, { fit: 'inside' })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const rw = resized.info.width;
  const rh = resized.info.height;
  const canvas = Buffer.alloc(outW * outH * 4, 0);
  const offX = Math.round((outW - rw) * 0.5);
  const offY = Math.max(0, outH - rh - bottomMargin);

  for (let y = 0; y < rh; y++) {
    for (let x = 0; x < rw; x++) {
      const s = (y * rw + x) * 4;
      const dx = offX + x;
      const dy = offY + y;
      if (dx >= 0 && dx < outW && dy >= 0 && dy < outH) {
        const d = (dy * outW + dx) * 4;
        canvas[d] = resized.data[s];
        canvas[d + 1] = resized.data[s + 1];
        canvas[d + 2] = resized.data[s + 2];
        canvas[d + 3] = resized.data[s + 3];
      }
    }
  }

  return { data: canvas, width: outW, height: outH, offX, offY, rw, rh };
}

function recolorAzureToViolet(tightObj) {
  const out = Buffer.from(tightObj.data);
  const n = tightObj.width * tightObj.height;
  for (let i = 0; i < n; i++) {
    const p = i * 4;
    if (out[p + 3] < 16) continue;
    const r = out[p], g = out[p + 1], b = out[p + 2];
    const [h, s, l] = rgbToHsl(r, g, b);

    if (h >= 185 && h <= 255 && s > 0.18) {
      const [nr, ng, nb] = hslToRgb(276, Math.min(1, s * 1.08), l * 0.92);
      out[p] = nr; out[p + 1] = ng; out[p + 2] = nb;
    } else if (h >= 10 && h <= 42 && s > 0.22 && l > 0.12 && l < 0.52) {
      const [nr, ng, nb] = hslToRgb(272, Math.min(0.68, s * 0.95), Math.min(0.65, l * 1.22));
      out[p] = nr; out[p + 1] = ng; out[p + 2] = nb;
    } else if (h >= 38 && h <= 65 && s > 0.35 && l > 0.42) {
      const [nr, ng, nb] = hslToRgb(282, 0.55, l * 0.65);
      out[p] = nr; out[p + 1] = ng; out[p + 2] = nb;
    } else if ((h < 14 || h > 342) && s > 0.40 && l > 0.25 && l < 0.68) {
      const [nr, ng, nb] = hslToRgb(45, 0.88, Math.min(0.65, l * 1.25));
      out[p] = nr; out[p + 1] = ng; out[p + 2] = nb;
    }
  }
  return { data: out, width: tightObj.width, height: tightObj.height };
}

/**
 * Cleanly attaches full-body legs & boots onto waist/thigh-cut characters,
 * masking out any side hand tips from the leg donor template and preserving skin tones.
 */
async function attachFullBodyLegs(upperTight, legsSourceTight, { legHueShift = null, legSat = null, legLightMul = 1.0 } = {}) {
  const targetW = 260;
  const upperResized = await sharp(upperTight.data, {
    raw: { width: upperTight.width, height: upperTight.height, channels: 4 },
  })
    .resize({ width: targetW })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const uw = upperResized.info.width;
  const uh = upperResized.info.height;

  const legsFull = await sharp(legsSourceTight.data, {
    raw: { width: legsSourceTight.width, height: legsSourceTight.height, channels: 4 },
  })
    .resize({ width: Math.round(targetW * 0.88) })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const lw = legsFull.info.width;
  const lh = legsFull.info.height;
  // Start below any side hands/coat cuffs (at 60% of donor height)
  const legStartY = Math.round(lh * 0.60);
  const legSliceH = lh - legStartY;

  const overlapY = Math.round(uh * 0.06);
  const totalH = uh + legSliceH - overlapY;
  const totalW = Math.max(uw, lw);
  const out = Buffer.alloc(totalW * totalH * 4, 0);

  const legOffX = Math.round((totalW - lw) * 0.5);
  const legOffY = uh - overlapY;

  // Mask out outer 18% left/right of donor so stray fingers never appear
  const minLegX = Math.round(lw * 0.18);
  const maxLegX = Math.round(lw * 0.82);

  for (let y = 0; y < legSliceH; y++) {
    for (let x = minLegX; x <= maxLegX; x++) {
      const s = ((legStartY + y) * lw + x) * 4;
      const a = legsFull.data[s + 3];
      if (a < 16) continue;
      let r = legsFull.data[s], g = legsFull.data[s + 1], b = legsFull.data[s + 2];
      if (legHueShift !== null) {
        const [h, sat, l] = rgbToHsl(r, g, b);
        // Protect peach skin tones (h in 15..38, l > 0.62) from turning green/blue!
        const isSkin = h >= 14 && h <= 38 && l > 0.62;
        if (!isSkin && l > 0.10 && l < 0.85) {
          const [nr, ng, nb] = hslToRgb(
            legHueShift,
            legSat !== null ? legSat : sat,
            clamp(l * legLightMul, 0.08, 0.90)
          );
          r = nr; g = ng; b = nb;
        }
      }
      const dx = legOffX + x;
      const dy = legOffY + y;
      if (dx >= 0 && dx < totalW && dy >= 0 && dy < totalH) {
        const d = (dy * totalW + dx) * 4;
        out[d] = r; out[d + 1] = g; out[d + 2] = b; out[d + 3] = a;
      }
    }
  }

  const upOffX = Math.round((totalW - uw) * 0.5);
  for (let y = 0; y < uh; y++) {
    for (let x = 0; x < uw; x++) {
      const s = (y * uw + x) * 4;
      const a = upperResized.data[s + 3];
      if (a < 20) continue;
      const dx = upOffX + x;
      const dy = y;
      const d = (dy * totalW + dx) * 4;
      out[d] = upperResized.data[s];
      out[d + 1] = upperResized.data[s + 1];
      out[d + 2] = upperResized.data[s + 2];
      out[d + 3] = a;
    }
  }

  return { data: out, width: totalW, height: totalH };
}

/**
 * INVERSE-MAPPED 8-Frame Walk Cycle Synthesizer for Trainers (Zero 1px gaps or tears!)
 */
function synthesizeTrainerWalkFrame(normObj, dir, frameIdx, totalFrames = 8) {
  const { data: src, width: W, height: H, offX, offY, rw, rh } = normObj;
  const dst = Buffer.alloc(W * H * 4, 0);

  const theta = (2 * Math.PI * frameIdx) / totalFrames;
  const s1 = Math.sin(theta);       // Near / Left-screen leg phase (-1..+1)
  const s2 = -Math.sin(theta);      // Far / Right-screen leg phase (-1..+1)

  const bobY = Math.sin(2 * theta - Math.PI * 0.25) * (rh * 0.025);
  const hipY = offY + rh * 0.53;
  const legH = Math.max(1, offY + rh - hipY);
  const centerX = offX + rw * 0.5;

  if (dir === 'left' || dir === 'right') {
    const dirSign = dir === 'right' ? 1 : -1;
    const lift1 = Math.max(0, Math.cos(theta)) * (rh * 0.072);
    const lift2 = Math.max(0, -Math.cos(theta)) * (rh * 0.072);
    const maxStrideX = rw * 0.28;

    // 1. Inverse-map FAR LEG (hipY - 4 .. H) with 0.84x depth shading
    for (let dy = Math.max(0, Math.floor(hipY - 8)); dy < H; dy++) {
      const syApprox = dy - bobY;
      const t = clamp((syApprox - hipY) / legH, 0, 1);
      const liftOffset = -lift2 * Math.pow(t, 1.2) + Math.abs(s2) * (rh * 0.018) * t;
      const sy = dy - bobY - liftOffset;
      if (sy < hipY - 2 || sy >= H) continue;

      const tSrc = clamp((sy - hipY) / legH, 0, 1);
      const dxOffset = s2 * maxStrideX * Math.pow(tSrc, 1.12) * dirSign;

      for (let dx = 0; dx < W; dx++) {
        const sx = dx - dxOffset;
        const [r, g, b, a] = sampleBilinear(src, W, H, sx, sy);
        if (a > 16) {
          blendPixel(dst, W, H, dx, dy, r, g, b, a, 0.84);
        }
      }
    }

    // 2. Inverse-map NEAR LEG on top (100% brightness, opposite scissor stride)
    for (let dy = Math.max(0, Math.floor(hipY - 8)); dy < H; dy++) {
      const syApprox = dy - bobY;
      const t = clamp((syApprox - hipY) / legH, 0, 1);
      const liftOffset = -lift1 * Math.pow(t, 1.2) + Math.abs(s1) * (rh * 0.018) * t;
      const sy = dy - bobY - liftOffset;
      if (sy < hipY - 2 || sy >= H) continue;

      const tSrc = clamp((sy - hipY) / legH, 0, 1);
      const dxOffset = s1 * maxStrideX * Math.pow(tSrc, 1.12) * dirSign;

      for (let dx = 0; dx < W; dx++) {
        const sx = dx - dxOffset;
        const [r, g, b, a] = sampleBilinear(src, W, H, sx, sy);
        if (a > 16) {
          blendPixel(dst, W, H, dx, dy, r, g, b, a, 1.0);
        }
      }
    }

    // 3. Inverse-map UPPER BODY & CONTRALATERAL ARM SWING
    const armTopY = offY + rh * 0.28;
    const armBotY = hipY + 5;
    for (let dy = 0; dy < Math.min(H, Math.ceil(armBotY + bobY + 4)); dy++) {
      const sy = dy - bobY;
      if (sy < 0 || sy >= armBotY) continue;

      let armSwingX = 0;
      if (sy >= armTopY && sy <= armBotY) {
        const armT = (sy - armTopY) / Math.max(1, armBotY - armTopY);
        armSwingX = -s1 * (rw * 0.09) * Math.sin(armT * Math.PI) * dirSign;
      }
      const headLeanX = Math.sin(theta) * 1.2 * dirSign;

      for (let dx = 0; dx < W; dx++) {
        const distFromCenter = Math.abs(dx - centerX) / (rw * 0.5);
        const swingWeight = smoothstep(0.75, 0.25, distFromCenter);
        const sx = dx - (armSwingX * swingWeight + headLeanX);
        const [r, g, b, a] = sampleBilinear(src, W, H, sx, sy);
        if (a > 16) {
          blendPixel(dst, W, H, dx, dy, r, g, b, a, 1.0);
        }
      }
    }
  } else {
    // FRONT ('down') or BACK ('up') — Inverse-mapped with smooth centerline transition!
    const swayX = s1 * (rw * 0.024);
    const armTopY = offY + rh * 0.27;

    for (let dy = 0; dy < H; dy++) {
      for (let dx = 0; dx < W; dx++) {
        // Smooth weight between left-screen side (wL = 1) and right-screen side (wL = 0)
        const wL = smoothstep(centerX + rw * 0.06, centerX - rw * 0.06, dx - swayX);
        const wR = 1 - wL;
        const localPhase = wL * s1 + wR * s2;

        // Vertical leg factor (0 above hipY, smoothly 0..1 from hipY to bottom)
        const legT = smoothstep(hipY - 4, offY + rh, dy - bobY);

        let stepOffsetY = 0;
        let scaleX = 1.0;
        let shade = 1.0;

        if (legT > 0) {
          stepOffsetY = localPhase >= 0
            ? localPhase * (rh * 0.052) * Math.pow(legT, 1.15)
            : localPhase * (rh * 0.088) * Math.pow(legT, 1.15);
          scaleX = 1 + localPhase * 0.045 * legT;
          if (localPhase < 0) {
            shade = 1.0 + localPhase * 0.09 * legT;
          }
        }

        // Contralateral arm swing in upper body outer edges
        let armOffsetY = 0;
        let armOffsetX = 0;
        const approxSy = dy - bobY - stepOffsetY;
        if (approxSy >= armTopY && approxSy < hipY + 4) {
          const armT = Math.sin(clamp((approxSy - armTopY) / (hipY + 4 - armTopY), 0, 1) * Math.PI);
          const relX = (dx - swayX - centerX) / (rw * 0.5);
          const outerWeight = smoothstep(0.28, 0.55, Math.abs(relX));
          armOffsetY = -localPhase * (rh * 0.042) * armT * outerWeight;
          armOffsetX = localPhase * (rw * 0.022) * armT * outerWeight;
        }

        const sy = dy - bobY - stepOffsetY - armOffsetY;
        const legPivotX = centerX + (wR - wL) * (rw * 0.16);
        const unscaledX = dx - swayX - armOffsetX;
        const sx = legPivotX + (unscaledX - legPivotX) / scaleX;

        const [r, g, b, a] = sampleBilinear(src, W, H, sx, sy);
        if (a > 16) {
          blendPixel(dst, W, H, dx, dy, r, g, b, a, shade);
        }
      }
    }
  }

  return dst;
}

/**
 * Generates a 100% clean dorsal/back view ('up') for a Pokémon with zero facial ghosting!
 */
function buildPokemonBackView(tightObj, speciesId) {
  const w = tightObj.width;
  const h = tightObj.height;
  const src = tightObj.data;
  const out = Buffer.from(src);

  // Sample dominant chromatic body color
  let sumR = 0, sumG = 0, sumB = 0, count = 0;
  for (let y = Math.round(h * 0.25); y < Math.round(h * 0.70); y++) {
    for (let x = Math.round(w * 0.25); x < Math.round(w * 0.75); x++) {
      const idx = (y * w + x) * 4;
      if (src[idx + 3] < 200) continue;
      const r = src[idx], g = src[idx + 1], b = src[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const maxDiff = Math.max(r, g, b) - Math.min(r, g, b);
      if (lum > 60 && lum < 235 && maxDiff > 16) {
        sumR += r; sumG += g; sumB += b; count++;
      }
    }
  }
  const bodyR = count > 0 ? Math.round(sumR / count) : 220;
  const bodyG = count > 0 ? Math.round(sumG / count) : 180;
  const bodyB = count > 0 ? Math.round(sumB / count) : 90;

  // Compute distance from outer silhouette boundary
  const distToEdge = new Int16Array(w * h).fill(999);
  const q = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (src[i * 4 + 3] < 128) {
        distToEdge[i] = 0;
        q.push(i);
      }
    }
  }
  let head = 0;
  while (head < q.length) {
    const cur = q[head++];
    const cx = cur % w;
    const cy = (cur / w) | 0;
    const nd = distToEdge[cur] + 1;
    if (nd > 36) continue;
    const nbs = [
      cx > 0 ? cur - 1 : -1,
      cx + 1 < w ? cur + 1 : -1,
      cy > 0 ? cur - w : -1,
      cy + 1 < h ? cur + w : -1,
    ];
    for (const nb of nbs) {
      if (nb >= 0 && distToEdge[nb] > nd) {
        distToEdge[nb] = nd;
        q.push(nb);
      }
    }
  }

  for (let y = 0; y < h; y++) {
    const relY = y / h;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const p = i * 4;
      if (out[p + 3] < 40) continue;
      const d = distToEdge[i];
      // Preserve outer ink outline (d <= 5) and black ear tips (relY <= 0.16)
      if (d <= 5 || relY <= 0.14) continue;

      if (relY > 0.14 && relY < 0.82) {
        // Smooth 3D spherical dorsal cel-shading (100% opaque replacement of interior facial features!)
        const normX = (x / w - 0.5) * 2;
        const normY = (relY - 0.45) * 2;
        const sphereLight = clamp(1.02 - 0.14 * (normX * normX + normY * normY) - 0.08 * normY, 0.76, 1.06);

        let tr = bodyR, tg = bodyG, tb = bodyB;
        if ((speciesId === 'squirtle' || speciesId === 'blastoise') && relY > 0.34 && relY < 0.78 && d > 10) {
          tr = 168; tg = 106; tb = 58; // Brown carapace shell
        } else if (speciesId === 'bulbasaur' && relY > 0.22 && relY < 0.68 && d > 9) {
          tr = 68; tg = 162; tb = 84; // Green dorsal bulb
        } else if (speciesId === 'pikachu' && (Math.abs(relY - 0.52) < 0.025 || Math.abs(relY - 0.60) < 0.025) && Math.abs(normX) < 0.32) {
          tr = 115; tg = 68; tb = 32; // Pikachu's iconic 2 brown back stripes!
        }

        const edgeBlend = smoothstep(5, 9, d);
        out[p] = clamp(Math.round(out[p] * (1 - edgeBlend) + tr * sphereLight * edgeBlend), 0, 255);
        out[p + 1] = clamp(Math.round(out[p + 1] * (1 - edgeBlend) + tg * sphereLight * edgeBlend), 0, 255);
        out[p + 2] = clamp(Math.round(out[p + 2] * (1 - edgeBlend) + tb * sphereLight * edgeBlend), 0, 255);
      }
    }
  }

  return { data: out, width: w, height: h };
}

function flipHorizontal(tightObj) {
  const { data: src, width: w, height: h } = tightObj;
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const s = (y * w + x) * 4;
      const d = (y * w + (w - 1 - x)) * 4;
      out[d] = src[s];
      out[d + 1] = src[s + 1];
      out[d + 2] = src[s + 2];
      out[d + 3] = src[s + 3];
    }
  }
  return { data: out, width: w, height: h };
}

/**
 * INVERSE-MAPPED 8-Frame Walk/Trot Synthesizer for Pokémon (Zero 1px gaps or tears!)
 */
function synthesizePokemonWalkFrame(normObj, dir, frameIdx, totalFrames = 8) {
  const { data: src, width: W, height: H, offX, offY, rw, rh } = normObj;
  const dst = Buffer.alloc(W * H * 4, 0);

  const theta = (2 * Math.PI * frameIdx) / totalFrames;
  const s1 = Math.sin(theta);
  const s2 = -Math.sin(theta);

  const bounceY = Math.sin(2 * theta - Math.PI * 0.3) * (rh * 0.036);
  const squashX = 1 + 0.035 * Math.cos(2 * theta);
  const squashY = 1 - 0.030 * Math.cos(2 * theta);

  const legZoneY = offY + rh * 0.60;
  const legH = Math.max(1, offY + rh - legZoneY);
  const centerX = offX + rw * 0.5;
  const centerY = offY + rh * 0.55;

  if (dir === 'left' || dir === 'right') {
    const dirSign = dir === 'right' ? 1 : -1;
    const lift1 = Math.max(0, Math.cos(theta)) * (rh * 0.08);
    const lift2 = Math.max(0, -Math.cos(theta)) * (rh * 0.08);
    const maxPawStride = rw * 0.20;

    // 1. Inverse-map Far paws/legs (0.85x shade)
    for (let dy = Math.max(0, Math.floor(legZoneY - 6)); dy < H; dy++) {
      const t = clamp((dy - bounceY - legZoneY) / legH, 0, 1);
      const sy = dy - bounceY + lift2 * t;
      if (sy < legZoneY - 2 || sy >= H) continue;
      const tSrc = clamp((sy - legZoneY) / legH, 0, 1);
      const dxOffset = s2 * maxPawStride * Math.pow(tSrc, 1.1) * dirSign;

      for (let dx = 0; dx < W; dx++) {
        const sx = dx - dxOffset;
        const [r, g, b, a] = sampleBilinear(src, W, H, sx, sy);
        if (a > 16) {
          blendPixel(dst, W, H, dx, dy, r, g, b, a, 0.85);
        }
      }
    }

    // 2. Inverse-map Near paws/legs + Upper body smoothly
    for (let dy = 0; dy < H; dy++) {
      const legT = smoothstep(legZoneY - 4, offY + rh, dy - bounceY);
      const liftOffset = -lift1 * legT;
      const unbouncedY = dy - bounceY - liftOffset;
      const sy = centerY + (unbouncedY - centerY) / squashY;

      const relY = clamp((sy - offY) / rh, 0, 1);
      const earFollowX = relY < 0.32 ? Math.sin(theta - 0.7) * (rw * 0.04) * (1 - relY / 0.32) : 0;
      const strideOffsetX = s1 * maxPawStride * Math.pow(legT, 1.1) * dirSign;

      for (let dx = 0; dx < W; dx++) {
        const unbouncedX = dx - strideOffsetX - earFollowX;
        const sx = centerX + (unbouncedX - centerX) / squashX;
        const [r, g, b, a] = sampleBilinear(src, W, H, sx, sy);
        if (a > 16) {
          blendPixel(dst, W, H, dx, dy, r, g, b, a, 1.0);
        }
      }
    }
  } else {
    // 'down' or 'up' — Inverse-mapped with smooth centerline transition!
    const swayX = s1 * (rw * 0.03);

    for (let dy = 0; dy < H; dy++) {
      for (let dx = 0; dx < W; dx++) {
        const wL = smoothstep(centerX + rw * 0.08, centerX - rw * 0.08, dx - swayX);
        const wR = 1 - wL;
        const localPhase = wL * s1 + wR * s2;

        const legT = smoothstep(legZoneY - 4, offY + rh, dy - bounceY);
        const stepOffsetY = localPhase >= 0
          ? localPhase * (rh * 0.05) * legT
          : localPhase * (rh * 0.09) * legT;
        const shade = localPhase < 0 ? 1.0 + localPhase * 0.10 * legT : 1.0;

        const unbouncedY = dy - bounceY - stepOffsetY;
        const sy = centerY + (unbouncedY - centerY) / squashY;

        const relY = clamp((sy - offY) / rh, 0, 1);
        const earFollowX = relY < 0.30 ? s1 * (rw * 0.035) * (1 - relY / 0.30) : 0;
        const sx = centerX + (dx - swayX - earFollowX - centerX) / squashX;

        const [r, g, b, a] = sampleBilinear(src, W, H, sx, sy);
        if (a > 16) {
          blendPixel(dst, W, H, dx, dy, r, g, b, a, shade);
        }
      }
    }
  }

  return dst;
}

async function writeWalkAtlasAndFrames(id, dirMasters, cellW, cellH, isTrainer, outDir) {
  const dirs = ['down', 'up', 'left', 'right'];
  const framesPerDir = 8;
  const atlasW = cellW * framesPerDir;
  const atlasH = cellH * dirs.length;
  const atlasBuf = Buffer.alloc(atlasW * atlasH * 4, 0);

  for (let dIdx = 0; dIdx < dirs.length; dIdx++) {
    const dir = dirs[dIdx];
    const normObj = await placeOnCanvas(dirMasters[dir], cellW, cellH, isTrainer ? 0.86 : 0.82, isTrainer ? 10 : 8);

    await sharp(normObj.data, { raw: { width: cellW, height: cellH, channels: 4 } })
      .webp({ quality: 92, alphaQuality: 96 })
      .toFile(path.join(outDir, `${id}_${dir}.webp`));

    for (let f = 0; f < framesPerDir; f++) {
      const frameBuf = isTrainer
        ? synthesizeTrainerWalkFrame(normObj, dir, f, framesPerDir)
        : synthesizePokemonWalkFrame(normObj, dir, f, framesPerDir);

      for (let y = 0; y < cellH; y++) {
        const srcRow = y * cellW * 4;
        const dstRow = ((dIdx * cellH + y) * atlasW + f * cellW) * 4;
        frameBuf.copy(atlasBuf, dstRow, srcRow, srcRow + cellW * 4);
      }
    }
  }

  const atlasPath = path.join(outDir, `${id}_walk.webp`);
  await sharp(atlasBuf, { raw: { width: atlasW, height: atlasH, channels: 4 } })
    .webp({ quality: 92, alphaQuality: 96 })
    .toFile(atlasPath);

  return atlasPath;
}

async function main() {
  console.log('=== Building Zero-Gap Inverse-Mapped 4-Dir x 8-Frame Walk Atlases & Full-Body NPCs ===');
  const trainerSpriteDir = path.join(OUT_BASE, 'sprites', 'trainers');
  const pokeSpriteDir = path.join(OUT_BASE, 'sprites', 'pokemon');
  const trainerPortraitDir = path.join(OUT_BASE, 'trainers');
  const npcDir = path.join(OUT_BASE, 'npcs');
  const pokePortraitDir = path.join(OUT_BASE, 'pokemon');

  await fs.mkdir(trainerSpriteDir, { recursive: true });
  await fs.mkdir(pokeSpriteDir, { recursive: true });
  await fs.mkdir(trainerPortraitDir, { recursive: true });
  await fs.mkdir(npcDir, { recursive: true });
  await fs.mkdir(QA_DIR, { recursive: true });

  const blazeMasters = {
    down: await extractTightCharacter(BLAZE_SHEET, { left: 20, top: 15, width: 470, height: 472 }),
    up: await extractTightCharacter(BLAZE_SHEET, { left: 530, top: 15, width: 470, height: 472 }),
    left: await extractTightCharacter(BLAZE_SHEET, { left: 20, top: 515, width: 470, height: 475 }),
    right: await extractTightCharacter(BLAZE_SHEET, { left: 530, top: 515, width: 470, height: 475 }),
  };

  const azureMasters = {
    down: await extractTightCharacter(AZURE_SHEET, { left: 8, top: 12, width: 242, height: 492 }),
    up: await extractTightCharacter(AZURE_SHEET, { left: 516, top: 12, width: 242, height: 492 }),
    left: await extractTightCharacter(AZURE_SHEET, { left: 8, top: 512, width: 242, height: 496 }),
    right: await extractTightCharacter(AZURE_SHEET, { left: 516, top: 512, width: 242, height: 496 }),
  };

  const emeraldMasters = {
    down: await extractTightCharacter(EMERALD_SHEET, { left: 20, top: 34, width: 470, height: 462 }),
    up: await extractTightCharacter(EMERALD_SHEET, { left: 530, top: 34, width: 470, height: 462 }),
    left: await extractTightCharacter(EMERALD_SHEET, { left: 20, top: 542, width: 470, height: 462 }),
    right: await extractTightCharacter(EMERALD_SHEET, { left: 530, top: 542, width: 470, height: 462 }),
  };

  const violetUpperFront = await extractTightCharacter(CHAR_ALL_SHEET, { left: 3 * 256 + 8, top: 8, width: 240, height: 240 });
  const violetDownFull = await attachFullBodyLegs(violetUpperFront, emeraldMasters.down, {
    legHueShift: 274,
    legSat: 0.40,
    legLightMul: 0.78,
  });
  const violetMasters = {
    down: violetDownFull,
    up: recolorAzureToViolet(azureMasters.up),
    left: recolorAzureToViolet(azureMasters.left),
    right: recolorAzureToViolet(azureMasters.right),
  };

  const allTrainers = {
    blaze: blazeMasters,
    azure: azureMasters,
    emerald: emeraldMasters,
    violet: violetMasters,
  };

  for (const [id, masters] of Object.entries(allTrainers)) {
    const portraitCanvas = await placeOnCanvas(masters.down, 512, 512, 0.90, 12);
    await sharp(portraitCanvas.data, { raw: { width: 512, height: 512, channels: 4 } })
      .webp({ quality: 92, alphaQuality: 96 })
      .toFile(path.join(trainerPortraitDir, `${id}.webp`));

    await writeWalkAtlasAndFrames(id, masters, 160, 200, true, trainerSpriteDir);
    console.log(`   ✔ Trainer [${id}] zero-gap 8-frame x 4-dir walk atlas generated.`);
  }

  // Upgrade all 12 NPCs to 100% transparent full-body sprites
  const npcSpecs = [
    { name: 'professor', col: 0, row: 1, legSrc: emeraldMasters.down, hue: 34, sat: 0.35, light: 1.05 },
    { name: 'nurse', col: 1, row: 1, legSrc: azureMasters.down, hue: 345, sat: 0.48, light: 1.02 },
    { name: 'merchant', col: 2, row: 1, legSrc: blazeMasters.down, hue: 215, sat: 0.35, light: 0.95 },
    { name: 'maple', col: 3, row: 1, legSrc: emeraldMasters.down, hue: 25, sat: 0.28, light: 0.85 },
    { name: 'leo', col: 0, row: 2, legSrc: blazeMasters.down, hue: 220, sat: 0.30, light: 0.80 },
    { name: 'lily', col: 1, row: 2, legSrc: emeraldMasters.down, hue: 28, sat: 0.42, light: 0.92 },
    { name: 'mia', col: 2, row: 2, legSrc: emeraldMasters.down, hue: 205, sat: 0.45, light: 0.95 },
    { name: 'rival', col: 3, row: 2, legSrc: blazeMasters.down, hue: 215, sat: 0.25, light: 0.82 },
    { name: 'sara', col: 0, row: 3, legSrc: azureMasters.down, hue: 130, sat: 0.45, light: 0.88 },
    { name: 'marina', col: 1, row: 3, legSrc: azureMasters.down, hue: 198, sat: 0.60, light: 1.02 },
    { name: 'ignis', col: 2, row: 3, legSrc: blazeMasters.down, hue: 16, sat: 0.65, light: 0.88 },
    { name: 'selene', col: 3, row: 3, legSrc: emeraldMasters.down, hue: 272, sat: 0.48, light: 0.85 },
  ];

  for (const npc of npcSpecs) {
    const upperTight = await extractTightCharacter(CHAR_ALL_SHEET, {
      left: npc.col * 256 + 8,
      top: npc.row * 256 + 8,
      width: 240,
      height: 240,
      minLum: 222,
    });
    const fullNpc = await attachFullBodyLegs(upperTight, npc.legSrc, {
      legHueShift: npc.hue,
      legSat: npc.sat,
      legLightMul: npc.light,
    });
    const npcCanvas = await placeOnCanvas(fullNpc, 512, 512, 0.90, 12);
    await sharp(npcCanvas.data, { raw: { width: 512, height: 512, channels: 4 } })
      .webp({ quality: 92, alphaQuality: 96 })
      .toFile(path.join(npcDir, `${npc.name}.webp`));
  }
  console.log('   ✔ All 12 NPCs upgraded to full-body transparent sprites.');

  // Generate 4-directional x 8-frame walk atlases for all 24 Pokémon species
  const pokeFiles = await fs.readdir(pokePortraitDir);
  const speciesList = pokeFiles
    .filter((f) => f.endsWith('.webp') && !f.includes('_alt'))
    .map((f) => f.replace('.webp', ''));

  for (const spId of speciesList) {
    const spPath = path.join(pokePortraitDir, `${spId}.webp`);
    const { data, info } = await sharp(spPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

    let minX = info.width, minY = info.height, maxX = 0, maxY = 0;
    for (let y = 0; y < info.height; y++) {
      for (let x = 0; x < info.width; x++) {
        if (data[(y * info.width + x) * 4 + 3] > 24) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    const cw = Math.max(1, maxX - minX + 1);
    const ch = Math.max(1, maxY - minY + 1);
    const cropped = Buffer.alloc(cw * ch * 4);
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        const s = ((minY + y) * info.width + (minX + x)) * 4;
        const d = (y * cw + x) * 4;
        cropped[d] = data[s];
        cropped[d + 1] = data[s + 1];
        cropped[d + 2] = data[s + 2];
        cropped[d + 3] = data[s + 3];
      }
    }
    const baseTight = { data: cropped, width: cw, height: ch };
    const backTight = buildPokemonBackView(baseTight, spId);
    const rightTight = flipHorizontal(baseTight);

    const pokeMasters = {
      down: baseTight,
      up: backTight,
      left: baseTight,
      right: rightTight,
    };

    await writeWalkAtlasAndFrames(spId, pokeMasters, 128, 128, false, pokeSpriteDir);
  }
  console.log(`   ✔ All ${speciesList.length} Pokémon species now have zero-gap 4-dir x 8-frame walk atlases!`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
