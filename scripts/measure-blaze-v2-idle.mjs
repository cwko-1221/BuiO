import sharp from 'sharp';
const base='pokemon-rpg-app/public/assets/overhaul/trainers/';
const [idle,walk]=await Promise.all(['blaze-idle-turnaround-v1-candidate.webp','blaze-video-walk-v2-alpha.webp'].map(f=>sharp(base+f).ensureAlpha().raw().toBuffer({resolveWithObject:true})));
function bounds(im,col,row){let top=256,bottom=0;for(let y=0;y<256;y++)for(let x=0;x<256;x++)if(im.data[((row*256+y)*im.info.width+col*256+x)*4+3]>=32){top=Math.min(top,y);bottom=Math.max(bottom,y+1);}if(bottom<=top)throw Error('Empty frame');return {top,bottom,height:bottom-top};}
const med=v=>v.sort((a,b)=>a-b)[Math.floor(v.length/2)];
for(const [row,d] of ['down','up','right'].entries()){
 const ib=bounds(idle,0,d==='right'?3:row),frames=Array.from({length:24},(_,i)=>bounds(walk,i,row));
 const h=med(frames.map(b=>b.height)),bottom=med(frames.map(b=>b.bottom)),scale=h/ib.height,y=bottom-235.52-(ib.bottom-235.52)*scale;
 console.log(JSON.stringify({direction:d,idle:ib,walkingHeight:h,walkingBottom:bottom,scale,y}));
}
