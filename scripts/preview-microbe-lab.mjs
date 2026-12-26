import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../exports/google-sites/microbe-lab');
const server=createServer(async(req,res)=>{try{const html=await readFile(path.join(root,'microbe-lab.html'));res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html);}catch{res.statusCode=500;res.end('Build the Microbe Lab first.');}});
server.listen(8789,'127.0.0.1',()=>console.log('Local: http://127.0.0.1:8789/'));
