'use strict';
// Explicit --generate only. Requests are synthetic teacher exercises with no student data.
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'../..'), out=path.join(root,'docs/math-audit');
const jobs=[
  [
    1,
    "number",
    "校園花圃的花朵，兩數相加，和在12至18之間",
    {
      "calc": 2,
      "choice": 1
    }
  ],
  [
    1,
    "shapes",
    "三至六邊形認邊數",
    {
      "tool": 2
    },
    "polygon"
  ],
  [
    2,
    "mixed",
    "書店購買文具只買一款，付紙幣後找回多少元，價錢整數",
    {
      "calc": 3
    }
  ],
  [
    2,
    "data",
    "象形圖，各組收集貝殼數，每個圖案代表1枚，求相差",
    {
      "tool": 3
    },
    "chart"
  ],
  [
    3,
    "number",
    "等分圖形，塗出指定分數，分母5到10",
    {
      "tool": 2
    },
    "fraction"
  ],
  [
    3,
    "measures",
    "量杯讀數，毫升，整數每小格",
    {
      "tool": 3
    },
    "jug"
  ],
  [
    3,
    "mixed",
    "買數包相同單價的種子及一個花盆，乘加兩步，求總價，整數元",
    {
      "calc": 2
    }
  ],
  [
    4,
    "number",
    "因數和倍數，整除，找因數或倍數",
    {
      "multi": 2,
      "choice": 1
    }
  ],
  [
    4,
    "measures",
    "求長方形相片或海報面積，長闊是整厘米，答案平方厘米",
    {
      "calc": 3
    }
  ],
  [
    4,
    "data",
    "棒形圖，各區回收的玻璃瓶數（個），求相差",
    {
      "tool": 2
    },
    "chart"
  ],
  [
    5,
    "algebra",
    "求解方程，每題必須明列 ax+b=c 或 ax-b=c 的數字方程，x正整數且各題不同，係數為2至9",
    {
      "calc": 3
    }
  ],
  [
    5,
    "number",
    "異分母分數加減，答案最簡真分數，長度，單位米",
    {
      "calc": 2
    }
  ],
  [
    6,
    "measures",
    "看量角器讀角度，非整十度",
    {
      "tool": 2
    },
    "angle"
  ],
  [
    6,
    "data",
    "折線圖，星期一至星期五，花店每日售出花束數（束），問相差",
    {
      "tool": 2
    },
    "chart"
  ],
  [
    6,
    "mixed",
    "兩段單車路程的總距離，分段給定每小時速率和時數，速度為整數",
    {
      "calc": 2
    }
  ]
];
const file=key=>path.join(out,'fresh-raw'+key+'.json');
const read=(key)=>fs.existsSync(file(key))?JSON.parse(fs.readFileSync(file(key),'utf8')):[];
function write(key,rows){const temp=file(key)+'.new';fs.writeFileSync(temp,JSON.stringify(rows,null,2)+'\n');fs.renameSync(temp,file(key));}
async function generate(){
 require('../../config');
 const ai=require('../../online-homework-app/lib/ai');
 fs.mkdirSync(out,{recursive:true});
 const rows=read(''),history=read('-runs');
 const list=jobs.map(([year,category,topic,counts,instrument=''],index)=>({grade:'P'+year,category,topic,counts,instrument,index})).filter(j=>!history.some(h=>h.index===j.index));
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
