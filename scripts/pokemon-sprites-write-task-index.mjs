import fs from 'node:fs/promises';
const root='pokemon-rpg-app/art-sources/overhaul/lovart/';
const sources=['round-26-layer-results.json'];
for(const filename of (await fs.readdir(root)).filter(x=>/^round-\d+-.*\.json$/.test(x)).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))){
 const round=Number(filename.match(/^round-(\d+)-/)[1]);
 if(round>=27){const m=JSON.parse(await fs.readFile(root+filename,'utf8'));if(Array.isArray(m.jobs))sources.push(filename);}
}
const ids=new Set(),records=[];
function visit(v){if(!v||typeof v!=='object')return;for(const [key,x]of Object.entries(v)){if((key==='tasks'||key==='task_ids')&&Array.isArray(x)){for(const id of x)if(typeof id==='string')ids.add(id);}else visit(x);}}
for(const source of sources){
 const m=JSON.parse(await fs.readFile(root+source,'utf8'));visit(m);
 for(const j of m.jobs??[]){
  for(const [submission,result]of [['response','result'],['retrySubmission','retryResult'],['layerSubmission','layerResult'],['layerRetry','layerRetryResult'],['paddedLayerSubmission','paddedLayerResult']]){
   const handle=j[submission];if(!handle?.task_ids)continue;
   const state=handle.status==='failed'||handle.status==='moderated'?handle.status:(j[result]?.status??(source.startsWith('round-30-')&&submission==='layerRetry'?j.layerResult?.status:null)??handle.status);
   for(const id of handle.task_ids)records.push({id,source,species:j.species,direction:j.direction,stage:submission,status:state});
  }
 }
}
const index={project_id:'2utmb56plurk',updatedAt:new Date().toISOString(),providerScope:'Pokemon sprites ONLY',accepted:false,sources,task_ids:[...ids],running:records.filter(x=>x.status==='pending'),records};
await fs.writeFile(root+'pokemon-sprites-current-task-ids.json',JSON.stringify(index,null,2));
console.log(JSON.stringify({allTaskIds:ids.size,running:index.running.length,runningHandles:index.running,file:root+'pokemon-sprites-current-task-ids.json'}));

