import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import sharp from 'sharp';
const manifest=JSON.parse(await fs.readFile(process.argv[2],'utf8'));
const root=path.resolve('pokemon-rpg-app/art-sources/overhaul/lovart');
const downloads=[],errors=[];
for(let i=0;i<manifest.files.length;i+=6){
  const results=await Promise.allSettled(manifest.files.slice(i,i+6).map(async file=>{
    assert(/^[a-z0-9-]+\.(png|jpg|webp)$/.test(file.name),'Unexpected file name');
    assert(/^https:\/\/a\.lovart\.ai\/artifacts\/(generator|user)\/[A-Za-z0-9]+\.(png|jpg|webp)$/.test(file.url),'Unexpected provider URL');
    const output=path.resolve(root,file.name);assert(path.dirname(output)===root);
    try{const m=await sharp(output).metadata();if(m.width===file.width&&m.height===file.height&&(!file.alpha||m.hasAlpha))return {name:file.name,cached:true};}catch{}
    const response=await fetch(file.url);assert(response.ok,`Download ${file.name}: ${response.status}`);
    const bytes=Buffer.from(await response.arrayBuffer()),metadata=await sharp(bytes).metadata();
    assert(metadata.width===file.width&&metadata.height===file.height,'Geometry mismatch');
    if(file.alpha)assert(metadata.hasAlpha,`Expected genuine alpha: ${file.name}`);
    await fs.writeFile(output+'.download',bytes);await fs.rename(output+'.download',output);
    return {name:file.name,bytes:bytes.length,alpha:metadata.hasAlpha};
  }));
  for(const result of results){if(result.status==='rejected')errors.push(String(result.reason));else downloads.push(result.value);}
  console.log(`${downloads.length}/${manifest.files.length} downloads verified`);
}
await fs.writeFile(process.argv[2]+'.results.json',JSON.stringify({downloads,errors},null,2));
if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}
