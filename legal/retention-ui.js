'use strict';
const el=id=>document.getElementById(id);
const labels={due:'到期待覆核',unknown:'日期待確認',waiting:'未到期'};
const url='/admin/retention/records';
let entries=[];
function draw(){
  const q=el('find').value.trim().toLowerCase(), status=el('filter').value;
  el('summary').textContent=Object.entries(labels).map(([k,v])=>v+' '+entries.filter(s=>s.status===k).length+' 人').join('　');
  const box=el('rows');
  box.replaceChildren();
  for(const s of entries){
    if((status&&s.status!==status)||!(s.name+' '+s.studentid).toLowerCase().includes(q))continue;
    const row=document.createElement('article');
    row.dataset.status=s.status;
    const info=document.createElement('div'),title=document.createElement('strong');
    title.textContent=s.name+' · '+s.studentid;
    info.append(title,labels[s.status]+(s.deadline?'　到期日 '+s.deadline:''));
    const date=document.createElement('input');
    date.type='date'; date.value=s.departure||'';
    date.setAttribute('aria-label',s.studentid+' 離校日期');
    row.append(info,date);
    for(const clear of [false,true]){
      if(clear&&!s.departure)continue;
      const button=document.createElement('button');
      button.textContent=clear?'撤銷日期':'儲存日期';
      if(!clear)button.className='save';
      button.onclick=async()=>{
        if(!clear&&!date.value){date.required=true;date.reportValidity();return}
        if(!confirm(s.name+' ('+s.studentid+') '+(clear?'撤銷離校日期？':'確認離校日期為 '+date.value+'？')))return;
        button.disabled=true;
        try{
          const res=await fetch(url,{method:'PUT',headers:{'Content-Type':'application/json','X-Retention-Edit':'1'},
            body:JSON.stringify({studentid:s.studentid,revision:s.revision,departure:clear?null:date.value})});
          if(res.status===400){alert('請輸入有效的離校日期，不能選擇未來日期。');return}
          await load(res.ok?'已儲存。':res.status===409?'資料已變更，請重新核對。':'未能儲存，請重新解鎖管理員。');
        }catch{alert('連線中斷，請重新整理確認。')}finally{button.disabled=false}
      };
      row.append(button);
    }
    box.append(row);
  }
  if(!box.children.length)box.textContent='沒有符合條件的學生。';
}
async function load(message=''){
  try{
    const response=await fetch(url,{cache:'no-store'});
    if(!response.ok)throw Error();
    entries=await response.json();el('notice').textContent=message;draw();
  }catch{
    entries=[];el('summary').textContent='';el('rows').replaceChildren();
    el('notice').textContent='未能讀取名單。請確認已解鎖管理員及連接學校資料庫。';
  }
}
el('filter').onchange=el('find').oninput=draw;
window.addEventListener('pageshow',()=>load());
