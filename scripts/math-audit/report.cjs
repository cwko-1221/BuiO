'use strict';
const fs=require('node:fs'),path=require('node:path');
const dir=path.resolve(__dirname,'../../docs/math-audit');
const read=f=>JSON.parse(fs.readFileSync(path.join(dir,f+'.json'),'utf8'));
const all=read('questions'),extra=read('units'),runs=read('questions-runs');
const visual=require('../../online-homework-app/lib/math-visual');
const kept=r=>visual.suitable(r.question,r.category,r.topic,r.grade);
const units={
  "1M1": "長度和距離(一)",
  "1M2": "貨幣(一)",
  "1M3": "長度和距離(二)",
  "1M4": "時間(一)",
  "1N1": "20以內的數",
  "1N2": "基本加法和減法",
  "1N3": "100以內的數",
  "1N4": "加法和減法(一)",
  "1S1": "立體圖形(一)",
  "1S2": "平面圖形",
  "1S3": "方向和位置(一)",
  "2D1": "象形圖",
  "2M1": "長度和距離(三)",
  "2M2": "時間(二)",
  "2M3": "貨幣(二)",
  "2N1": "三位數",
  "2N2": "加法和減法(二)",
  "2N3": "基本乘法",
  "2N4": "四位數",
  "2N5": "加法和減法(三)",
  "2N6": "基本除法",
  "2S1": "立體圖形(二)",
  "2S2": "角",
  "2S3": "方向和位置(二)",
  "2S4": "四邊形(一)",
  "3D1": "棒形圖(一)",
  "3M1": "長度和距離(四)",
  "3M2": "時間(三)",
  "3M3": "容量",
  "3M4": "時間(四)",
  "3M5": "重量",
  "3N1": "五位數",
  "3N2": "乘法(一)",
  "3N3": "除法(一)",
  "3N4": "四則運算(一)",
  "3N5": "分數(一)",
  "3S1": "四邊形(二)",
  "3S2": "三角形",
  "4D1": "棒形圖(二)",
  "4M1": "周界(一)",
  "4M2": "面積(一)",
  "4N1": "乘法(二)",
  "4N2": "除法(二)",
  "4N3": "倍數和因數",
  "4N4": "公倍數和公因數",
  "4N5": "四則運算(二)",
  "4N6": "分數(二)",
  "4N7": "小數(一)",
  "4N8": "小數(二)",
  "4S1": "四邊形(三)",
  "4S2": "圖形分割和拼砌",
  "4S3": "方向和位置(三)",
  "5A1": "代數的初步認識",
  "5A2": "簡易方程(一)",
  "5D1": "棒形圖(三)",
  "5M1": "面積(二)",
  "5M2": "體積(一)",
  "5N1": "多位數",
  "5N2": "分數(三)",
  "5N3": "分數(四)",
  "5N4": "小數(三)",
  "5N5": "分數(五)",
  "5S1": "圓",
  "5S2": "立體圖形(三)",
  "6A1": "簡易方程(二)",
  "6D1": "平均數",
  "6D2": "折線圖",
  "6D3": "圓形圖",
  "6D4": "統計的應用及誤用",
  "6M1": "角(度)",
  "6M2": "體積(二)",
  "6M3": "周界(二)",
  "6M4": "速率",
  "6M5": "面積(三)",
  "6N1": "小數(四)",
  "6N2": "小數(五)",
  "6N3": "百分數(一)",
  "6N4": "百分數(二)",
  "6S1": "對稱"
};
const areas={number:'數',algebra:'代數',measures:'度量',shapes:'圖形與空間',data:'數據處理',mixed:'綜合'};
const types={calc:'計算',choice:'單選',multi:'多選',fill:'填充',sort:'分類',order:'排序',match:'配對',tool:'工具'};
const md=[],line=(...v)=>md.push('| '+v.map(x=>String(x??'').replaceAll('|','／').replace(/\n/g,' ')).join(' | ')+' |');
const heading=(...v)=>{md.push('');line(...v);line(...v.map(()=>'---'))};
const tally=(label,set)=>line(label,set.length,...['通過','改善','退修','待審'].map(v=>set.filter(x=>x.verdict===v).length));
const link='https://www.edb.gov.hk/attachment/tc/curriculum-development/kla/ma/curr/pmc2017_tc_20261125.pdf';
md.push('# 杯澳網上功課數學出題評審','','[教育局《小學數學科學習內容》]('+link+') 的數、代數、度量、圖形與空間、數據處理為課程分類。綜合為平台跨範疇分類。單位編號表示核對依據，可能是越級題應歸入的單位。','','[出題批次及模型](questions-runs.json) · [原題、選項、圖表數值及答案](questions.json) · [課程補題](units.json) · [提示實測](hints.md)','','## 生成結果','',runs.length+' 批合成情境，要求 '+runs.reduce((s,x)=>s+Object.values(x.counts).reduce((a,b)=>a+b,0),0)+' 題。含不完整批次的候選題。按題號逐項核對，保留修訂前的問題，後續批次另計。通過代表本題可用，改善代表建議編修，退修代表不宜原樣派發。結果不代表現行版本在所有新題的通過率。');
heading('分組','題數','通過','改善','退修','待審');
tally('全部',all);
for(let i=1;i<=6;i++)tally('小'+i,all.filter(r=>r.grade==='P'+i));
for(const [k,n] of Object.entries(areas))tally(n,all.filter(r=>r.category===k));
for(const [k,n] of Object.entries(types))tally(n,all.filter(r=>r.question.type===k));
for(const i of [1,2])tally('第'+i+'輪',all.filter(r=>r.round===i));
md.push('','## 出題篩選複驗','','以原候選題重播目前的篩選函式。已用這批題目調整規則，這是回歸檢查，不能估算未見新題的準確率。教師已儲存的題目不會被改寫。');
heading('原評審','保留','攔截','與通過或退修判斷不一致的題號');
for(const verdict of ['通過','改善','退修']){
 const set=all.filter(r=>r.verdict===verdict);
 line(verdict,set.filter(kept).length,set.filter(r=>!kept(r)).length,verdict==='改善'?'需編修':set.filter(r=>kept(r)!==(verdict==='通過')).map(x=>x.id).join('、')||'無');
}
md.push('','## 圖形題修訂複驗','','[六題修訂版及答案](revised.json) 由主審改寫，保留原題號作對照。');
heading('原題','修訂後','通過出題篩選','提示複驗');
const cues=read('hints').questions;
for(const r of read('revised'))line(r.original,r.question.prompt+(r.question.text||''),kept(r)?'是':'否',cues.find(c=>c.id===r.id)?.verdict||'待驗');
md.push('','## 未足額批次');
heading('批次','範疇','要求','收到','原因');
for(const r of runs.filter(r=>!r.complete))line(r.index+1,r.grade+areas[r.category],r.topic,r.returned,r.stop);
md.push('','## 教學判斷','','- 數要區分位值、運算和應用情境。因數或倍數題須直接考查整除。分數要講清同一整體。','- 代數要確保學生真正使用未知數。指定列式時，驗算數值以外也須核對方程。','- 度量以實際讀圖、選單位或計算為主。純單位換算採數值作答，讀圖與換算分步教。','- 圖形與空間要排除有多個正解的單選題，特別是正方形和長方形的包含關係。','- 數據處理以讀圖為主。核對刻度、時間順序、單位和生活情境，大數據避免套用到一班學生。','- 綜合要核對每個步驟與要求的知識點。以上判斷仍需逐題評審，程式未能排除所有語義問題。','','## 課程索引','','按單位主題索引。AI 通過欄只列明確標為通過的樣本。補題屬主審自行設計的選擇題，用於檢查提示及涵蓋缺口，不計入 AI 題目。6D4 屬選擇圖表的概念，放在綜合測試。每單位有樣本不等於全部學習重點、圖解操作及難度均已驗證。');
heading('單位','學習內容','AI 通過題號','補題與正確選項');
for(const [k,name] of Object.entries(units)){
 const u=extra.find(x=>x.curriculum===k)?.question;
 line(k,name,all.filter(x=>x.verdict==='通過'&&x.curriculum.split('、').includes(k)).map(x=>x.id).join('、')||'—',u?u.prompt+' → '+u.options[u.answer]:'—');
}
for(const v of ['退修','改善','待審','通過']){
 const rows=all.filter(r=>r.verdict===v);if(!rows.length)continue;
 md.push('','## '+v);
 heading('題號','單位','形式','題幹','判斷','評審');
 for(const x of rows.sort((a,b)=>a.id.localeCompare(b.id))){const q=x.question;line(x.id,x.curriculum,q.chartKind||q.tool||types[q.type],q.prompt+(q.text||''),x.reason,x.reviewer)}
}
fs.writeFileSync(path.join(dir,'questions.md'),md.join('\n')+'\n');
