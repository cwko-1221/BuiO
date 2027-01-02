import fs from 'node:fs/promises';
import sharp from 'sharp';
const root='pokemon-rpg-app/art-sources/overhaul/lovart/';
const base='artifacts/pokemon-rpg-art-overhaul/magikarp-full-swim-v1/';
const names=[];
for(const [phase,index]of [[0,16],[2,18]]){
 const name='magikarp-right-f'+phase+'-units-reference-v2.png';
 await sharp(base+'frame-'+index+'.png').resize(1024,1024).flatten({background:'#808080'}).png().toFile(root+name);names.push(name);
}
const body=await sharp(base+'frame-17.png').resize(1024,1024).png().toBuffer();
const shape='M84 126 C71 113 58 80 45 62 C48 79 41 91 35 102 C31 115 31 124 30 135 C47 133 68 133 84 126 Z';
const outline=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><path d="${shape}" fill="white"/></svg>`);
const geometry=await sharp(outline).ensureAlpha().raw().toBuffer();let sx=0,sy=0,count=0;
for(let p=0;p<256*256;p++)if(geometry[p*4+3]>128){sx+=p%256;sy+=Math.floor(p/256);count++;}
const centroid=[sx/count,sy/count];
const art=`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 256 256">
 <path d="M16 32 H84 V114 L79 126 L84 145 V182 H16 Z" fill="#808080"/>
 <path d="M42 151 l14 14 m-14 0 l14 -14" stroke="#f95768" stroke-width="1.5"/>
 <path d="${shape}" fill="#26dfe7" stroke="#155965" stroke-width="1.2"/>
 <path d="M84 126 C64 116 43 113 35 102 M84 126 C64 107 53 82 45 62 M84 126 C62 128 42 129 30 135" fill="none" stroke="#1592a0" stroke-width=".8"/>
 <circle cx="84" cy="126" r="2" fill="#fff096"/>
 <circle cx="${centroid[0]}" cy="108" r="2.1" fill="#ffe790"/>
 <text x="9" y="22" font-family="sans-serif" font-size="6.5" fill="white">F1 PARTIAL UP tail: between high f0 and neutral f2</text>
 <text x="5" y="192" font-family="sans-serif" font-size="5.5" fill="#ff7d84">X old horizontal tail REMOVED</text>
 <text x="8" y="232" font-family="sans-serif" font-size="5.5" fill="white">Tail white centre y108. Orange body/root unchanged.</text>
 </svg>`;
const primary='magikarp-right-f1-primary-tail-v2.png';
await sharp({create:{width:1024,height:1024,channels:4,background:'#808080'}}).composite([{input:body},{input:Buffer.from(art)}]).png().toFile(root+primary);
await fs.writeFile(root+'magikarp-right-f1-primary-tail-v2.svg',art);
const record={scope:'Reference annotations only, not runtime animation pixels',accepted:false,source:base+'frame-17.png',primary,secondary:names,canvas:[1024,1024],atlasEquivalent:[256,256],globalCanvasUnitScale:4,orangeBodyRootAtlas:[128,128],tailConnectionAtlas:[84,126],targetPaleTailCentroidYAtlas:108,referenceShapeCentroidAtlas:centroid,shapeArea256:count,shape,oldTail:'Opaquegray obscures original tail fan incl its lower neutral contour; crossed-out location labelled',noTailPixelWarp:true,future2KOutputCanvasToAtlasScale:.125,notes:'Any eventual unit conversion is fixed by fullcanvas2048→256 for all corresponding keys, never alpha/tailbox fit. Source pose/bodyunit gate first; no alpha or atlas assembled.'};
await fs.writeFile(root+'magikarp-right-f1-control-v2.json',JSON.stringify(record,null,2));console.log(JSON.stringify(record));
