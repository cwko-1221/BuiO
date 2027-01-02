import sharp from 'sharp';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
const root='artifacts/pokemon-rpg-art-overhaul/trainer-video-production';
const source=`${root}/blaze/clean-atlas.webp`,out=`${root}/blaze-grounded-v1`;
await mkdir(out,{recursive:true});
const {data,info}=await sharp(source).ensureAlpha().raw().toBuffer({resolveWithObject:true});
const bottoms=[];
for(let row=0;row<2;row++){bottoms[row]=[];for(let frame=0;frame<24;frame++){let bottom=0;for(let y=0;y<256;y++)for(let x=0;x<256;x++)if(data[((row*256+y)*info.width+frame*256+x)*4+3]>128)bottom=y;bottoms[row].push(bottom)}}
const composites=[],offsets=[];
for(let row=0;row<3;row++){offsets[row]=[];for(let frame=0;frame<24;frame++){
  let dy=0;
  if(row<2){const b=bottoms[row],smoothed=(b[(frame+23)%24]+2*b[frame]+b[(frame+1)%24])/4;dy=Math.round((row===0?239:234)-smoothed)}
  offsets[row].push(dy);
  const top=Math.max(0,-dy),height=256-Math.abs(dy);
  const input=await sharp(source).extract({left:frame*256,top:row*256+top,width:256,height}).png().toBuffer();
  composites.push({input,left:frame*256,top:row*256+Math.max(0,dy)});
}}
const atlas=await sharp({create:{width:6144,height:768,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite(composites).webp({lossless:true}).toBuffer();
await writeFile(`${out}/clean-atlas.webp`,atlas);
let html=await readFile(`${root}/blaze/index.html`,'utf8');
html=html.replaceAll('Blaze 紅帽少年訓練員 · 底板清理後預覽','Blaze 紅帽少年訓練員 · 落腳點穩定版');
html=html.replace('已從左右方向分離模型誤加的底板，保留原來的行走動作與時間順序。這次只整理現有影片，沒有重新生成。下方預覽不加地面線，角色背景透明；尚待你確認。','前、後方向只調整每幀整體的垂直位置，讓落腳點較穩定；不拉伸或改變人物比例，保留步態及原影片。左右方向沿用去地板版本。這是候選版，尚待你確認。 <a href="../blaze/?clean=1">返回原版比較</a>。');
html=html.replace('前、後與左右共用同一比例和裁框；右向由左向鏡像。鞋底與接縫可用半速或逐格檢視。','前、後方向的腳底做少量垂直穩定（每幀不超過 3 像素）；右向由左向鏡像。原片人物輪廓本身仍有少量變化，可用半速或逐格比較。');
html=html.replace('src="original.mp4"','src="../blaze/original.mp4"').replaceAll('href="atlas-v1/','href="../blaze/atlas-v1/');
await writeFile(`${out}/index.html`,html);
await writeFile(`${out}/metadata.json`,JSON.stringify({source,method:'whole-frame vertical translation only; fixed common scale, no deformation',sourceBottoms:bottoms,offsets,userAccepted:false,installed:false},null,2));
console.log(JSON.stringify({offsets}));
