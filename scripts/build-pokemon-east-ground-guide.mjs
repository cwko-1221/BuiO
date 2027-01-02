import fs from 'node:fs/promises';
import sharp from 'sharp';

// Spatial conditioning only, never runtime art. Units match the renderer's
// 58px X / 48px Z orthographic ground plane.
const root='pokemon-rpg-app/art-sources/overhaul/lovart';
const width=1450,height=1200;
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<rect width="1450" height="1200" fill="#8fa871"/>
<path d="M-80 600 C200 590 400 600 690 600 S1100 600 1530 600" fill="none" stroke="#c7b28c" stroke-width="180"/>
<ellipse cx="689" cy="600" rx="180" ry="135" fill="#b7b2a0"/>
<path d="M130 110 C240 160 285 235 245 330 M1070 900 Q1190 950 1330 885" fill="none" stroke="#6d8854" stroke-width="115" stroke-linecap="round"/>
<path d="M100 950 Q210 1000 310 955 M1100 235 Q1240 190 1350 250" fill="none" stroke="#c7bd83" stroke-width="65" stroke-linecap="round"/>
</svg>`;
await fs.mkdir(root,{recursive:true});
await fs.writeFile(`${root}/dawnleaf-east-ground-guide-v3.svg`,svg);
await sharp(Buffer.from(svg)).webp({quality:92}).toFile(`${root}/dawnleaf-east-ground-guide-v3.webp`);
console.log('East gate floor guide: bounds x14..34,z-10..10, gate centre23.5,0. Guide only.');
