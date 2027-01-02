// The teacher's side of every arcade game, made to be shown on the classroom screen.
import { L, $, $$, esc, element, line, store, time, wait, preview, uuid, lite } from './kit.js';
import { Room } from './net.js';
import { Sound, SHELL_SOUNDS } from './audio.js';

const params = new URLSearchParams(location.search), app = $('#app'), hub = preview ? '/games/preview?role=teacher' : '/games';
const leave = url => (window.BuiNetwork?.goTo ? window.BuiNetwork.goTo(url) : location.assign(url));
const sound = new Sound(); sound.add(SHELL_SOUNDS); const pageId = (sessionStorage.arcadePage ||= uuid());
let game, room, view, open, timing = {}, players = [], shared = {}, fields = null, phase = 'opening';
const id = params.get('game');

const bar = (more = '') => `<header class="bui-bar"><a class="bui-back" href="${hub}" data-close>${L('關閉房間', 'Close room')}</a><strong class="bui-title">${esc(L(game.name))}</strong>${more}<button class="round" data-sound aria-label="${L('聲音', 'Sound')}">${line(sound.muted ? 'mute' : 'sound')}</button><button class="round" data-full aria-label="${L('全螢幕', 'Full screen')}">${line('full')}</button></header>`;
addEventListener('click', event => {
  const mute = event.target.closest('[data-sound]'); if (mute) mute.innerHTML = line(sound.toggle() ? 'mute' : 'sound');
  if (event.target.closest('[data-full]')) { if (document.fullscreenElement) document.exitFullscreen?.(); else document.documentElement.requestFullscreen?.().catch(() => {}); }
  if (event.target.closest('[data-close]')) { event.preventDefault(); if (phase === 'end' || phase === 'stop') return leave(hub); ask(L('要關閉房間嗎？', 'Close the room?'), L('所有學生會離開，今次成績不會保留。', 'Every pupil will leave and this game is not kept.'), L('關閉房間', 'Close room'), async () => { await room.call('host:close').catch(() => {}); sessionStorage.removeItem('arcadeRoom'); leave(hub); }); }
});
function ask(title, text, yes, act) { $('.ask')?.remove(); const box = element(`<div class="ask" role="dialog" aria-modal="true"><div class="paper"><h2>${title}</h2><p>${text}</p><div class="row"><button class="btn" data-no>${L('取消', 'Cancel')}</button><button class="btn main" data-yes>${yes}</button></div></div></div>`); document.body.append(box); $('[data-no]', box).onclick = () => box.remove(); $('[data-yes]', box).onclick = () => { box.remove(); act(); }; $('[data-no]', box).focus(); }
function stop(message) { phase = 'stop'; view?.destroy?.(); view = null; app.innerHTML = `<div class="centre"><div class="paper"><h1>${esc(message)}</h1><a class="btn main big" href="${hub}">${L('返回大堂', 'Back to the lobby')}</a></div></div>`; window.BuiLoading?.ready?.(); }
let noteTimer; function note(text) { $('.host-note')?.remove(); const item = element(`<div class="host-note" role="status">${esc(text)}</div>`); document.body.append(item); clearTimeout(noteTimer); noteTimer = setTimeout(() => item.remove(), 3500); }

async function start() {
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = `/arcade/games/${encodeURIComponent(id)}/style.css?v=20261227`; document.head.append(css);
  try { game = (await import(`../games/${encodeURIComponent(id)}/host.js`)).default; } catch (error) { console.warn(error); return leave(hub); }
  document.title = `${L(game.name)} | BuiO`; document.body.dataset.game = id;
  const kept = (() => { try { return JSON.parse(sessionStorage.arcadeRoom); } catch { return null; } })(), again = kept && kept.ask === location.search;
  const settings = Object.fromEntries(params), body = { game: id, setId: params.get('setId') || '', settings, pageId, requestId: again ? kept.requestId : uuid() };
  room = new Room({ rejoin: () => ['host:resume', { code: open.code, resumeKey: open.resumeKey, pageId }] });
  room.on('link', ({ up }) => { if (up) $('.offline')?.remove(); else if (!$('.offline') && phase !== 'end' && phase !== 'stop') document.body.append(element(`<div class="offline" role="status">${L('連線中斷，正在重新連接…', 'Connection lost. Reconnecting…')}</div>`)); });
  room.on('room:roster', data => { players = data.players; shared = data.shared; fields = data.fields; drawPlayers(); view?.update(players, shared, fields, data.points); });
  room.on('room:fields', data => { fields = data; drawPlayers(); });
  room.on('room:news', data => { shared = data.shared; view?.news(data.item, shared); }); room.on('room:peers', list => view?.peers(list));
  room.on('room:time', data => { timing = data; }); room.on('room:start', data => { timing = data; live(); }); room.on('room:closing', () => { note(L('時間到！正在計算成績…', "Time's up! Adding up the scores…")); sound.play('end'); phase = 'closing'; });
  room.on('room:ended', results); room.on('room:closed', data => { if (phase !== 'end') stop(L('房間已關閉。', 'The room is closed.')); }); room.on('host:replaced', () => stop(L('課堂已在另一個分頁開啟。', 'This class is open in another tab.')));
  room.on('gone', () => { if (phase !== 'end') stop(L('這個房間已經完結。', 'This room has ended.')); }); room.on('back', reply => { timing = reply; players = reply.players; shared = reply.shared; fields = reply.fields; if (reply.phase === 'playing' && phase === 'lobby') live(); drawPlayers(); view?.update(players, shared, fields, reply.points); });
  for (let i = 0; ; i++) try {
    open = again && kept.code ? await room.call('host:resume', { code: kept.code, resumeKey: kept.resumeKey, pageId }) : await room.call('host:create', body, { timeout: 12000 }); break;
  } catch (error) {
    if (again && error.status === 404) { sessionStorage.removeItem('arcadeRoom'); return leave(hub); } if (error.status === 403) return leave('/'); if (error.status && error.status < 500 && error.status !== 429 && error.code !== 'CREATING' || i > 5) return stop(error.message); await wait(900);
  }
  sessionStorage.arcadeRoom = JSON.stringify({ ask: location.search, requestId: body.requestId, code: open.code, resumeKey: open.resumeKey }); room.joined = true; timing = open; players = open.players; shared = open.shared; fields = open.fields;
  if (open.phase === 'playing') live(); else lobby();
}

function lobby() {
  phase = 'lobby';
  app.innerHTML = `${bar()}<div class="host-lobby${fields ? ' arenas' : ''}"><section class="hero" style="--hero:url(/shared/art/arcade-${id}.webp?v=20261227)"><div><h1>${esc(L(game.name))}</h1><p>${esc(L(game.lead))}</p></div></section>
    <section class="paper join"><h2>${L('學生這樣加入', 'How pupils join')}</h2><ol><li>${L('登入 BuiO，開啟「遊戲問答」', 'Sign in to BuiO and open Quiz Games')}</li><li>${L('選擇這個房間', 'Choose this room')}</li></ol><div class="code"><small>${L('房間', 'Room')}</small><b>${open.code.slice(0, 3)} ${open.code.slice(3)}</b></div><p class="set">${esc(open.setTitle)} · ${open.questionCount} ${L('題', 'questions')} · ${open.settings.minutes} ${L('分鐘', 'minutes')}</p></section>
    <section class="paper people"><header><h2>${L('已加入', 'Joined')} <b id="count">0</b></h2><button class="btn main big" id="go" disabled>${L('開始遊戲', 'Start the game')}</button></header><div id="people" class="chips"></div></section></div>`;
  window.BuiLoading?.ready?.(); drawPlayers();
  $('#go').onclick = async () => { const waiting = players.filter(p => p.connected && !p.ready).length, begin = async () => { $('#go').disabled = true; try { timing = await room.call('host:start'); live(); } catch (error) { note(error.message); drawPlayers(); } }; if (waiting) ask(L(`還有 ${waiting} 人未下載好`, `${waiting} still loading`), L('現在開始的話，他們下載好後會自動加入。', 'If you start now, they join by themselves once loaded.'), L('現在開始', 'Start now'), begin); else begin(); };
  game.warm?.();
}
function drawPlayers() {
  if (phase !== 'lobby') return; const before = $('#people').dataset.n | 0, here = players.filter(p => p.connected); $('#count').textContent = here.length; $('#go').disabled = !here.length; $('#people').dataset.n = here.length; if (here.length > before) sound.play('join');
  const tag = p => game.tag?.(p); if (game.tag) here.sort((a, b) => (tag(a)?.n || 9) - (tag(b)?.n || 9));
  const chip = p => `<span class="${p.ready ? 'ready' : ''}"${tag(p) ? ` style="border-color:${tag(p).color};box-shadow:inset 0 0 0 2px ${tag(p).color}"` : ''}>${tag(p) ? `<b style="color:${tag(p).color}">${esc(tag(p).text)}</b>` : ''}${esc(p.name)}<em>${p.ready ? line('check') : ''}</em></span>`, none = `<p>${L('等候學生加入…', 'Waiting for pupils…')}</p>`;
  if (!fields) { $('#people').innerHTML = here.length ? here.map(chip).join('') : none; return; }
  // One card for each arena, and everybody who has not picked yet.
  const free = here.filter(p => !p.field); $('#people').className = 'host-fields';
  $('#people').innerHTML = (fields.free ? arranger(here.length) : '') + fields.list.map(field => { const at = game.place?.(field.place), all = here.filter(p => p.field === field.id); const rows = game.teams && fields.teams > 1 ? game.teams.slice(0, fields.teams).map((team, i) => { const list = all.filter(p => p.team === i); return `<div class="team-row" style="--team:${team.color};--deep:${team.dark}"><b>${esc(L(team.name))} ${list.length}</b><div class="chips">${list.map(chip).join('')}</div></div>`; }).join('') : `<div class="chips">${all.map(chip).join('') || `<p>${L('未有同學', 'Nobody yet')}</p>`}</div>`; return `<div class="host-field ${at?.kind || ''}"><h3>${L(`第 ${field.id} 場`, `Arena ${field.id}`)}${at ? `<span>${esc(L(at.name))}</span>` : ''}<b>${all.length} / ${fields.most}</b></h3>${rows}</div>`; }).join('') + (fields.more && !fields.free ? `<button class="host-field add" id="addField">${line('plus')}${L('加一場', 'Add an arena')}</button>` : '') + `<div class="free"><h3>${L('未選場', 'Not in an arena yet')} <b>${free.length}</b></h3><div class="chips">${here.length ? free.map(chip).join('') || `<p>${L('全部同學已選場', 'Everyone has an arena')}</p>` : none}</div>${free.length ? `<small>${L('按「開始遊戲」時會自動編入。', 'They are given a seat when you start.')}</small>` : ''}</div>`;
  for (const button of $$('[data-arrange]')) button.onclick = () => { const [key, value] = button.dataset.arrange.split(':'); room.call('host:arrange', { [key]: Number(value) }).then(reply => { fields = reply.fields; const old = document.activeElement?.dataset?.step; drawPlayers(); $(`[data-step="${old || button.dataset.step}"]`)?.focus(); }).catch(error => note(error.message)); };
  if ($('#addField')) $('#addField').onclick = () => room.call('host:field').then(reply => { fields = reply.fields; drawPlayers(); }).catch(error => note(error.message));
}

/** Two numbers the teacher may change until the start: how many arenas, and how many teams in each. */
function arranger(n) {
  const { list, teams, auto, seats } = fields, options = Object.keys(seats).map(Number), count = auto ? Math.min(8, Math.max(1, Math.ceil(n / (seats[teams] * teams)), list.filter(field => field.players.length).length)) : list.length, low = Math.floor(n / count / teams), high = Math.ceil(n / count / teams), size = low === high ? `${high}` : `${low}–${high}`;
  const step = (key, value, min, max, text) => `<div class="stepper"><span>${text}</span><button data-step="${key}-" data-arrange="${key}:${value - 1}"${value <= min ? ' disabled' : ''} aria-label="${L('減少', 'Fewer')}">−</button><b>${value}</b><button data-step="${key}+" data-arrange="${key}:${value + 1}"${value >= max ? ' disabled' : ''} aria-label="${L('增加', 'More')}">+</button></div>`;
  return `<div class="arrange">${step('arenas', auto && !n ? list.length : count, 1, 8, L('同時開幾場', 'Arenas'))}${step('teams', teams, options[0], options[options.length - 1], L('每場幾隊', 'Teams in each'))}<p>${!n ? L('等候時可以隨時更改，按「開始遊戲」就定下來。', 'Change these any time before you start.') : auto ? L(`現在 ${n} 人，會用 ${count} 場。人多時自動加場。`, `${n} pupils: ${count} arena${count > 1 ? 's' : ''} will be used. More open when needed.`) : L(`現在 ${n} 人，每隊約 ${size} 人。人數不足，由電腦玩家補上。`, `${n} pupils: about ${size} in each team. Computer players fill empty places.`)}</p></div>`;
}

let clock;
function live() {
  if (phase === 'live') return; phase = 'live';
  app.innerHTML = `<div class="live"><header class="live-bar"><strong>${esc(L(game.name))}</strong><span class="live-code">${L('房間', 'Room')} ${open.code}</span><b class="live-clock" id="clock"></b><button class="btn" id="more">${line('plus')}2 ${L('分鐘', 'min')}</button><button class="btn stop" id="stop">${L('提早完結', 'End now')}</button><button class="round" data-sound aria-label="${L('聲音', 'Sound')}">${line(sound.muted ? 'mute' : 'sound')}</button><button class="round" data-full aria-label="${L('全螢幕', 'Full screen')}">${line('full')}</button></header><div class="live-view" id="live"></div></div>`; window.BuiLoading?.ready?.();
  $('#more').onclick = async () => { try { timing = await room.call('host:extend'); note(L('已加 2 分鐘', 'Added 2 minutes')); } catch (error) { note(error.message); } };
  $('#stop').onclick = () => ask(L('要提早完結嗎？', 'End the game now?'), L('會立即計算成績，學生仍可重溫錯題。', 'Scores are added up now, and pupils can still review their mistakes.'), L('完結', 'End now'), () => room.call('host:end').catch(error => note(error.message)));
  view = game.mount($('#live'), { room, settings: open.settings, sound, lite, left: () => (timing.endsAt - room.now()) / 1000, news: open.news || [] }); view.update(players, shared, fields, open.points); clearInterval(clock); let count = 9;
  clock = setInterval(() => { const el = $('#clock'); if (!el) return clearInterval(clock); const before = (timing.startedAt - room.now()) / 1000, left = (timing.endsAt - room.now()) / 1000; el.textContent = before > 0 ? Math.ceil(before) : time(left); el.classList.toggle('hurry', before <= 0 && left < 60); const s = Math.ceil(before); if (before > 0 && s !== count && s < 4) { count = s; sound.play('count'); } }, 200);
}

function results(data) {
  $('.host-note')?.remove();
  phase = 'end'; view?.destroy(); view = null; clearInterval(clock); $('.ask')?.remove(); sessionStorage.removeItem('arcadeRoom');
  const all = data.players.reduce((sum, p) => ({ a: sum.a + p.answered, c: sum.c + p.correct }), { a: 0, c: 0 }), podium = data.players.slice(0, 3);
  app.innerHTML = `${bar()}<div class="host-end"><section class="podium">${[1, 0, 2].filter(i => podium[i]).map(i => `<div class="step s${i + 1}"><div class="who">${game.avatar?.(podium[i]) || ''}<b>${esc(podium[i].name)}</b><span>${podium[i].score.toLocaleString()}</span></div><i>${podium[i].place ?? i + 1}</i></div>`).join('')}</section>
    <section class="paper"><h2>${L('全班成績', 'Class results')}</h2><div class="stats"><div><b>${data.players.length}</b>${L('位學生', 'pupils')}</div><div><b>${all.a}</b>${L('次作答', 'answers')}</div><div><b>${all.a ? Math.round(all.c / all.a * 100) : 0}%</b>${L('準確率', 'accuracy')}</div></div>${game.summary?.(data) || ''}</section>
    <section class="paper"><h2>${L('最多人答錯', 'Most missed')}</h2>${data.hard.length ? `<ol class="hard">${data.hard.map(q => `<li><b>${esc(q.prompt)}</b><span class="yes">${line('check')}${esc(q.answer)}</span><em>${L(`${q.pupils} 人答錯（${q.of} 人遇過）`, `${q.pupils} of ${q.of} missed it`)}</em></li>`).join('')}</ol>` : `<p>${L('沒有人答錯。', 'Nobody missed a question.')}</p>`}</section>
    <section class="paper wide"><h2>${L('排名', 'Ranking')}</h2><div class="table"><table><thead><tr><th>#</th><th>${L('學生', 'Pupil')}</th><th>${esc(L(game.unit))}</th><th>${L('答對', 'Correct')}</th><th>${L('準確率', 'Accuracy')}</th>${(game.columns || []).map(c => `<th>${esc(L(c.name))}</th>`).join('')}</tr></thead><tbody>${data.players.map(p => `<tr><td>${p.place}</td><td>${esc(p.name)}</td><td>${p.score.toLocaleString()}</td><td>${p.correct} / ${p.answered}</td><td>${p.answered ? Math.round(p.correct / p.answered * 100) + '%' : '–'}</td>${(game.columns || []).map(c => `<td>${esc(c.value(p))}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>
    <div class="row wide"><a class="btn big" href="${hub}">${L('返回大堂', 'Back to the lobby')}</a><button class="btn main big" id="again">${L('同一設定再玩一次', 'Play again with the same settings')}</button></div></div>`;
  $('#again').onclick = () => location.reload(); sound.play('end'); scrollTo(0, 0);
}
start().catch(error => { console.error(error); stop(L('房間未能開啟，請重新載入。', 'The room could not open. Please reload.')); });
window.__host = { get phase() { return phase; }, get open() { return open; }, get view() { return view; }, get room() { return room; } };
