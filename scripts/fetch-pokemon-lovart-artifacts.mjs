import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const manifest=JSON.parse(await fs.readFile(process.argv[2],'utf8'));
const root=path.resolve('pokemon-rpg-app/art-sources/overhaul/lovart');
const results=[];
for(let start=0;start<manifest.files.length;start+=6) {
  const group=await Promise.allSettled(manifest.files.slice(start,start+6).map(async file=>{
    if(!/^[a-z0-9-]+\.png$/.test(file.name) || !/^https:\/\/a\.lovart\.ai\/artifacts\/generator\/[A-Za-z0-9]+\.png$/.test(file.url))throw Error('Unexpected asset path');
    const out=path.resolve(root,file.name);
    if(path.dirname(out)!==root)throw Error('Asset destination escapes source directory');
    const response=await fetch(file.url);
    if(!response.ok)throw Error(`Download ${file.name}: ${response.status}`);
    const bytes=Buffer.from(await response.arrayBuffer()),metadata=await sharp(bytes).metadata();
    if(metadata.width!==file.width||metadata.height!==file.height||!metadata.hasAlpha)throw Error(`Unexpected layer geometry/alpha: ${file.name}`);
    await fs.writeFile(out+'.download',bytes);await fs.rename(out+'.download',out);
    return {name:file.name,bytes:bytes.length,width:metadata.width,height:metadata.height};
  }));
  for(const result of group){if(result.status==='fulfilled')results.push(result.value);else throw result.reason;}
  console.log(`${results.length}/${manifest.files.length} verified foreground layers saved`);
}
await fs.writeFile(path.join(root,'pikachu-layers-v2.downloads.json'),JSON.stringify(results,null,2));
