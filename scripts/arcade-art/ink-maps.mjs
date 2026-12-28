// node scripts/arcade-art/ink-maps.mjs : the arenas of 墨彩大作戰 as data for Blender, from the same rules the game uses
import fs from 'node:fs'; import { createRequire } from 'node:module'; const R = createRequire(import.meta.url)('../../arcade-app/server/games/ink-rules.js');
fs.mkdirSync('arcade-app/art/ink', { recursive: true }); fs.writeFileSync('arcade-app/art/ink/maps.json', JSON.stringify(Object.fromEntries(Object.keys(R.MAPS).map(id => { const { props, pads, belts, movers } = R.layout(id); return [id, { props, pads, belts, movers }]; }))));
