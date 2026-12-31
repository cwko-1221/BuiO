// Strictly validate AI-supplied or stored { kind, givens, unknown, relation } before building any lesson.
const ALLOWED_KINDS=new Set(['part-whole','compare','groups','remainder','perimeter','area','multiples','percent','rate','fractions','balance']);

export function questionHash(q){
  const raw=JSON.stringify({
    type:q?.type||'',tool:q?.tool||'',prompt:q?.prompt||'',text:q?.text||'',
    answer:q?.answer??'',expression:q?.expression||'',unit:q?.unit||'',
    options:Array.isArray(q?.options)?q.options:undefined
  });
  let h=2166136261;
  for(let i=0;i<raw.length;i++){h^=raw.charCodeAt(i);h=Math.imul(h,16777619);}
  return 'v1_'+(h>>>0).toString(36);
}

export function validateUnderstanding(candidate,text,verify,core){
  if(!candidate||typeof candidate!=='object'||!ALLOWED_KINDS.has(candidate.kind))return null;
  if(!candidate.relation||typeof candidate.relation!=='object')return null;
  const raw=String(text||'').trim();
  if(!raw)return null;
  // Validate givens quotes exist verbatim in text and values match
  const givens=[];
  if(Array.isArray(candidate.givens)){
    let lastEnd=0;
    for(let i=0;i<candidate.givens.length;i++){
      const g=candidate.givens[i];
      if(!g||typeof g.quote!=='string'||!g.quote||typeof g.value!=='string')return null;
      if(!core.evaluate(g.value))return null;
      const occ=Number.isInteger(g.occurrence)&&g.occurrence>=0?g.occurrence:0;
      let start=-1, from=0;
      for(let k=0;k<=occ;k++){
        start=raw.indexOf(g.quote,from);
        if(start<0)return null;
        from=start+1;
      }
      if(!g.quote.includes(g.value))return null;
      if(start<lastEnd)return null;
      lastEnd=start+g.quote.length;
      givens.push({
        id:typeof g.id==='string'&&g.id?g.id:String.fromCharCode(97+i),
        value:g.value,
        unit:typeof g.unit==='string'?g.unit:'',
        label:typeof g.label==='string'?g.label:'',
        quote:g.quote,start,occurrence:occ
      });
    }
  }
  // Validate unknown quote if present
  let unknown={};
  if(candidate.unknown&&candidate.unknown.quote){
    const uq=String(candidate.unknown.quote);
    const uStart=raw.lastIndexOf(uq);
    if(uStart<0)return null;
    unknown={start:uStart,quote:uq,label:uq,unit:String(candidate.unknown.unit||givens[0]?.unit||'')};
  }
  // Verify mathematical relation locally against verify()
  const rel={...candidate.relation};
  if(candidate.kind==='remainder'){
    const allG=givens.find(g=>g.id===rel.all), eachG=givens.find(g=>g.id===rel.each);
    if(!allG||!eachG||+eachG.value<1)return null;
    const q=Math.floor(+allG.value/+eachG.value), rem=+allG.value%+eachG.value;
    const ans=rel.askMode==='ceil'?q+(rem>0?1:0):rel.askMode==='floor'?q:rem;
    if(verify&&!verify(String(ans)))return null;
    rel.q=q;rel.rem=rem;rel.expression=allG.value+'÷'+eachG.value;
  }else{
    if(typeof rel.expression!=='string'||!core.evaluate(rel.expression))return null;
    if(verify&&!verify(rel.expression))return null;
  }
  return {version:1,kind:candidate.kind,text:raw,givens,unknown,relation:rel,fromAi:true};
}

export function buildOrganizerPlan(text,waiting=false){
  const raw=String(text||'').trim();
  const nums=[...raw.matchAll(/\d+(?:\/\d+|\.\d+)?\s*(?:平方厘米|平方米|厘米|毫米|公斤|公升|公里|小時|分鐘|%|％|個|名|粒|枝|支|本|件|元|盒|包|人|顆|張|隻|朵|米|瓶|杯|塊|條|片|套|輛|箱|克|升)?/g)]
    .map(m=>m[0].trim()).filter(Boolean).slice(0,4);
  const clauses=raw.split(/[，。？！；,!?;\n]+/).map(s=>s.trim()).filter(Boolean);
  const askClause=clauses.findLast(c=>/多少|幾|求|計算|哪|甚麼|什麼/.test(c))||clauses.at(-1)||'看清題目要問甚麼';
  const askLine=askClause.length>22?askClause.slice(0,21)+'…':askClause;
  return {version:1,kind:'organizer',text:raw,givens:[],unknown:{},relation:{nums:[...new Set(nums)],askLine,waiting}};
}
