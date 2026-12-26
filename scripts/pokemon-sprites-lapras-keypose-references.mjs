import fs from 'node:fs/promises';
import sharp from 'sharp';
const root='pokemon-rpg-app/art-sources/overhaul/lovart/';
for(const direction of ['right','up']){
 const source=root+'lapras-'+direction+'-walk-alpha-v1.png';
 await sharp(source).extract({left:688,top:0,width:688,height:768}).extend({left:40,right:40,top:0,bottom:0,background:'#00000000'}).resize(1024,1024).webp({quality:95}).toFile(root+'lapras-'+direction+'-identity-reference-v2.webp');
}
await fs.writeFile(root+'lapras-keypose-reference-provenance-v2.json',JSON.stringify({accepted:false,purpose:'Identity-only primary drawing references; original whole8 alpha frame1 crop, blank padding and one uniform resize, no flipper edits or animation counted',sources:['lapras-right-walk-alpha-v1.png','lapras-up-walk-alpha-v1.png']},null,2));
