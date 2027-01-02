import factorPlan from './plans/factor-sum.js';
import {factorSum} from './boards/factor-sum.js';
import {understand} from './understand.js?v=guide24';
import {validateUnderstanding,validateBankPlan,buildOrganizerPlan,questionHash,questionContentHash} from './understand-ai.js?v=guide24';
import {Session} from './session.js';
import partWhole from './plans/part-whole.js';
import {numberLine} from './boards/line.js';
import {bar} from './boards/bar.js';
import {esc,fmtHtml,button,cards} from './boards/common.js';
import {animateStep,snapshotSvg} from './animate.js?v=guide21';
import groups from './plans/groups.js';
import fractions from './plans/fractions.js';
import columns from './plans/columns.js?v=guide23';
import balance from './plans/balance.js';
import compare from './plans/compare.js';
import remainderPlan from './plans/remainder.js';
import perimeterPlan from './plans/perimeter.js';
import areaPlan from './plans/area.js';
import multiplesPlan from './plans/multiples.js';
import percentPlan from './plans/percent.js';
import ratePlan from './plans/rate.js';
import multiplyPlan from './plans/multiply.js?v=guide23';
import longDivPlan from './plans/long-div.js?v=guide23';
import opsTreePlan from './plans/ops-tree.js?v=guide23';
import convertPlan from './plans/convert.js';
import unitConvertPlan from './plans/unit-convert.js';
import chickenRabbitPlan from './plans/chicken-rabbit.js';
import instrumentPlan from './plans/instrument.js';
import conceptPlan from './plans/concept.js';
import organizerPlan from './plans/organizer.js';
import * as distribution from './boards/groups.js';
import * as portions from './boards/fractions.js';
import * as digits from './boards/columns.js?v=guide23';
import * as scales from './boards/balance.js';
import * as comparison from './boards/compare.js';
import {remainder as remainderBoard} from './boards/remainder.js';
import {geometry as geometryBoard} from './boards/geometry.js';
import {multiples as multiplesBoard} from './boards/multiples.js';
import {percent as percentBoard} from './boards/percent.js';
import {rate as rateBoard} from './boards/rate.js';
import {multiply as multiplyBoard} from './boards/multiply.js?v=guide23';
import {longDiv as longDivBoard} from './boards/long-div.js?v=guide23';
import {opsTree as opsTreeBoard} from './boards/ops-tree.js?v=guide23';
import {convert as convertBoard} from './boards/convert.js';
import {unitConvert as unitConvertBoard} from './boards/unit-convert.js';
import {chickenRabbit as chickenRabbitBoard} from './boards/chicken-rabbit.js';
import {instrument as instrumentBoard} from './boards/instrument.js?v=guide21';
import {concept as conceptBoard} from './boards/concept.js?v=guide24';
import {organizer as organizerBoard} from './boards/organizer.js';
const planners={'factor-sum':factorPlan,'part-whole':partWhole,groups,fractions,columns,balance,compare,remainder:remainderPlan,perimeter:perimeterPlan,area:areaPlan,multiples:multiplesPlan,percent:percentPlan,rate:ratePlan,multiply:multiplyPlan,'long-div':longDivPlan,'ops-tree':opsTreePlan,convert:convertPlan,'unit-convert':unitConvertPlan,'chicken-rabbit':chickenRabbitPlan,instrument:instrumentPlan,concept:conceptPlan,organizer:organizerPlan};
const boards={factorSum,line:numberLine,bar,...distribution,...portions,...digits,...scales,...comparison,remainder:remainderBoard,geometry:geometryBoard,multiples:multiplesBoard,percent:percentBoard,rate:rateBoard,multiply:multiplyBoard,longDiv:longDivBoard,opsTree:opsTreeBoard,convert:convertBoard,unitConvert:unitConvertBoard,chickenRabbit:chickenRabbitBoard,instrument:instrumentBoard,concept:conceptBoard,organizer:organizerBoard};
export function prepare(input,core){
  const p=understand(input,core);
  if(!p)return null;
  p.steps=planners[p.kind](p);
  return new Session(p,core,input.wrong);
}
export function prepareStored(input,core){
  if(input.storedPlan?.source==='bank'){
    if(!input.questionHash||input.storedPlan.hash!==input.questionHash)return null;
    const p=validateBankPlan(input.storedPlan.plan,input.text);
    if(!p||!planners[p.kind])return null;
    if(p.kind==='instrument'&&input.conversionReady!==undefined){
      p.relation={...p.relation,conversion:!!p.relation.conversionOp&&input.conversionReady===true};
    }
    const steps=planners[p.kind](p);
    if(!Array.isArray(steps)||!steps.length)return null;
    p.steps=steps;
    return new Session(p,core,input.wrong);
  }
  const candidate=input.understanding||input.storedPlan?.understanding;
  if(!candidate)return null;
  if(!input.understanding&&(!input.questionHash||input.storedPlan?.hash!==input.questionHash))return null;
  const p=validateUnderstanding(candidate,input.text,input.verify,core);
  if(!p||!planners[p.kind])return null;
  p.steps=planners[p.kind](p);
  return new Session(p,core,input.wrong);
}
export function prepareOrganizer(input,core,waiting=false){
  const p=buildOrganizerPlan(input.text||'',waiting);
  p.steps=planners.organizer(p);
  return new Session(p,core,null);
}
export function renderBoard(session){
  const board=boards[session?.step?.board];
  return board?board(session):'';
}
export {validateUnderstanding,validateBankPlan,questionHash,questionContentHash};
const labels={read:'讀懂題目',model:'畫出關係',equation:'自己列式',check:'自己計算'};
function stem(p,s,w){
  let out='',at=0;
  for(const part of [...p.givens,{...p.unknown,id:'goal'}]){
    const {start,quote,id}=part;
    if(start<at||p.text.slice(start,start+quote.length)!==quote)continue;
    const active=s.stage==='read'||w.identify;
    const found=id==='goal'?s.task!=='tap':w.identify||!active||w.selected.includes(id);
    const cls=[found?id==='goal'?'rg-goal':'rg-fact':'',s.focus===id||w.level>1&&s.stage==='read'&&(s.task==='tap'?id==='goal':!found)?'rg-focus':''].join(' ');
    out+=fmtHtml(p.text.slice(at,start));
    out+=active?button(quote,'answer',id,'class="'+cls+'"'):'<span class="'+cls+'">'+fmtHtml(quote)+'</span>';
    at=start+quote.length;
  }
  return out+fmtHtml(p.text.slice(at));
}
const print=v=>String(v).replaceAll('-','−');
function demonstration(session){
  const {step:s,plan:p,acceptable:a}=session;
  switch(s.task){
    case 'build':return print(a[0]);
    case 'divide':return '上、下各再分 '+a.join('、')+' 份';
    case 'balance':return '兩邊同時 '+print(a)+p.relation.offset;
    case 'choose':return s.choices?.find(([v])=>v===a)?.[1]||({divide:'同除',rotate:'輪流各派一件',extra:'接另一段',rest:'黃色餘下部分',gap:'多出的一段','+':'接起來','-':'劃去',yes:'要',no:'不用'})[a]||a;
    case 'jump':return a==='-'?'向左跳':'向右跳';
    case 'collect':return p.givens.map(g=>g.quote).join('、');
    case 'place':case 'tap':return a==='goal'?p.unknown.quote:p.givens.find(g=>g.id===a)?.quote;
    default:return a;
  }
}
export function mount(session,heading,close){
  const p=session.plan;
  const wrap=document.createElement('aside');
  wrap.className='rg-panel';wrap.setAttribute('aria-label','解題引導');
  const saved=[...heading.childNodes];
  const cardRoot=heading.closest('.question, #question-card');
  if(cardRoot?.id==='question-card'||['sort','order','match'].includes(cardRoot?.dataset.exerciseKind))heading.after(wrap);
  else if(cardRoot)cardRoot.after(wrap);
  else document.body.append(wrap);
  document.body.classList.add('rg-open');
  const isStory=p.steps[0].stage==='read';
  if(isStory)heading.classList.add('rg-stem');
  function syncTool(s){
    const toolEl=cardRoot?.querySelector('.mathtool');
    if(!toolEl)return;
    toolEl.querySelectorAll('[data-count-scale]').forEach(g=>g.setAttribute('display','none'));
    toolEl.querySelectorAll('[data-unit-stage]').forEach(g=>g.setAttribute('display','none'));
    if(toolEl.hasAttribute('data-major'))toolEl.setAttribute('viewBox','0 0 440 88');
    toolEl.querySelectorAll('.rg-tool-hl').forEach(el=>el.classList.remove('rg-tool-hl'));
    toolEl.querySelectorAll('.rg-tool-trace').forEach(el=>el.remove());
    toolEl.classList.toggle('rg-reading-ruler',s?.key==='startVal'||s?.key==='endVal');
    const cue=s?.toolCue;
    if(!cue)return;
    if(cue==='first'||cue==='pointer'){
      toolEl.querySelector('[data-count-scale="'+cue+'"]')?.removeAttribute('display');
    }else if(cue==='hour'||cue==='minute'){
      toolEl.querySelector('[data-guide="'+cue+'"]')?.classList.add('rg-tool-hl');
    }else if(cue==='vertex'){
      const v=toolEl.querySelector('[data-first-vertex]');
      if(v){const dot=v.cloneNode(false);dot.removeAttribute('data-first-vertex');dot.setAttribute('fill','#d75421');dot.setAttribute('r','9');dot.classList.add('rg-tool-trace');toolEl.append(dot);}
    }else if(cue==='axis'){
      toolEl.querySelectorAll('[data-axis]').forEach(el=>el.classList.add('rg-tool-hl'));
    }else if(cue.startsWith('unit:')){
      const stage=Number(cue.slice(5));
      toolEl.setAttribute('viewBox','0 0 440 200');
      toolEl.querySelectorAll('[data-unit-stage]').forEach(g=>{if(Number(g.dataset.unitStage)<=stage)g.removeAttribute('display');});
    }else if(cue.startsWith('bar:')){
      const name=cue.slice(4);
      const label=[...toolEl.querySelectorAll('text[data-category]')].find(n=>n.textContent.replace(/\s+/g,'')===name.replace(/[·\s]/g,''));
      if(!label)return;
      label.classList.add('rg-tool-hl');
      const idx=label.dataset.category;
      if(['pie','icons'].includes(toolEl.dataset.chart)){
        toolEl.querySelectorAll('[data-sector="'+idx+'"],[data-icon="'+idx+'"]').forEach(n=>n.classList.add('rg-tool-hl'));
        return;
      }
      const bar=label.previousElementSibling;
      if(bar&&['circle','rect'].includes(bar.tagName)){
        bar.classList.add('rg-tool-hl');
        const [x,y]=bar.tagName==='circle'?[bar.cx.baseVal.value,bar.cy.baseVal.value]:[bar.x.baseVal.value+bar.width.baseVal.value/2,bar.y.baseVal.value];
        const line=document.createElementNS('http://www.w3.org/2000/svg','path');
        line.setAttribute('class','rg-tool-trace');
        line.setAttribute('d','M'+x+' '+y+' H48');
        line.setAttribute('stroke','#d75421');line.setAttribute('stroke-width','3');line.setAttribute('stroke-dasharray','6 4');line.setAttribute('fill','none');
        toolEl.append(line);
      }
    }
  }
  let lastStep=-1, stopAnim=null;
  function draw(forceAnim=false){
    stopAnim?.();stopAnim=null;
    const prevKeys=!forceAnim&&lastStep!==-1&&session.index!==lastStep?snapshotSvg(wrap):null;
    const s=session.step,w=session.state;
    if(isStory)heading.innerHTML=stem(p,s,w);
    syncTool(s);
    const board=boards[s.board];
    let controls=board?board(session):'';
    if(s.task==='place'&&!controls.includes('data-act="drop"')){
      const index=s.board==='bar'&&s.accept!=='goal'&&p.relation.mode==='bar'&&s.accept!==(p.relation.signs[0]==='-'?'a':'goal')||s.board==='compare'&&s.accept!==p.relation.long?1:0;
      let part=0;
      controls=controls.replace(/<rect /g,m=>part++===index?'<rect data-act="drop" ':m);
      if(s.board==='line')controls=controls.replace('<svg ','<svg data-act="drop" ');
    }
    if(s.stage==='read'&&['tap','collect'].includes(s.task))controls=cards(p).filter(([id])=>w.selected.includes(id)||id==='goal'&&s.task==='collect').map(([id,v])=>'<span class="rg-chip">'+fmtHtml(id==='goal'?'求 '+v:v)+'</span>').join('');
    if(['count','paint','strike'].includes(s.task)){
      controls+=button('−','count','-1')+'<strong>'+ (w.count??s.start??0)+'</strong>'+button('＋','count','1')+button('畫好了','test');
    }
    if(s.task==='build'&&!w.needSubtotal){
      const rawTokens=typeof s.tokens==='function'?[...new Set(s.tokens(session).filter(Boolean))]:s.tokens;
      const tokens=w.subtotal?[w.subtotal,s.partial.tail,'+','-','×','÷']:p.kind==='fractions'?[...session.fractionValues,'+','-']:rawTokens;
      controls+='<output>'+fmtHtml(print(w.tokens.join(''))||'選數字和符號')+'</output>'+
        tokens.map(t=>button(print(t),'token',t)).join('')+button('刪去','del')+button('對照圖','test','','class="rg-main"');
    }
    if(['fill','digit','numerator'].includes(s.task)||w.needSubtotal){
      if(w.needSubtotal)controls+='<strong>'+fmtHtml(print(w.prefix))+' ＝ </strong>';
      const imode=/[/−-]/.test(String(session.acceptable))?'text':String(session.acceptable).includes('.')?'decimal':'numeric';
      controls+='<input aria-label="這一步的數" maxlength="12" inputmode="'+imode+'">'+button('核對這步','test');
    }
    if(w.gate&&s.task==='choose')controls=controls.replaceAll('data-act="answer"','').replace(/<div class="rg-choices">[\s\S]*$|<button[\s\S]*$/,'')+button('再看一次圖','gate');
    if(s.stage==='check'&&session.equation)controls+='<output>'+fmtHtml(print(session.equation))+' ＝ ？</output>';
    if(w.assisted&&!['digit','fill'].includes(s.task)&&!w.needSubtotal)controls=(controls.match(/<svg[\s\S]*?<\/svg>/)?.[0]||'')+'<div>'+fmtHtml(demonstration(session))+'</div>'+button('完成這一步','assist');
    wrap.classList.toggle('compact',session.finished);
    wrap.classList.toggle('rg-hint',w.level>=2);
    wrap.innerHTML='<header><strong>'+labels[s.stage]+'　'+(session.index+1)+' / '+p.steps.length+'</strong>'+button('關閉','close')+'</header>'+
      '<p tabindex="-1"><span class="rg-say">'+fmtHtml(w.needSubtotal?'第一步算出多少？':w.rephrase?s.help[1]:s.ask)+'</span></p><div class="rg-controls">'+controls+'</div>'+
      '<div role="status">'+fmtHtml(w.message)+'</div><footer>'+
      (controls.includes('<svg')?button('重播','replay'):'')+
      (session.index?button('上一步','back'):'')+button('重做這步','redo')+(!session.finished&&!w.assisted?button('再幫我一點','help'):'')+'</footer>';
    const input=wrap.querySelector('input');
    if(input){input.value=w.draft??'';input.oninput=()=>{w.draft=input.value}}
    wrap.scrollTop=0;
    const shouldAnim=forceAnim||session.index!==lastStep;
    lastStep=session.index;
    if(shouldAnim)stopAnim=animateStep(wrap,prevKeys);
  }
  function click(e){
    const b=e.target.closest('[data-act]');
    if(!b)return;
    e.stopPropagation();e.preventDefault();
    const {act,val}=b.dataset,w=session.state;
    if(w.assisted&&wrap.querySelector('[data-act=assist]')&&!['assist','redo','close','back','replay'].includes(act))return;
    switch(act){
      case 'close':return close();
      case 'replay':draw(true);return;
      case 'back':session.back();break;
      case 'redo':session.retry();break;
      case 'help':session.help();break;
      case 'assist':session.assist();break;
      case 'gate':if(session.step.focus){w.message='點出題目中這次變化的資料。';w.identify=true}else {w.gate=false;w.rephrase=true}break;
      case 'token':if(w.tokens.length<(session.step.allFactors?2*p.relation.factors.length+1:29))w.tokens.push(val);break;
      case 'del':w.tokens.pop();break;
      case 'shade':w.count=Number(val);break;
      case 'count':w.count=Math.max(0,Math.min(session.step.max,(w.count??session.step.start??0)+Number(val)));break;
      case 'factor':{
        const [i,change]=val.split(':').map(Number);w.factors??=[1,1];
        w.factors[i]=Math.min(Math.floor(120/(i?p.relation.e:p.relation.d)),Math.max(1,w.factors[i]+change));break;
      }
      case 'left':case 'right':w[act]=val;break;
      case 'test':{
        delete w.draft;
        const s=session.step;
        if(s.task==='balance'&&(!w.left||!w.right)){w.message='天平斜了，另一邊要怎樣做？';break}
        session.attempt(s.task==='balance'?[w.left,w.right]:s.task==='divide'?w.factors||[1,1]:
          ['count','paint','strike'].includes(s.task)?String(w.count??s.start??0):wrap.querySelector('input')?.value.trim());break;
      }
      case 'card':w.card=val;w.message='再點圖中的位置。';break;
      case 'lab':{
        const [k,v]=val.split(':');
        session.lab??={};
        if(k==='comp'){
          session.lab.comp=v==='reset'?0:((session.lab.comp||0)+1)%4;
        }else{
          session.lab[k]=v===undefined?!session.lab[k]:(session.lab[k]===v?null:v);
        }
        break;
      }
      case 'org':if(w.card){session.orgSlots??={};session.orgSlots[val]=w.card;w.card=null;w.message='已放好，可繼續放其他卡或按「整理好了」。';}else w.message='先選一張小卡。';break;
      case 'drop':if(w.card)session.attempt(w.card);else w.message='先選一張小卡。';break;
      case 'answer':if(w.identify){if(val===session.step.focus){w.gate=false;w.identify=false;w.message='再判斷一次方向。'}else w.message='留意這一步的動作。'}else session.attempt(val);break;
      default:return;
    }
    draw();
    if(e.detail===0){
      const same=[...wrap.querySelectorAll('button[data-act]')].find(el=>el.dataset.act===act&&el.dataset.val===val);
      (same||wrap.querySelector('p')).focus({preventScroll:true});
    }
  }
  heading.addEventListener('click',click);
  wrap.onclick=click;
  wrap.onkeydown=e=>{if(e.key==='Enter'&&e.target.matches('input'))wrap.querySelector('[data-act=test]').click()};
  wrap.ondragstart=e=>{const b=e.target.closest('[data-act="card"]');if(b)e.dataTransfer.setData('text/plain',b.dataset.val)};
  wrap.ondragover=e=>e.preventDefault();
  wrap.ondrop=e=>{e.preventDefault();const b=e.target.closest('[data-act="drop"]');if(b){session.state.card=e.dataTransfer.getData('text/plain');b.dispatchEvent(new MouseEvent('click',{bubbles:true}))}};
  session.refresh=()=>draw();
  draw();
  return ()=>{
    delete session.refresh;
    stopAnim?.();stopAnim=null;
    syncTool(null);
    heading.removeEventListener('click',click);
    if(isStory){heading.replaceChildren(...saved);heading.classList.remove('rg-stem')}
    wrap.remove();document.body.classList.remove('rg-open');
  };
}

if(typeof window!=="undefined")window.BuiGuide={prepare,prepareStored,prepareOrganizer,validateUnderstanding,validateBankPlan,questionHash,questionContentHash,renderBoard,mount};
