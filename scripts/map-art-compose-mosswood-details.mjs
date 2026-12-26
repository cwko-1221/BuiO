import fs from 'node:fs/promises';
import sharp from 'sharp';
const version=process.argv[2] || 'v3';
if(!['v3','v5'].includes(version))throw new Error('Expected v3 or v5');
const dir=`pokemon-rpg-app/art-sources/overhaul/mosswood-${version}-detail`;
const manifest=JSON.parse(await fs.readFile(`${dir}/tiles.json`,'utf8')),scale=version==='v5'?1.75:2.5,size=Math.round(1254*scale);
const layers=[];
for(const tile of manifest.tiles){
  const source=`${dir}/${tile.id}-output.png`;
  const width=Math.round(tile.width*scale),height=Math.round(tile.height*scale);
  const fade=130,left=tile.left===0?0:fade,right=tile.left+tile.width===1254?0:fade;
  const top=tile.top===0?0:fade,bottom=tile.top+tile.height===1254?0:fade;
  const gradient=(id,horiz,start,end,total)=>`<linearGradient id="${id}" x1="0" y1="0" x2="${horiz?'100%':'0'}" y2="${horiz?'0':'100%'}"><stop offset="0" stop-color="${start?'black':'white'}"/><stop offset="${start/total}" stop-color="white"/><stop offset="${1-end/total}" stop-color="white"/><stop offset="1" stop-color="${end?'black':'white'}"/></linearGradient>`;
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs>${gradient('x',true,left,right,width)}${gradient('y',false,top,bottom,height)}<mask id="m"><rect width="100%" height="100%" fill="url(#x)"/></mask></defs><rect width="100%" height="100%" fill="url(#y)" mask="url(#m)"/></svg>`;
  const mask=await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
  // Luminance is the feather, SVG background is opaque. Convert to true alpha.
  for(let i=0;i<mask.length;i+=4)mask[i+3]=Math.round(mask[i]*mask[i+3]/255);
  const alpha=await sharp(mask,{raw:{width,height,channels:4}}).png().toBuffer();
  const input=await sharp(source).resize(width,height,{fit:'fill',kernel:'lanczos3'}).ensureAlpha().composite([{input:alpha,blend:'dest-in'}]).png().toBuffer();
  layers.push({input,left:Math.round(tile.left*scale),top:Math.round(tile.top*scale)});
}
const file=`pokemon-rpg-app/art-sources/overhaul/mosswood-authored-floor-${version}.png`;
await sharp(manifest.source).resize(size,size).composite(layers).png().toFile(file);
await sharp(file).resize(1254).png().toFile(`${dir}/composition-preview.png`);
await fs.writeFile(`${dir}/composition.json`,JSON.stringify({kind:`${manifest.tiles.length}-new-detailed-source-paintings-with-overlap`,sourceGuide:manifest.source,size,scale,featherPixels:130,tiles:manifest.tiles,visualAcceptance:false},null,2));
console.log(file);
