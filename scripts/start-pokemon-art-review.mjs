import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { createPokemonInstance } from '../pokemon-rpg-app/src/data/pokemon.mjs';

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '..');
const port = Number(process.env.POKEMON_RPG_REVIEW_PORT || 3188);
const base = `http://127.0.0.1:${port}`;
const dir = await mkdtemp(path.join(tmpdir(), 'buio-art-review-'));
const db = path.join(dir, 'fixture.json');
await writeFile(db,JSON.stringify({users:[{studentid:'S001',name:'美術審核',role:'student',
  passwordhash:require('bcryptjs').hashSync('123456',4),classname:'QA',classno:1,
  language:'zh-HK',chinesegroup:'',englishgroup:'',mathgroup:''}],studentStats:[],questionLogs:[],_logId:0}));
const child = spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,
  PORT:String(port),NODE_ENV:'development',BUIO_JSON_DB_FILE:db,
  SUPABASE_DB_URL:'',DATABASE_URL:'',GOOGLE_API_KEY:'',GOOGLE_CREDENTIALS_JSON:'',GOOGLE_APPLICATION_CREDENTIALS:''},
  stdio:['ignore','pipe','pipe']});
let tail='';
child.stdout.on('data',c=>{tail=(tail+c).slice(-4000);});
child.stderr.on('data',c=>{tail=(tail+c).slice(-4000);});
process.on('SIGINT',()=>child.kill('SIGTERM'));
process.on('SIGTERM',()=>child.kill('SIGTERM'));
try {
  let ready=false;
  for(let i=0;i<100;i++) {
    try { if((await fetch(`${base}/health/live`)).ok){ready=true;break;} } catch {}
    if(child.exitCode!==null) break;
    await new Promise(r=>setTimeout(r,120));
  }
  if(!ready) throw new Error(`Review server failed: ${tail}`);
  const party=['charmander','eevee','bulbasaur'].map(id=>createPokemonInstance(id,7,{caughtZone:'dawnleaf'}));
  const save={version:1,trainer:{name:'美術審核',avatarId:'blaze',starterId:'charmander'},
    position:{x:0,z:6,facing:'down',zone:'dawnleaf'},gold:3000,
    inventory:{pokeball:20,greatball:10,potion:10,ether:10},party,box:[],followers:party.map(m=>m.uid),
    pokedex:{seen:party.map(m=>m.speciesId),caught:party.map(m=>m.speciesId)},questStage:1,badges:[],defeatedNpcs:[],storyFlags:{},
    stats:{battlesWon:0,pokemonCaught:3,playSeconds:0}};
  const res=await fetch(`${base}/api/pokemon-rpg/save`,{method:'POST',headers:{'content-type':'application/json','x-buio-preview':'1'},body:JSON.stringify({save})});
  if(!res.ok) throw new Error(`Fixture save failed: HTTP ${res.status}`);
  console.log(`ART_REVIEW_READY ${base}/pokemon-rpg/preview`);
  console.log(`Isolated temporary fixture. Server PID ${child.pid}. No production/user saves are used.`);
  await new Promise((resolve,reject)=>{child.once('exit',resolve);child.once('error',reject);});
} finally {
  child.kill('SIGTERM');
  const relative = path.relative(path.resolve(tmpdir()),path.resolve(dir));
  assert(!path.isAbsolute(relative) && !relative.startsWith('..') && path.basename(dir).startsWith('buio-art-review-'),
    'Review fixture cleanup must stay inside its explicitly created temporary directory');
  await rm(dir,{recursive:true,force:true});
}
