'use strict';
// Explicit --generate only. Requests are synthetic teacher exercises with no student data.
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'../..'), out=path.join(root,'docs/math-audit');
const jobs=[
 [1,'number','20以內加減，水果或玩具，兩個數，不用大於小於符號',{calc:2,choice:1,fill:1}],
 [5,'algebra','用字母 x 的簡易方程，未知量只出現一次，整數解',{calc:4}],
 [3,'measures','克作單位，讀磅，讀數不多於1000克',{tool:4},'scale'],
 [6,'data','圓形圖，三或四項，每項整數百分比，總和100，問兩項合共百分之幾',{tool:4},'chart'],
 [1,'measures','看時鐘，整時或半時，time必須為30倍數',{tool:4},'clock'],
 [1,'shapes','看圖數邊，只用三至六邊形',{tool:4},'polygon'],
 [1,'mixed','生活中以一元硬幣計算，只有兩個數相加或相減，20以內，不找贖',{calc:4}],
 [2,'number','基本乘法，乘數被乘數均為2至9，乘法表應用',{calc:2,choice:1,fill:1}],
 [2,'measures','量度鉛筆長度整厘米，step=1，不用小數',{tool:4},'ruler'],
 [2,'shapes','正方形和長方形的邊和直角。不要依賴未提供的圖片',{choice:2,multi:1,fill:1}],
 [2,'data','象形圖，每個符號代表一個，讀圖，只使用read、sum、difference',{tool:4},'chart'],
 [2,'mixed','以元為單位購物，100以內找贖，簡單加減，不用小數',{calc:4}],
 [3,'number','分數圖，均分圓形，分母2至10',{tool:4},'fraction'],
 [3,'shapes','三角形，等邊、等腰、直角三角形的性質',{choice:2,multi:1,fill:1}],
 [3,'data','棒形圖，水果、運動或閱讀，每格1，求合共或相差',{tool:4},'chart'],
 [3,'mixed','購物及分組，乘加或乘減兩步運算，整數元',{calc:4}],
 [4,'number','倍數和因數，大小比較，整數',{order:1,sort:1,multi:1,calc:1}],
 [4,'measures','長方形正方形周界或面積，厘米或平方厘米，整數',{calc:4}],
 [4,'shapes','平行四邊形、梯形、菱形、長方形和正方形的性質，不考面積',{choice:2,multi:1,match:1}],
 [4,'data','棒形圖，圖書和運動，每題只問兩項合共或比較差額',{tool:4},'chart'],
 [4,'mixed','數線上標分數，分母2至12',{tool:4},'line'],
 [5,'number','異分母分數的加減，答案用最簡分數',{calc:4}],
 [5,'measures','三角形及平行四邊形的面積，給底和相應的高',{calc:4}],
 [5,'shapes','用量角器量度角，5至175度，銳角和鈍角',{tool:4},'angle'],
 [5,'data','棒形圖，求平均數，答案為整數',{tool:4},'chart'],
 [5,'mixed','量杯讀數再換算成公升，用小數作答',{tool:4},'jug:L'],
 [6,'number','百分數，求一個數的百分之幾、商店折扣，答案為整數',{calc:4}],
 [6,'algebra','用一元一次方程解應用題，設未知量 x，整數解',{calc:4}],
 [6,'measures','速率、時間和距離，公里、每小時和小時',{calc:4}],
 [6,'shapes','軸對稱圖形和對稱軸的性質，避免無圖時要看圖',{choice:2,multi:1,fill:1}],
 [6,'mixed','折線圖按星期一至星期五數據比較差額，標籤為星期幾',{tool:4},'chart'],
 [5,'shapes','圓的基本性質，只考半徑直徑圓心，不要圓周公式、圓面積',{choice:2,fill:1,multi:1}],
 [6,'measures','量角器圖讀角度，涵蓋銳角和鈍角',{tool:4},'angle'],
 [6,'data','平均數，棒形圖，整數結果',{tool:3},'chart'],
 [6,'number','簡單百分數應用，增加或減少指定百分率後求數量，不能是折扣、利息或求原數',{calc:4}],
 [2,'shapes','長方形和正方形直角及對邊，不能考二者包含關係，不用度數',{choice:2,fill:1}],
 [5,'algebra','每題必須寫出含 x 的簡易方程 ax+b=c 或 ax-b=c，係數為整數，用逆運算求 x，附代入驗算提示',{calc:4}],
 [1,'mixed','收集玩具，以數量比較和兩數加減解答，不超過18，不用金錢、不可退位',{calc:3}],
 [4,'data','棒形圖，一小格代表10、50或100個單位，問合共或相差，使用不同類別',{tool:3},'chart'],
 [5,'data','複合棒形圖，兩組比較，數據為整千，問合共或相差',{tool:3},'chart'],
 [6,'data','折線圖，每日的數據按時間排序，橫軸用星期一至星期四，問相差',{tool:3},'chart'],
 [6,'data','圓形圖，只用50%、25%、25%，問百分比合共，改變類別',{tool:2},'chart']
];
const file=key=>path.join(out,'questions'+key+'.json');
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
 batch.forEach((question,i)=>rows.push({id:grade+'-'+category+'-'+String(index+1).padStart(2,'0')+'-'+(i+1),grade,category,topic,question,source:'AI',batchComplete:!!result.complete,verdict:'待審',reason:''}));
 history.push({...job,complete:!!result.complete,returned:batch.length,stop:result.stop,rounds:result.rounds});
 write('',rows);write('-runs',history);
 console.log('Audit',index,rows.length);
 }}
 await Promise.all([worker(),worker(),worker()]);
}
if(process.argv.includes('--generate'))generate().then(()=>process.exit()).catch(e=>{console.error(e.message);process.exit(1)});
