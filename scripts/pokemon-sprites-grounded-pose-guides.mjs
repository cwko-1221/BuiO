import fs from 'node:fs/promises';
import sharp from 'sharp';
const root='pokemon-rpg-app/art-sources/overhaul/lovart/';
const side=[
 {near:[442,680,1],far:[270,680,.9]},
 {near:[412,680,1],far:[300,653,.9]},
 {near:[352,680,1],far:[354,653,.92]},
 {near:[292,680,1],far:[414,676,.94]},
 {near:[270,680,1],far:[442,680,.9]},
 {near:[300,653,1],far:[412,680,.9]},
 {near:[354,653,1],far:[352,680,.92]},
 {near:[414,676,1],far:[292,680,.94]},
];
const front=[
 {near:[278,680,1],far:[410,680,.88]},
 {near:[286,680,1],far:[410,658,.88]},
 {near:[296,680,1],far:[394,654,.9]},
 {near:[278,680,.9],far:[410,680,1]},
 {near:[278,680,.88],far:[410,680,1]},
 {near:[278,658,.88],far:[402,680,1]},
 {near:[294,654,.9],far:[392,680,1]},
 {near:[278,680,1],far:[410,680,.9]},
];
for(const [direction,poses]of [['side',side],['front',front]]){
 const parts=[];
 for(let i=0;i<8;i++){
  const {near,far}=poses[i],ox=i%4*688,oy=Math.floor(i/4)*768;
  parts.push('<g transform="translate('+ox+' '+oy+')">');
  const leg=(f,color,hx,hy)=>'<path d="M '+hx+' '+hy+' Q '+((hx+f[0])/2)+' 594 '+f[0]+' '+(f[1]-20)+'" fill="none" stroke="'+color+'" stroke-width="70" stroke-linecap="round"/><ellipse cx="'+f[0]+'" cy="'+f[1]+'" rx="'+(direction==='side'?55*f[2]:46*f[2])+'" ry="20" fill="'+color+'"/>';
  if(direction==='side')parts.push(leg(far,'#00b4cf',355,506));
  else parts.push(leg(near,'#d94b9d',278,506),leg(far,'#00b4cf',410,506));
  parts.push('<ellipse cx="344" cy="447" rx="150" ry="158" fill="#b5b0a8" stroke="#554f49" stroke-width="5"/><circle cx="'+(direction==='side'?396:344)+'" cy="218" r="140" fill="#d5cfc4" stroke="#554f49" stroke-width="5"/>');
  if(direction==='side')parts.push(leg(near,'#d94b9d',355,506));
  const swing=i<4?-1:1;
  parts.push('<path d="M 210 388 Q 184 420 184 '+(455+swing*16)+' M 478 388 Q 508 420 508 '+(455-swing*16)+'" fill="none" stroke="#b5b0a8" stroke-width="55" stroke-linecap="round"/>');
  parts.push('</g>');
 }
 const svg='<svg width="2752" height="1536" xmlns="http://www.w3.org/2000/svg"><rect width="2752" height="1536" fill="#808080"/>'+parts.join('')+'</svg>';
 await fs.writeFile(root+'biped-'+direction+'-pose-guide-v2.svg',svg);
 await sharp(Buffer.from(svg)).resize(1376,768).webp({quality:95}).toFile(root+'biped-'+direction+'-pose-guide-v2.webp');
 await fs.writeFile(root+'biped-'+direction+'-pose-guide-v2.json',JSON.stringify({scope:'pose reference only; never final art',layout:[4,2],supportGroundLine:700,poses,nearColor:'magenta',farColor:'cyan'},null,2));
}
console.log('Saved grounded whole-eight front/back and side reference guides');

