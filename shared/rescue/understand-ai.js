import {understand} from './understand.js?v=guide23';
// Strictly validate AI-supplied or stored { kind, givens, unknown, relation } before building any lesson.
const ALLOWED_KINDS=new Set(['part-whole','compare','groups','remainder','perimeter','area','multiples','percent','rate','fractions','balance']);
const BANK_KINDS=new Set(['factor-sum','part-whole','groups','fractions','columns','balance','compare','remainder','perimeter','area','multiples','percent','rate','multiply','long-div','ops-tree','convert','unit-convert','chicken-rabbit','instrument','concept']);

export function questionHash(q){
  const stable=value=>Array.isArray(value)?value.map(stable):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().filter(k=>k!=='rescuePlan').map(k=>[k,stable(value[k])])):value;
  const raw=JSON.stringify(stable(q));
  let h=2166136261;
  for(let i=0;i<raw.length;i++){h^=raw.charCodeAt(i);h=Math.imul(h,16777619);}
  return 'v2_'+(h>>>0).toString(36);
}

export function questionContentHash(q){
  const skip=new Set(['id','bankId','unitCode','rescuePlan','byAi','localSupplement']);
  const stable=value=>Array.isArray(value)?value.map(stable):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().filter(k=>!skip.has(k)).map(k=>[k,stable(value[k])])):value;
  const raw=JSON.stringify(stable(q));
  let h=2166136261;
  for(let i=0;i<raw.length;i++){h^=raw.charCodeAt(i);h=Math.imul(h,16777619);}
  return 'c1_'+(h>>>0).toString(36);
}

export function validateBankPlan(plan,text){
  if(!plan||typeof plan!=='object'||!BANK_KINDS.has(plan.kind))return null;
  if(!plan.relation||typeof plan.relation!=='object')return null;
  const raw=String(plan.text||text||'').trim();
  if(!raw)return null;
  if(plan.kind==='concept'){
    const prompts=plan.relation.prompts;
    if(!Array.isArray(prompts)||!prompts.length||prompts.length>6)return null;
    for(const st of prompts){
      if(!st||typeof st.ask!=='string'||!st.ask.trim()||st.accept==null)return null;
      if((!st.task||st.task==='choose')&&(!Array.isArray(st.choices)||st.choices.length<2))return null;
    }
  }
  const givens=Array.isArray(plan.givens)?plan.givens:[];
  const unknown=plan.unknown&&typeof plan.unknown==='object'?plan.unknown:{};
  return {version:2,kind:plan.kind,text:raw,givens,unknown,relation:plan.relation,fromBank:true};
}

export function validateUnderstanding(candidate,text,verify,core){
  if(!candidate||typeof candidate!=='object'||!ALLOWED_KINDS.has(candidate.kind))return null;
  if(!candidate.relation||typeof candidate.relation!=='object')return null;
  const raw=String(text||'').trim();
  if(!raw||typeof verify!=='function'||!Array.isArray(candidate.givens)||candidate.givens.length<2||candidate.givens.length>6||!candidate.unknown?.quote)return null;
  const givens=[];
  let end=0;
  for(const g of candidate.givens){
    if(!g||typeof g.quote!=='string'||!g.quote.trim()||typeof g.value!=='string'||!/^\d{1,9}(?:[./]\d{1,8})?$/.test(g.value)||!core.evaluate(g.value))return null;
    if(typeof g.unit!=='string'||!g.unit||g.unit.length>8||!g.quote.includes(g.unit))return null;
    const id=String.fromCharCode(97+givens.length);
    if(g.id!==id)return null;
    const occurrence=g.occurrence??0;
    if(!Number.isInteger(occurrence)||occurrence<0||occurrence>=raw.length)return null;
    let start=-1;
    for(let k=0;k<=occurrence;k++){start=raw.indexOf(g.quote,start+1);if(start<0)return null}
    const numbers=g.quote.match(/\d+(?:[./]\d+)?/g);
    if(start<end||numbers?.length!==1||numbers[0]!==g.value||!g.quote.replace(/\s/g,'').includes(g.value+g.unit))return null;
    if(/^\d/.test(g.quote)&&/[\d./]/.test(raw[start-1]||''))return null;
    end=start+g.quote.length;
    givens.push({id,value:g.value,unit:g.unit,quote:g.quote,label:g.quote.split(g.value)[0].trim(),start,occurrence});
  }
  const {quote,unit}=candidate.unknown;
  if(typeof quote!=='string'||!quote.trim()||typeof unit!=='string'||!unit||!quote.includes(unit)||raw.lastIndexOf(quote)<end)return null;
  const unknown={quote,unit,label:quote,start:raw.lastIndexOf(quote)};
  const rel=candidate.relation;
  if(typeof rel.expression!=='string'||rel.expression.length>150)return null;
  const norm=x=>String(x).replace(/\s/g,'').replaceAll('*','×').replaceAll('−','-');
  const matches=x=>norm(rel.expression)===norm(x);
  const {kind}=candidate;
  const [a,b]=givens;
  let relation;
  if(kind==='part-whole'){
    const signs=rel.signs;
    if(!Array.isArray(signs)||signs.length!==givens.length-1||signs.length>2||!signs.every(x=>x==='+'||x==='-')||givens.some(g=>g.unit!==unit||g.value.includes('/')))return null;
    const mode=signs.length===1?'bar':'line';
    if(rel.mode!==mode)return null;
    let stock=+a.value;
    if(signs.some((op,i)=>(stock+=Number(op+givens[i+1].value))<0))return null;
    relation={mode,signs,expression:a.value+signs.map((op,i)=>op+givens[i+1].value).join('')};
  }else if(kind==='compare'&&givens.length===2){
    if(a.unit!==unit||b.unit!==unit||!givens.every(g=>/^\d+$/.test(g.value))||+a.value===+b.value)return null;
    const [long,short]=+a.value>+b.value?[a,b]:[b,a];
    if(rel.long!==long.id)return null;
    relation={long:long.id,expression:long.value+'-'+short.value};
  }else if(kind==='groups'&&givens.length===2){
    const group=givens.find(g=>g.id===rel.groups), share=rel.mode==='share';
    const item=givens.find(g=>g.id===(share?rel.all:rel.each));
    if(!group||!item||item===group||item.unit!==unit||!['equal','share'].includes(rel.mode)||!Number.isInteger(+group.value)||+group.value<1||+group.value>60)return null;
    relation=share?{mode:'share',groups:group.id,all:item.id,expression:item.value+'÷'+group.value}:{mode:'equal',groups:group.id,each:item.id,expression:group.value+'×'+item.value};
  }else{
    // Richer models have derived fields. Only rebuild those from verified local quantities.
    const local=understand({text:raw,verify},core);
    if(!local||local.kind!==kind||!matches(local.relation.expression)||local.givens.length!==givens.length||local.givens.some((g,i)=>g.value!==givens[i].value||g.unit!==givens[i].unit))return null;
    return {...local,fromAi:true};
  }
  if(!matches(relation.expression)||!core.evaluate(relation.expression)||!verify(relation.expression))return null;
  return {version:2,kind,text:raw,givens,unknown,relation,fromAi:true};
}

export function buildOrganizerPlan(text,waiting=false){
  const raw=String(text||'').trim();
  const nums=[...raw.matchAll(/\d+(?:\/\d+|\.\d+)?\s*(?:平方厘米|平方米|厘米|毫米|公斤|公升|公里|小時|分鐘|倍|%|％|個|名|粒|枝|支|本|件|元|盒|包|人|顆|張|隻|朵|米|瓶|杯|塊|條|片|套|輛|箱|克|升)?/g)]
    .map(m=>m[0].trim()).filter(Boolean).slice(0,4);
  const clauses=raw.split(/[，。？！；,!?;\n]+/).map(s=>s.trim()).filter(Boolean);
  const askClause=clauses.findLast(c=>/多少|幾|求|計算|哪|甚麼|什麼/.test(c))||clauses.at(-1)||'看清題目要問甚麼';
  const askLine=askClause.length>22?askClause.slice(0,21)+'…':askClause;
  return {version:1,kind:'organizer',text:raw,givens:[],unknown:{},relation:{nums:[...new Set(nums)],askLine,waiting}};
}
