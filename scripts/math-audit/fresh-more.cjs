'use strict';
// Explicit --generate only. Requests are synthetic teacher exercises with no student data.
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'../..'), out=path.join(root,'docs/math-audit');
const jobs=[[1,'shapes','位置詞，從你的左至右排三件不同物件，問哪一件在另外兩件之間，僅文字足夠',{choice:2}],[5,'shapes','直圓柱或角柱平行底面的截面形狀，只給足夠文字',{choice:2}]];
const file=key=>path.join(out,'more-raw'+key+'.json');
const read=(key)=>fs.existsSync(file(key))?JSON.parse(fs.readFileSync(file(key),'utf8')):[];
function write(key,rows){const temp=file(key)+'.new';fs.writeFileSync(temp,JSON.stringify(rows,null,2)+'\n');fs.renameSync(temp,file(key));}
async function generate(){
 require('../../config');
 const ai=require('../../online-homework-app/lib/ai');
 fs.mkdirSync(out,{recursive:true});
 const rows=read(''),history=read('-runs');
 const list=jobs.map(([year,category,topic,counts,instrument=''],index)=>({grade:'P'+year,category,topic,counts,instrument,index:index+15})).filter(j=>!history.some(h=>h.index===j.index));
 async function worker(){
 while(list.length){
 const job=list.shift(), {index,grade,category,topic,counts,instrument}=job;
 let result;
 try{result=await ai.questions({subject:'math',grade,category,level:'normal',topic,counts,task:{instrument},passage:'',model:'qwen',reviewModel:'gemma',blindModel:'qwen'});}
 catch(e){result=e.incomplete||{complete:false,stop:e.code||'failed',pending:[]};}
 const batch=result.complete?result.questions:result.pending||[];
 batch.forEach((question,i)=>rows.push({id:"new-"+grade+'-'+category+'-'+String(index+1).padStart(2,'0')+'-'+(i+1),grade,category,topic,question,source:'AI',batchComplete:!!result.complete,verdict:'待審',reason:''}));
 history.push({...job,complete:!!result.complete,returned:batch.length,stop:result.stop,rounds:result.rounds});
 write('',rows);write('-runs',history);
 console.log('Audit',index,rows.length);
 }}
 await Promise.all([worker(),worker(),worker()]);
}
if(process.argv.includes('--generate'))generate().then(()=>process.exit()).catch(e=>{console.error(e.message);process.exit(1)});
