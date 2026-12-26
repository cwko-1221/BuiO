import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import crypto from 'node:crypto';
const source='pokemon-rpg-app/art-sources/overhaul/',out='pokemon-rpg-app/public/assets/overhaul/world/';
const qa='artifacts/pokemon-rpg-art-overhaul/premium-crossing-v1';await fs.mkdir(qa,{recursive:true});
if(!process.argv.includes('--bridge-only'))for(const [id,file]of [['grass','premium-grass-material-v1.png'],['earth','premium-earth-material-v1.png'],['water','premium-water-material-v1.png'],['bank','premium-bank-material-v1.png']])await sharp(source+file).webp({quality:95}).toFile(out+'premium-'+id+'-v1.webp');
const input=source+'premium-bridge-source-v1.png',raw=await sharp(input).ensureAlpha().raw().toBuffer({resolveWithObject:true}),{width:w,height:h}=raw.info;
// Occlusion follows physical timber silhouettes, never the broad envelope
// around a rail. The original envelope incorrectly put the deck visible through
// openings in the foreground, painting actors' lower bodies behind the floor.
// These polygons only select original pixels; no color/geometry fitting occurs.
const back=[
 [[164,409],[187,387],[222,375],[277,399],[285,607],[253,636],[194,628],[164,603]],
 [[1003,36],[1028,17],[1058,7],[1110,30],[1117,210],[1096,232],[1031,228],[1003,213]],
 [[279,427],[1009,94],[1042,103],[1045,139],[285,474]],
 [[278,548],[1007,187],[1039,199],[1039,229],[278,587]],
 [[480,335],[509,320],[536,331],[540,441],[517,457],[490,447]],
 [[770,193],[800,178],[831,188],[835,292],[809,307],[778,299]],
];
const front=[
 [[469,580],[479,560],[532,540],[598,566],[605,773],[573,798],[493,794],[470,776]],
 [[1273,205],[1282,189],[1333,171],[1399,195],[1403,399],[1380,425],[1300,419],[1275,402]],
 [[594,587],[1279,263],[1318,274],[1313,300],[599,629]],
 [[596,703],[1284,376],[1314,386],[1314,427],[623,760],[599,751]],
 [[778,496],[808,480],[837,489],[843,603],[854,608],[855,651],[817,669],[806,646],[783,634]],
 [[1032,373],[1062,357],[1093,365],[1097,485],[1108,491],[1108,534],[1068,553],[1059,529],[1038,517]],
];
const inside=(x,y,p)=>{let yes=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const[a,b]=p[i],[c,d]=p[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)yes=!yes;}return yes;};
const layers={base:Buffer.from(raw.data),back:Buffer.from(raw.data),front:Buffer.from(raw.data),footings:Buffer.from(raw.data)};
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
 const groundY=x<234?622:x<480?622+(x-234)*176/246:x<1324?798-(x-480)*389/844:409;
 const category=y>groundY?'footings':front.some(p=>inside(x+.5,y+.5,p))?'front':back.some(p=>inside(x+.5,y+.5,p))?'back':'base';
 for(const [id,bytes]of Object.entries(layers))if(id!==category)bytes[(y*w+x)*4+3]=0;
}
for(const[id,bytes]of Object.entries(layers))await sharp(bytes,{raw:{width:w,height:h,channels:4}}).webp({lossless:true}).toFile(out+'premium-bridge-'+id+'-v1.webp');
await fs.writeFile(qa+'/bridge-registration.json',JSON.stringify({source:input,width:w,height:h,sha256:crypto.createHash('sha256').update(await fs.readFile(input)).digest('hex'),sourceScale:.32,sourceOrigin:[768,512],anchorWorld:[1,4.5],deck:[[234,622],[1038,225],[1324,409],[480,798]],farRailGround:[[234,622],[1038,225]],nearRailGround:[[480,798],[1324,409]],layerMasks:{back,front},method:'Disjoint exact-source alpha partitions. Physical posts and upper/lower beams are foreground silhouettes; openings retain deck pixels in base. No repaint, perspective warp, resizing or invented deck geometry. Rails and front structure Y-sort in source-X bands against the same deck edge used for collision.',sourceDensityAtDpr2MaxZoom:1/(.32*2*1.08)},null,2));
console.log('Imported original painted material sources and exact-source bridge partitions. Geometry still requires native playtest.');
