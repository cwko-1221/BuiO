import sharp from 'sharp';
const {data,info}=await sharp('artifacts/pokemon-rpg-art-overhaul/trainer-video-production/blaze/clean-atlas.webp').ensureAlpha().raw().toBuffer({resolveWithObject:true});
for(let row=0;row<3;row++){const b=[];for(let f=0;f<24;f++){let x0=256,y0=256,x1=0,y1=0;for(let y=0;y<256;y++)for(let x=0;x<256;x++){if(data[((row*256+y)*info.width+f*256+x)*4+3]>128){x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1)}}b.push([x0,y0,x1,y1]);}console.log(row,JSON.stringify(b))}
