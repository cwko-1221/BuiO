import { MicrobeSimulation, DURATION, RECIPE } from './simulation.js';
import { MicrobeScene } from './scene.js';

const observationImage = new URL('./assets/dough-comparison.webp', import.meta.url).href;
const $=s=>document.querySelector(s);
const storage={get(k){try{return localStorage.getItem(k);}catch{return null;}},set(k,v){try{localStorage.setItem(k,v);}catch{}}};
const settings={language:storage.get('microbe-language')==='en'?'en':'zh',speed:60,sound:false,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches};
const b=(zh,en)=>settings.language==='en'?en:zh;
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sim=new MicrobeSimulation();
let phase='loading',chapterTarget=null,chapterRemaining=0,selected='A',prediction=null,temperaturePrediction=null;
let paused=false,scene=null,dialogType=null,answer=null,analysisStep=0,analysisChoice=null,analysisAnswers=[];
let toastTimer,last=performance.now(),uiClock=0,audio=null,section=false,bootError=false,sourceClickBlock=0,sourceKey=null;
const flowHistory=[];
const ingredientNames={flour:['麵粉','Flour'],water:['水','Water'],sugar:['糖','Sugar'],yeast:['食用酵母','Baker’s yeast']};
const groupColors=['#5685a3','#b58c47','#7a9680'];
const name=id=>ingredientNames[id][settings.language==='en'?1:0];
const title=()=>b('看不見的麵包師','The invisible breadmaker');
const brand=()=>b('微生物研究所','Microbe Lab');
const roundName=()=>sim.round==='yeast'?b('實驗一 · 酵母的作用','Experiment 1 · The role of yeast'):b('實驗二 · 溫度的影響','Experiment 2 · The effect of temperature');
const time=s=>`${Math.floor(s/60).toString().padStart(2,'0')}:${Math.floor(s%60).toString().padStart(2,'0')}`;
function beep(){if(!settings.sound)return;try{audio ||= new (window.AudioContext||window.webkitAudioContext)();audio.resume();const o=audio.createOscillator(),g=audio.createGain();o.connect(g);g.connect(globalThis.BuiSound?.bus(audio.destination, 'effects') ?? audio.destination);o.frequency.value=620;g.gain.setValueAtTime(.025,audio.currentTime);g.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+.13);o.start();o.stop(audio.currentTime+.14);}catch{}}
function toast(s){clearTimeout(toastTimer);$('#toast').textContent=s;$('#toast').classList.add('visible');toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),4000);}
function shell(content,cls=''){return `<div class="stage-shell ${cls}"><div class="stage-eyebrow">MICROBE LAB <span>/</span> ${title()}</div>${content}</div>`;}
function footer(content,label=''){return `<div class="stage-footer"><span>${label}</span>${content}</div>`;}
function primary(action,label,disabled=false){return `<button class="primary" data-action="${action}" ${disabled?'disabled':''}>${label} →</button>`;}
function options(values,attr,current){return `<div class="prediction-options">${values.map((v,i)=>`<button class="prediction-option" ${attr}="${i}" aria-pressed="${current===i}"><span class="option-letter">${String.fromCharCode(65+i)}</span><span>${v}</span></button>`).join('')}</div>`;}
function enterChapter(target){phase='chapter';chapterTarget=target;chapterRemaining=settings.reduced?900:1900;stage();}
function advanceChapter(){if(phase!=='chapter'||dialogType)return;phase=chapterTarget;chapterTarget=null;stage();}
function scoopAmount(t){const total=RECIPE[t.loaded];return `${Math.floor(total*t.loadFraction*100)/100} / ${total} g`;}
function scoopShortfall(t){
  const grams=Math.ceil(RECIPE[t.loaded]*(1-t.loadFraction)*100)/100;
  return b(`還差 ${grams} g，拖回${name(t.loaded)}碗補滿`,`Add ${grams} g more from the ${name(t.loaded).toLowerCase()} bowl`);
}
function toolStatus(t){
  if(sim.running||sim.done)return b('配方已完成 · 觀察酵母的作用','Samples prepared · observe the effect of yeast');
  if(t.scooping){
    const stage=t.scooping.stage;
    if(stage==='full')return b(`已舀滿 ${scoopAmount(t)} · 拖到杯口放手倒入`,`Scoop full ${scoopAmount(t)} · drag to a rim and release`);
    if(stage==='lift')return b('已舀滿，正在提起量勺','Scoop full, lifting');
    if(!t.loaded)return b('量勺正靠近材料','Scoop approaching the bowl');
    return b(`正在舀取 ${scoopAmount(t)}`,`Scooping ${scoopAmount(t)}`);
  }
  if(t.busy)return t.action==='pour'?b('正在傾倒 · 留意杯內材料的變化','Pouring · watch the ingredients inside the beaker'):b('攪拌中 · 粉團正逐漸融合','Stirring · the flour clumps are coming together');
  if(t.loaded&&t.loadFraction<1&&(t.dragging==='spoon'||t.active==='spoon'))return `${scoopAmount(t)} · ${scoopShortfall(t)}`;
  if(t.pourPreview?.capture>.85)return b('已對準杯口 · 放手才會倒入；仍可拖走','Aligned with the rim · release to pour, or drag away');
  if(t.active==='jug')return b('量壺：移到容器上方，倒入 30 mL 清水','Jug: move above a beaker to pour 30 mL of water');
  if(t.active==='stirrer')return b('攪拌棒：伸入杯內，按住工具畫圈攪拌','Rod: place it in the beaker, hold and trace circles');
  if(t.loaded)return `${b('已舀滿','Scoop full')} ${name(t.loaded)} · ${scoopAmount(t)} · ${b('拖到杯口放手倒入','drag to a rim and release')}`;
  return b('把量勺拖入材料碗，舀滿後會自動提起','Drag the scoop into a bowl. It fills and lifts automatically');
}
function toolIssue(key){if(key==='scoopShort'){toast(scoopShortfall(scene.bench.state()));return;}if(key==='sequence'){toast(b(`先完成容器 ${sim.activeId()} 的配料、攪拌，並放上溫控座。`,`Finish preparing and stirring beaker ${sim.activeId()}, then place it on its station first.`));return;}const messages={emptySpoon:['先在原本的材料碗補滿並倒入，或選「放回工具」清空量勺。','Top up at the original bowl before pouring, or use Put tools down to empty the scoop.'],control:['A 是不加入酵母的對照組。','A is the control without yeast.'],alreadyAdded:['這份材料已經加入，保持各組分量相同。','This ingredient is already added. Keep the portions equal.'],cannotAdd:['這杯已準備完成，請選另一個容器。','This sample is already prepared. Choose another beaker.'],scoopFirst:['先用量勺在材料碗舀取，或選量壺倒水。','Scoop from a bowl first, or select the water jug.'],needRecipe:['先加入清單上的材料，再用攪拌棒混合。','Add the required ingredients before stirring.'],dragToScoop:['把量勺拖入材料碗，量勺會自動舀滿並提起。','Drag the scoop into a bowl. It will fill and lift automatically.'],alignFirst:['把工具移近杯口，對準後放手才倒入。','Move the tool to the beaker rim and release when aligned to pour.']};const m=messages[key];if(m)toast(b(...m));}
function selectSample(id){if(!sim.canOperate(id)){toolIssue('sequence');return false;}selected=id;refresh();return true;}
function chrome(){
  document.documentElement.lang=settings.language==='en'?'en':'zh-Hant';document.title=`${title()}｜${brand()}`;
  document.body.classList.toggle('reduced-motion',settings.reduced);if(scene)scene.reduced=settings.reduced;
  $('#brandName').textContent=brand();$('#experimentTitle').textContent=title();$('#bootTitle').textContent=brand();
  $('#bootMessage').textContent=bootError?b('3D 畫面未能啟動。請重試，或檢查瀏覽器是否支援 WebGL。','The 3D view could not start. Retry or check WebGL support.'):b('正在準備酵母與觀察器材…','Preparing yeast and observation equipment…');
  $('#bootProgress').setAttribute('aria-label',b('載入進度','Loading progress'));
  const labels={notesButton:b('我的實驗記錄','My experiment records'),helpButton:b('操作及科學說明','Controls and science notes'),settingsButton:b('設定','Settings'),cameraButton:b('重設視角','Reset camera'),pauseButton:paused?b('繼續','Resume'):b('暫停','Pause')};
  for(const [id,label]of Object.entries(labels)){const e=$('#'+id);e.title=label;e.setAttribute('aria-label',label);}
  $('#labCanvas').setAttribute('aria-label',b('互動 3D 實驗桌：使用量勺舀粉、量壺倒水、攪拌棒在杯內畫圈。亦可點選材料標籤及工具按鈕操作。','Interactive 3D bench: scoop with the spoon, pour with the jug and stir in circles with the rod. Source labels and tool buttons provide equivalent actions.'));
  $('#world').setAttribute('aria-label',title());$('#ingredientDock').setAttribute('aria-label',b('實驗工具','Experiment tools'));
  $('#toolChoices').innerHTML=[['spoon',b('量勺','Scoop'),b('舀取材料','Scoop ingredients')],['jug',b('量壺','Water jug'),b('倒入清水','Pour water')],['stirrer',b('攪拌棒','Stirring rod'),b('杯內畫圈','Stir in circles')],['rest',b('放回工具','Put tools down'),'']].map(([id,label,hint])=>`<button class="tool-choice" data-tool="${id}" aria-pressed="false"><span>${label}</span>${hint?`<small>${hint}</small>`:''}</button>`).join('');
  $('#dockHint').textContent=b('先完成 A，再做 B。量勺進入材料碗後會自動舀滿並提起。','Finish A before B. Drag the scoop into a bowl to fill and lift it automatically.');
  $('#labels').innerHTML=sim.samples.map((s,i)=>`<button class="scene-label" data-sample="${s.id}" data-temperature="${s.temperature}">${b('容器','Beaker')} ${s.id}</button><div class="scene-label station-label" data-station="${i}">${s.id} · ${s.temperature} °C</div>`).join('')+Object.keys(RECIPE).map(id=>`<button class="scene-label source-label" data-source="${id}"><span>${name(id)}</span><small>${RECIPE[id]} ${id==='water'?'mL':'g'}</small></button>`).join('');
  $('#analyseButton').textContent=b('分析與反思','Analyse & reflect');$('#volumeLabel').textContent=b('相對體積 · 起始 = 100','Relative volume · start = 100');
  $('#mixButton').textContent=b('用棒攪拌','Stir with rod');$('#placeButton').textContent=b('放入溫控座','Place on station');$('#mixLabel').textContent=b('混合程度','Mixing progress');
  $('#sectionButton').textContent=section?b('✓ 剖面觀察','✓ Cross-section'):b('剖面觀察','Cross-section');$('#microButton').textContent=b('微觀示意','Micro view');
  $('#timerLabel').textContent=b('同步觀察時間','Shared observation time');$('#startButton').textContent=b('開始同步觀察','Start together');$('#recordButton').textContent=b('記錄觀察','Record observations');$('#retryButton').textContent=b('換新樣本重做','Repeat with fresh samples');
  refresh();
}
function refresh(){
  const s=sim.sample(selected);if(!s)return;const tools=scene?.bench.state()??{active:'spoon',loaded:null,busy:false},locked=tools.busy||sim.running||sim.done;
  $('#completionCount').textContent=`${Object.keys(sim.records).length} / 2`;
  $('#roundLabel').textContent=roundName();$('#sampleName').textContent=`${b('麵糰','Dough')} ${selected}`;$('#sampleIndex').textContent=selected;
  $('#volumeLabel').textContent=s.mixed?b('相對體積 · 起始 = 100','Relative volume · start = 100'):b('親手準備配方','Prepare your sample');
  $('#volumeValue').innerHTML=s.mixed?`100<small>→ ${s.volume.toFixed(0)}</small>`:b('配料中','Preparing');
  $('#conditionLabel').textContent=`${s.temperature} °C · ${s.needsYeast?b('加入酵母','With yeast'):b('不加酵母','Without yeast')}`;
  $('#recipeList').innerHTML=Object.keys(RECIPE).map(id=>{const complete=s.ingredients[id]>=RECIPE[id]-.0001;return `<div class="recipe-item ${complete?'added':''}"><span>${complete?'✓':s.ingredients[id]>0?'◐':'○'} ${name(id)}</span><b>${id==='yeast'&&!s.needsYeast?b('不加入','None'):Number(s.ingredients[id].toFixed(2))+' / '+RECIPE[id]+' '+(id==='water'?'mL':'g')}</b></div>`;}).join('');
  $('#mixButton').disabled=!sim.canMix(selected)||locked;$('#placeButton').disabled=!s.mixed||s.placed||locked;
  $('#startButton').disabled=!sim.ready()||locked;$('#startButton').hidden=sim.done;$('#recordButton').hidden=!sim.done;
  $('#retryButton').disabled=sim.running||tools.busy;$('#analyseButton').disabled=!sim.canAnalyse();
  $('#mixPercent').textContent=Math.round((s.mixProgress||0)*100)+'%';$('#mixFill').style.width=((s.mixProgress||0)*100)+'%';
  $('#timerValue').textContent=`${time(sim.elapsed)} / 30:00`;$('#timeFill').style.width=`${sim.elapsed/DURATION*100}%`;
  $('#pauseButton').disabled=!sim.running;$('#pauseButton').textContent=paused?'▶':'Ⅱ';$('#pauseButton').setAttribute('aria-label',paused?b('繼續','Resume'):b('暫停','Pause'));
  $('#modelBadge').textContent=`${b('教學模擬 · 縮時','Teaching model · time-lapse')} ×${settings.speed}`;
  $('#missionText').textContent=sim.done?b('觀察已完成，請比較結果並記錄。','Observation complete. Compare and record your findings.'):sim.running?b('留意相同時間內，各組麵糰的體積變化。','Compare the dough volumes over the same time.'):sim.activeId()?b(`先完成容器 ${sim.activeId()}：舀取 → 倒水 → 攪拌 → 放上溫控座`,`Finish beaker ${sim.activeId()}: scoop → pour water → stir → place on its station`):b('各組已準備好，可以同步觀察。','All samples are ready to start together.');
  $('#sampleHint').textContent=s.placed?b('已就位。各組會在同一時間開始觀察。','Ready on its station. All samples start together.'):s.mixed?b('把容器拖到同字母的溫控座，或按「放入溫控座」。','Drag to the station with the same letter, or use the placement button.'):b('兩組的基礎配方相同。只改變本輪要研究的條件。','Keep the base recipe the same. Change only the condition under investigation.');
  document.querySelectorAll('[data-sample]').forEach(e=>{const available=sim.canOperate(e.dataset.sample);e.classList.toggle('selected',e.dataset.sample===selected);e.disabled=!available||tools.busy;e.textContent=(available?'':'🔒 ')+b('容器','Beaker')+' '+e.dataset.sample;e.title=available?'':b(`先完成容器 ${sim.activeId()}`,`Finish beaker ${sim.activeId()} first`);});
  document.querySelectorAll('[data-tool]').forEach(e=>{e.setAttribute('aria-pressed',e.dataset.tool===tools.active);e.disabled=locked;});
  document.querySelectorAll('[data-source]').forEach(e=>{e.disabled=locked||sim.samples.every(sample=>sample.mixed);});
  const status=toolStatus(tools);if($('#toolStatus').textContent!==status)$('#toolStatus').textContent=status;
  if(scene){scene.selected=selected;scene.section=section;}
}
function stage(){
  if(phase!=='lab')$('#toast').classList.remove('visible');
  const beat=phase==='chapter'?`chapter-${chapterTarget}`:phase;if(flowHistory.at(-1)!==beat)flowHistory.push(beat);
  $('#stage').dataset.kind=phase;$('#stage').dataset.slide=beat;$('#stage').hidden=phase==='lab';$('#laboratory').inert=phase!=='lab';
  $('#notesButton').disabled=phase==='loading';if(scene)scene.controls.enabled=phase==='lab'&&!dialogType;
  const e=$('#stageContent');if(phase==='loading'){e.replaceChildren();return;}if(phase==='lab'){refresh();return;}
  if(phase==='chapter'){
    const p=chapterTarget==='observe'?[b('第一步','STEP 1'),b('觀察','Observe'),b('從變化中，找出值得研究的問題。','Notice a change. Find a question worth investigating.')]:chapterTarget==='hypothesis'?[b('第二步','STEP 2'),b('假說','Hypothesis'),b('先預測，再用證據檢查想法。','Make a prediction, then check it against evidence.')]:[b('第四步','STEP 4'),b('分析與反思','Analyse & reflect'),b('讓你的實驗記錄，成為解釋的依據。','Use your experiment records to explain what happened.')];
    e.innerHTML=`<div class="chapter-card" role="button" tabindex="0"><span class="chapter-step">${p[0]}</span><h2>${p[1]}</h2><p>${p[2]}</p></div>`;return;
  }
  if(phase==='observe'){
    e.innerHTML=shell(`<h2>${b('同樣是麵糰，為甚麼不一樣？','Same dough. Why the difference?')}</h2><div class="observation-grid"><figure class="observation-figure"><img src="${observationImage}" alt="${b('示意圖：兩個相同容器，一份麵糰較低，另一份明顯脹大。','Illustration: identical containers, one with low dough and one with risen dough.')}"/><figcaption class="captions"><span>${b('沒有明顯脹大','Little visible rise')}</span><span>${b('明顯脹大','Noticeable rise')}</span></figcaption><p class="image-credit">${b('AI 生成觀察示意圖 · 非實測照片','AI-generated observation illustration · not an experimental photograph')}</p></figure><div class="observation-copy"><p>${b('麵包店收到同樣分量的兩份麵糰。經過相同時間，一份脹大，另一份卻沒有明顯變化。','A bakery starts with equal amounts of dough. After the same time, one has risen while the other shows little change.')}</p><div class="wonder">${b('看一看高度和內部的小孔，你發現了甚麼？','Look at the height and small holes. What do you notice?')}</div></div></div>${footer(primary('wonder',b('提出問題','Ask a question')),b('第一步 · 觀察','Step 1 · Observe'))}`);return;
  }
  if(phase==='wonder'){
    e.innerHTML=shell(`<h2>${b('今天要解開的問題','Our question')}</h2><div class="standalone-wonder">${b('是甚麼令麵糰脹大？<br>環境的溫度又會帶來甚麼影響？','What makes dough rise?<br>How might temperature affect the change?')}</div><p class="stage-lead">${b('先比較有沒有酵母，再比較溫度。每次只改變一個因素。','First compare dough with and without yeast. Then compare temperatures. Change one factor at a time.')}</p>${footer(primary('hypothesis',b('提出假說','Make a hypothesis')))}`,'question-shell');return;
  }
  if(phase==='hypothesis'){
    e.innerHTML=shell(`<h2>${b('如果其他條件相同，我認為……','If the other conditions are the same, I predict…')}</h2><p class="stage-lead">${b('加入酵母的麵糰，經過相同時間後會：','After the same time, dough with yeast will:')}</p>${options([b('脹大較多','Rise more'),b('脹大程度差不多','Rise about the same'),b('脹大較少','Rise less')],'data-prediction',prediction)}${footer(primary('begin',b('進入實驗','Enter the laboratory'),prediction===null),b('第二步 · 假說','Step 2 · Hypothesis'))}`,'hypothesis-shell');return;
  }
  if(phase==='analysis'){renderAnalysis();return;}
  if(phase==='complete'){
    e.innerHTML=shell(`<div class="success-orbit">✓</div><h2>${b('你讓看不見的作用，留下了證據。','You found evidence of an invisible process.')}</h2><p class="stage-lead">${b('酵母屬於真菌。它利用糖進行發酵時產生氣體，讓麵糰膨脹。你的兩輪比較也顯示，在本次模型條件下，溫度影響了膨脹的快慢。','Yeast is a fungus. As it ferments sugar, it produces gas that helps dough rise. Your comparisons also show that temperature affects the rate of rise under this model’s conditions.')}</p><div class="report-highlights"><span>✓ ${b('完成公平比較','Fair comparisons')}</span><span>✓ ${b('記錄兩輪證據','Two rounds of evidence')}</span><span>✓ ${b('修正與解釋','Reflect and explain')}</span></div>${footer(`<div class="final-actions"><button data-action="report" class="primary">${b('查看我的研究報告','View my research report')}</button><button data-action="return-lab">${b('返回實驗桌','Return to the bench')}</button></div>`,b('研究完成','Investigation complete'))}`,'success-shell');return;
  }
  if(phase==='error')e.innerHTML=shell(`<h2>${b('未能開啟 3D 實驗','The 3D experiment could not start')}</h2><p class="stage-lead">${b('請重新載入；如仍未能開啟，請啟用瀏覽器硬件加速，或改用支援 WebGL 的瀏覽器。','Reload the page. If the problem continues, enable browser hardware acceleration or use a WebGL-capable browser.')}</p>${primary('reload',b('重新載入','Reload'))}`);
  $('#stage').scrollTop=0;
}
function graph(record){
  const width=560,height=180,left=42,right=15,top=15,bottom=30,x=t=>left+t/DURATION*(width-left-right),y=v=>height-bottom-(v-100)/140*(height-top-bottom);
  return `<svg class="volume-graph" viewBox="0 0 ${width} ${height}" role="img" aria-label="${b('相對體積隨時間變化曲線；數值見下表','Relative volume over time; values are given in the table below')}">${[100,150,200].map(v=>`<line x1="${left}" y1="${y(v)}" x2="${width-right}" y2="${y(v)}" stroke="#dce3e4"/><text x="${left-7}" y="${y(v)+4}" text-anchor="end">${v}</text>`).join('')}${[0,15,30].map(m=>`<text x="${x(m*60)}" y="${height-9}" text-anchor="middle">${m} ${b('分','min')}</text>`).join('')}${record.samples.map((s,i)=>`<polyline fill="none" stroke="${groupColors[i]}" stroke-width="3" points="${record.history.map(h=>`${x(h.time)},${y(h.volumes[i])}`).join(' ')}"/><text x="${x(DURATION)-6}" y="${y(s.volume)-6}" fill="${groupColors[i]}" text-anchor="end">${s.id}</text>`).join('')}</svg>`;
}
function evidence(record){return `<div class="evidence-block">${graph(record)}<div class="table-scroll"><table><thead><tr><th>${b('組別','Group')}</th><th>${b('酵母','Yeast')}</th><th>°C</th><th>${b('起始','Start')}</th><th>${b('30 分鐘後','After 30 min')}</th><th>${b('增加','Increase')}</th></tr></thead><tbody>${record.samples.map((s,i)=>`<tr><th><span class="group-dot" style="background:${groupColors[i]}"></span>${s.id}</th><td>${s.needsYeast?b('有','Yes'):b('無','No')}</td><td>${s.temperature}</td><td>100</td><td>${s.volume.toFixed(0)}</td><td>+${(s.volume-100).toFixed(0)}</td></tr>`).join('')}</tbody></table></div><p class="science-note">${b('相對體積：各組起始設為 100。以上為教學模型結果，並非實測數據。','Relative volume: every sample starts at 100. These are teaching-model results, not measured experimental data.')}</p></div>`;}
const quiz=()=>[
  {q:b('哪個解釋得到第一輪證據支持？','Which explanation is supported by Experiment 1?'),choices:[b('加入酵母的一組膨脹較多，支持酵母活動與膨脹有關。','The sample with yeast rose more, supporting a link between yeast activity and rising.'),b('只要有麵粉和水，就一定會同樣脹大。','Flour and water always produce the same rise.'),b('B 容器比較大，所以麵糰看起來較大。','Container B was larger, so its dough looked larger.')],correct:0,why:b('A、B 使用相同基礎配方、溫度和時間，只有是否加入酵母不同。','A and B had the same base recipe, temperature and time. Only the presence of yeast differed.')},
  {q:b('第二輪可以得出甚麼結論？','What can we conclude from Experiment 2?'),choices:[b('任何溫度下，酵母都會以相同速度活動。','Yeast always acts at the same rate at every temperature.'),b('在本次比較條件下，溫暖組在相同時間內膨脹較多。','Under the conditions compared here, the warm sample rose more in the same time.'),b('溫度越高一定越好，沒有上限。','Higher temperatures are always better, without limit.')],correct:1,why:b('結論只適用於本次比較的溫度和模型條件，不能推論無限加熱會更好。','The conclusion applies to the tested temperatures and model conditions. It does not imply that unlimited heating helps.')},
  {q:b('麵糰體積變成兩倍，能證明酵母數量也變成兩倍嗎？','If dough doubles in volume, does that prove the number of yeast cells doubled?'),choices:[b('能，麵糰體積就是酵母數量。','Yes. Dough volume is the yeast count.'),b('不能，因為所有氣孔都是酵母細胞。','No, because every hole is a yeast cell.'),b('不能，體積變化與氣體有關，不能直接當成酵母數量。','No. Volume changes involve gas and cannot be used directly as a yeast count.')],correct:2,why:b('本實驗量度的是麵糰的相對體積，沒有量度細胞數量。看到氣孔也不能單靠外觀判斷氣體種類。','This investigation tracks relative dough volume, not cell counts. The appearance of bubbles alone also cannot identify the gas.')},

];
function renderAnalysis(){
  if(!sim.canAnalyse()){phase='lab';stage();return;}
  const e=$('#stageContent');
  const q=quiz()[analysisStep],correct=analysisChoice===q.correct,record=analysisStep===0?sim.records.yeast:analysisStep===1?sim.records.temperature:null;
  e.innerHTML=shell(`<span class="eyebrow">${b('分析與反思','ANALYSE & REFLECT')} · ${(analysisStep+1)+' / '+quiz().length}</span><h2>${q.q}</h2>${record?evidence(record):''}${options(q.choices,'data-analysis-choice',analysisChoice)}${analysisChoice!==null?`<p class="answer-feedback ${correct?'correct':'incorrect'}" role="status">${correct?'✓ '+q.why:b('再看看證據，修正你的解釋。','Look at the evidence again and revise your explanation.')}</p>`:''}${footer(primary('analysis-next',analysisStep===quiz().length-1?b('完成研究','Complete investigation'):b('下一步','Next'),!correct))}`,'analysis-shell');
}
function openDialog(type){dialogType=type;renderDialog();if(!$('#dialog').open)$('#dialog').showModal();if(scene)scene.controls.enabled=false;}
function closeDialog(){if(dialogType==='temperaturePrediction'&&temperaturePrediction===null)return;dialogType=null;$('#dialog').close();if(scene)scene.controls.enabled=phase==='lab';last=performance.now();}
function dialogShell(heading,content){return `<div class="dialog-header"><h2>${heading}</h2><button class="icon-button" data-action="close" aria-label="${b('關閉','Close')}">×</button></div>${content}`;}
function renderDialog(){
  let heading='',content='';
  if(dialogType==='settings'){
    heading=b('設定','Settings');content=`<label class="setting-row">${b('語言','Language')}<select id="languageSelect"><option value="zh" ${settings.language==='zh'?'selected':''}>繁體中文</option><option value="en" ${settings.language==='en'?'selected':''}>English</option></select></label><label class="setting-row">${b('縮時速度','Time-lapse speed')}<select id="speedSelect">${[30,60,120].map(n=>`<option value="${n}" ${settings.speed===n?'selected':''}>×${n}</option>`).join('')}</select></label><label class="setting-row">${b('提示音','Sound')}<input id="soundToggle" type="checkbox" ${settings.sound?'checked':''}></label><label class="setting-row">${b('減少動態效果','Reduce motion')}<input id="motionToggle" type="checkbox" ${settings.reduced?'checked':''}></label><p class="science-note">${b('切換語言保留實驗進度。開啟視窗、暫停或離開分頁時，觀察計時會暫停。','Switching language preserves your investigation. The observation clock pauses while a dialog is open, while paused, or while this tab is hidden.')}</p>`;
  }else if(dialogType==='help'){
    heading=b('操作及科學說明','Controls and science notes');content=`<div class="dialog-copy"><p>${b('1. 把量勺拖入材料碗，它會由右向左舀滿一勺，再自動提起。手機也可點材料標籤，鍵盤可聚焦標籤並按 Enter／空白鍵。','1. Drag the scoop into a bowl. It fills from right to left and then lifts automatically. You can also tap a source label, or focus it and press Enter or Space.')}</p><p>${b('2. 拖動量壺移近杯口，會逐漸調整角度；途中仍可拖開，對準後放手才倒入。加入配方所需材料後，拿起攪拌棒，在杯內按住畫圈；也可按「用棒攪拌」。混合均勻後移到同字母的溫控座；完成 A 的配料、攪拌和放置後才解鎖 B，有 C 時亦按次序進行。','2. Drag the jug towards the beaker rim. It gradually aligns and tilts; you can still pull away. Release when aligned to pour. Add the required ingredients, then hold the rod inside a beaker and trace circles, or choose Stir with rod. Move the mixed sample to its matching station. Finish preparing, stirring and placing A before B unlocks, then continue to C if present.')}</p><p>${b('3. 拖動空白位置轉動視角，捲動縮放。工具會舀起、傾倒及攪拌，配方清單與混合進度會同步更新。Tab／Enter 可操作按鈕，M 用棒攪拌、P 放置、空白鍵暫停。','3. Drag empty space to orbit and scroll to zoom. The tools scoop, pour and stir while the recipe and mixing progress update. Use Tab and Enter for buttons, M to stir, P to place and Space to pause.')}</p><p>${b('酵母屬於真菌，利用糖發酵可產生二氧化碳，氣體被麵糰留住而使它膨脹。看到氣孔本身不等於已鑑定氣體種類。','Yeast is a fungus. It can ferment sugar and produce carbon dioxide, which is retained in dough and helps it rise. Visible holes alone do not identify the gas.')}</p></div><p class="science-note">${b('定性教學模型：相對體積、30 分鐘及溫度反應均為示意，並非實測數據、最佳發酵條件或食品製作指引。不培養未知微生物。','Qualitative teaching model: relative volumes, the 30-minute period and temperature responses are illustrative, not empirical data, optimal fermentation conditions or food preparation instructions. No unknown microbes are cultured.')}</p><p class="source-links"><a href="https://psresource.edb.edcity.hk/exploration-activity/why-shall-we-add-yeast-when-baking/" target="_blank" rel="noopener">${b('教育局：酵母探究','Education Bureau: yeast inquiry')}</a></p>`;
  }else if(dialogType==='record'){
    heading=b('觀察記錄','Record an observation');const expected=sim.round==='yeast'?'B':'C';
    content=`<p class="dialog-copy">${b('經過相同的 30 分鐘，哪組麵糰的體積增加最多？','After the same 30 minutes, which sample increased most in volume?')}</p>${evidence({samples:sim.samples,history:sim.history})}<div class="quiz-options">${sim.samples.map(s=>`<button data-record-choice="${s.id}" aria-pressed="${answer===s.id}">${b('組別','Group')} ${s.id} · ${s.temperature} °C · ${s.needsYeast?b('有酵母','With yeast'):b('無酵母','Without yeast')}</button>`).join('')}</div>${answer?`<p class="answer-feedback ${answer===expected?'correct':'incorrect'}" role="status">${answer===expected?b('✓ 你的判斷與體積記錄一致。','✓ Your judgement matches the recorded volumes.'):b('比較「增加」一欄，再試一次。','Compare the increase column and try again.')}</p>`:''}${footer(primary('save-record',b('保存這輪記錄','Save this round'),answer!==expected))}`;
  }else if(dialogType==='roundEnd'){
    heading=b('第一輪證據已保存','Experiment 1 saved');content=`<p class="dialog-copy">${b('A 和 B 的基礎材料、溫度和時間相同。下一輪全部加入酵母，改為比較溫度。','A and B had the same base materials, temperature and time. Next, add yeast to every sample and compare temperatures.')}</p>${primary('next-round',b('開始第二輪','Start Experiment 2'))}`;
  }else if(dialogType==='temperaturePrediction'){
    heading=b('第二輪：先作預測','Experiment 2: make a prediction');content=`<p class="dialog-copy">${b('各組配方和酵母分量相同。你預測哪組在相同時間內膨脹最多？','The recipe and yeast amount will be the same. Which sample do you predict will rise most in the same time?')}</p>${options(['A · 10 °C','B · 25 °C','C · 35 °C'],'data-temperature-prediction',temperaturePrediction)}${footer(primary('temperature-begin',b('開始準備','Prepare the samples'),temperaturePrediction===null))}`;
  }else if(dialogType==='notes'){
    heading=b('我的實驗記錄','My experiment records');content=Object.keys(sim.records).length?Object.values(sim.records).map(r=>`<h3>${r.round==='yeast'?b('實驗一 · 有沒有酵母','Experiment 1 · With or without yeast'):b('實驗二 · 溫度比較','Experiment 2 · Temperature comparison')}</h3>${evidence(r)}`).join(''):`<p class="dialog-copy">${b('完成一輪觀察並保存後，證據會出現在這裏。','Complete an observation and save it to see your evidence here.')}</p>`;
  }else if(dialogType==='micro'){
    heading=b('微觀示意：氣體從哪裏來？','Micro view: where does the gas come from?');const reveal=sim.done||Object.keys(sim.records).length>0;
    content=reveal?`<div class="micro-view" aria-hidden="true"><div class="yeast-cell"></div><div class="yeast-cell small-cell"></div><i class="sugar-grain g1"></i><i class="sugar-grain g2"></i><i class="gas-bubble b1"></i><i class="gas-bubble b2"></i><i class="gas-bubble b3"></i></div><div class="micro-legend"><span>◉ ${b('酵母','Yeast')}</span><span>◇ ${b('糖','Sugar')}</span><span>○ ${b('氣體','Gas')}</span></div><p class="dialog-copy">${b('酵母利用糖發酵時產生二氧化碳。氣體被麵糰的結構留住，形成氣孔，使麵糰膨脹。','Yeast can ferment sugar and produce carbon dioxide. The dough structure retains gas, forming pockets that help the dough rise.')}</p><p class="science-note">${b('放大示意動畫，並非真實顯微影像。氣泡不是酵母細胞，亦不是單個二氧化碳分子。','Enlarged schematic animation, not actual microscope footage. Bubbles are not yeast cells or individual carbon dioxide molecules.')}</p>`:`<p class="dialog-copy">${b('先完成一輪觀察，再解鎖微觀解釋。現在請留意麵糰體積和氣孔的變化，保留你的猜想。','Complete one observation to unlock the microscopic explanation. For now, watch the dough volume and holes, and keep your prediction in mind.')}</p>`;
  }else if(dialogType==='retry'){
    heading=b('換新樣本重做這一輪？','Repeat this round with fresh samples?');content=`<p class="dialog-copy">${b('這一輪的樣本和已保存記錄會清除，另一輪記錄會保留。你的最初假說不會改變。','This round’s samples and saved record will be cleared. The other round and your initial hypothesis will be preserved.')}</p>${primary('confirm-retry',b('換新樣本','Use fresh samples'))}`;
  }else if(dialogType==='report'){
    heading=b('我的微生物研究報告','My microbe investigation report');content=`<p class="dialog-copy">${b('可選取下方文字複製，或在直接開啟的 HTML 中下載文字檔。','Select and copy the text below, or download a text file when opening the HTML directly.')}</p><textarea id="reportText" class="report-text" readonly rows="15">${escape(reportText())}</textarea><div class="final-actions"><button data-action="select-report">${b('選取報告文字','Select report text')}</button><button data-action="download-report">${b('下載文字報告','Download text report')}</button></div>`;
  }
  $('#dialogContent').innerHTML=dialogShell(heading,content);$('#dialog').classList.toggle('wide-dialog',['notes','report'].includes(dialogType));
}
function reportText(){
  const predictions=[b('脹大較多','Rise more'),b('差不多','About the same'),b('脹大較少','Rise less')];
  return `${brand()} · ${title()}\n\n${b('我的最初假說','My initial hypothesis')}: ${predictions[prediction]??'—'}\n${b('第二輪預測','Experiment 2 prediction')}: ${temperaturePrediction===null?'—':['A · 10 °C','B · 25 °C','C · 35 °C'][temperaturePrediction]}\n\n${Object.values(sim.records).map(r=>`${r.round==='yeast'?b('實驗一：酵母的作用','Experiment 1: yeast'):b('實驗二：溫度的影響','Experiment 2: temperature')}\n${r.samples.map(s=>`${s.id} | ${s.temperature} °C | ${s.needsYeast?b('有酵母','with yeast'):b('無酵母','without yeast')} | 100 → ${s.volume.toFixed(0)} (+${(s.volume-100).toFixed(0)})`).join('\n')}\n${b('共同觀察時間：30 分鐘','Shared observation time: 30 minutes')}`).join('\n\n')}\n\n${b('結論：在本次模型條件下，加入酵母的麵糰膨脹較多；在測試的 10、25、35°C 中，溫暖組在相同時間內膨脹較多。酵母是一種真菌，發酵產生的氣體可使麵糰膨脹。','Conclusion: under these model conditions, the dough with yeast rose more. Among 10, 25 and 35°C, the warm sample rose more over the same time. Yeast is a fungus; gas produced during fermentation can help dough rise.')}\n\n${phase==='complete'?b('已完成：兩輪證據分析及結論反思。','Completed: analysis of both experiments and reflection on the conclusions.'):b('狀態：仍可繼續分析與反思。','Status: analysis and reflection can still be completed.')}\n\n${b('模型說明：體積為相對數值，起始設為 100。以上均為教學模擬，並非實測數據或食品製作指引。','Model note: volumes are relative, starting at 100. These are teaching simulations, not empirical data or food preparation instructions.')}`;
}
function addIngredient(id,key,amount=RECIPE[key]){selected=id;const ok=sim.add(id,key,amount);if(ok){beep();toast(`${id} · ${name(key)} +${Number(amount.toFixed(2))} ${key==='water'?'mL':'g'}`);}refresh();return ok;}
function stir(id,amount){const s=sim.sample(id),before=s?.mixed,ok=sim.stir(id,amount);if(ok&&!before&&s.mixed){beep();toast(b('麵糰已混合均勻，可以放入溫控座。','The dough is mixed. Place it on its station.'));}return ok;}
function mix(){scene?.stirSample(selected);refresh();}
function place(id=selected){if(sim.place(id)){selected=sim.activeId()??id;beep();refresh();}else toast(b('先完成加入材料和攪拌。','Add the ingredients and mix first.'));}
document.addEventListener('click',e=>{
  const target=e.target.closest('button,[data-action]');if(!target||target.disabled)return;
  if(target.dataset.tool){if(target.dataset.tool==='rest')scene?.bench.rest();else scene?.activateTool(target.dataset.tool);refresh();return;}
  if(target.dataset.source){if(performance.now()>sourceClickBlock)scene?.useSource(target.dataset.source);refresh();return;}
  if(target.dataset.sample){const id=target.dataset.sample;if(!selectSample(id))return;if(!sim.sample(id).mixed)scene?.useSample(id);refresh();return;}
  if(target.hasAttribute('data-prediction')){prediction=Number(target.dataset.prediction);stage();return;}
  if(target.hasAttribute('data-temperature-prediction')){temperaturePrediction=Number(target.dataset.temperaturePrediction);renderDialog();return;}
  if(target.hasAttribute('data-record-choice')){answer=target.dataset.recordChoice;renderDialog();return;}
  if(target.hasAttribute('data-analysis-choice')){analysisChoice=Number(target.dataset.analysisChoice);stage();return;}
  const action=target.dataset.action;
  switch(action){
    case 'wonder':phase='wonder';stage();break;
    case 'hypothesis':enterChapter('hypothesis');break;
    case 'begin':if(prediction===null)return;phase='lab';stage();break;
    case 'close':closeDialog();break;
    case 'save-record':if(!sim.record(answer))return;closeDialog();chrome();if(sim.round==='yeast')openDialog('roundEnd');else{toast(b('兩輪證據已保存，可以進入分析。','Both rounds are saved. You can now analyse the evidence.'));}break;
    case 'next-round':if(!sim.next())return;closeDialog();selected='A';scene?.rebuild();chrome();openDialog('temperaturePrediction');break;
    case 'temperature-begin':if(temperaturePrediction===null)return;closeDialog();break;
    case 'confirm-retry':sim.reset();paused=false;selected='A';scene?.rebuild();closeDialog();chrome();break;
    case 'analysis-next':if(analysisChoice!==quiz()[analysisStep].correct)return;analysisAnswers[analysisStep]=analysisChoice;analysisStep++;analysisChoice=null;if(analysisStep>=quiz().length)phase='complete';stage();break;
    case 'return-lab':phase='lab';stage();break;
    case 'report':openDialog('report');break;
    case 'select-report':$('#reportText').focus();$('#reportText').select();break;
    case 'download-report':{const url=URL.createObjectURL(new Blob([reportText()],{type:'text/plain;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='microbe-lab-report.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);toast(b('若嵌入頁限制下載，請用「選取報告文字」複製。','If the embedded page blocks downloads, use Select report text to copy it.'));break;}
    case 'reload':location.reload();break;
  }
  if(action)beep();
});
$('#settingsButton').onclick=()=>openDialog('settings');$('#helpButton').onclick=()=>openDialog('help');$('#notesButton').onclick=()=>openDialog('notes');
$('#cameraButton').onclick=()=>scene?.resetCamera();$('#mixButton').onclick=mix;$('#placeButton').onclick=()=>place();
$('#startButton').onclick=()=>{if(sim.start()){paused=false;refresh();beep();}};
$('#pauseButton').onclick=()=>{if(sim.running){paused=!paused;refresh();}};
$('#recordButton').onclick=()=>{answer=null;openDialog('record');};$('#retryButton').onclick=()=>openDialog('retry');
$('#sectionButton').onclick=()=>{section=!section;chrome();};$('#microButton').onclick=()=>openDialog('micro');
$('#analyseButton').onclick=()=>{if(sim.canAnalyse()){analysisStep=0;analysisChoice=null;enterChapter('analysis');}};
document.addEventListener('change',e=>{
  const id=e.target.id;if(id==='languageSelect'){settings.language=e.target.value==='en'?'en':'zh';storage.set('microbe-language',settings.language);$('#toast').classList.remove('visible');chrome();stage();renderDialog();}
  else if(id==='speedSelect'){settings.speed=Number(e.target.value);refresh();}
  else if(id==='soundToggle'){settings.sound=e.target.checked;beep();}
  else if(id==='motionToggle'){settings.reduced=e.target.checked;chrome();}
});
document.addEventListener('pointerdown',e=>{const target=e.target.closest('[data-source]');if(!target||target.disabled||phase!=='lab'||dialogType||e.button!==0)return;e.preventDefault();e.stopPropagation();sourceClickBlock=performance.now()+1000;scene?.startSourceDrag(target.dataset.source,e);},true);
document.addEventListener('pointerup',()=>sourceClickBlock=performance.now()+500,true);
$('#dialog').addEventListener('cancel',e=>{e.preventDefault();closeDialog();});
$('#stage').addEventListener('click',()=>{if(phase==='chapter')advanceChapter();});
document.addEventListener('keydown',e=>{
  const source=e.target.closest('[data-source]');if(source&&!source.disabled&&phase==='lab'&&!dialogType&&[' ','Enter'].includes(e.key)){e.preventDefault();if(!e.repeat){sourceKey=source.dataset.source;sourceClickBlock=performance.now()+1000;scene?.startSourceDrag(sourceKey);}return;}
  if(dialogType||e.ctrlKey||e.metaKey||e.altKey||e.target.closest('input,textarea,select'))return;
  if(phase==='chapter'&&['Enter',' '].includes(e.key)&&!e.target.closest('button')){e.preventDefault();advanceChapter();return;}
  if(phase!=='lab'||e.target.closest('button'))return;
  if(e.key.toLowerCase()==='m'){e.preventDefault();mix();}if(e.key.toLowerCase()==='p'){e.preventDefault();place();}if(e.key===' '&&sim.running){e.preventDefault();paused=!paused;refresh();}
});
document.addEventListener('keyup',e=>{if(sourceKey&&[' ','Enter'].includes(e.key)){e.preventDefault();scene?.finishSourceDrag();sourceKey=null;sourceClickBlock=performance.now()+500;}});
document.addEventListener('visibilitychange',()=>last=performance.now());
function labels(){
  if(!scene)return;
  const r=$('#world').getBoundingClientRect(),obstacles=[$('#inspector'),$('#timerPanel')].map(e=>e.getBoundingClientRect());
  for(const [i,s]of sim.samples.entries())for(const station of [false,true]){
    const el=$(station?`[data-station="${i}"]`:`[data-sample="${s.id}"]`),p=scene.anchor(i,station);el.hidden=!p.visible;
    const half=el.offsetWidth/2+4,x=Math.max(half,Math.min(r.width-half,p.x));let y=Math.max(12,Math.min(r.height-110,p.y-(!station&&innerHeight<=560&&innerWidth>=650?20:0)));
    for(const o of obstacles){const overlaps=x+half>o.left-r.left&&x-half<o.right-r.left&&y+el.offsetHeight>o.top-r.top&&y<o.bottom-r.top;if(overlaps){if(station){el.hidden=true;break;}y=Math.min(r.height-150,o.bottom-r.top+12);}}
    el.style.left=x+'px';el.style.top=y+'px';
  }
  for(const el of document.querySelectorAll('[data-source]')){
    const p=scene.sourceAnchor(el.dataset.source),half=el.offsetWidth/2+4;el.hidden=!p.visible;
    const dock=$('#ingredientDock').getBoundingClientRect(),limit=innerHeight<=560&&innerWidth>=650?r.height-el.offsetHeight-6:dock.top-r.top-el.offsetHeight-8;
    el.style.left=Math.max(half,Math.min(r.width-half,p.x))+'px';el.style.top=Math.max(12,Math.min(limit,p.y))+'px';
  }
}
function frame(now){const dt=Math.min(.1,Math.max(0,(now-last)/1000));last=now;if(!document.hidden){if(phase==='chapter'&&!dialogType){chapterRemaining-=dt*1000;if(chapterRemaining<=0)advanceChapter();}if(phase==='lab'&&!paused&&!dialogType)sim.tick(dt*settings.speed);if(phase==='lab')scene?.update(paused||dialogType?0:dt);if(phase==='lab')labels();uiClock+=dt;if(uiClock>.15){uiClock=0;refresh();}}requestAnimationFrame(frame);}
async function boot(){
  chrome();stage();$('.topbar').inert=true;const start=performance.now();
  const progress=n=>{$('#bootFill').style.width=n+'%';$('#bootProgress').setAttribute('aria-valuenow',String(n));};progress(12);
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  try{
    progress(28);scene=new MicrobeScene($('#labCanvas'),{simulation:sim,onSelect:selectSample,onPlace:place,onIngredient:addIngredient,onStir:stir,onToolIssue:toolIssue,onIssue:()=>toast(b('請放到同字母的溫控座，或使用放置按鈕。','Use the station with the same letter, or the placement button.'))});
    progress(65);const img=new Image();img.src=observationImage;await img.decode();scene.update(0);progress(92);await new Promise(r=>requestAnimationFrame(r));
    await new Promise(r=>setTimeout(r,Math.max(0,1200-(performance.now()-start))));progress(100);$('#bootScreen').hidden=true;$('#bootScreen').setAttribute('aria-busy','false');$('.topbar').inert=false;enterChapter('observe');last=performance.now();requestAnimationFrame(frame);
  }catch(error){console.error(error);bootError=true;$('#bootScreen').hidden=true;$('.topbar').inert=false;phase='error';stage();}
}
if(window.__MICROBE_LAB_QA__)window.__microbeLabTest={state:()=>structuredClone({phase,chapterTarget,chapterRemaining,flowHistory,selected,prediction,temperaturePrediction,settings,paused,dialogType,section,analysisStep,activeId:sim.activeId(),tools:scene?.bench.state(),round:sim.round,elapsed:sim.elapsed,running:sim.running,done:sim.done,samples:sim.samples,records:sim.records}),layout:()=>scene.layoutState(),pourGeometry:()=>scene.pourGeometry(),scoopClearance:()=>scene.bench.scoopClearance(),rimPoint:id=>{const p=scene.rimPoint(id),r=$('#labCanvas').getBoundingClientRect();return{x:p.x+r.x,y:p.y+r.y};},screenPoint:id=>{const p=scene.pointFor(id),r=$('#labCanvas').getBoundingClientRect();return{x:p.x+r.x,y:p.y+r.y};},stationPoint:i=>{const p=scene.stationPoint(i),r=$('#labCanvas').getBoundingClientRect();return{x:p.x+r.x,y:p.y+r.y};},toolPoint:(id,portion)=>{const p=scene.toolPoint(id,portion),r=$('#labCanvas').getBoundingClientRect();return{x:p.x+r.x,y:p.y+r.y};},sourcePoint:id=>{const p=scene.sourcePoint(id),r=$('#labCanvas').getBoundingClientRect();return{x:p.x+r.x,y:p.y+r.y};},stirPoint:({id,angle})=>{const p=scene.stirPoint(id,angle),r=$('#labCanvas').getBoundingClientRect();return{x:p.x+r.x,y:p.y+r.y};}};
boot();


