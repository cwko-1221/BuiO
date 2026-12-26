import fs from 'node:fs/promises';
import sharp from 'sharp';
const root='pokemon-rpg-app/art-sources/overhaul/lovart/';
const source='artifacts/pokemon-rpg-art-overhaul/lapras-full-swim-v2/frame-18.png';
const body=await sharp(source).resize(1024,1024).png().toBuffer();
const oldFin='M169 155 C150 152 118 168 95 191 C86 199 112 204 143 191 C162 183 174 165 169 155 Z';
const newFin='M166 160 C151 147 118 145 95 160 C113 174 150 176 166 160 Z';
const art=`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 256 256">
 <path d="${oldFin}" fill="#808080" stroke="#808080" stroke-width="2"/>
 <path d="M102 183 l16 10 m-16 0 l16 -10" stroke="#f43d59" stroke-width="1.4"/>
 <path d="${newFin}" fill="#27dfe7" stroke="#0e6973" stroke-width="1.2"/>
 <circle cx="166" cy="160" r="1.8" fill="#fff280"/><circle cx="95" cy="160" r="1.8" fill="#fff280"/>
 <text x="12" y="25" font-family="sans-serif" font-size="7" fill="white">F2 DESCENDING: cyan is NEAR FORE fin, not rear</text>
 <text x="178" y="135" font-family="sans-serif" font-size="6" fill="#00f7ff">FORE shoulder</text>
 <path d="M185 138 L168 157" stroke="#00f7ff" stroke-width="1" fill="none"/>
 <text x="12" y="193" font-family="sans-serif" font-size="6" fill="#ffe79a">REAR paddle: keep short</text>
 <path d="M60 187 L74 177" stroke="#ffe79a" stroke-width="1" fill="none"/>
 <text x="101" y="209" font-family="sans-serif" font-size="5.5" fill="#ff526e">X old DOWN fore pose removed</text>
 <text x="12" y="238" font-family="sans-serif" font-size="6" fill="white">Paint ONE real blue fore paddle over cyan. Remove annotations.</text>
 </svg>`;
await sharp({create:{width:1024,height:1024,channels:4,background:'#808080'}}).composite([{input:body},{input:Buffer.from(art)}]).png().toFile(root+'lapras-right-neutral-f2-primary-v5.png');
// The model-documented mask uses alpha0 for edits and opaque pixels for
// protection. It is a reference/edit control, never runtime sprite alpha.
const region=await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 256 256"><path d="${oldFin}" fill="white" stroke="white" stroke-width="4"/><path d="${newFin}" fill="white" stroke="white" stroke-width="4"/><path d="M185 138 L168 157" stroke="white" stroke-width="4"/><path d="M60 187 L74 177" stroke="white" stroke-width="4"/><rect x="100" y="202" width="142" height="10" fill="white"/><rect x="175" y="128" width="80" height="10" fill="white"/></svg>`)).ensureAlpha().raw().toBuffer();
const original=await sharp(body).ensureAlpha().raw().toBuffer();
const mask=Buffer.alloc(1024*1024*4,255);
for(let p=0;p<1024*1024;p++)mask[p*4+3]=original[p*4+3]>24&&region[p*4+3]===0?255:0;
await sharp(mask,{raw:{width:1024,height:1024,channels:4}}).png().toFile(root+'lapras-right-neutral-f2-edit-mask-v5.png');
await fs.writeFile(root+'lapras-right-neutral-f2-primary-v5.svg',art);
await fs.writeFile(root+'lapras-right-neutral-f2-mask-provenance-v5.json',JSON.stringify({source,canvas:[1024,1024],rootAtlas:[128,128],newNearFore:{shoulder:[166,160],tip:[95,160],centerlineDegrees:0},oldNearFore:oldFin,newNearForeShape:newFin,referenceOnly:true,runtimeAsset:false,maskAlpha0:'editable old/new FORE fin footprint and annotations/background',maskAlpha255:'existing original body/head/neck/shell/rear paddles protected except necessary fore-fin occlusion',noLimbWarp:true},null,2));
console.log('Prepared masked primary neutral reference and exact1024PNG localized edit mask');
