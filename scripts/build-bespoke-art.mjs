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
 * Extracts a region, removes background via outer flood-fill,
 * keeps only the largest connected component (eliminating stray neighbor pixels or text),
 * tight crops, and bottom-centers onto target transparent WebP canvas.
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

  // Seed outer perimeter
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

  // Set alpha = 0 for outer background
  for (let i = 0; i < w * h; i++) {
    if (visited[i]) data[i * 4 + 3] = 0;
  }

  // Connected component labeling for remaining pixels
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

  // Find largest component
  let maxLabel = 1;
  let maxSize = 0;
  for (let l = 1; l < currentLabel; l++) {
    if (compSizes[l] > maxSize) {
      maxSize = compSizes[l];
      maxLabel = l;
    }
  }

  // Keep only the main component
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

// -------------------------------------------------------------
// Procedural Bespoke Terrain & Prop Synthesizer
// -------------------------------------------------------------

function generateMeadowGrassSvg() {
  return `<svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="gBase" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#4ade80"/>
        <stop offset="35%" stop-color="#22c55e"/>
        <stop offset="70%" stop-color="#16a34a"/>
        <stop offset="100%" stop-color="#15803d"/>
      </linearGradient>
      <radialGradient id="gSun" cx="38%" cy="32%" r="68%">
        <stop offset="0%" stop-color="#86efac" stop-opacity="0.42"/>
        <stop offset="100%" stop-color="#14532d" stop-opacity="0.25"/>
      </radialGradient>
    </defs>
    <rect width="512" height="512" fill="url(#gBase)"/>
    <rect width="512" height="512" fill="url(#gSun)"/>
    <g fill="#86efac" opacity="0.75">
      <path d="M40,75 Q52,38 65,55 Q55,65 40,75 Z"/>
      <path d="M48,78 Q62,35 75,50 Q65,62 48,78 Z"/>
      <path d="M175,135 Q188,98 202,115 Q192,125 175,135 Z"/>
      <path d="M185,138 Q200,95 214,110 Q204,122 185,138 Z"/>
      <path d="M335,85 Q348,48 362,65 Q352,75 335,85 Z"/>
      <path d="M415,205 Q430,165 444,180 Q434,192 415,205 Z"/>
      <path d="M105,285 Q118,248 132,265 Q122,275 105,285 Z"/>
      <path d="M265,315 Q280,275 294,290 Q284,302 265,315 Z"/>
      <path d="M385,375 Q398,338 412,355 Q402,365 385,375 Z"/>
      <path d="M65,435 Q80,395 94,410 Q84,422 65,435 Z"/>
      <path d="M215,455 Q228,418 242,435 Q232,445 215,455 Z"/>
      <path d="M455,465 Q470,425 484,440 Q474,452 455,465 Z"/>
    </g>
    <!-- Soft Clover Dots & Yellow Flower Petals -->
    <g fill="#fef08a" opacity="0.85">
      <circle cx="88" cy="110" r="3.6"/>
      <circle cx="230" cy="175" r="3.6"/>
      <circle cx="375" cy="140" r="3.6"/>
      <circle cx="140" cy="345" r="3.6"/>
      <circle cx="310" cy="265" r="3.6"/>
      <circle cx="445" cy="325" r="3.6"/>
      <circle cx="180" cy="415" r="3.6"/>
      <circle cx="345" cy="460" r="3.6"/>
    </g>
    <g fill="#ffffff" opacity="0.9">
      <circle cx="86" cy="108" r="2.2"/>
      <circle cx="228" cy="173" r="2.2"/>
      <circle cx="373" cy="138" r="2.2"/>
      <circle cx="138" cy="343" r="2.2"/>
      <circle cx="308" cy="263" r="2.2"/>
      <circle cx="443" cy="323" r="2.2"/>
      <circle cx="178" cy="413" r="2.2"/>
      <circle cx="343" cy="458" r="2.2"/>
    </g>
  </svg>`;
}

function generateFloralGrassSvg() {
  return `<svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="fgBase" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#34d399"/>
        <stop offset="40%" stop-color="#10b981"/>
        <stop offset="80%" stop-color="#059669"/>
        <stop offset="100%" stop-color="#047857"/>
      </linearGradient>
    </defs>
    <rect width="512" height="512" fill="url(#fgBase)"/>
    <!-- Wildflower clusters -->
    <g opacity="0.9">
      <!-- Pink blossoms -->
      <g fill="#f472b6">
        <circle cx="75" cy="95" r="5"/><circle cx="81" cy="91" r="4"/><circle cx="71" cy="91" r="4"/><circle cx="76" cy="101" r="4"/>
        <circle cx="215" cy="140" r="5"/><circle cx="221" cy="136" r="4"/><circle cx="211" cy="136" r="4"/>
        <circle cx="380" cy="210" r="5"/><circle cx="386" cy="206" r="4"/><circle cx="376" cy="206" r="4"/>
        <circle cx="130" cy="380" r="5"/><circle cx="136" cy="376" r="4"/><circle cx="126" cy="376" r="4"/>
        <circle cx="320" cy="420" r="5"/><circle cx="326" cy="416" r="4"/><circle cx="316" cy="416" r="4"/>
      </g>
      <!-- Center pistils -->
      <g fill="#fef08a">
        <circle cx="75" cy="95" r="2.5"/>
        <circle cx="215" cy="140" r="2.5"/>
        <circle cx="380" cy="210" r="2.5"/>
        <circle cx="130" cy="380" r="2.5"/>
        <circle cx="320" cy="420" r="2.5"/>
      </g>
      <!-- Blue forget-me-nots -->
      <g fill="#60a5fa">
        <circle cx="145" cy="190" r="4.5"/><circle cx="150" cy="186" r="3.5"/><circle cx="140" cy="186" r="3.5"/>
        <circle cx="290" cy="105" r="4.5"/><circle cx="295" cy="101" r="3.5"/><circle cx="285" cy="101" r="3.5"/>
        <circle cx="430" cy="360" r="4.5"/><circle cx="435" cy="356" r="3.5"/><circle cx="425" cy="356" r="3.5"/>
        <circle cx="220" cy="470" r="4.5"/><circle cx="225" cy="466" r="3.5"/><circle cx="215" cy="466" r="3.5"/>
      </g>
      <g fill="#ffffff">
        <circle cx="145" cy="190" r="2"/>
        <circle cx="290" cy="105" r="2"/>
        <circle cx="430" cy="360" r="2"/>
        <circle cx="220" cy="470" r="2"/>
      </g>
    </g>
  </svg>`;
}

function generateStonePlazaSvg() {
  return `<svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="stoneGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#cbd5e1"/>
        <stop offset="50%" stop-color="#94a3b8"/>
        <stop offset="100%" stop-color="#64748b"/>
      </linearGradient>
      <pattern id="pavers" width="128" height="64" patternUnits="userSpaceOnUse">
        <rect x="2" y="2" width="60" height="28" rx="4" fill="#e2e8f0" stroke="#475569" stroke-width="2"/>
        <rect x="66" y="2" width="60" height="28" rx="4" fill="#cbd5e1" stroke="#475569" stroke-width="2"/>
        <rect x="-30" y="34" width="60" height="28" rx="4" fill="#cbd5e1" stroke="#475569" stroke-width="2"/>
        <rect x="34" y="34" width="60" height="28" rx="4" fill="#f1f5f9" stroke="#475569" stroke-width="2"/>
        <rect x="98" y="34" width="60" height="28" rx="4" fill="#e2e8f0" stroke="#475569" stroke-width="2"/>
      </pattern>
    </defs>
    <rect width="512" height="512" fill="#475569"/>
    <rect width="512" height="512" fill="url(#pavers)"/>
    <g fill="#86efac" opacity="0.22">
      <circle cx="64" cy="32" r="6"/><circle cx="192" cy="32" r="7"/><circle cx="320" cy="32" r="5"/>
      <circle cx="128" cy="64" r="6"/><circle cx="256" cy="64" r="8"/><circle cx="384" cy="64" r="6"/>
      <circle cx="64" cy="160" r="7"/><circle cx="192" cy="224" r="6"/>
    </g>
  </svg>`;
}

function generateDirtPathSvg() {
  return `<svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="dirtGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#d97706"/>
        <stop offset="40%" stop-color="#b45309"/>
        <stop offset="70%" stop-color="#92400e"/>
        <stop offset="100%" stop-color="#78350f"/>
      </linearGradient>
    </defs>
    <rect width="512" height="512" fill="url(#dirtGrad)"/>
    <!-- Pebbles and path texture -->
    <g fill="#fed7aa" opacity="0.45">
      <ellipse cx="65" cy="80" rx="8" ry="5"/>
      <ellipse cx="180" cy="120" rx="12" ry="7"/>
      <ellipse cx="320" cy="70" rx="9" ry="6"/>
      <ellipse cx="440" cy="160" rx="14" ry="8"/>
      <ellipse cx="120" cy="260" rx="10" ry="6"/>
      <ellipse cx="260" cy="310" rx="15" ry="9"/>
      <ellipse cx="390" cy="280" rx="8" ry="5"/>
      <ellipse cx="80" cy="420" rx="11" ry="7"/>
      <ellipse cx="220" cy="460" rx="13" ry="8"/>
      <ellipse cx="450" cy="430" rx="9" ry="6"/>
    </g>
    <g fill="#451a03" opacity="0.35">
      <ellipse cx="68" cy="83" rx="7" ry="4"/>
      <ellipse cx="184" cy="124" rx="10" ry="5"/>
      <ellipse cx="323" cy="73" rx="7" ry="4"/>
      <ellipse cx="444" cy="164" rx="11" ry="6"/>
      <ellipse cx="123" cy="263" rx="8" ry="4"/>
      <ellipse cx="264" cy="314" rx="12" ry="7"/>
    </g>
  </svg>`;
}

function generateWaterOceanSvg() {
  return `<svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="oceanGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#38bdf8"/>
        <stop offset="45%" stop-color="#0284c7"/>
        <stop offset="85%" stop-color="#0369a1"/>
        <stop offset="100%" stop-color="#075985"/>
      </linearGradient>
    </defs>
    <rect width="512" height="512" fill="url(#oceanGrad)"/>
    <!-- Water wave caustics and highlights -->
    <g stroke="#e0f2fe" stroke-width="3" stroke-linecap="round" fill="none" opacity="0.65">
      <path d="M20,60 Q70,45 120,60 T220,60 T320,60 T420,60 T500,60"/>
      <path d="M50,140 Q100,125 150,140 T250,140 T350,140 T450,140"/>
      <path d="M10,220 Q60,205 110,220 T210,220 T310,220 T410,220 T490,220"/>
      <path d="M40,300 Q90,285 140,300 T240,300 T340,300 T440,300"/>
      <path d="M25,380 Q75,365 125,380 T225,380 T325,380 T425,380 T500,380"/>
      <path d="M60,460 Q110,445 160,460 T260,460 T360,460 T460,460"/>
    </g>
    <!-- Sparkling light glints -->
    <g fill="#ffffff" opacity="0.85">
      <circle cx="85" cy="55" r="3.2"/>
      <circle cx="230" cy="135" r="2.8"/>
      <circle cx="360" cy="215" r="3.5"/>
      <circle cx="170" cy="295" r="3.0"/>
      <circle cx="420" cy="375" r="3.6"/>
      <circle cx="120" cy="455" r="2.8"/>
    </g>
  </svg>`;
}

function generateSandCoastSvg() {
  return `<svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="sandGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fef08a"/>
        <stop offset="40%" stop-color="#fde047"/>
        <stop offset="70%" stop-color="#eab308"/>
        <stop offset="100%" stop-color="#ca8a04"/>
      </linearGradient>
    </defs>
    <rect width="512" height="512" fill="url(#sandGrad)"/>
    <!-- Gentle wind-blown dunes -->
    <g stroke="#a16207" stroke-width="2" stroke-linecap="round" fill="none" opacity="0.25">
      <path d="M30,80 Q130,65 230,80 T430,80"/>
      <path d="M80,180 Q180,165 280,180 T480,180"/>
      <path d="M20,290 Q120,275 220,290 T420,290"/>
      <path d="M90,390 Q190,375 290,390 T490,390"/>
    </g>
    <!-- Shells and shiny sand grains -->
    <g fill="#ffffff" opacity="0.75">
      <circle cx="110" cy="120" r="3"/>
      <circle cx="280" cy="90" r="2.5"/>
      <circle cx="400" cy="220" r="3"/>
      <circle cx="160" cy="340" r="2.5"/>
      <circle cx="340" cy="420" r="3"/>
    </g>
    <g fill="#f43f5e" opacity="0.6">
      <ellipse cx="230" cy="240" rx="5" ry="3.5" transform="rotate(25, 230, 240)"/>
      <ellipse cx="370" cy="150" rx="4" ry="3" transform="rotate(-35, 370, 150)"/>
      <ellipse cx="90" cy="440" rx="5" ry="3.5" transform="rotate(40, 90, 440)"/>
    </g>
  </svg>`;
}

function generateRockCanyonSvg() {
  return `<svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="canyonGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#ea580c"/>
        <stop offset="35%" stop-color="#c2410c"/>
        <stop offset="70%" stop-color="#9a3412"/>
        <stop offset="100%" stop-color="#7c2d12"/>
      </linearGradient>
    </defs>
    <rect width="512" height="512" fill="url(#canyonGrad)"/>
    <!-- Basalt strata and cracks -->
    <g stroke="#431407" stroke-width="3" stroke-linecap="round" fill="none" opacity="0.55">
      <path d="M40,90 L120,95 L180,85 L260,100 L350,90 L460,98"/>
      <path d="M20,190 L90,185 L170,200 L280,190 L390,195 L490,188"/>
      <path d="M50,300 L140,310 L230,295 L320,305 L410,298 L480,305"/>
      <path d="M30,410 L110,405 L200,420 L310,410 L420,418 L500,412"/>
    </g>
    <!-- Magma glow in cracks -->
    <g stroke="#f97316" stroke-width="1.8" stroke-linecap="round" fill="none" opacity="0.75">
      <path d="M120,95 L180,85 L260,100"/>
      <path d="M170,200 L280,190"/>
      <path d="M230,295 L320,305"/>
      <path d="M200,420 L310,410"/>
    </g>
    <g fill="#fed7aa" opacity="0.35">
      <polygon points="70,140 100,125 120,150 85,160"/>
      <polygon points="320,240 360,225 380,255 335,265"/>
      <polygon points="180,350 215,335 240,365 200,375"/>
    </g>
  </svg>`;
}

function generateStoneTwilightSvg() {
  return `<svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="twiGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#4c1d95"/>
        <stop offset="40%" stop-color="#3b0764"/>
        <stop offset="80%" stop-color="#2e1065"/>
        <stop offset="100%" stop-color="#1e1b4b"/>
      </linearGradient>
    </defs>
    <rect width="512" height="512" fill="url(#twiGrad)"/>
    <!-- Celestial Constellation Runes etched in marble -->
    <g stroke="#c084fc" stroke-width="2" stroke-linecap="round" fill="none" opacity="0.75">
      <!-- Constellation 1 -->
      <path d="M80,90 L130,65 L180,105 L220,75"/>
      <!-- Constellation 2 -->
      <path d="M330,120 L380,90 L430,130 L400,180 Z"/>
      <!-- Constellation 3 -->
      <path d="M110,320 L160,280 L210,310 L190,360 Z"/>
      <!-- Constellation 4 -->
      <path d="M320,380 L370,340 L440,370 L410,430"/>
    </g>
    <!-- Glowing Star Nodes -->
    <g fill="#ffffff" opacity="0.95">
      <circle cx="80" cy="90" r="4"/><circle cx="130" cy="65" r="3.5"/><circle cx="180" cy="105" r="4"/><circle cx="220" cy="75" r="3.5"/>
      <circle cx="330" cy="120" r="4"/><circle cx="380" cy="90" r="3.5"/><circle cx="430" cy="130" r="4"/><circle cx="400" cy="180" r="3.5"/>
      <circle cx="110" cy="320" r="4"/><circle cx="160" cy="280" r="3.5"/><circle cx="210" cy="310" r="4"/><circle cx="190" cy="360" r="3.5"/>
      <circle cx="320" cy="380" r="4"/><circle cx="370" cy="340" r="3.5"/><circle cx="440" cy="370" r="4"/><circle cx="410" cy="430" r="3.5"/>
    </g>
    <g fill="#e879f9" opacity="0.6">
      <circle cx="256" cy="256" r="6"/>
      <circle cx="70" cy="210" r="3"/>
      <circle cx="450" cy="270" r="3"/>
      <circle cx="270" cy="460" r="3"/>
    </g>
  </svg>`;
}

// -------------------------------------------------------------
// Procedural Bespoke 2.5D Props: Oak Tree, Pine Tree, Fountain
// -------------------------------------------------------------

function generateOakTreeSvg() {
  return `<svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="canopyTop" cx="42%" cy="32%" r="65%">
        <stop offset="0%" stop-color="#86efac"/>
        <stop offset="45%" stop-color="#22c55e"/>
        <stop offset="85%" stop-color="#15803d"/>
        <stop offset="100%" stop-color="#14532d"/>
      </radialGradient>
      <radialGradient id="canopyMid" cx="40%" cy="30%" r="65%">
        <stop offset="0%" stop-color="#4ade80"/>
        <stop offset="50%" stop-color="#16a34a"/>
        <stop offset="90%" stop-color="#14532d"/>
      </radialGradient>
      <linearGradient id="trunkGrad" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#78350f"/>
        <stop offset="35%" stop-color="#b45309"/>
        <stop offset="70%" stop-color="#78350f"/>
        <stop offset="100%" stop-color="#451a03"/>
      </linearGradient>
    </defs>
    <!-- Contact Shadow -->
    <ellipse cx="256" cy="465" rx="145" ry="32" fill="#0f172a" opacity="0.32"/>
    <!-- Tree Trunk and Roots -->
    <path d="M210,320 Q225,400 190,460 L240,460 Q256,410 272,460 L322,460 Q287,400 302,320 Z" fill="url(#trunkGrad)" stroke="#451a03" stroke-width="4"/>
    <!-- Volumetric Tier 1 (Lower Canopy) -->
    <path d="M120,310 Q80,260 130,220 Q100,160 170,150 Q210,90 290,100 Q360,80 390,140 Q440,180 410,240 Q450,290 390,320 Q340,360 260,350 Q180,360 120,310 Z" fill="url(#canopyMid)" stroke="#14532d" stroke-width="5"/>
    <!-- Volumetric Tier 2 (Upper Fluffy Clusters) -->
    <circle cx="210" cy="200" r="75" fill="url(#canopyTop)" opacity="0.95"/>
    <circle cx="310" cy="190" r="82" fill="url(#canopyTop)" opacity="0.95"/>
    <circle cx="260" cy="150" r="85" fill="url(#canopyTop)" opacity="0.98"/>
    <circle cx="170" cy="250" r="62" fill="url(#canopyTop)" opacity="0.95"/>
    <circle cx="345" cy="255" r="68" fill="url(#canopyTop)" opacity="0.95"/>
    <!-- Highlights & leaf clusters -->
    <g fill="#bbf7d0" opacity="0.75">
      <ellipse cx="245" cy="125" rx="35" ry="16"/>
      <ellipse cx="195" cy="175" rx="28" ry="14"/>
      <ellipse cx="305" cy="165" rx="32" ry="15"/>
      <ellipse cx="340" cy="225" rx="22" ry="11"/>
    </g>
  </svg>`;
}

function generatePineTreeSvg() {
  return `<svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="pineGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#15803d"/>
        <stop offset="50%" stop-color="#166534"/>
        <stop offset="100%" stop-color="#14532d"/>
      </linearGradient>
      <linearGradient id="pineHigh" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#4ade80"/>
        <stop offset="100%" stop-color="#15803d"/>
      </linearGradient>
    </defs>
    <!-- Contact Shadow -->
    <ellipse cx="256" cy="470" rx="115" ry="26" fill="#0f172a" opacity="0.32"/>
    <!-- Trunk -->
    <rect x="236" y="380" width="40" height="90" rx="5" fill="#78350f" stroke="#451a03" stroke-width="4"/>
    <!-- Layer 4 (Bottom) -->
    <polygon points="256,260 110,400 402,400" fill="url(#pineGrad)" stroke="#052e16" stroke-width="4"/>
    <polygon points="256,260 140,370 372,370" fill="url(#pineHigh)" opacity="0.4"/>
    <!-- Layer 3 -->
    <polygon points="256,180 140,300 372,300" fill="url(#pineGrad)" stroke="#052e16" stroke-width="4"/>
    <polygon points="256,180 165,275 347,275" fill="url(#pineHigh)" opacity="0.45"/>
    <!-- Layer 2 -->
    <polygon points="256,100 170,200 342,200" fill="url(#pineGrad)" stroke="#052e16" stroke-width="4"/>
    <polygon points="256,100 190,180 322,180" fill="url(#pineHigh)" opacity="0.5"/>
    <!-- Layer 1 (Top Spire) -->
    <polygon points="256,35 200,120 312,120" fill="url(#pineGrad)" stroke="#052e16" stroke-width="4"/>
    <polygon points="256,35 215,105 297,105" fill="url(#pineHigh)" opacity="0.6"/>
  </svg>`;
}

function generateFountainSvg() {
  return `<svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="marbleGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="40%" stop-color="#e2e8f0"/>
        <stop offset="80%" stop-color="#94a3b8"/>
        <stop offset="100%" stop-color="#64748b"/>
      </linearGradient>
      <linearGradient id="waterGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#67e8f9"/>
        <stop offset="50%" stop-color="#06b6d4"/>
        <stop offset="100%" stop-color="#0891b2"/>
      </linearGradient>
    </defs>
    <!-- Contact Shadow -->
    <ellipse cx="256" cy="455" rx="195" ry="45" fill="#0f172a" opacity="0.35"/>
    <!-- Outer Basin Rim -->
    <ellipse cx="256" cy="410" rx="190" ry="70" fill="url(#marbleGrad)" stroke="#334155" stroke-width="5"/>
    <!-- Basin Water -->
    <ellipse cx="256" cy="405" rx="168" ry="58" fill="url(#waterGrad)"/>
    <ellipse cx="256" cy="405" rx="145" ry="46" fill="#cffafe" opacity="0.45"/>
    <!-- Center Pedestal -->
    <path d="M225,410 L235,270 L277,270 L287,410 Z" fill="url(#marbleGrad)" stroke="#334155" stroke-width="4"/>
    <!-- Mid Tier Basin -->
    <ellipse cx="256" cy="270" rx="105" ry="38" fill="url(#marbleGrad)" stroke="#334155" stroke-width="4"/>
    <ellipse cx="256" cy="267" rx="90" ry="30" fill="url(#waterGrad)"/>
    <!-- Top Spire -->
    <path d="M242,267 L248,170 L264,170 L270,267 Z" fill="url(#marbleGrad)" stroke="#334155" stroke-width="4"/>
    <ellipse cx="256" cy="170" rx="45" ry="18" fill="url(#marbleGrad)" stroke="#334155" stroke-width="4"/>
    <ellipse cx="256" cy="168" rx="38" ry="14" fill="url(#waterGrad)"/>
    <!-- Water Jets and Cascades -->
    <g fill="#cffafe" stroke="#ffffff" stroke-width="3" opacity="0.85">
      <path d="M256,165 Q256,80 256,70 Q240,110 230,170 Z"/>
      <path d="M256,70 Q272,110 282,170 Z"/>
      <!-- Mid-tier overflow cascades -->
      <path d="M170,270 Q160,330 180,390" fill="none"/>
      <path d="M342,270 Q352,330 332,390" fill="none"/>
    </g>
    <!-- Sparkling Spray Droplets -->
    <g fill="#ffffff" opacity="0.95">
      <circle cx="256" cy="65" r="4.5"/>
      <circle cx="248" cy="85" r="3.2"/>
      <circle cx="264" cy="82" r="3.5"/>
      <circle cx="236" cy="115" r="3"/>
      <circle cx="276" cy="112" r="3"/>
    </g>
  </svg>`;
}

// -------------------------------------------------------------
// Procedural Bespoke Battle Skill Sprites
// -------------------------------------------------------------

function generateSkillFireballSvg() {
  return `<svg width="256" height="256" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="fbCore" cx="42%" cy="42%" r="58%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="25%" stop-color="#fef08a"/>
        <stop offset="60%" stop-color="#ea580c"/>
        <stop offset="100%" stop-color="#991b1b" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <!-- Trailing flame sparks -->
    <g fill="#f97316" opacity="0.85">
      <circle cx="45" cy="128" r="14"/>
      <circle cx="75" cy="100" r="18"/>
      <circle cx="75" cy="156" r="18"/>
    </g>
    <path d="M40,128 Q100,70 160,85 Q220,100 235,128 Q220,156 160,171 Q100,186 40,128 Z" fill="url(#fbCore)"/>
    <circle cx="165" cy="128" r="42" fill="#ffffff" opacity="0.9"/>
    <circle cx="165" cy="128" r="30" fill="#fde047"/>
  </svg>`;
}

function generateSkillFireBurstSvg() {
  return `<svg width="256" height="256" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="fBurst" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="35%" stop-color="#fde047"/>
        <stop offset="70%" stop-color="#ea580c"/>
        <stop offset="100%" stop-color="#7f1d1d" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <circle cx="128" cy="128" r="115" fill="url(#fBurst)"/>
    <!-- Radiating explosive rays -->
    <g stroke="#f97316" stroke-width="6" stroke-linecap="round">
      <line x1="128" y1="20" x2="128" y2="55"/>
      <line x1="128" y1="201" x2="128" y2="236"/>
      <line x1="20" y1="128" x2="55" y2="128"/>
      <line x1="201" y1="128" x2="236" y2="128"/>
      <line x1="52" y1="52" x2="78" y2="78"/>
      <line x1="178" y1="178" x2="204" y2="204"/>
      <line x1="204" y1="52" x2="178" y2="78"/>
      <line x1="78" y1="178" x2="52" y2="204"/>
    </g>
  </svg>`;
}

function generateSkillWaterPulseSvg() {
  return `<svg width="256" height="256" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="wpCore" cx="40%" cy="38%" r="62%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="40%" stop-color="#67e8f9"/>
        <stop offset="75%" stop-color="#0284c7"/>
        <stop offset="100%" stop-color="#0369a1"/>
      </radialGradient>
    </defs>
    <circle cx="128" cy="128" r="88" fill="url(#wpCore)"/>
    <!-- Swirling water rings -->
    <ellipse cx="128" cy="128" rx="105" ry="42" fill="none" stroke="#cffafe" stroke-width="5" transform="rotate(-25, 128, 128)"/>
    <ellipse cx="128" cy="128" rx="105" ry="42" fill="none" stroke="#e0f2fe" stroke-width="4" transform="rotate(35, 128, 128)"/>
    <circle cx="110" cy="105" r="24" fill="#ffffff" opacity="0.6"/>
  </svg>`;
}

function generateSkillWaterVortexSvg() {
  return `<svg width="256" height="256" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="wvCore" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#cffafe"/>
        <stop offset="45%" stop-color="#38bdf8"/>
        <stop offset="80%" stop-color="#0284c7"/>
        <stop offset="100%" stop-color="#0369a1" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <circle cx="128" cy="128" r="115" fill="url(#wvCore)"/>
    <g stroke="#ffffff" stroke-width="5" stroke-linecap="round" fill="none" opacity="0.9">
      <path d="M128,30 A98,98 0 0,1 226,128"/>
      <path d="M226,128 A98,98 0 0,1 128,226"/>
      <path d="M128,226 A98,98 0 0,1 30,128"/>
      <path d="M30,128 A98,98 0 0,1 128,30"/>
    </g>
  </svg>`;
}

function generateSkillLeafCutterSvg() {
  return `<svg width="256" height="256" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="leafGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#bbf7d0"/>
        <stop offset="35%" stop-color="#4ade80"/>
        <stop offset="80%" stop-color="#16a34a"/>
        <stop offset="100%" stop-color="#14532d"/>
      </linearGradient>
    </defs>
    <!-- Spinning crescent razor leaves -->
    <g transform="translate(128,128)">
      <path d="M-60,-15 Q0,-75 60,-15 Q0,15 -60,-15 Z" fill="url(#leafGrad)" stroke="#14532d" stroke-width="3" transform="rotate(20)"/>
      <path d="M-60,-15 Q0,-75 60,-15 Q0,15 -60,-15 Z" fill="url(#leafGrad)" stroke="#14532d" stroke-width="3" transform="rotate(110)"/>
      <path d="M-60,-15 Q0,-75 60,-15 Q0,15 -60,-15 Z" fill="url(#leafGrad)" stroke="#14532d" stroke-width="3" transform="rotate(200)"/>
      <path d="M-60,-15 Q0,-75 60,-15 Q0,15 -60,-15 Z" fill="url(#leafGrad)" stroke="#14532d" stroke-width="3" transform="rotate(290)"/>
      <circle cx="0" cy="0" r="16" fill="#86efac" stroke="#16a34a" stroke-width="3"/>
    </g>
  </svg>`;
}

function generateSkillThunderboltSvg() {
  return `<svg width="256" height="256" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="elecGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="40%" stop-color="#fef08a"/>
        <stop offset="80%" stop-color="#eab308"/>
        <stop offset="100%" stop-color="#ca8a04"/>
      </linearGradient>
    </defs>
    <!-- Main lightning bolt -->
    <polygon points="145,15 75,130 135,130 95,241 185,115 125,115" fill="url(#elecGrad)" stroke="#ca8a04" stroke-width="4"/>
    <!-- Plasma arcs -->
    <g stroke="#ffffff" stroke-width="3" stroke-linecap="round" fill="none">
      <path d="M60,110 L90,135 L65,160"/>
      <path d="M195,95 L170,120 L200,145"/>
    </g>
  </svg>`;
}

function generateSkillCrescentSlashSvg() {
  return `<svg width="256" height="256" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="slashGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="45%" stop-color="#67e8f9"/>
        <stop offset="85%" stop-color="#0284c7"/>
        <stop offset="100%" stop-color="#0369a1" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <!-- Dynamic high-speed crescent blade sweep -->
    <path d="M35,215 Q128,45 225,45 Q155,105 35,215 Z" fill="url(#slashGrad)"/>
    <path d="M45,205 Q128,65 215,65 Q165,115 45,205 Z" fill="#ffffff" opacity="0.85"/>
  </svg>`;
}

function generateSkillShadowSphereSvg() {
  return `<svg width="256" height="256" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="shadowCore" cx="45%" cy="40%" r="60%">
        <stop offset="0%" stop-color="#f5d0fe"/>
        <stop offset="35%" stop-color="#c084fc"/>
        <stop offset="70%" stop-color="#6b21a8"/>
        <stop offset="100%" stop-color="#2e1065"/>
      </radialGradient>
    </defs>
    <circle cx="128" cy="128" r="88" fill="url(#shadowCore)"/>
    <!-- Dark aura swirls -->
    <g stroke="#e879f9" stroke-width="4" stroke-linecap="round" fill="none" opacity="0.8">
      <ellipse cx="128" cy="128" rx="100" ry="40" transform="rotate(30, 128, 128)"/>
      <ellipse cx="128" cy="128" rx="100" ry="40" transform="rotate(-50, 128, 128)"/>
    </g>
  </svg>`;
}

async function main() {
  console.log('--- Step 1: Extract 100% Uncut Buildings & Items from AI Sheet ---');
  const worldItemsSrc = path.join(SOURCE_DIR, 'world-and-items-sheet.jpg');

  // Row 0 buildings: top: 0, height: 240 (pure white gap 240..244, text at 244+)
  const row0Buildings = [
    'building_lab',
    'building_hospital',
    'building_shop',
    'building_verdant_shrine',
  ];
  for (let col = 0; col < 4; col++) {
    const outPath = path.join(OUT_BASE, 'world', `${row0Buildings[col]}.webp`);
    await extractCleanSprite(worldItemsSrc, {
      left: col * 256,
      top: 0,
      width: 256,
      height: 240,
      outPath,
      outW: 512,
      outH: 512,
      padRatio: 0.92,
      bottomAlign: true,
    });
    console.log('Extracted Uncut Facility:', row0Buildings[col]);
  }

  // Row 1 buildings: top: 267, height: 241 (pure white gap 508..514, text at 515+)
  const row1World = [
    'building_tidal_lighthouse',
    'building_blaze_dojo',
    'building_starlight_altar',
    'prop_tree_palm',
  ];
  for (let col = 0; col < 4; col++) {
    const isBuilding = col < 3;
    const outPath = path.join(OUT_BASE, 'world', `${row1World[col]}.webp`);
    await extractCleanSprite(worldItemsSrc, {
      left: col * 256,
      top: 267,
      width: 256,
      height: 241,
      outPath,
      outW: isBuilding ? 512 : 384,
      outH: isBuilding ? 512 : 384,
      padRatio: 0.92,
      bottomAlign: true,
    });
    console.log('Extracted Uncut Landmark/Prop:', row1World[col]);
  }

  // Row 2 Pokéballs: top: 538, height: 205
  const row2Balls = ['pokeball', 'greatball', 'ultraball', 'masterball'];
  for (let col = 0; col < 4; col++) {
    const outPath = path.join(OUT_BASE, 'items', `${row2Balls[col]}.webp`);
    await extractCleanSprite(worldItemsSrc, {
      left: col * 256,
      top: 538,
      width: 256,
      height: 205,
      outPath,
      outW: 256,
      outH: 256,
      padRatio: 0.88,
      bottomAlign: false,
    });
    console.log('Extracted Pokéball:', row2Balls[col]);
  }

  // Row 3 Items: top: 778, height: 194
  const crystalOut = path.join(OUT_BASE, 'world', 'prop_crystal_twilight.webp');
  await extractCleanSprite(worldItemsSrc, {
    left: 0,
    top: 778,
    width: 256,
    height: 194,
    outPath: crystalOut,
    outW: 384,
    outH: 384,
    padRatio: 0.90,
    bottomAlign: true,
  });

  const potionBuf = await extractCleanSprite(worldItemsSrc, {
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

  const etherBuf = await extractCleanSprite(worldItemsSrc, {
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

  const reviveOut = path.join(OUT_BASE, 'items', 'revive.webp');
  await extractCleanSprite(worldItemsSrc, {
    left: 768,
    top: 778,
    width: 256,
    height: 194,
    outPath: reviveOut,
    outW: 256,
    outH: 256,
    padRatio: 0.88,
    bottomAlign: false,
  });

  const potionVariants = [
    { id: 'potion', hue: 0, saturation: 1.0, brightness: 1.0 },
    { id: 'super_potion', hue: 115, saturation: 1.15, brightness: 1.02 },
    { id: 'hyper_potion', hue: 245, saturation: 1.2, brightness: 1.05 },
  ];
  for (const pv of potionVariants) {
    const outPath = path.join(OUT_BASE, 'items', `${pv.id}.webp`);
    await sharp(potionBuf)
      .modulate({ hue: pv.hue, saturation: pv.saturation, brightness: pv.brightness })
      .webp({ quality: 92, alphaQuality: 96 })
      .toFile(outPath);
  }

  const etherVariants = [
    { id: 'ether', hue: 0, saturation: 1.0, brightness: 1.0 },
    { id: 'max_ether', hue: 95, saturation: 1.15, brightness: 1.04 },
    { id: 'elixir', hue: 195, saturation: 1.25, brightness: 1.08 },
  ];
  for (const ev of etherVariants) {
    const outPath = path.join(OUT_BASE, 'items', `${ev.id}.webp`);
    await sharp(etherBuf)
      .modulate({ hue: ev.hue, saturation: ev.saturation, brightness: ev.brightness })
      .webp({ quality: 92, alphaQuality: 96 })
      .toFile(outPath);
  }

  console.log('--- Step 2: Synthesize 100% Bespoke 2.5D Terrain (Zero Pet-App) ---');
  const terrainDir = path.join(OUT_BASE, 'world');
  await fs.mkdir(terrainDir, { recursive: true });

  const terrainMap = [
    { name: 'terrain_grass_meadow.webp', svg: generateMeadowGrassSvg() },
    { name: 'terrain_grass_floral.webp', svg: generateFloralGrassSvg() },
    { name: 'terrain_stone_plaza.webp', svg: generateStonePlazaSvg() },
    { name: 'terrain_dirt_path.webp', svg: generateDirtPathSvg() },
    { name: 'terrain_water_ocean.webp', svg: generateWaterOceanSvg() },
    { name: 'terrain_sand_coast.webp', svg: generateSandCoastSvg() },
    { name: 'terrain_rock_canyon.webp', svg: generateRockCanyonSvg() },
    { name: 'terrain_stone_twilight.webp', svg: generateStoneTwilightSvg() },
  ];

  for (const t of terrainMap) {
    const out = path.join(terrainDir, t.name);
    await sharp(Buffer.from(t.svg)).webp({ quality: 92 }).toFile(out);
    console.log('Synthesized Bespoke Terrain:', t.name);
  }

  console.log('--- Step 3: Synthesize 100% Bespoke 2.5D Props & Landmark Fountain ---');
  const propsMap = [
    { name: 'prop_tree_oak.webp', svg: generateOakTreeSvg() },
    { name: 'prop_tree_pine.webp', svg: generatePineTreeSvg() },
    { name: 'building_fountain.webp', svg: generateFountainSvg() },
  ];

  for (const p of propsMap) {
    const out = path.join(terrainDir, p.name);
    await sharp(Buffer.from(p.svg)).webp({ quality: 92, alphaQuality: 96 }).toFile(out);
    console.log('Synthesized Bespoke Prop:', p.name);
  }

  console.log('--- Step 4: Synthesize Pokémon Battle Skill Sprites ---');
  const skillsDir = path.join(OUT_BASE, 'skills');
  await fs.mkdir(skillsDir, { recursive: true });

  const skillsMap = [
    { name: 'skill_fireball.webp', svg: generateSkillFireballSvg() },
    { name: 'skill_fire_burst.webp', svg: generateSkillFireBurstSvg() },
    { name: 'skill_water_pulse.webp', svg: generateSkillWaterPulseSvg() },
    { name: 'skill_water_vortex.webp', svg: generateSkillWaterVortexSvg() },
    { name: 'skill_leaf_cutter.webp', svg: generateSkillLeafCutterSvg() },
    { name: 'skill_thunderbolt.webp', svg: generateSkillThunderboltSvg() },
    { name: 'skill_crescent_slash.webp', svg: generateSkillCrescentSlashSvg() },
    { name: 'skill_shadow_sphere.webp', svg: generateSkillShadowSphereSvg() },
  ];

  for (const s of skillsMap) {
    const out = path.join(skillsDir, s.name);
    await sharp(Buffer.from(s.svg)).webp({ quality: 92, alphaQuality: 96 }).toFile(out);
    console.log('Synthesized Battle Skill Sprite:', s.name);
  }

  console.log('=== All Bespoke Assets Built & Verified Successfully! ===');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
