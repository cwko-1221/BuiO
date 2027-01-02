import { normalizeQuestionImage as compressQuestionImage, readQuestionWorkbook } from './question-import.js?v=20261028-1';

const leaveFor=url=>{if(window.BuiNetwork?.goTo)window.BuiNetwork.goTo(url);else location.href=url;};
const { t, lang: uiLang } = window.BuiI18n;
const pick = pair => pair[uiLang === 'en-US' ? 1 : 0];
// The arcade games come from the server's own list, so a new one needs nothing here.
const arcadeGames = JSON.parse(document.getElementById('arcadeGames')?.textContent || '[]');
const arcadeGame = id => arcadeGames.find(game => game.id === id);

// ExcelJS is ~926KB and only teachers importing or exporting a spreadsheet ever need it, yet
// it was loaded eagerly on the portal for every student on every visit. Fetch it on demand.
let excelJsPromise = null;
let zipPromise = null;
function loadJsZip() {
  if (window.JSZip) return Promise.resolve(window.JSZip);
  if (!zipPromise) zipPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/vendor/jszip/3.10.1/jszip.min.js';
    script.onload = () => resolve(window.JSZip);
    script.onerror = () => { zipPromise = null; reject(new Error(t('gh.excelLoadFailed'))); };
    document.head.appendChild(script);
  });
  return zipPromise;
}
function loadExcelJs() {
  if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
  if (!excelJsPromise) {
    excelJsPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = '/vendor/exceljs.min.js';
      script.onload = () => resolve(window.ExcelJS);
      script.onerror = () => { excelJsPromise = null; reject(new Error(t('gh.excelLoadFailed'))); };
      document.head.appendChild(script);
    });
  }
  return window.BuiLoading.run(excelJsPromise);
}
const $=id=>document.getElementById(id);
const preview=location.pathname.endsWith('/preview');
const initialRole=preview
  ? (new URLSearchParams(location.search).get('role')==='teacher'?'teacher':'student')
  : document.querySelector('.hub-app').dataset.authRole;
const previewHeaders=preview?{'x-buio-preview':'1'}:{};
let role=initialRole==='teacher'?'teacher':initialRole==='student'?'student':null;
let selectedSet=null,selectedGame=null,rooms=[],filter='all';
let questionSets=[],editingSetId=null,questionSequence=0;
let importSequence=0;

function escapeHtml(value){return String(value??'').replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));}
function show(id){window.BuiSound?.setScene('lobby');document.querySelectorAll('.hub-view').forEach(view=>view.classList.toggle('active',view.id===id));}
// A Chinese title trails the name; an English one does not, so the suffix is
// only ever appended on the Chinese side.
function teacherLabel(name){
  const value=String(name||t('gh.teacherFallback'));
  if(uiLang!=='zh-HK')return value;
  return value.endsWith('老師')?value:`${value}老師`;
}

async function resolveRole(){
  if(role)return role;
  const response=await window.BuiLoading.fetch('/api/auth/me',{credentials:'include'},{timeoutMs:8000,retries:0});
  if(!response.ok)throw Object.assign(new Error('Could not verify sign-in'),{status:response.status});
  const student=(await response.json()).student;
  if(!student)throw new Error('Missing signed-in account');
  role=student.role==='teacher'?'teacher':'student';
  return role;
}

const GRADES=['P1','P2','P3','P4','P5','P6'];
const SUBJECTS=['chinese','english','math','general-studies','humanities','science','putonghua','computer','visual-arts','music','pe'];

function gradeLabel(grade){return grade||t('gh.general');}
function subjectLabel(subject){return subject?t(`gh.subj.${subject}`):t('gh.general');}

function populateBankMetadataSelects(){
  const gradeOptions=GRADES.map(g=>`<option value="${g}">${escapeHtml(g)}</option>`).join('');
  const subjectOptions=SUBJECTS.map(s=>`<option value="${s}">${escapeHtml(t(`gh.subj.${s}`))}</option>`).join('');
  $('filterGrade').innerHTML=`<option value="all">${escapeHtml(t('gh.allGrades'))}</option><option value="general">${escapeHtml(t('gh.general'))}</option>${gradeOptions}`;
  $('filterSubject').innerHTML=`<option value="all">${escapeHtml(t('gh.allSubjects'))}</option><option value="general">${escapeHtml(t('gh.general'))}</option>${subjectOptions}`;
  $('editorSetGrade').innerHTML=`<option value="">${escapeHtml(t('gh.general'))}</option>${gradeOptions}`;
  $('editorSetSubject').innerHTML=`<option value="">${escapeHtml(t('gh.general'))}</option>${subjectOptions}`;
}

function setTagBadges(set){
  if(!set.grade&&!set.subject)return `<i class="set-tag is-general">${escapeHtml(t('gh.general'))}</i>`;
  const gradeTag=set.grade?`<i class="set-tag">${escapeHtml(set.grade)}</i>`:`<i class="set-tag is-general">${escapeHtml(t('gh.generalGradeTag'))}</i>`;
  const subjectTag=set.subject?`<i class="set-tag">${escapeHtml(subjectLabel(set.subject))}</i>`:`<i class="set-tag is-general">${escapeHtml(t('gh.generalSubjectTag'))}</i>`;
  return gradeTag+subjectTag;
}

function matchesBankFilters(set){
  const gradeFilter=$('filterGrade')?.value||'all';
  const subjectFilter=$('filterSubject')?.value||'all';
  const setGrade=set.grade||'general';
  const setSubject=set.subject||'general';
  return (gradeFilter==='all'||setGrade===gradeFilter)&&(subjectFilter==='all'||setSubject===subjectFilter);
}

function renderQuestionSets(preselectId=null){
  const list=$('hubSetList');
  const visible=questionSets.filter(matchesBankFilters);
  if(selectedSet&&!visible.some(item=>String(item.id)===String(selectedSet.id))&&!preselectId)resetSelection();
  if(!visible.length){
    list.innerHTML=`<div class="bank-empty-filter"><span>${escapeHtml(t('gh.noMatchingBanks'))}</span><button id="clearBankFiltersBtn" class="clear-filters-button" type="button">${escapeHtml(t('gh.clearFilters'))}</button></div>`;
    $('clearBankFiltersBtn').addEventListener('click',()=>{$('filterGrade').value='all';$('filterSubject').value='all';renderQuestionSets();});
    return;
  }
  list.innerHTML=visible.map(set=>`<article class="hub-set-row" data-set-row="${escapeHtml(set.id)}"><button class="hub-set" type="button" data-select-set="${escapeHtml(set.id)}"><span class="set-orb">?</span><span><b>${escapeHtml(set.title)}</b><small class="set-meta"><span>${escapeHtml(t('gh.questionCount',{count:set.questionCount}))}${set.builtin?escapeHtml(t('gh.builtinSuffix')):''}</span><span class="set-tags">${setTagBadges(set)}</span></small></span><em>${escapeHtml(t(set.games.length>2?'gh.allGames':set.games.length===2?'gh.bothGames':'gh.climbOnly'))}</em></button>${set.builtin?'':`<div class="set-actions"><button type="button" data-edit-set="${escapeHtml(set.id)}" aria-label="${escapeHtml(t('gh.editNamed',{title:set.title}))}">${escapeHtml(t('gh.edit'))}</button><button class="danger" type="button" data-delete-set="${escapeHtml(set.id)}" aria-label="${escapeHtml(t('gh.deleteNamed',{title:set.title}))}">${escapeHtml(t('gh.delete'))}</button></div>`}</article>`).join('');
  list.querySelectorAll('[data-select-set]').forEach(button=>button.addEventListener('click',()=>{
    const set=questionSets.find(item=>String(item.id)===button.dataset.selectSet);if(set){window.BuiSound?.play('tap');selectSet(set,button);}
  }));
  list.querySelectorAll('[data-edit-set]').forEach(button=>button.addEventListener('click',()=>openEditor(button.dataset.editSet)));
  list.querySelectorAll('[data-delete-set]').forEach(button=>button.addEventListener('click',()=>deleteSet(button.dataset.deleteSet)));
  const targetId=preselectId||selectedSet?.id;
  if(targetId){
    const button=[...list.querySelectorAll('[data-select-set]')].find(item=>item.dataset.selectSet===String(targetId));
    const set=visible.find(item=>String(item.id)===String(targetId));
    if(button&&set)selectSet(set,button);
  }
}

function drawArcade(){
  document.querySelector('.game-choice-grid').insertAdjacentHTML('beforeend',arcadeGames.map(game=>`<button class="game-choice arcade" data-game="${game.id}" disabled><img class="game-art" src="/shared/art/${game.art}.webp?v=20261227" alt="" width="800" height="500"><span class="game-copy"><small>${escapeHtml(game.kicker)}</small><b>${escapeHtml(pick(game.name))}</b><em>${escapeHtml(pick(game.tag))}</em></span><strong>${escapeHtml(t('gh.choose'))}</strong></button>`).join(''));
  document.querySelector('.room-filter').insertAdjacentHTML('beforeend',arcadeGames.map(game=>`<button data-filter="${game.id}">${escapeHtml(pick(game.name))}</button>`).join(''));
}
function drawArcadeSettings(game){
  $('arcadeSettings').hidden=!game;
  if(game)$('arcadeSettings').innerHTML=game.settings.map(({key,label,options,initial})=>`<label><span>${escapeHtml(pick(label))}</span><select data-arcade-setting="${key}">${options.map(([value,name])=>`<option value="${value}"${value===initial?' selected':''}>${escapeHtml(pick(name))}</option>`).join('')}</select></label>`).join('');
}

async function init(){
  await resolveRole();$('roleBadge').textContent=t(role==='teacher'?'gh.roleTeacher':'gh.roleStudent');
  if(role==='teacher'){
    show('teacherView');
    populateBankMetadataSelects();
    $('filterGrade').addEventListener('change',()=>renderQuestionSets());
    $('filterSubject').addEventListener('change',()=>renderQuestionSets());
    await loadQuestionSets();
  }
  else{show('studentView');bindFilters();startRoomPolling();}
}

async function loadQuestionSets(preselectId=null){
  const list=$('hubSetList');
  try{
    const response=await fetch('/api/games/sets',{credentials:'include',headers:previewHeaders});
    const data=await response.json();if(!response.ok||!data.success)throw new Error(data.message||t('gh.setsFailed'));
    questionSets=data.sets;
    renderQuestionSets(preselectId);
    $('bankAvailabilityNote').textContent=t(data.dbAvailable?'gh.banksSaved':'gh.banksNotSaved');
  }catch(error){window.BuiLoading.recover(error,()=>loadQuestionSets(preselectId),list);}
}

function populateQuizStartOptions(questionCount){
  const select=$('quizStartInput');
  if(!select)return;
  const count=Math.max(1,Number(questionCount)||1);
  select.innerHTML=Array.from({length:count},(_,index)=>`<option value="${index+1}">${escapeHtml(t('gh.quizStartOption',{n:index+1}))}</option>`).join('');
  select.value='1';
}

function selectSet(set,button){
  selectedSet=set;selectedGame=null;
  document.querySelectorAll('[data-select-set]').forEach(item=>item.classList.toggle('selected',item===button));
  $('gameStep').classList.remove('locked');$('settingsStep').classList.add('locked');
  document.querySelectorAll('[data-game]').forEach(item=>{item.classList.remove('selected');item.disabled=!set.games.includes(item.dataset.game);});
  $('compatibilityNote').textContent=t(set.games.includes('tower-defense')?'gh.compatBoth':'gh.compatClimb');drawArcadeSettings(null);
  $('climbSettings').hidden=true;$('towerSettings').hidden=true;$('quizSettings').hidden=true;$('createGameBtn').disabled=true;
  populateQuizStartOptions(set.questionCount);
}

function resetSelection(){
  selectedSet=null;selectedGame=null;
  $('gameStep').classList.add('locked');$('settingsStep').classList.add('locked');
  document.querySelectorAll('[data-game]').forEach(item=>{item.disabled=true;item.classList.remove('selected');});drawArcadeSettings(null);
  $('climbSettings').hidden=true;$('towerSettings').hidden=true;$('quizSettings').hidden=true;$('createGameBtn').disabled=true;
}

async function deleteSet(setId){
  const set=questionSets.find(item=>String(item.id)===String(setId));
  if(!set||set.builtin||!confirm(t('gh.confirmDelete',{title:set.title})))return;
  try{
    const response=await fetch(`/api/game/teacher/sets/${encodeURIComponent(setId)}`,{method:'DELETE',credentials:'include'});
    const data=await response.json();if(!response.ok||!data.success)throw new Error(data.message||t('gh.deleteFailed'));
    if(String(selectedSet?.id)===String(setId))resetSelection();
    await loadQuestionSets();
  }catch(error){$('teacherHubError').textContent=error.message||t('gh.deleteFailed');}
}

const normalizeQuestionImage=blob=>compressQuestionImage(blob,t);

function questionBlock(question={}){
  const block=document.createElement('article');
  const blockId=++questionSequence;
  const choices=Array.isArray(question.choices)?question.choices:['','','',''];
  block.className='editor-question';
  block.innerHTML=`<div class="question-head"><strong class="question-number"></strong><button type="button" class="remove-question" aria-label="${escapeHtml(t('gh.removeQuestion'))}">${escapeHtml(t('gh.delete'))}</button></div><label class="question-field"><span>${escapeHtml(t('gh.questionLabel'))}</span><input class="q-question" type="text" maxlength="200" placeholder="${escapeHtml(t('gh.questionPh'))}" value="${escapeHtml(question.question||'')}"></label><div class="question-image-tools"><input class="q-image-input" type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden><button class="editor-tool-button q-image-pick" type="button"></button><button class="q-image-remove" type="button" aria-label="${escapeHtml(t('gh.questionImageRemove'))}" title="${escapeHtml(t('gh.questionImageRemove'))}" hidden>✕</button><span>${escapeHtml(t('gh.questionImageHint'))}</span></div><img class="q-image-preview" alt="${escapeHtml(t('gh.questionImageAlt'))}" hidden><div class="choice-grid">${[0,1,2,3].map(index=>`<label class="choice-field"><input type="radio" name="correct-${blockId}" value="${index}" ${question.correctIndex===index?'checked':''}><span>${String.fromCharCode(65+index)}</span><input class="q-choice-input" type="text" maxlength="80" placeholder="${escapeHtml(t('gh.choicePh',{letter:String.fromCharCode(65+index)}))}" value="${escapeHtml(choices[index]||'')}"></label>`).join('')}</div>`;
  block.querySelector('.remove-question').addEventListener('click',()=>{block.remove();renumberQuestions();});
  const imagePreview=block.querySelector('.q-image-preview'),imageRemove=block.querySelector('.q-image-remove'),imagePick=block.querySelector('.q-image-pick'),imageInput=block.querySelector('.q-image-input');
  function setQuestionImage(image){
    block.dataset.image=image||'';imagePreview.hidden=!image;imageRemove.hidden=!image;
    imagePick.textContent=t(image?'gh.questionImageChange':'gh.questionImageAdd');
    if(image)imagePreview.src=image;else imagePreview.removeAttribute('src');
  }
  setQuestionImage(question.image||'');
  imagePick.addEventListener('click',()=>imageInput.click());imageRemove.addEventListener('click',()=>setQuestionImage(''));
  imageInput.addEventListener('change',async()=>{
    const file=imageInput.files?.[0];imageInput.value='';if(!file)return;
    try{setQuestionImage(await normalizeQuestionImage(file));$('editorError').textContent='';}
    catch(error){$('editorError').textContent=error.message||t('gh.imageInvalid');}
  });
  return block;
}

function renumberQuestions(){
  const list=$('editorQuestions');
  list.querySelectorAll('.insert-question-row').forEach(node=>node.remove());
  const blocks=[...list.querySelectorAll('.editor-question')];
  blocks.forEach((block,index)=>{
    block.querySelector('.question-number').textContent=t('gh.questionNo',{n:index+1});
    const divider=document.createElement('div');
    divider.className='insert-question-row';
    divider.innerHTML=`<button type="button" class="insert-question-button">${escapeHtml(t('gh.insertQuestion'))}</button>`;
    divider.querySelector('button').addEventListener('click',()=>{
      const created=insertQuestion({},block);
      created.querySelector('.q-question')?.focus();
    });
    list.insertBefore(divider,block);
  });
}

function insertQuestion(question={},beforeBlock=null,{renumber=true}={}){
  const block=questionBlock(question);
  if(beforeBlock)$('editorQuestions').insertBefore(block,beforeBlock);
  else $('editorQuestions').appendChild(block);
  if(renumber)renumberQuestions();
  return block;
}

function addQuestion(question,options){return insertQuestion(question,null,options);}

function closeEditor(){
  importSequence++;$('excelImportBtn').disabled=false;$('saveSetBtn').disabled=false;
  window.BuiSound?.setScene('lobby');
  $('questionBankModal').hidden=true;document.body.classList.remove('modal-open');editingSetId=null;
}

async function openEditor(setId=null){
  editingSetId=setId||null;$('editorError').textContent='';$('excelImportStatus').textContent=t('gh.excelHint');$('editorQuestions').innerHTML='';
  $('bankEditorTitle').textContent=t(editingSetId?'gh.editorEdit':'gh.editorNew');
  try{
    if(editingSetId){
      const response=await fetch(`/api/game/teacher/sets/${encodeURIComponent(editingSetId)}`,{credentials:'include'});
      const data=await response.json();if(!response.ok||!data.success)throw new Error(data.message||t('gh.editorLoadFailed'));
      $('editorSetTitle').value=data.set.title;
      $('editorSetGrade').value=data.set.grade||'';
      $('editorSetSubject').value=data.set.subject||'';
      data.set.questions.forEach(question=>addQuestion(question,{renumber:false}));
      renumberQuestions();
    }else{
      $('editorSetTitle').value='';
      $('editorSetGrade').value='';
      $('editorSetSubject').value='';
      for(let index=0;index<3;index++)addQuestion(undefined,{renumber:false});
      renumberQuestions();
    }
    window.BuiSound?.setScene('');
    $('questionBankModal').hidden=false;document.body.classList.add('modal-open');setTimeout(()=>$('editorSetTitle').focus(),0);
  }catch(error){window.BuiLoading.recover(error,()=>openEditor(setId),$('teacherHubError'));editingSetId=null;}
}

function excelCellText(cell){
  const value=cell?.value;if(value==null)return'';
  if(typeof value==='object'){
    if(Array.isArray(value.richText))return value.richText.map(part=>part.text||'').join('').replace(/[\r\n]+/g,' ').trim();
    if(value.text!=null)return String(value.text).replace(/[\r\n]+/g,' ').trim();if(value.result!=null)return String(value.result).replace(/[\r\n]+/g,' ').trim();
  }
  return String(value).replace(/[\r\n]+/g,' ').trim();
}

async function importExcelQuestions(event){
  const file=event.target.files?.[0];event.target.value='';if(!file)return;
  const sequence=++importSequence;
  $('excelImportBtn').disabled=true;$('saveSetBtn').disabled=true;
  $('editorError').textContent='';$('excelImportStatus').textContent=t('gh.excelReading',{name:file.name});
  try{
    const [ExcelJS,JSZip]=await Promise.all([loadExcelJs(),loadJsZip()]);
    const {workbook,images,inCellImages}=await readQuestionWorkbook(file,{ExcelJS,JSZip,t});const sheet=workbook.worksheets[0];
    if(sequence!==importSequence)return;
    if(!sheet)throw new Error(t('gh.excelNoSheet'));
    const headers=new Map();sheet.getRow(1).eachCell((cell,column)=>headers.set(excelCellText(cell).toLowerCase(),column));
    const hasHeader=headers.has('question');
    const columns={question:headers.get('question')||1,optionA:headers.get('optiona')||2,optionB:headers.get('optionb')||3,optionC:headers.get('optionc')||4,optionD:headers.get('optiond')||5,correctAnswer:headers.get('correctanswer')||6,image:headers.get('image')||headers.get('picture')||headers.get('圖片')||7};
    const firstDataRow=hasHeader?2:1,imageByRow=new Map();
    for(const address of inCellImages){
      const match=address?.match(/^([A-Z]+)(\d+)$/);if(!match)continue;
      const column=[...match[1]].reduce((n,letter)=>n*26+letter.charCodeAt(0)-64,0);
      if(column===columns.image)throw new Error(t('gh.excelInCellImage',{row:match[2]}));
    }
    for(const embedded of images){
      if(embedded.column!==columns.image||embedded.row<firstDataRow)continue;
      if(imageByRow.has(embedded.row))throw new Error(t('gh.excelMultipleImages',{row:embedded.row}));
      $('excelImportStatus').textContent=t('gh.excelCompressing',{row:embedded.row});
      try{imageByRow.set(embedded.row,await normalizeQuestionImage(await embedded.blob()));}
      catch(error){throw new Error(t('gh.excelImageRowFailed',{row:embedded.row})+' '+(error?.message||t('gh.imageInvalid')));}
      if(sequence!==importSequence)return;
      await new Promise(resolve=>setTimeout(resolve,0));
    }
    const questions=[];
    for(let rowNumber=firstDataRow;rowNumber<=sheet.rowCount;rowNumber++){
      const row=sheet.getRow(rowNumber),question=excelCellText(row.getCell(columns.question));
      const choices=['optionA','optionB','optionC','optionD'].map(key=>excelCellText(row.getCell(columns[key]))),correctAnswer=excelCellText(row.getCell(columns.correctAnswer)).toUpperCase();
      if(!question&&choices.every(value=>!value)&&!correctAnswer&&!imageByRow.has(rowNumber))continue;
      if(!question)throw new Error(t('gh.excelNoQuestion',{row:rowNumber}));
      if(choices.some(choice=>!choice))throw new Error(t('gh.excelNoOptions',{row:rowNumber}));
      if(!['A','B','C','D'].includes(correctAnswer))throw new Error(t('gh.excelBadAnswer',{row:rowNumber}));
      questions.push({question,choices,correctIndex:correctAnswer.charCodeAt(0)-65,image:imageByRow.get(rowNumber)||null});
    }
    if(!questions.length)throw new Error(t('gh.excelEmpty'));
    $('editorQuestions').innerHTML='';questions.forEach(question=>addQuestion(question,{renumber:false}));renumberQuestions();
    if(!$('editorSetTitle').value.trim())$('editorSetTitle').value=file.name.replace(/\.xlsx$/i,'').slice(0,60);
    $('excelImportStatus').textContent=t('gh.excelImported',{count:questions.length});
  }catch(error){
    if(sequence!==importSequence)return;
    $('excelImportStatus').textContent=t('gh.excelFailed');
    const message=error?.message;
    $('editorError').textContent=message&&!/undefined|TypeError|Invalid workbook XML|External workbook relationship|zip file|central directory/i.test(message)?message:t('gh.excelUnreadable');
  }finally{if(sequence===importSequence){$('excelImportBtn').disabled=false;$('saveSetBtn').disabled=false;}}
}

async function downloadExcelTemplate(){
  $('editorError').textContent='';
  try{
    await loadExcelJs();
    const workbook=new ExcelJS.Workbook();workbook.creator='BuiO';
    const sheet=workbook.addWorksheet('Questions',{views:[{state:'frozen',ySplit:1}]});
    sheet.columns=[{header:'question',key:'question',width:42},{header:'optionA',key:'optionA',width:22},{header:'optionB',key:'optionB',width:22},{header:'optionC',key:'optionC',width:22},{header:'optionD',key:'optionD',width:22},{header:'correctAnswer',key:'correctAnswer',width:18},{header:'image',key:'image',width:24}];
    sheet.addRow({question:t('gh.templateSample'),optionA:'48',optionB:'54',optionC:'56',optionD:'64',correctAnswer:'C',image:''});
    sheet.getRow(2).height=72;sheet.getCell('G1').note=t('gh.excelImageNote');
    const sampleCanvas=document.createElement('canvas');sampleCanvas.width=320;sampleCanvas.height=180;
    const sampleContext=sampleCanvas.getContext('2d');sampleContext.fillStyle='#f3f9ff';sampleContext.fillRect(0,0,320,180);sampleContext.fillStyle='#182747';sampleContext.font='bold 22px sans-serif';sampleContext.fillText('7 × 8 = ?',18,31);
    for(let row=0;row<7;row++)for(let column=0;column<8;column++){sampleContext.beginPath();sampleContext.fillStyle=(row+column)%2?'#43c5d2':'#8a75ef';sampleContext.arc(35+column*34,58+row*16,5,0,Math.PI*2);sampleContext.fill();}
    const sampleImageId=workbook.addImage({base64:sampleCanvas.toDataURL('image/png').split(',')[1],extension:'png'});
    sheet.addImage(sampleImageId,{tl:{col:6,row:1},ext:{width:156,height:88}});
    const header=sheet.getRow(1);header.font={bold:true,color:{argb:'FFFFFFFF'}};header.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF5146A7'}};header.alignment={vertical:'middle',horizontal:'center'};header.height=25;
    sheet.autoFilter='A1:G1';sheet.getColumn(6).eachCell((cell,rowNumber)=>{if(rowNumber>1)cell.dataValidation={type:'list',allowBlank:false,formulae:['"A,B,C,D"']};});
    const buffer=await workbook.xlsx.writeBuffer();const url=URL.createObjectURL(new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    const link=document.createElement('a');link.href=url;link.download='BuiO-question-bank-template.xlsx';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$('excelImportStatus').textContent=t('gh.templateDone');
  }catch(error){$('editorError').textContent=error.message||t('gh.templateFailed');}
}

async function saveSet(){
  const title=$('editorSetTitle').value.trim(),grade=$('editorSetGrade').value||null,subject=$('editorSetSubject').value||null,blocks=[...$('editorQuestions').querySelectorAll('.editor-question')];$('editorError').textContent='';
  try{
    if(!title)throw new Error(t('gh.needTitle'));if(!blocks.length)throw new Error(t('gh.needOne'));
    const questions=blocks.map((block,index)=>{
      const question=block.querySelector('.q-question').value.trim();const choices=[...block.querySelectorAll('.q-choice-input')].map(input=>input.value.trim());const checked=block.querySelector('input[type="radio"]:checked');
      if(!question)throw new Error(t('gh.needQuestion',{n:index+1}));if(choices.some(choice=>!choice))throw new Error(t('gh.needChoices',{n:index+1}));if(!checked)throw new Error(t('gh.needAnswer',{n:index+1}));
      return{question,choices,correctIndex:Number(checked.value),image:block.dataset.image||null};
    });
    const setBeingEdited=editingSetId;const response=await fetch(setBeingEdited?`/api/game/teacher/sets/${encodeURIComponent(setBeingEdited)}`:'/api/game/teacher/sets',{method:setBeingEdited?'PUT':'POST',headers:{'Content-Type':'application/json'},credentials:'include',body:JSON.stringify({title,grade,subject,questions})});
    const data=await response.json();if(!response.ok||!data.success)throw new Error(data.message||t('gh.saveFailed'));
    if($('filterGrade').value!=='all'&&$('filterGrade').value!==(grade||'general'))$('filterGrade').value='all';
    if($('filterSubject').value!=='all'&&$('filterSubject').value!==(subject||'general'))$('filterSubject').value='all';
    window.BuiSound?.play('saved');closeEditor();await loadQuestionSets(data.setId||setBeingEdited);
  }catch(error){$('editorError').textContent=error.message||t('gh.saveFailed');}
}

$('newSetBtn').addEventListener('click',()=>openEditor());
$('closeEditorBtn').addEventListener('click',closeEditor);$('cancelEditorBtn').addEventListener('click',closeEditor);
$('addQuestionBtn').addEventListener('click',()=>{const created=addQuestion();created.querySelector('.q-question')?.focus();});$('excelImportBtn').addEventListener('click',()=>$('excelImportInput').click());
$('excelImportInput').addEventListener('change',importExcelQuestions);$('excelTemplateBtn').addEventListener('click',downloadExcelTemplate);$('saveSetBtn').addEventListener('click',saveSet);

drawArcade();
document.querySelectorAll('[data-game]').forEach(button=>button.addEventListener('click',()=>{
  if(button.disabled||!selectedSet)return;selectedGame=button.dataset.game;window.BuiSound?.play('select');
  document.querySelectorAll('[data-game]').forEach(item=>item.classList.toggle('selected',item===button));
  $('settingsStep').classList.remove('locked');$('climbSettings').hidden=selectedGame!=='climb';$('towerSettings').hidden=selectedGame!=='tower-defense';
  $('quizSettings').hidden=selectedGame!=='quiz';drawArcadeSettings(arcadeGame(selectedGame));
  $('settingsDescription').textContent=arcadeGame(selectedGame)?pick(arcadeGame(selectedGame).lead):t(selectedGame==='quiz'?'gh.quizSettingsLead':selectedGame==='climb'?'gh.climbSettingsLead':'gh.towerSettingsLead');
  $('createGameBtn').disabled=false;$('createGameBtn').querySelector('small').textContent=t('gh.bankPrefix',{title:selectedSet.title});
}));

$('infiniteEnergyToggle').addEventListener('change',()=>{
  $('energyPerCorrectInput').disabled=$('infiniteEnergyToggle').checked;
});
$('quizCoinRewardToggle').addEventListener('change',()=>{
  $('quizCoinsPerCorrectInput').disabled=!$('quizCoinRewardToggle').checked;
});

$('createGameBtn').addEventListener('click',()=>{
  $('teacherHubError').textContent='';if(!selectedSet||!selectedGame)return;
  window.BuiSound?.play('join');
  const params=new URLSearchParams({hub:'1',autocreate:'1',setId:selectedSet.id});
  if(selectedGame==='climb'){
    const maxEnergy=Math.round(Number($('maxEnergyInput').value));
    const energyPerCorrect=Math.round(Number($('energyPerCorrectInput').value));
    if(maxEnergy<20||maxEnergy>500){$('teacherHubError').textContent=t('gh.maxEnergyRange');return;}
    if(energyPerCorrect<1||energyPerCorrect>maxEnergy){$('teacherHubError').textContent=t('gh.energyRange',{max:maxEnergy});return;}
    params.set('durationSec',$('durationSelect').value);params.set('maxEnergy',String(maxEnergy));params.set('energyPerCorrect',String(energyPerCorrect));params.set('infiniteEnergy',$('infiniteEnergyToggle').checked?'1':'0');
    leaveFor(preview?`/game/host/preview?${params}`:`/game/host?${params}`);
  }else if(selectedGame==='quiz'){
    const reward=$('quizCoinRewardToggle').checked,amount=Number($('quizCoinsPerCorrectInput').value);
    if(reward&&(!Number.isInteger(amount)||amount<1||amount>1000)){$('teacherHubError').textContent=t('gh.quizCoinRange');return;}
    params.set('seconds',$('quizSecondsInput').value);params.set('limit',$('quizLimitInput').value);params.set('startFrom',$('quizStartInput').value||'1');
    params.set('coinReward',reward?'1':'0');if(reward)params.set('coinsPerCorrect',String(amount));
    leaveFor(preview?`/quiz-mode/host/preview?${params}`:`/quiz-mode/host?${params}`);
  }else if(arcadeGame(selectedGame)){
    params.set('game',selectedGame);document.querySelectorAll('[data-arcade-setting]').forEach(field=>params.set(field.dataset.arcadeSetting,field.value));
    leaveFor(preview?`/arcade/host/preview?${params}`:`/arcade/host?${params}`);
  }else leaveFor(preview?`/tower-defense/teacher/preview?${params}`:`/tower-defense/teacher?${params}`);
});

const roomGames = ['climb', 'tower-defense', 'quiz', ...arcadeGames.map(game => game.id)];
const roomsByGame = new Map();
const checkedGames = new Set();
const roomMessages = {
  checking: 'gh.roomsRetrying',
  failed: 'gh.roomsFailed',
  offline: 'gh.roomsOffline',
  signIn: 'gh.roomsSignIn',
};
let roomSignature, roomsTimer, roomsRequest, roomFailures = 0, roomStatus = 'initial';

function stopRoomPolling() {
  clearTimeout(roomsTimer);
  roomsRequest?.controller.abort();
  roomsRequest = null;
}

function showRoomStatus(status) {
  roomStatus = status;
  const message = roomMessages[status];
  $('roomRefreshStatus').hidden = !message;
  $('roomRefreshMessage').textContent = message ? t(message) : '';
  const retry = $('retryRoomsBtn');
  retry.disabled = status === 'checking';
  retry.textContent = t(status === 'signIn' ? 'gh.roomsReturnToSignIn' : 'gh.retryRooms');
  renderRooms();
}

async function loadRooms({ manual = false } = {}) {
  if (document.hidden || roomStatus === 'signIn' || (roomsRequest && (!manual || roomsRequest.manual))) return;
  if (!navigator.onLine && !manual) {
    checkedGames.clear();
    showRoomStatus('offline');
    return;
  }

  // Give an explicit retry a fresh request even if an automatic poll is stuck.
  // Only the current request may update the rooms, status or polling timer.
  stopRoomPolling();
  const request = { controller: new AbortController(), manual };
  roomsRequest = request;
  if (manual) showRoomStatus('checking');

  let status;
  try {
    const response = await window.BuiLoading.fetch('/api/games/rooms', {
      credentials: 'include', cache: 'no-store', headers: previewHeaders, signal: request.controller.signal,
    }, { retries: 0, timeoutMs: 8000, showStatus: false });
    if (!response.ok) throw Object.assign(new Error('Room discovery failed'), { status: response.status });
    if (!response.headers.get('Content-Type')?.includes('json')) throw new Error('Expected JSON room data');
    const data = await response.json();
    if (!data.success || !data.sessions) throw new Error('No room data received');
    if (roomsRequest !== request) return;

    checkedGames.clear();
    for (const game of roomGames) {
      const sessions = data.sessions[game];
      if (!Array.isArray(sessions)) continue;
      checkedGames.add(game);
      roomsByGame.set(game, sessions.map(room => ({ ...room, game })));
    }
    status = checkedGames.size === roomGames.length ? 'ready' : 'failed';
  } catch (error) {
    if (roomsRequest !== request) return;
    checkedGames.clear();
    if (error.status === 401 || error.status === 403) {
      roomsByGame.clear();
      status = 'signIn';
    } else {
      status = navigator.onLine ? 'failed' : 'offline';
    }
  }
  roomsRequest = null;
  rooms = roomGames.flatMap(game => roomsByGame.get(game) || []);
  showRoomStatus(status);
  if (status === 'signIn' || !navigator.onLine) return;

  const failed = status !== 'ready';
  roomFailures = failed ? Math.min(roomFailures + 1, 2) : 0;
  const delay = 3000 * 2 ** roomFailures + Math.random() * 400;
  roomsTimer = setTimeout(loadRooms, delay);
}

function startRoomPolling() {
  const refresh = () => { roomFailures = 0; void loadRooms(); };
  $('retryRoomsBtn').addEventListener('click', () => {
    if (roomStatus === 'signIn') { location.assign('/'); return; }
    roomFailures = 0;
    void loadRooms({ manual: true });
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopRoomPolling();
    else refresh();
  });
  window.addEventListener('offline', () => {
    stopRoomPolling();
    if (roomStatus === 'signIn') return;
    checkedGames.clear();
    showRoomStatus('offline');
  });
  window.addEventListener('online', refresh);
  window.addEventListener('pagehide', stopRoomPolling);
  window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
  refresh();
}

function bindFilters(){
  document.querySelectorAll('[data-filter]').forEach(button=>button.addEventListener('click',()=>{filter=button.dataset.filter;document.querySelectorAll('[data-filter]').forEach(item=>item.classList.toggle('selected',item===button));renderRooms();}));
}

function renderRooms(){
  const visible=filter==='all'?rooms:rooms.filter(room=>room.game===filter),list=$('unifiedRoomList');
  let emptyMessage = '';
  if (!visible.length) {
    if (roomStatus === 'initial' || roomStatus === 'checking') emptyMessage = 'gh.searchingRooms';
    else if (filter === 'all' && checkedGames.size === roomGames.length) emptyMessage = 'gh.noRooms';
    else if (checkedGames.has(filter)) emptyMessage = 'gh.noRoomsForGame';
    else emptyMessage = 'gh.roomsUnverified';
  }
  const signature = JSON.stringify([visible, emptyMessage]);
  if (signature === roomSignature) return;
  roomSignature = signature;
  if(emptyMessage){list.innerHTML=`<div class="empty-state"><i></i>${escapeHtml(t(emptyMessage))}</div>`;return;}
  list.innerHTML=visible.map(room=>{
    const climb=room.game==='climb',quiz=room.game==='quiz',arcade=arcadeGame(room.game);
    return `<button class="unified-room ${arcade?'arcade':quiz?'quiz-mode':climb?'climb':'defence'}" data-room-code="${escapeHtml(room.code)}" data-room-game="${room.game}"><span class="room-game-mark">${arcade?`<img src="/shared/art/${arcade.art}.webp?v=20261227" alt="">`:quiz?'?':climb?'↑':'◇'}</span><span class="room-details"><small>${escapeHtml(arcade?pick(arcade.name):t(quiz?'gh.quizName':climb?'gh.climbName':'gh.towerName'))}</small><b>${escapeHtml(teacherLabel(room.hostName))}</b><em>${escapeHtml(room.setTitle||t('gh.classBank'))} · ${escapeHtml(t('gh.playerCount',{count:room.players}))}</em></span><span class="room-state"><i></i>${escapeHtml(t(room.phase==='lobby'?'gh.phaseLobby':'gh.phaseLive'))}</span><strong>${escapeHtml(t('gh.join'))}</strong></button>`;
  }).join('');
  document.querySelectorAll('[data-room-code]').forEach(button=>button.addEventListener('click',()=>joinRoom(button.dataset.roomGame,button.dataset.roomCode)));
}

function joinRoom(game,code){
  window.BuiSound?.play('join');
  stopRoomPolling();const params=new URLSearchParams({room:code,autojoin:'1'});
  if(game==='climb')leaveFor(preview?`/game/preview?${params}`:`/game?${params}`);
  else if(arcadeGame(game)){params.set('game',game);leaveFor(preview?`/arcade/preview?${params}`:`/arcade?${params}`);}
  else if(game==='quiz')leaveFor(preview?`/quiz-mode/preview?${params}`:`/quiz-mode?${params}`);
  else leaveFor(preview?`/tower-defense/preview?classroom=1&${params}`:`/tower-defense?${params}`);
}

window.BuiBoot?.ready();
init().catch(error=>window.BuiLoading.recover(error,init,$('loadingView'),{automatic:true}));
window.__gameHub={get role(){return role;},get rooms(){return rooms;},get selectedSet(){return selectedSet;},get selectedGame(){return selectedGame;}};
