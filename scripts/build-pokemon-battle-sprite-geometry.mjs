import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import sharp from 'sharp';
import {POKEMON_SPECIES} from '../pokemon-rpg-app/src/data/pokemon.mjs';

const geometry={};
for(const id of Object.keys(POKEMON_SPECIES)){
  const file=`pokemon-rpg-app/public/assets/pokemon/${id}.webp`,input=await fs.readFile(file);
  const {data,info}=await sharp(input).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  let left=info.width,top=info.height,right=-1,bottom=-1;
  for(let y=0;y<info.height;y++)for(let x=0;x<info.width;x++)if(data[(y*info.width+x)*4+3]>24){
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  if(right<left)throw Error('Empty battle sprite: '+id);
  geometry[id]={left:left/info.width,right:(right+1)/info.width,top:top/info.height,bottom:(bottom+1)/info.height,
    sha256:crypto.createHash('sha256').update(input).digest('hex')};
}
await fs.writeFile('pokemon-rpg-app/src/data/battleSpriteGeometry.mjs',
  '// Generated from actual battle-image alpha, not species height guesses.\n// Regenerate after replacing battle portraits. Metadata only; no art is warped.\nexport const BATTLE_SPRITE_GEOMETRY='+JSON.stringify(geometry,null,2)+';\n');
console.log('Recorded normalized visible alpha bounds for'+Object.keys(geometry).length+' current battle sprites.');
