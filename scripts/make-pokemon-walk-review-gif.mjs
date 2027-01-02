import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
// Diagnostic playback of existing drawings, no synthesized animation frames.
for(const dir of process.argv.slice(2)) {
  const files=(await fs.readdir(dir)).filter(f=>/^frame-\d+\.png$/.test(f)).sort();
  if(!files.length)throw new Error(`No packed frames in ${dir}`);
  const geometry=JSON.parse(await fs.readFile(path.join(dir,'geometry.json'),'utf8'));
  const fps=geometry.fps || 10;
  for(const [size,name] of [[256,'detail-loop.gif'],[140,'native-loop.gif']]) {
    const frames=await Promise.all(files.map(f=>sharp(path.join(dir,f)).resize(size,size).flatten({background:'#284b4b'}).png().toBuffer()));
    await sharp(frames,{join:{animated:true}}).gif({delay:Math.round(1000/fps),loop:0}).toFile(path.join(dir,name));
  }
  console.log(`${dir}: ${files.length} real frames, ${fps}fps nominal`);
}
