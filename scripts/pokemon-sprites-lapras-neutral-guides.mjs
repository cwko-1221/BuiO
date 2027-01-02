import fs from 'node:fs/promises';
import sharp from 'sharp';
const root='pokemon-rpg-app/art-sources/overhaul/lovart/';
const source='artifacts/pokemon-rpg-art-overhaul/lapras-full-swim-v2/frame-18.png';
const image=await sharp(source).resize(1024,1024).webp({quality:96}).toBuffer();
const ghost=await sharp(source).resize(1024,1024).png().toBuffer();
await fs.writeFile(root+'lapras-right-body-units-v3.webp',image);
const records=[];
for(const phase of [2,6]){
 const descending=phase===2;
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 256 256">
 <rect width="256" height="256" fill="#808080"/>
 <image href="data:image/png;base64,${ghost.toString('base64')}" x="0" y="0" width="256" height="256" opacity=".26"/>
 <line x1="89" y1="160" x2="170" y2="160" stroke="#f5ef76" stroke-width=".8" stroke-dasharray="3 2"/>
 <path d="M164 160 C149 ${descending?'146':'151'} 116 ${descending?'146':'150'} 95 160 C115 ${descending?'173':'169'} 145 ${descending?'174':'168'} 164 160" fill="${descending?'#5991b1':'#e5bd7e'}" stroke="#ff5a76" stroke-width="1.4"/>
 <circle cx="164" cy="160" r="2.2" fill="#39ffff"/><circle cx="95" cy="160" r="2.2" fill="#39ffff"/>
 <path d="M90 ${descending?'144':'177'} v${descending?'27':'-27'} m-3 ${descending?'-3':'3'} l3 ${descending?'3':'-3'} 3 ${descending?'-3':'3'}" stroke="#ff5a76" stroke-width="1.5" fill="none"/>
 <circle cx="128" cy="128" r="2.4" fill="none" stroke="#66f5b0" stroke-width="1"/>
 <text x="16" y="24" font-family="sans-serif" font-size="7" fill="white">REFERENCE ONLY phase${phase}: neutral / ${descending?'descending':'ascending'}</text>
 <text x="91" y="188" font-family="sans-serif" font-size="6" fill="white">0deg: both cyan endpoints at y160</text>
 <text x="16" y="240" font-family="sans-serif" font-size="6" fill="white">Rigid body root128,128. Preserve original units. No guide marks in final art.</text>
 </svg>`;
 await fs.writeFile(root+'lapras-right-neutral-f'+phase+'-guide-v3.svg',svg);
 await sharp(Buffer.from(svg)).webp({quality:96}).toFile(root+'lapras-right-neutral-f'+phase+'-guide-v3.webp');
 records.push({phase,canvas:[1024,1024],atlasEquivalent:[256,256],root:[128,128],shoulder:[164,160],tip:[95,160],elevationDegrees:0,travel:descending?'descending':'ascending',surface:descending?'broad blue dorsal':'narrower rolled cream underside',source,purpose:'Program-drawn endpoint/angle control ONLY, not final art, no limb warp or accepted frame'});
}
await fs.writeFile(root+'lapras-right-neutral-guide-v3.json',JSON.stringify(records,null,2));
console.log('Built body-unit reference and two neutral endpoint guides; no final sprite frames made');
