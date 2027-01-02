import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT_DIR = path.join(ROOT, 'pokemon-rpg-app', 'public', 'assets', 'sprites');

// ---------------------------------------------------------------------------
// 4-Directional Trainer Full-Body SVG Generators (128 x 160)
// ---------------------------------------------------------------------------

function generateTrainerBlazeSvg(dir) {
  // Blaze (Red): Red cap, dark hair, red jacket, jeans, sneakers
  if (dir === 'down') {
    return `<svg width="128" height="160" viewBox="0 0 128 160" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bJacket" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#ef4444"/>
          <stop offset="100%" stop-color="#b91c1c"/>
        </linearGradient>
        <linearGradient id="bJeans" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#2563eb"/>
          <stop offset="100%" stop-color="#1d4ed8"/>
        </linearGradient>
      </defs>
      <!-- Ground Shadow -->
      <ellipse cx="64" cy="154" rx="32" ry="6" fill="#0f172a" opacity="0.32"/>
      <!-- Legs & Sneakers -->
      <rect x="44" y="98" width="16" height="42" rx="4" fill="url(#bJeans)" stroke="#1e3a8a" stroke-width="2.5"/>
      <rect x="68" y="98" width="16" height="42" rx="4" fill="url(#bJeans)" stroke="#1e3a8a" stroke-width="2.5"/>
      <!-- Sneakers -->
      <path d="M40,140 L60,140 L62,152 L36,152 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="2"/>
      <rect x="36" y="148" width="26" height="4" fill="#ffffff"/>
      <path d="M68,140 L88,140 L92,152 L66,152 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="2"/>
      <rect x="66" y="148" width="26" height="4" fill="#ffffff"/>
      <!-- Torso & Jacket -->
      <rect x="42" y="62" width="44" height="38" rx="6" fill="url(#bJacket)" stroke="#7f1d1d" stroke-width="3"/>
      <!-- Inner shirt -->
      <polygon points="56,62 72,62 68,90 60,90" fill="#1e293b"/>
      <!-- White collar -->
      <path d="M46,62 L56,76 L52,62 Z" fill="#ffffff"/>
      <path d="M82,62 L72,76 L76,62 Z" fill="#ffffff"/>
      <!-- Belt & Buckle -->
      <rect x="42" y="95" width="44" height="6" fill="#0f172a"/>
      <circle cx="64" cy="98" r="4" fill="#ffffff" stroke="#0f172a" stroke-width="1.5"/>
      <!-- Arms -->
      <rect x="30" y="65" width="13" height="32" rx="5" fill="url(#bJacket)" stroke="#7f1d1d" stroke-width="2"/>
      <circle cx="36" cy="100" r="6" fill="#fde68a" stroke="#d97706" stroke-width="1.5"/>
      <rect x="85" y="65" width="13" height="32" rx="5" fill="url(#bJacket)" stroke="#7f1d1d" stroke-width="2"/>
      <circle cx="92" cy="100" r="6" fill="#fde68a" stroke="#d97706" stroke-width="1.5"/>
      <!-- Head & Hair -->
      <circle cx="64" cy="42" r="22" fill="#fde68a"/>
      <!-- Dark hair tufts -->
      <path d="M38,38 Q42,55 48,52 Q44,38 46,30 Z" fill="#1e293b"/>
      <path d="M90,38 Q86,55 80,52 Q84,38 82,30 Z" fill="#1e293b"/>
      <!-- Face features -->
      <ellipse cx="56" cy="44" rx="3" ry="4.5" fill="#1e293b"/>
      <ellipse cx="72" cy="44" rx="3" ry="4.5" fill="#1e293b"/>
      <circle cx="57" cy="43" r="1.2" fill="#ffffff"/>
      <circle cx="73" cy="43" r="1.2" fill="#ffffff"/>
      <path d="M60,52 Q64,56 68,52" fill="none" stroke="#b45309" stroke-width="2" stroke-linecap="round"/>
      <!-- Red Cap -->
      <path d="M40,32 Q64,12 88,32 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="2.5"/>
      <!-- Cap Visor -->
      <path d="M36,32 Q64,38 92,32 Q64,28 36,32 Z" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
      <!-- Cap Pokeball Logo -->
      <circle cx="64" cy="22" r="6" fill="#ffffff"/>
      <path d="M58,22 L70,22" stroke="#ef4444" stroke-width="1.5"/>
      <circle cx="64" cy="22" r="2" fill="#ef4444"/>
    </svg>`;
  } else if (dir === 'up') {
    return `<svg width="128" height="160" viewBox="0 0 128 160" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bJacket" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#ef4444"/>
          <stop offset="100%" stop-color="#b91c1c"/>
        </linearGradient>
        <linearGradient id="bJeans" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#2563eb"/>
          <stop offset="100%" stop-color="#1d4ed8"/>
        </linearGradient>
      </defs>
      <ellipse cx="64" cy="154" rx="32" ry="6" fill="#0f172a" opacity="0.32"/>
      <!-- Legs & Heels -->
      <rect x="44" y="98" width="16" height="42" rx="4" fill="url(#bJeans)" stroke="#1e3a8a" stroke-width="2.5"/>
      <rect x="68" y="98" width="16" height="42" rx="4" fill="url(#bJeans)" stroke="#1e3a8a" stroke-width="2.5"/>
      <rect x="44" y="142" width="16" height="10" rx="3" fill="#ef4444" stroke="#7f1d1d" stroke-width="2"/>
      <rect x="68" y="142" width="16" height="10" rx="3" fill="#ef4444" stroke="#7f1d1d" stroke-width="2"/>
      <!-- Torso & Yellow Backpack -->
      <rect x="42" y="62" width="44" height="38" rx="6" fill="url(#bJacket)" stroke="#7f1d1d" stroke-width="3"/>
      <!-- Yellow Backpack -->
      <rect x="48" y="64" width="32" height="30" rx="6" fill="#facc15" stroke="#a16207" stroke-width="2.5"/>
      <rect x="52" y="70" width="24" height="12" rx="3" fill="#eab308"/>
      <!-- Arms -->
      <rect x="30" y="65" width="13" height="32" rx="5" fill="url(#bJacket)" stroke="#7f1d1d" stroke-width="2"/>
      <circle cx="36" cy="100" r="6" fill="#fde68a" stroke="#d97706" stroke-width="1.5"/>
      <rect x="85" y="65" width="13" height="32" rx="5" fill="url(#bJacket)" stroke="#7f1d1d" stroke-width="2"/>
      <circle cx="92" cy="100" r="6" fill="#fde68a" stroke="#d97706" stroke-width="1.5"/>
      <!-- Back of Head & Hair -->
      <circle cx="64" cy="42" r="22" fill="#1e293b"/>
      <path d="M42,50 Q48,60 56,56 Q64,62 72,56 Q80,60 86,50 Z" fill="#1e293b"/>
      <!-- Cap Turned Back -->
      <path d="M42,35 Q64,15 86,35 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="2.5"/>
      <!-- Cap Snapback Strap / Visor pointing back -->
      <path d="M50,36 Q64,44 78,36 Z" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
    </svg>`;
  } else {
    // Side view (left or right)
    const isLeft = dir === 'left';
    return `<svg width="128" height="160" viewBox="0 0 128 160" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bJacket" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#ef4444"/>
          <stop offset="100%" stop-color="#b91c1c"/>
        </linearGradient>
        <linearGradient id="bJeans" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#2563eb"/>
          <stop offset="100%" stop-color="#1d4ed8"/>
        </linearGradient>
      </defs>
      <g transform="${isLeft ? '' : 'translate(128, 0) scale(-1, 1)'}">
        <ellipse cx="64" cy="154" rx="28" ry="6" fill="#0f172a" opacity="0.32"/>
        <!-- Walking legs -->
        <rect x="52" y="98" width="14" height="42" rx="4" fill="url(#bJeans)" stroke="#1e3a8a" stroke-width="2.5" transform="rotate(6, 59, 98)"/>
        <rect x="64" y="98" width="14" height="42" rx="4" fill="url(#bJeans)" stroke="#1e3a8a" stroke-width="2.5" transform="rotate(-6, 71, 98)"/>
        <!-- Shoes -->
        <path d="M44,142 L66,142 L66,152 L42,152 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="2"/>
        <path d="M66,142 L88,142 L88,152 L64,152 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="2"/>
        <!-- Backpack on back (left is facing left, back is on right) -->
        <rect x="76" y="66" width="16" height="28" rx="5" fill="#facc15" stroke="#a16207" stroke-width="2.5"/>
        <!-- Torso -->
        <rect x="48" y="62" width="34" height="38" rx="6" fill="url(#bJacket)" stroke="#7f1d1d" stroke-width="3"/>
        <!-- Arm swinging -->
        <rect x="54" y="66" width="13" height="32" rx="5" fill="url(#bJacket)" stroke="#7f1d1d" stroke-width="2" transform="rotate(-8, 60, 66)"/>
        <circle cx="56" cy="100" r="6" fill="#fde68a" stroke="#d97706" stroke-width="1.5"/>
        <!-- Head & Profile -->
        <circle cx="62" cy="42" r="21" fill="#fde68a"/>
        <!-- Dark hair on back of head -->
        <path d="M68,26 Q85,42 74,60 Q66,54 66,42 Z" fill="#1e293b"/>
        <!-- Profile eye -->
        <ellipse cx="50" cy="43" rx="2.8" ry="4" fill="#1e293b"/>
        <circle cx="49" cy="42" r="1" fill="#ffffff"/>
        <!-- Cap & Visor pointing left -->
        <path d="M46,32 Q62,14 82,32 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="2.5"/>
        <path d="M30,34 Q46,28 58,34 Q44,38 30,34 Z" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
      </g>
    </svg>`;
  }
}

function generateTrainerAzureSvg(dir) {
  // Azure (Blue/Leaf): Blue beret, capelet, skirt, boots
  const isLeft = dir === 'left';
  const flip = !isLeft && dir === 'right' ? 'translate(128, 0) scale(-1, 1)' : '';

  if (dir === 'down') {
    return `<svg width="128" height="160" viewBox="0 0 128 160" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="aBlue" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#3b82f6"/>
          <stop offset="100%" stop-color="#1d4ed8"/>
        </linearGradient>
      </defs>
      <ellipse cx="64" cy="154" rx="30" ry="6" fill="#0f172a" opacity="0.32"/>
      <!-- Legs, Socks & Boots -->
      <rect x="46" y="104" width="13" height="34" fill="#ffffff"/>
      <rect x="69" y="104" width="13" height="34" fill="#ffffff"/>
      <!-- Brown Boots -->
      <rect x="44" y="136" width="16" height="16" rx="3" fill="#78350f" stroke="#451a03" stroke-width="2"/>
      <rect x="68" y="136" width="16" height="16" rx="3" fill="#78350f" stroke="#451a03" stroke-width="2"/>
      <!-- Pleated Skirt -->
      <polygon points="40,105 88,105 94,124 34,124" fill="url(#aBlue)" stroke="#1e3a8a" stroke-width="2.5"/>
      <!-- White Blouse & Blue Capelet -->
      <rect x="46" y="64" width="36" height="42" rx="5" fill="#f8fafc" stroke="#94a3b8" stroke-width="2"/>
      <path d="M38,62 Q64,74 90,62 L86,84 Q64,92 42,84 Z" fill="url(#aBlue)" stroke="#1e3a8a" stroke-width="2.5"/>
      <!-- Gold Brooch -->
      <circle cx="64" cy="74" r="3.5" fill="#facc15" stroke="#a16207" stroke-width="1.5"/>
      <!-- Arms -->
      <rect x="34" y="66" width="10" height="30" rx="4" fill="#f8fafc"/>
      <circle cx="39" cy="98" r="5" fill="#fed7aa"/>
      <rect x="84" y="66" width="10" height="30" rx="4" fill="#f8fafc"/>
      <circle cx="89" cy="98" r="5" fill="#fed7aa"/>
      <!-- Head & Hair -->
      <circle cx="64" cy="42" r="20" fill="#fed7aa"/>
      <!-- Twin Braids -->
      <rect x="38" y="44" width="8" height="24" rx="4" fill="#92400e"/>
      <rect x="82" y="44" width="8" height="24" rx="4" fill="#92400e"/>
      <!-- Blue hair ribbons -->
      <circle cx="42" cy="68" r="3" fill="#3b82f6"/>
      <circle cx="86" cy="68" r="3" fill="#3b82f6"/>
      <!-- Face -->
      <ellipse cx="56" cy="43" rx="3" ry="4.5" fill="#1e3a8a"/>
      <ellipse cx="72" cy="43" rx="3" ry="4.5" fill="#1e3a8a"/>
      <circle cx="57" cy="42" r="1.2" fill="#ffffff"/>
      <circle cx="73" cy="42" r="1.2" fill="#ffffff"/>
      <path d="M61,51 Q64,54 67,51" fill="none" stroke="#ea580c" stroke-width="1.8" stroke-linecap="round"/>
      <!-- Blue Beret -->
      <ellipse cx="64" cy="24" rx="26" ry="12" fill="url(#aBlue)" stroke="#1e3a8a" stroke-width="2.5"/>
      <circle cx="64" cy="14" r="3" fill="#3b82f6"/>
    </svg>`;
  } else if (dir === 'up') {
    return `<svg width="128" height="160" viewBox="0 0 128 160" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="aBlue" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#3b82f6"/>
          <stop offset="100%" stop-color="#1d4ed8"/>
        </linearGradient>
      </defs>
      <ellipse cx="64" cy="154" rx="30" ry="6" fill="#0f172a" opacity="0.32"/>
      <rect x="46" y="104" width="13" height="34" fill="#ffffff"/>
      <rect x="69" y="104" width="13" height="34" fill="#ffffff"/>
      <rect x="44" y="136" width="16" height="16" rx="3" fill="#78350f" stroke="#451a03" stroke-width="2"/>
      <rect x="68" y="136" width="16" height="16" rx="3" fill="#78350f" stroke="#451a03" stroke-width="2"/>
      <polygon points="40,105 88,105 94,124 34,124" fill="url(#aBlue)" stroke="#1e3a8a" stroke-width="2.5"/>
      <path d="M38,62 Q64,68 90,62 L86,88 Q64,96 42,88 Z" fill="url(#aBlue)" stroke="#1e3a8a" stroke-width="2.5"/>
      <!-- Back of Head & Hair -->
      <circle cx="64" cy="42" r="20" fill="#92400e"/>
      <rect x="42" y="44" width="8" height="26" rx="4" fill="#92400e"/>
      <rect x="78" y="44" width="8" height="26" rx="4" fill="#92400e"/>
      <ellipse cx="64" cy="24" rx="26" ry="12" fill="url(#aBlue)" stroke="#1e3a8a" stroke-width="2.5"/>
      <circle cx="64" cy="14" r="3" fill="#3b82f6"/>
    </svg>`;
  } else {
    return `<svg width="128" height="160" viewBox="0 0 128 160" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="aBlue" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#3b82f6"/>
          <stop offset="100%" stop-color="#1d4ed8"/>
        </linearGradient>
      </defs>
      <g transform="${flip}">
        <ellipse cx="64" cy="154" rx="28" ry="6" fill="#0f172a" opacity="0.32"/>
        <rect x="52" y="104" width="12" height="34" fill="#ffffff"/>
        <rect x="64" y="104" width="12" height="34" fill="#ffffff"/>
        <rect x="46" y="136" width="16" height="16" rx="3" fill="#78350f"/>
        <rect x="66" y="136" width="16" height="16" rx="3" fill="#78350f"/>
        <polygon points="46,105 82,105 88,124 40,124" fill="url(#aBlue)"/>
        <rect x="50" y="64" width="28" height="42" rx="5" fill="#f8fafc"/>
        <path d="M44,62 Q64,74 80,62 L78,84 Q64,90 44,84 Z" fill="url(#aBlue)"/>
        <circle cx="62" cy="42" r="19" fill="#fed7aa"/>
        <rect x="68" y="44" width="8" height="24" rx="4" fill="#92400e"/>
        <ellipse cx="52" cy="43" rx="2.6" ry="4" fill="#1e3a8a"/>
        <ellipse cx="62" cy="24" rx="24" ry="11" fill="url(#aBlue)"/>
      </g>
    </svg>`;
  }
}

// ---------------------------------------------------------------------------
// 4-Directional Starter Pokémon SVG Generators (128 x 128)
// ---------------------------------------------------------------------------

function generatePikachuSvg(dir) {
  if (dir === 'down') {
    return `<svg width="128" height="128" viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg">
      <!-- Shadow -->
      <ellipse cx="64" cy="122" rx="32" ry="6" fill="#0f172a" opacity="0.3"/>
      <!-- Lightning Tail on side -->
      <path d="M84,95 L105,75 L95,65 L115,40" stroke="#facc15" stroke-width="8" stroke-linecap="round" fill="none"/>
      <!-- Ears -->
      <path d="M42,45 L20,10 L35,35 Z" fill="#facc15" stroke="#ca8a04" stroke-width="2"/>
      <polygon points="20,10 28,22 17,20" fill="#1e293b"/>
      <path d="M86,45 L108,10 L93,35 Z" fill="#facc15" stroke="#ca8a04" stroke-width="2"/>
      <polygon points="108,10 100,22 111,20" fill="#1e293b"/>
      <!-- Chubby Body -->
      <ellipse cx="64" cy="85" rx="34" ry="32" fill="#facc15" stroke="#ca8a04" stroke-width="2.5"/>
      <!-- Paws -->
      <ellipse cx="48" cy="116" rx="8" ry="5" fill="#facc15" stroke="#ca8a04" stroke-width="1.8"/>
      <ellipse cx="80" cy="116" rx="8" ry="5" fill="#facc15" stroke="#ca8a04" stroke-width="1.8"/>
      <circle cx="54" cy="85" r="5" fill="#facc15"/>
      <circle cx="74" cy="85" r="5" fill="#facc15"/>
      <!-- Face -->
      <!-- Red Cheeks -->
      <circle cx="42" cy="74" r="9" fill="#ef4444"/>
      <circle cx="86" cy="74" r="9" fill="#ef4444"/>
      <!-- Eyes -->
      <ellipse cx="52" cy="62" rx="4.5" ry="5.5" fill="#1e293b"/>
      <ellipse cx="76" cy="62" rx="4.5" ry="5.5" fill="#1e293b"/>
      <circle cx="53" cy="60" r="1.8" fill="#ffffff"/>
      <circle cx="77" cy="60" r="1.8" fill="#ffffff"/>
      <!-- Nose & Mouth -->
      <circle cx="64" cy="68" r="1.8" fill="#1e293b"/>
      <path d="M58,72 Q64,76 70,72" fill="none" stroke="#1e293b" stroke-width="2" stroke-linecap="round"/>
    </svg>`;
  } else if (dir === 'up') {
    return `<svg width="128" height="128" viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="64" cy="122" rx="32" ry="6" fill="#0f172a" opacity="0.3"/>
      <!-- Tail sticking straight up -->
      <path d="M64,95 L64,70 L78,55 L70,42 L88,20" stroke="#facc15" stroke-width="9" stroke-linecap="round" fill="none"/>
      <!-- Brown tail base -->
      <path d="M64,95 L64,82" stroke="#78350f" stroke-width="9" stroke-linecap="round" fill="none"/>
      <!-- Ears -->
      <path d="M42,45 L20,10 L35,35 Z" fill="#facc15" stroke="#ca8a04" stroke-width="2"/>
      <polygon points="20,10 28,22 17,20" fill="#1e293b"/>
      <path d="M86,45 L108,10 L93,35 Z" fill="#facc15" stroke="#ca8a04" stroke-width="2"/>
      <polygon points="108,10 100,22 111,20" fill="#1e293b"/>
      <!-- Body Back -->
      <ellipse cx="64" cy="85" rx="34" ry="32" fill="#facc15" stroke="#ca8a04" stroke-width="2.5"/>
      <ellipse cx="48" cy="116" rx="8" ry="5" fill="#facc15" stroke="#ca8a04" stroke-width="1.8"/>
      <ellipse cx="80" cy="116" rx="8" ry="5" fill="#facc15" stroke="#ca8a04" stroke-width="1.8"/>
      <!-- 2 Brown Back Stripes -->
      <path d="M45,72 Q64,80 83,72" stroke="#78350f" stroke-width="5" stroke-linecap="round" fill="none"/>
      <path d="M47,88 Q64,96 81,88" stroke="#78350f" stroke-width="5" stroke-linecap="round" fill="none"/>
    </svg>`;
  } else {
    const isLeft = dir === 'left';
    return `<svg width="128" height="128" viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg">
      <g transform="${isLeft ? '' : 'translate(128, 0) scale(-1, 1)'}">
        <ellipse cx="64" cy="122" rx="30" ry="6" fill="#0f172a" opacity="0.3"/>
        <!-- Tail behind (on right) -->
        <path d="M80,95 L102,75 L92,62 L112,38" stroke="#facc15" stroke-width="8" stroke-linecap="round" fill="none"/>
        <!-- Ear -->
        <path d="M55,40 L35,10 L48,32 Z" fill="#facc15" stroke="#ca8a04" stroke-width="2"/>
        <polygon points="35,10 42,20 32,18" fill="#1e293b"/>
        <!-- Profile Body -->
        <ellipse cx="62" cy="85" rx="30" ry="32" fill="#facc15" stroke="#ca8a04" stroke-width="2.5"/>
        <ellipse cx="48" cy="116" rx="9" ry="5" fill="#facc15"/>
        <ellipse cx="72" cy="116" rx="9" ry="5" fill="#facc15"/>
        <!-- Cheek & Profile Eye -->
        <circle cx="44" cy="74" r="8" fill="#ef4444"/>
        <ellipse cx="50" cy="62" rx="4" ry="5.5" fill="#1e293b"/>
        <circle cx="49" cy="60" r="1.5" fill="#ffffff"/>
      </g>
    </svg>`;
  }
}

function generateCharmanderSvg(dir) {
  if (dir === 'down') {
    return `<svg width="128" height="128" viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="64" cy="122" rx="30" ry="6" fill="#0f172a" opacity="0.3"/>
      <!-- Tail with flame on side -->
      <path d="M80,96 Q100,90 102,70" stroke="#f97316" stroke-width="8" stroke-linecap="round" fill="none"/>
      <!-- Flame -->
      <circle cx="102" cy="66" r="12" fill="#ef4444"/>
      <circle cx="102" cy="66" r="7" fill="#fde047"/>
      <!-- Orange Body -->
      <ellipse cx="64" cy="85" rx="30" ry="32" fill="#f97316" stroke="#c2410c" stroke-width="2.5"/>
      <!-- Pale Yellow Belly -->
      <ellipse cx="64" cy="88" rx="18" ry="24" fill="#fef08a"/>
      <!-- Legs & Arms -->
      <ellipse cx="48" cy="116" rx="8" ry="5" fill="#f97316"/>
      <ellipse cx="80" cy="116" rx="8" ry="5" fill="#f97316"/>
      <circle cx="42" cy="85" r="5" fill="#f97316"/>
      <circle cx="86" cy="85" r="5" fill="#f97316"/>
      <!-- Face -->
      <ellipse cx="54" cy="58" rx="4" ry="5.5" fill="#0284c7"/>
      <ellipse cx="74" cy="58" rx="4" ry="5.5" fill="#0284c7"/>
      <circle cx="55" cy="56" r="1.5" fill="#ffffff"/>
      <circle cx="75" cy="56" r="1.5" fill="#ffffff"/>
      <path d="M58,70 Q64,74 70,70" fill="none" stroke="#9a3412" stroke-width="2" stroke-linecap="round"/>
    </svg>`;
  } else if (dir === 'up') {
    return `<svg width="128" height="128" viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="64" cy="122" rx="30" ry="6" fill="#0f172a" opacity="0.3"/>
      <path d="M64,96 Q78,85 78,60" stroke="#f97316" stroke-width="8" stroke-linecap="round" fill="none"/>
      <circle cx="78" cy="54" r="14" fill="#ef4444"/>
      <circle cx="78" cy="54" r="8" fill="#fde047"/>
      <ellipse cx="64" cy="85" rx="30" ry="32" fill="#f97316" stroke="#c2410c" stroke-width="2.5"/>
      <ellipse cx="48" cy="116" rx="8" ry="5" fill="#f97316"/>
      <ellipse cx="80" cy="116" rx="8" ry="5" fill="#f97316"/>
    </svg>`;
  } else {
    const isLeft = dir === 'left';
    return `<svg width="128" height="128" viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg">
      <g transform="${isLeft ? '' : 'translate(128, 0) scale(-1, 1)'}">
        <ellipse cx="64" cy="122" rx="30" ry="6" fill="#0f172a" opacity="0.3"/>
        <path d="M78,96 Q98,85 102,65" stroke="#f97316" stroke-width="8" stroke-linecap="round" fill="none"/>
        <circle cx="102" cy="60" r="12" fill="#ef4444"/>
        <circle cx="102" cy="60" r="7" fill="#fde047"/>
        <ellipse cx="60" cy="85" rx="28" ry="32" fill="#f97316" stroke="#c2410c" stroke-width="2.5"/>
        <ellipse cx="50" cy="88" rx="14" ry="22" fill="#fef08a"/>
        <ellipse cx="48" cy="116" rx="8" ry="5" fill="#f97316"/>
        <ellipse cx="72" cy="116" rx="8" ry="5" fill="#f97316"/>
        <ellipse cx="48" cy="58" rx="4" ry="5.5" fill="#0284c7"/>
        <circle cx="47" cy="56" r="1.5" fill="#ffffff"/>
      </g>
    </svg>`;
  }
}

async function main() {
  console.log('Building 4-Directional Sprites...');
  const dirs = ['down', 'up', 'left', 'right'];

  // Trainers
  for (const d of dirs) {
    const blazeSvg = generateTrainerBlazeSvg(d);
    await sharp(Buffer.from(blazeSvg))
      .webp({ quality: 95, alphaQuality: 98 })
      .toFile(path.join(OUT_DIR, 'trainers', `blaze_${d}.webp`));

    const azureSvg = generateTrainerAzureSvg(d);
    await sharp(Buffer.from(azureSvg))
      .webp({ quality: 95, alphaQuality: 98 })
      .toFile(path.join(OUT_DIR, 'trainers', `azure_${d}.webp`));

    // Emerald & Violet fallbacks to hue-shifted variants of high quality
    await sharp(Buffer.from(blazeSvg))
      .modulate({ hue: 120, saturation: 1.1 })
      .webp({ quality: 95, alphaQuality: 98 })
      .toFile(path.join(OUT_DIR, 'trainers', `emerald_${d}.webp`));

    await sharp(Buffer.from(azureSvg))
      .modulate({ hue: 260, saturation: 1.2 })
      .webp({ quality: 95, alphaQuality: 98 })
      .toFile(path.join(OUT_DIR, 'trainers', `violet_${d}.webp`));

    console.log(`Synthesized Trainer 4-dir [${d}]`);
  }

  // Pokémon 4-directional sprites
  for (const d of dirs) {
    const pikaSvg = generatePikachuSvg(d);
    await sharp(Buffer.from(pikaSvg))
      .webp({ quality: 95, alphaQuality: 98 })
      .toFile(path.join(OUT_DIR, 'pokemon', `pikachu_${d}.webp`));

    const charmSvg = generateCharmanderSvg(d);
    await sharp(Buffer.from(charmSvg))
      .webp({ quality: 95, alphaQuality: 98 })
      .toFile(path.join(OUT_DIR, 'pokemon', `charmander_${d}.webp`));

    // Eevee: warm brown palette
    await sharp(Buffer.from(pikaSvg))
      .modulate({ hue: -35, saturation: 0.85, brightness: 0.88 })
      .webp({ quality: 95, alphaQuality: 98 })
      .toFile(path.join(OUT_DIR, 'pokemon', `eevee_${d}.webp`));

    // Bulbasaur: turquoise palette
    await sharp(Buffer.from(charmSvg))
      .modulate({ hue: 140, saturation: 1.05 })
      .webp({ quality: 95, alphaQuality: 98 })
      .toFile(path.join(OUT_DIR, 'pokemon', `bulbasaur_${d}.webp`));

    // Squirtle: azure cyan palette
    await sharp(Buffer.from(charmSvg))
      .modulate({ hue: 195, saturation: 1.15, brightness: 1.05 })
      .webp({ quality: 95, alphaQuality: 98 })
      .toFile(path.join(OUT_DIR, 'pokemon', `squirtle_${d}.webp`));

    console.log(`Synthesized Pokémon 4-dir [${d}]`);
  }

  console.log('=== All 4-Directional Sprites Generated Successfully! ===');
}

main().catch(console.error);
