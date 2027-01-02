import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {handleMatteAnnotations} from './lib/pokemon-matte-annotations.mjs';
const base=path.resolve('artifacts/pokemon-rpg-art-overhaul/user-animation-review');
const manifest=JSON.parse(await fs.readFile(path.join(base,'manifest.json'),'utf8'));
const ids=new Set(manifest.species.flatMap(s=>s.versions.map(v=>v.id)));
const reviewFile=path.join(base,'reviews.json');
let reviews={};try{reviews=JSON.parse(await fs.readFile(reviewFile,'utf8'));}catch{}
let saving=Promise.resolve();
const mime={'.html':'text/html; charset=utf-8','.json':'application/json; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.png':'image/png','.webp':'image/webp','.gif':'image/gif','.mp4':'video/mp4'};
http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://127.0.0.1:3189');
    if(await handleMatteAnnotations(req,res,url,base))return;
    if(url.pathname==='/api/reviews') {
      res.setHeader('Content-Type','application/json; charset=utf-8');
      if(req.method==='GET')return res.end(JSON.stringify(reviews));
      if(req.method!=='POST'){res.writeHead(405);return res.end('{}');}
      if(req.headers.origin&&req.headers.origin!=='http://127.0.0.1:3189'){res.writeHead(403);return res.end('{}');}
      let body='';for await(const chunk of req){body+=chunk;if(body.length>20000){res.writeHead(413);return res.end('{}');}}
      const data=JSON.parse(body);
      if(!ids.has(data.id)||!['accepted','changes','pending'].includes(data.status)||typeof data.note!=='string'||data.note.length>4000){res.writeHead(400);return res.end('{}');}
      reviews[data.id]={status:data.status,note:data.note,updatedAt:new Date().toISOString(),scope:'User review of this displayed version only'};
      saving=saving.then(()=>fs.writeFile(reviewFile,JSON.stringify(reviews,null,2)));await saving;
      return res.end(JSON.stringify({saved:true}));
    }
    if(req.method!=='GET'){res.writeHead(405);return res.end();}
    const rel=decodeURIComponent(url.pathname.endsWith('/')?url.pathname.slice(1)+'index.html':url.pathname.slice(1));
    const target=path.resolve(base,rel);
    if(!target.startsWith(base+path.sep)){res.writeHead(403);return res.end();}
    const data=await fs.readFile(target);res.setHeader('Content-Type',mime[path.extname(target)]||'application/octet-stream');res.setHeader('Cache-Control','no-cache');res.end(data);
  }catch(e){res.writeHead(e.code==='ENOENT'?404:500);res.end('Request failed');}
}).listen(Number(process.env.POKEMON_REVIEW_PORT||3189),'127.0.0.1',()=>console.log('Pokemon animation review ready'));
