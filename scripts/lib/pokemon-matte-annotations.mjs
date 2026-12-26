import fs from 'node:fs/promises';import path from 'node:path';import crypto from 'node:crypto';
let writeQueue=Promise.resolve();
const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
async function body(req,max){let data='';for await(const chunk of req){data+=chunk;if(Buffer.byteLength(data)>max)throw Error('Body too large');}return JSON.parse(data);}
function validMark(m,count){return m&&typeof m.id==='string'&&m.id.length<100&&Number.isInteger(m.frame)&&m.frame>=0&&m.frame<count&&Number.isInteger(m.direction)&&m.direction>=0&&m.direction<4&&['ellipse','brush'].includes(m.tool)&&Array.isArray(m.points)&&m.points.length>=1&&m.points.length<=3000&&m.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>Number.isFinite(n)&&n>=0&&n<=1));}
export async function handleMatteAnnotations(req,res,url,base){
 if(!['/api/matte-annotations','/api/matte-snapshot'].includes(url.pathname))return false;
 const origin=req.headers.origin;if(origin&&origin!==`http://${req.headers.host}`){json(res,403,{error:'Wrong origin'});return true;}
 const store=path.resolve(process.env.POKEMON_MATTE_STORE||path.join(base,'matte-annotations')),file=path.join(store,'annotations.json');
 await fs.mkdir(store,{recursive:true});
 const read=()=>fs.readFile(file,'utf8').then(JSON.parse).catch(e=>{if(e.code==='ENOENT')return{};throw e;});
 if(url.pathname==='/api/matte-annotations'&&req.method==='GET'){await writeQueue;json(res,200,await read());return true;}
 if(req.method!=='POST'){json(res,405,{error:'POST required'});return true;}
 try{
  const data=await body(req,url.pathname==='/api/matte-snapshot'?2_000_000:1_000_000);
  const inventory=JSON.parse(await fs.readFile(path.join(base,'pokemon-matte-markup/data.json'),'utf8'));
  let species,version;for(const s of inventory.species){const v=s.versions.find(v=>v.id===data.id);if(v){species=s;version=v;break;}}
  if(!version){json(res,400,{error:'Unknown version'});return true;}
  if(url.pathname==='/api/matte-snapshot'){
   if(!Number.isInteger(data.frame)||data.frame<0||data.frame>=version.frameCount||!Number.isInteger(data.direction)||data.direction<0||data.direction>3||typeof data.png!=='string'||!data.png.startsWith('data:image/png;base64,')||typeof data.revision!=='string'||data.revision.length>200){json(res,400,{error:'Invalid snapshot'});return true;}
   const png=Buffer.from(data.png.slice('data:image/png;base64,'.length),'base64');if(png.length>1_400_000||!png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))){json(res,400,{error:'Invalid PNG'});return true;}
   const key=crypto.createHash('sha256').update(`${data.id}:${data.revision}:${data.frame}:${data.direction}`).digest('hex').slice(0,24),name=`${data.id}-${key}.png`;
   await fs.mkdir(path.join(store,'snapshots'),{recursive:true});await fs.writeFile(path.join(store,'snapshots',name),png);
   json(res,200,{saved:true,path:`snapshots/${name}`});return true;
  }
  if(data.speciesId!==species.id||typeof data.note!=='string'||data.note.length>4000||!['pending','marked','clear'].includes(data.status)||!Array.isArray(data.marks)||data.marks.length>500||!data.marks.every(m=>validMark(m,version.frameCount))){json(res,400,{error:'Invalid annotation'});return true;}
  const record={id:version.id,speciesId:species.id,speciesName:species.name,revision:String(data.revision||'').slice(0,200),status:data.status,note:data.note,marks:data.marks,clientUpdatedAt:String(data.clientUpdatedAt||''),updatedAt:new Date().toISOString(),scope:'User-drawn gray-remnant locations; not automatic matte approval'};
  const operation=writeQueue.catch(()=>{}).then(async()=>{const records=await read();records[version.id]=record;await fs.writeFile(file+'.tmp',JSON.stringify(records,null,2));await fs.rename(file+'.tmp',file);});writeQueue=operation;await operation;json(res,200,{saved:true,updatedAt:record.updatedAt});
 }catch(e){json(res,e.message==='Body too large'?413:400,{error:'Could not save annotation'});}
 return true;
}
