import fs from 'node:fs/promises';
import sharp from 'sharp';
// Pose guide only, never shipped as art. Whole 8-frame source gives the provider
// unambiguous screen-left/screen-right foot positions rather than verbal "near".
const phases=[
 {left:[278,674,1],right:[410,634,.9]},
 {left:[278,660,1],right:[410,608,.9]},
 {left:[278,650,1],right:[410,626,.92]},
 {left:[278,636,.92],right:[410,674,1]},
 {left:[278,634,.9],right:[410,674,1]},
 {left:[278,608,.9],right:[410,660,1]},
 {left:[278,626,.92],right:[410,650,1]},
 {left:[278,674,1],right:[410,636,.92]},
];
const parts=[];
for(let i=0;i<8;i++){
 const {left,right}=phases[i],ox=i%4*688,oy=Math.floor(i/4)*768;
 parts.push('<g transform="translate('+ox+' '+oy+')">');
 for(const [k,f]of [['left',left],['right',right]]){
 const hx=k==='left'?278:410;
 parts.push('<path d="M '+hx+' 500 Q '+(hx+(i<4?6:-6))+' 568 '+f[0]+' '+(f[1]-24)+'" fill="none" stroke="'+(k==='left'?'#00b4cf':'#d94b9d')+'" stroke-width="82" stroke-linecap="round"/>');
 parts.push('<ellipse cx="'+f[0]+'" cy="'+f[1]+'" rx="'+(51*f[2])+'" ry="'+(20*f[2])+'" fill="'+(k==='left'?'#00b4cf':'#d94b9d')+'"/>');
 }
 parts.push('<ellipse cx="344" cy="447" rx="150" ry="160" fill="#b5b0a8" stroke="#554f49" stroke-width="5"/>');
 parts.push('<circle cx="344" cy="218" r="140" fill="#d5cfc4" stroke="#554f49" stroke-width="5"/>');
 const swing=i<4?-1:1;
 parts.push('<path d="M 210 388 Q 177 420 180 '+(475+swing*20)+' M 478 388 Q 510 420 508 '+(475-swing*20)+'" fill="none" stroke="#b5b0a8" stroke-width="62" stroke-linecap="round"/>');
 parts.push('</g>');
}
const svg='<svg width="2752" height="1536" xmlns="http://www.w3.org/2000/svg"><rect width="2752" height="1536" fill="#808080"/>'+parts.join('')+'</svg>';
const root='pokemon-rpg-app/art-sources/overhaul/lovart/';
await fs.writeFile(root+'front-biped-pose-guide-v1.svg',svg);
await sharp(Buffer.from(svg)).resize(1376,768).webp({quality:95}).toFile(root+'front-biped-pose-guide-v1.webp');
await fs.writeFile(root+'front-biped-pose-guide-v1.json',JSON.stringify({scope:'provider pose reference only, not final art',layout:[4,2],phases},null,2));
console.log('Saved unambiguous whole-cycle reference guide');

