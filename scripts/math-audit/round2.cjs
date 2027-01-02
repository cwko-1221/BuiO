'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const dir=path.resolve(__dirname,'../../docs/math-audit');
const read=name=>JSON.parse(fs.readFileSync(path.join(dir,name+'.json'),'utf8'));
const repair=read('repair'),fresh=read('fresh'),all=[...repair,...fresh];
const before=read('questions').filter(r=>r.verdict!=='通過');
const judged=read('question-check'),hints=read('hints-round2');
const names={number:'數',algebra:'代數',measures:'度量',shapes:'圖形與空間',data:'數據處理',mixed:'綜合'};
assert.equal(before.length,70);
assert.deepEqual(repair.map(r=>r.original).sort(),before.map(r=>r.id).sort());
assert.equal(new Set(all.map(r=>r.id)).size,109);
assert.equal(hints.questions.length,all.length);
const out=['# 杯澳數學功課逐題複驗','','[出題與判分評審](question-check.md) · [學生頁提示評審](hints-round2.md) · [修訂題](repair.json) · [新題](fresh.json)','','上輪 40 題需改善和 30 題退修均保留原題編號。新一輪 AI 產出 41 題，兩道數邊題與前批重複，由新生成的位置題替補。下表只計算定稿。','','每題分別核對出題評語、判分和手機版實際提示。首次、再按及判錯後均有操作紀錄。本批均為本機示範，判錯後重播相同步驟。評審通過僅適用於這批題目。'];
const table=(...a)=>out.push('| '+a.map(x=>String(x).replaceAll('|','／').replace(/\n/g,' ')).join(' | ')+' |');
const heading=(...a)=>{out.push('');table(...a);table(...a.map(()=>'---'))};
heading('範疇','修訂題','新題','兩項通過');
for(const [k,n] of Object.entries(names))table(n,...[repair,fresh,all].map(rows=>rows.filter(r=>r.category===k).length));
for(const [batch,set] of [['repair',repair],['fresh',fresh]]){
 out.push('',batch==='repair'?'## 70 題修訂對照':'## 39 題新題定稿');
 heading('題號','課程','原評語','定稿題目','驗算','首次提示');
 for(const r of set.slice().sort((a,b)=>a.id.localeCompare(b.id))){
 const q=judged.find(j=>j.id===r.id&&j.batch===batch),h=hints.questions.find(j=>j.id===r.id);
 const fixture=crypto.createHash('sha256').update(JSON.stringify([r.id,r.grade,r.category,r.question])).digest('hex').slice(0,18);
 assert.equal(h.fixture,fixture,r.id);
 assert.equal(q.verdict,'通過',r.id);
 assert.equal(h.verdict,'通過',r.id);
 for(const stage of ['初次','再按','判錯後'])assert.ok(h.runs.some(u=>u.stage===stage&&u.steps.length),r.id);
 const old=batch==='repair'?before.find(j=>j.id===r.original):judged.find(j=>j.id===r.id&&j.batch!==batch);
 table(r.id,r.grade+' '+q.curriculum,old.verdict+' · '+old.reason,[r.question.title,r.question.prompt,r.question.text].filter(Boolean).join(' '),q.reason,h.runs[0].steps.map(s=>[s.caption,s.formula].filter(Boolean).join(' ')).join(' → '));
 }
}
fs.writeFileSync(path.join(dir,'round2.md'),out.join('\n')+'\n');
console.log('verified',all.length);
