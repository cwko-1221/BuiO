import fs from 'node:fs/promises';
import sharp from 'sharp';
const root='pokemon-rpg-app/art-sources/overhaul/lovart/',records=[];
const p=f=>{const t=(f+8)%8;return {t,travel:t<5?48-t*24:-48+(t-4)*24,lift:t<5?0:t===5?14:t===6?18:9};};
const labels=['LEFT contact / RIGHT trailing','LEFT stance / RIGHT toe-off','LEFT support / RIGHT low pass','LEFT late stance / RIGHT reach','RIGHT contact / LEFT trailing','RIGHT stance / LEFT toe-off','RIGHT support / LEFT low pass','RIGHT late stance / LEFT reach'];
for(const direction of ['right','down','up']){
 const parts=[],poses=[];
 for(let f=0;f<8;f++){
  const make=(v,near)=>({x:direction==='right'?344+v.travel:near?278:410,y:640+(direction==='right'?0:(direction==='down'?1:-1)*v.travel*48/58)-v.lift,hx:direction==='right'?344:near?278:410,hy:500,state:v.t<4?'stance':v.t===4?'toe-off':'low swing'});
  const near=make(p(f),true),far=make(p(f+4),false);
  const leg=(v,color)=>'<path d="M '+v.hx+' '+v.hy+' Q '+((v.hx+v.x)/2)+' '+((v.hy+v.y)/2)+' '+v.x+' '+(v.y-14)+'" fill="none" stroke="'+color+'" stroke-width="62" stroke-linecap="round"/><ellipse cx="'+v.x+'" cy="'+v.y+'" rx="46" ry="18" fill="'+color+'"/>';
  parts.push('<g transform="translate('+(f%4*688)+' '+(Math.floor(f/4)*768)+')">');
  parts.push(leg(far,'#00b4cf'));
  if(direction!=='right')parts.push(leg(near,'#d94b9d'));
  parts.push('<ellipse cx="344" cy="432" rx="145" ry="145" fill="#b5b0a8" stroke="#554f49" stroke-width="5"/><circle cx="'+(direction==='right'?385:344)+'" cy="218" r="136" fill="#d5cfc4" stroke="#554f49" stroke-width="5"/>');
  if(direction==='right')parts.push(leg(near,'#d94b9d'));
  parts.push('<text x="344" y="744" text-anchor="middle" font-size="21" font-family="sans-serif" fill="#17232b">'+f+' '+labels[f]+'</text></g>');
  poses.push({phase:f,near,far});
 }
 const svg='<svg width="2752" height="1536" xmlns="http://www.w3.org/2000/svg"><rect width="2752" height="1536" fill="#808080"/>'+parts.join('')+'</svg>';
 await fs.writeFile(root+'biped-'+direction+'-projected-guide-v3.svg',svg);
 await sharp(Buffer.from(svg)).resize(1376,768).webp({quality:95}).toFile(root+'biped-'+direction+'-projected-guide-v3.webp');
 records.push({direction,poses,stanceTravelSourcePixels:96,projectedDepthFactor:48/58,scope:'labeled kinematic reference only. Stance recedes under fixed root, footworldY0, screenY variable'});
}
await fs.writeFile(root+'biped-projected-guides-v3.json',JSON.stringify(records,null,2));console.log('Saved physical rollback guide for biped support/low passing; not final art');

