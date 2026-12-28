import { render } from '/markdown.js';
const $ = id => document.getElementById(id), make = (tag, text = '', name = '') => { const node = document.createElement(tag); node.textContent = text; if (name) node.className = name; return node; };
const IDEAS = ['分析 P3 這次考績和數學練習，做成一份 PPT，給科組會議用', '為 P3 做一張減法退位工作紙，10 題，附答案，Word 檔', '哪些 P3 學生最需要跟進？用 Excel 列出，並說明原因', '教三年級學生認識分數的 PPT，一節課用'];
let all = { messages: [], files: [], plan: [], memory: [] }, open = '', drawn = '';
const post = async (url, body = {}) => { const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); if (!res.ok) throw new Error((await res.json()).error || '未能連線'); };
const safe = work => Promise.resolve().then(work).catch(error => { const note = make('p', error.message, 'problem'); $('messages').append(note); note.scrollIntoView(); });

function bubble(message) {
  if (message.role === 'user') { const node = make('div', message.text, 'me'); node.id = `m${message.id}`; return node; }
  const node = make('div', '', 'ai'), working = message.state === 'working';
  node.id = `m${message.id}`;
  if (message.steps.length || working) {
    const steps = make('ul', '', 'steps');
    for (const step of message.steps) steps.append(make('li', step.label + (step.who ? `：${step.who}` : '')));
    if (working && !message.text) steps.append(make('li', message.steps.length ? '處理中…' : '正在理解工作…', 'now'));
    node.append(steps);
  }
  if (message.text) { const text = make('div'); text.innerHTML = render(message.text, false); node.append(text); }
  const files = message.files.map(id => all.files.find(file => file.id === id)).filter(Boolean);
  if (files.length) { const chips = make('div', '', 'chips'); for (const file of files) { const chip = make('button', file.name); chip.type = 'button'; chip.dataset.icon = 'file'; chip.onclick = () => { show(file.id); $('side').scrollIntoView({ block: 'nearest' }); }; chips.append(chip); } node.append(chips); }
  if (message.warning) node.append(make('p', message.warning, 'problem'));
  if (message.state === 'stopped') node.append(make('p', '已停止。', 'cost'));
  if (!working && message.neurons) node.append(make('p', `用量：${message.neurons} neurons`, 'cost'));
  return node;
}
const atEnd = () => { const box = $('talk'); return box.scrollHeight - box.scrollTop - box.clientHeight < 120; };
function put(message) { const stay = atEnd(), old = $(`m${message.id}`), next = bubble(message); if (old) old.replaceWith(next); else $('messages').append(next); if (stay) $('talk').scrollTop = $('talk').scrollHeight; }
async function show(id) {
  const file = all.files.find(item => item.id === id) || all.files.at(-1);
  $('fileBox').hidden = !file; if (!file) { open = drawn = ''; return; }
  open = file.id;
  $('tabs').replaceChildren(...all.files.map(item => { const tab = make('button', item.name); tab.type = 'button'; tab.setAttribute('aria-pressed', item.id === open); tab.onclick = () => show(item.id); return tab; }));
  $('fileInfo').textContent = `${file.count} ${{ slides: '張投影片', document: '頁以上', sheet: '個工作表' }[file.kind]}${file.version > 1 ? `・第 ${file.version} 版` : ''}`;
  $('get').href = `/file/${file.id}`; $('fileProblem').hidden = !file.problems.length; $('fileProblem').textContent = file.problems.join('；');
  const key = `${file.id}/${file.version}`; if (key === drawn) return; drawn = key;
  const { html } = await (await fetch(`/file/${file.id}/preview`)).json(); if (drawn === key) { $('preview').innerHTML = html; }
}
function side() {
  $('planBox').hidden = !all.plan.length; $('plan').replaceChildren(...all.plan.map(item => make('li', item.text, item.done ? 'done' : '')));
  $('side').hidden = !all.plan.length && !all.files.length; void show(open);
}
function notes() { $('notes').replaceChildren(...all.memory.map((note, at) => { const row = make('li', note), gone = make('button', ''); gone.dataset.icon = 'trash'; gone.setAttribute('aria-label', `刪除：${note}`); gone.onclick = () => safe(() => post('/forget', { at })); row.append(gone); return row; })); if (!all.memory.length) $('notes').append(make('li', '暫時沒有。可以說「以後簡報都不要列學生姓名」。')); }
const used = () => { $('used').textContent = all.neurons ? `這次對話：${all.neurons} neurons` : ''; };
function draw() { $('start').hidden = all.messages.length > 0; $('messages').replaceChildren(...all.messages.map(bubble)); $('stop').hidden = !all.busy; if (all.messages.length) $('talk').scrollTop = $('talk').scrollHeight; used(); side(); notes(); }

new EventSource('/events').onmessage = event => {
  const change = JSON.parse(event.data);
  if (change.models) $('model').replaceChildren(...change.models.map(model => { const option = make('option', `${model.name}（${model.about}）`); option.value = model.id; return option; }));
  if (change.all) { all = change.all; if (change.models) $('model').value = all.model; draw(); }
  if (change.file) { const at = all.files.findIndex(file => file.id === change.file.id); if (at < 0) all.files.push(change.file); else all.files[at] = change.file; open = change.file.id; side(); }
  if (change.message) { const at = all.messages.findIndex(item => item.id === change.message.id); if (at >= 0) all.messages[at] = change.message; put(change.message); }
  if (change.plan) { all.plan = change.plan; side(); }
  if (change.memory) { all.memory = change.memory; notes(); }
  if (change.neurons !== undefined) { all.neurons = change.neurons; used(); }
};
const grow = () => { $('box').style.height = 'auto'; $('box').style.height = `${$('box').scrollHeight + 2}px`; };
$('box').oninput = grow;
$('box').onkeydown = event => { if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && matchMedia('(pointer: fine)').matches) { event.preventDefault(); $('ask').requestSubmit(); } };
$('ask').onsubmit = event => { event.preventDefault(); const text = $('box').value.trim(); if (!text) return; void safe(async () => { await post('/ask', { text, model: $('model').value }); $('box').value = ''; grow(); }); };
$('stop').onclick = () => safe(() => post('/stop'));
$('fresh').onclick = () => safe(async () => { if (all.busy && !confirm('工作仍在進行。停止並開始新對話？')) return; await post('/new'); $('box').focus(); });
$('memoryOpen').onclick = () => $('memory').showModal();
for (const idea of IDEAS) { const button = make('button', idea); button.type = 'button'; button.onclick = () => { $('box').value = idea; grow(); $('box').focus(); }; $('ideas').append(button); }
