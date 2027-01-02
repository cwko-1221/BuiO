import fs from 'node:fs/promises';
import sharp from 'sharp';
import assert from 'node:assert/strict';
const root='pokemon-rpg-app/art-sources/overhaul/lovart/';
const m=JSON.parse(await fs.readFile(root+'round-28-seeds.json','utf8')),results=[];
for(const j of m.jobs){
 const input=root+j.species+'-painted-native-alpha-v3.png';
 try{await fs.access(input);}catch{continue;}
 const {data,info}=await sharp(input).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 let transparent=0,visible=0;for(let p=3;p<data.length;p+=4){if(data[p]<8)transparent++;if(data[p]>24)visible++;}
 assert(transparent>info.width*info.height*.05&&visible>info.width*info.height*.01,'Invalid foreground alpha '+j.species);
 const output=root+j.species+'-painted-alpha-padded-v4.png';
 await sharp(input).extend({top:64,bottom:64,left:64,right:64,background:'#00000000'}).png().toFile(output);
 await sharp(output).resize({width:512,height:512,fit:'inside'}).webp({quality:92}).toFile(root+j.species+'-painted-ref-v4.webp');
 results.push({species:j.species,input,output,width:info.width+128,height:info.height+128,method:'native foreground +64px transparent padding, no source repaint',transparentFraction:transparent/(info.width*info.height),accepted:false});
}
await fs.writeFile(root+'all20-alpha-seed-padding.json',JSON.stringify(results,null,2));console.log(JSON.stringify({ready:results.length,species:results.map(x=>x.species)}));

