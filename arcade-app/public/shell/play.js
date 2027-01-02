// The pupil's side of every arcade game: joining, waiting, the countdown, the clock, coming back and the results.
import { L, $, $$, esc, element, icon, line, store, time, wait, preview, lite, uuid, server } from './kit.js';
import { Room } from './net.js';
import { Sound, SHELL_SOUNDS } from './audio.js';
import { Quiz } from './quiz.js';

const params = new URLSearchParams(location.search), app = $('#app'), code = (params.get('room') || '').trim(), hub = preview ? '/games/preview?role=student' : '/games';
const leave = url => (window.BuiNetwork?.goTo ? window.BuiNetwork.goTo(url) : location.assign(url));
const sound = new Sound(); sound.add(SHELL_SOUNDS);
// Browser tests open several pupils in one browser; a tab keeps its own pupil through a reload.
const previewId = preview ? (sessionStorage.arcadePupil ||= params.get('pupil') || uuid().slice(0, 12)) : undefined;
let me, game, room, quiz, run = null, timing = {}, loaded = false, phase = 'join', saver, reporter, ended = false, link;

const saveKey = () => `arcade:${code}:${me.key}`;
const bar = () => `<header class="bui-bar"><a class="bui-back" href="${hub}" data-leave>${L('離開', 'Leave')}</a><strong class="bui-title">${esc(L(game.name))}</strong><button class="round" data-sound aria-label="${L('聲音', 'Sound')}">${line(sound.muted ? 'mute' : 'sound')}</button></header>`;
addEventListener('click', event => {
  const button = event.target.closest('[data-sound]'); if (button) { button.innerHTML = line(sound.toggle() ? 'mute' : 'sound'); if (!sound.muted) sound.play('tap'); }
  if (event.target.closest('[data-full]')) { if (document.fullscreenElement) document.exitFullscreen?.(); else document.documentElement.requestFullscreen?.().catch(() => {}); }
  const out = event.target.closest('[data-leave]'); if (out) { event.preventDefault(); if (phase === 'play' && !out.dataset.sure) { confirmLeave(); return; } room?.call('player:leave').catch(() => {}); if (phase !== 'play') store.drop(saveKey()); leave(hub); }
});
function confirmLeave() {
  if ($('.ask')) return; const box = element(`<div class="ask" role="dialog" aria-modal="true"><div class="paper"><h2>${L('要離開遊戲嗎？', 'Leave the game?')}</h2><p>${L('進度會留在這部裝置。老師未完結前，可以再加入繼續玩。', 'Your progress stays on this device. You can join again until the teacher ends the game.')}</p><div class="row"><button class="btn" data-stay>${L('繼續玩', 'Keep playing')}</button><a class="btn main" href="${hub}" data-leave data-sure="1">${L('離開', 'Leave')}</a></div></div></div>`);
  document.body.append(box); run?.hold?.(true); $('[data-stay]', box).onclick = () => { box.remove(); run?.hold?.(false); }; $('[data-stay]', box).focus();
}

function stop(message, button = L('返回大堂', 'Back to the lobby')) {
  phase = 'stop'; ended = true; clearInterval(saver); clearInterval(reporter); quiz?.stop(); run?.destroy(); run = null; sound.tune(null);
  app.innerHTML = `<div class="centre"><div class="paper"><h1>${esc(message)}</h1><a class="btn main big" href="${hub}" data-leave>${button}</a></div></div>`; window.BuiLoading?.ready?.();
}

async function start() {
  if (!/^\d{6}$/.test(code)) return leave(hub);
  room = new Room({ rejoin: () => ['player:join', { code, previewId, name: params.get('name') || undefined }] }); room.code = code;
  room.on('room:closed', data => !ended && stop(server(data?.message) || L('老師已關閉房間。', 'The teacher closed the room.')));
  room.on('player:replaced', () => stop(L('你在另一部裝置加入了這個房間。', 'You joined this room on another device.')));
  room.on('gone', () => !ended && stop(L('這個房間已經完結。', 'This room has ended.')));
  room.on('link', ({ up }) => { clearTimeout(link); if (up) return $('.offline')?.remove(); link = setTimeout(() => { if (!$('.offline') && !ended) document.body.append(element(`<div class="offline" role="status">${L('連線中斷，正在重新連接…', 'Connection lost. Reconnecting…')}</div>`)); }, 1200); });
  for (let i = 0; ; i++) try { me = await room.call('player:join', { code, previewId, name: params.get('name') || undefined }, { timeout: 8000 }); break; } catch (error) {
    if (error.status === 401) return leave('/'); if (error.status === 404) return stop(L('找不到這個房間，可能已經完結。', 'That room was not found. It may have ended.')); if (error.status && error.status !== 429) return stop(error.message); if (i > 4) return stop(error.message, L('返回', 'Back')); await wait(1000);
  }
  room.joined = true; timing = me;
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = `/arcade/games/${me.game}/style.css?v=20261227`; document.head.append(css);
  game = (await import(`../games/${me.game}/client.js`)).default; document.title = `${L(game.name)} | BuiO`; document.body.dataset.game = me.game;
  const listen = data => { timing = { ...timing, ...data }; run?.news?.({ type: 'time' }); };
  room.on('room:start', data => { listen(data); if (loaded) play(); else waiting(); }); room.on('room:time', data => { listen(data); toast(L('老師加了 2 分鐘', 'The teacher added 2 minutes')); });
  room.on('back', reply => { me = { ...me, ...reply }; timing = { ...timing, ...reply }; if (reply.shared) run?.shared?.(reply.shared); if (loaded) room.call('player:ready').catch(() => {}); if (reply.phase === 'playing' && phase === 'lobby' && loaded) play(); report(); });
  room.on('room:news', ({ item, shared }) => { me.shared = shared; run?.shared?.(shared); run?.news?.(item); }); room.on('room:peers', list => run?.peers?.(list.filter(peer => peer[0] !== me.key)));
  room.on('room:fields', fields => { me.fields = fields; drawFields(); warmFields(); run?.fields?.(); }); room.on('room:closing', () => { finish(); }); room.on('room:ended', results);
  lobby();
}

// ------------------------------------------------------------------ waiting room
const ctx = () => ({ me, room, quiz, sound, L, lite, preview, toast, banner, root: $('.stage'), left: () => (timing.endsAt - room.now()) / 1000, total: () => (timing.endsAt - timing.startedAt) / 1000, act: (type, more) => act(type, more), report, choices, field: myField, team: myTeam });
let choices = {};
// Arenas: small groups inside the class. Each pupil picks one while waiting; anybody who has not is given a free seat at the start.
const myField = () => me.fields?.list.find(field => field.players.some(player => player.key === me.key)) || null;
const myTeam = () => myField()?.players.find(player => player.key === me.key)?.team ?? null;
let warming; const warmFields = () => { if (!game?.warmFields || !loaded || phase !== 'lobby' || !me.fields) return; clearTimeout(warming); warming = setTimeout(() => game.warmFields(me.fields, myField()), 600); };
async function pickField(body) {
  try { const reply = await room.call('player:field', body); me.fields = reply.fields; drawFields(); const mine = myField(); if (mine) { sound.play('tap'); game.warmPlace?.(mine.place); } return mine; }
  catch (error) { if (!body.any) toastLine(error.message); return null; }
}
function toastLine(text) { $('.field-note')?.remove(); const box = $('#fields'); if (box) { const note = element(`<p class="field-note" role="status">${esc(text)}</p>`); box.append(note); setTimeout(() => note.remove(), 3500); } }
/** One card for each arena. With teams, each half of the card is a button of its own. */
function fieldCards(fields, adding) {
  const mine = myField(), side = myTeam(), one = !(fields.teams > 1);
  const seats = (list, n) => `<span class="seats">${Array.from({ length: n }, (_, i) => { const who = list[i]; return `<i class="${who ? who.key === me.key ? 'me' : 'in' : ''}">${who ? esc(who.name) : ''}</i>`; }).join('')}</span>`;
  return fields.list.map(field => {
    const at = game.place?.(field.place), n = field.players.length, on = mine === field;
    return `<div class="card field ${at?.kind || ''}${on ? ' on' : ''}"><header><b>${L(`第 ${field.id} 場`, `Arena ${field.id}`)}</b><strong>${n} / ${fields.most}</strong></header>${at ? `<span class="where"><em>${esc(L(at.level))}</em>${esc(L(at.name))}</span>` : ''}<div class="sides">${Array.from({ length: fields.teams || 1 }, (_, team) => {
      const list = one ? field.players : field.players.filter(p => p.team === team), here = on && (one || side === team), full = list.length >= fields.each && !here, look = one ? null : game.teams?.[team];
      return `<button class="side${here ? ' on' : ''}" data-field="${field.id}" data-team="${team}" aria-pressed="${here}"${full ? ' disabled' : ''}${look ? ` style="--team:${look.color};--deep:${look.dark}"` : ''}>${look ? `<b>${esc(L(look.name))}</b>` : ''}${seats(list, fields.each)}<small>${here ? L('你在這裡', 'You are here') : full ? L('已滿', 'Full') : L('按這裡加入', 'Tap to join')}</small></button>`; }).join('')}</div></div>`;
  }).join('') + (adding && fields.more ? `<button class="card field add" data-add><b>${line('plus')}${L('加一場', 'Add an arena')}</b><small>${L(`每場最多 ${fields.most} 人`, `Up to ${fields.most} pupils in each`)}</small></button>` : '');
}
function drawFields() { const box = $('#fields'); if (!box || !me.fields || phase !== 'lobby') return; const at = document.activeElement?.dataset, focus = at?.field && `[data-field="${at.field}"][data-team="${at.team}"]`; $('.fields', box).innerHTML = fieldCards(me.fields, timing.phase !== 'playing'); if (focus) $(focus, box)?.focus(); const mine = myField(); $('.field-tip', box).textContent = mine ? L('開始前可以隨時轉場或轉隊。各隊人數相差太多時，開始時會自動調勻。', 'You can switch any time before the start. Teams that are far apart in size are evened out then.') : L(`每場分 ${me.fields.teams} 隊比賽。未選的話，開始時會自動編入。`, `${me.fields.teams} teams play in each arena. If you do not pick, you get a seat at the start.`); }
function askPlace() {
  const { fields } = me; if (fields.fixed || !game.place) return pickField({ add: true });
  const box = element(`<div class="ask" role="dialog" aria-modal="true"><div class="paper"><h2>${L('新一場去哪裡？', 'Where is the new arena?')}</h2><div class="cards three">${fields.places.map(id => { const at = game.place(id); return `<button class="card field ${at.kind}" data-place="${id}"><span class="where"><em>${esc(L(at.level))}</em></span><b>${esc(L(at.name))}</b><small>${esc(L(at.text))}</small></button>`; }).join('')}</div><div class="row"><button class="btn" data-no>${L('取消', 'Cancel')}</button></div></div></div>`);
  const from = document.activeElement, shut = () => { box.remove(); removeEventListener('keydown', key, true); if (from?.isConnected) from.focus(); }, key = event => { if (event.key === 'Escape') { event.stopPropagation(); shut(); } }; addEventListener('keydown', key, true);
  document.body.append(box); $('[data-place]', box).focus(); $('[data-no]', box).onclick = shut; box.onclick = event => { const card = event.target.closest('[data-place]'); if (card) { shut(); pickField({ add: true, place: card.dataset.place }); } else if (event.target === box) shut(); };
}
async function lobby() {
  phase = 'lobby'; choices = { ...store.get(`arcade:${me.game}:choices`) };
  app.innerHTML = `${bar()}<div class="lobby${me.fields ? ' arenas' : ''}"><section class="hero" style="--hero:url(/shared/art/arcade-${me.game}.webp?v=20261227)"><div><h1>${esc(L(game.name))}</h1><p>${esc(L(game.lead))}</p></div></section>
    <div class="lobby-grid"><div class="lobby-main">${me.fields ? `<section class="paper setup" id="fields"><h2>${L('選擇你的場', 'Choose your arena')}</h2><p class="field-tip"></p><div class="fields"></div></section>` : ''}<section class="paper setup" id="setup"></section></div><aside class="paper status"><dl><dt>${L('老師', 'Teacher')}</dt><dd>${esc(me.hostName)}</dd><dt>${L('題庫', 'Questions')}</dt><dd>${esc(me.setTitle)}</dd><dt>${L('時間', 'Time')}</dt><dd>${me.settings.minutes} ${L('分鐘', 'minutes')}</dd></dl><div class="load"><b id="loadText"></b><div class="meter"><i id="loadBar"></i></div></div></aside></div></div>`;
  window.BuiLoading?.ready?.(); if (me.fields) { drawFields(); $('#fields').onclick = event => { const card = event.target.closest('[data-field]'); if (card) { const to = { id: Number(card.dataset.field), team: Number(card.dataset.team) }; if (to.id !== myField()?.id || to.team !== myTeam()) pickField(to); } else if (event.target.closest('[data-add]')) askPlace(); }; }
  const show = share => { const bar = $('#loadBar'); if (!bar) return; bar.style.width = share * 100 + '%'; $('#loadText').textContent = share < 1 ? L(`正在下載遊戲 ${Math.round(share * 100)}%`, `Loading the game ${Math.round(share * 100)}%`) : timing.phase === 'playing' ? L('遊戲已經開始！', 'The game has started!') : L('準備好！等老師開始', 'Ready! Waiting for the teacher'); $('.status')?.classList.toggle('ready', share >= 1); };
  show(0);
  const load = async () => { await Promise.all([game.load({ me, lite, onProgress: show }), window.Phaser || !game.phaser ? null : script('/vendor/phaser/4.2.1/phaser.min.js')]); };
  for (let i = 0; ; i++) try { await load(); break; } catch (error) { console.warn(error); if (i > 3) { $('#loadText').textContent = L('下載未能完成。', 'The download did not finish.'); $('.load').append(element(`<button class="btn main" onclick="location.reload()">${L('重新載入', 'Reload')}</button>`)); return; } await wait(1200 * (i + 1)); }
  if (ended) return; loaded = true; show(1); warmFields(); if (me.fields) game.warmPlaces?.([...new Set([myField()?.place, ...me.fields.list.map(field => field.place)])].filter(Boolean)); game.lobby?.($('#setup'), { ...ctx(), keep: values => { Object.assign(choices, values); store.set(`arcade:${me.game}:choices`, choices); } });
  room.call('player:ready').then(reply => { timing = { ...timing, ...reply }; if (reply.phase === 'playing' && phase === 'lobby') late(); }).catch(() => {}); if (timing.phase === 'playing' && phase === 'lobby') late();
}
const waiting = () => { const text = $('#loadText'); if (text) text.textContent = L('遊戲開始了，快下載好！', 'The game has started. Nearly loaded!'); };
/** Someone arriving after the start still gets to choose; someone coming back goes straight in. */
function late() { if (store.get(saveKey())) return play(); const button = element(`<button class="btn main big">${L('立即加入', 'Join now')}</button>`); button.onclick = () => play(); if (!$('.status .big')) $('.status').append(button); $('#loadText').textContent = L('遊戲已經開始！', 'The game has started!'); }
const script = src => new Promise((resolve, reject) => { const tag = document.createElement('script'); tag.src = src; tag.onload = resolve; tag.onerror = () => { tag.remove(); reject(new Error(src)); }; document.head.append(tag); });

// ------------------------------------------------------------------ playing
async function play() {
  if (phase !== 'lobby') return; phase = 'play'; $('.ask')?.remove(); if (me.fields && !myField()) await pickField({ any: true });
  app.innerHTML = `<div class="stage"><div class="view" id="view"></div><div class="hud" id="hud"></div><div class="toasts" aria-live="polite"></div></div><div class="turn"><div>${L('請把裝置轉為橫向', 'Please turn your device sideways')}</div></div>`;
  quiz = new Quiz({ room, sound, root: $('.stage') });
  run = await game.start(ctx(), store.get(saveKey())); if (ended) return run?.destroy();
  for (let last = 9; room.now() < timing.startedAt;) { const s = Math.ceil((timing.startedAt - room.now()) / 1000); if (s !== last && s <= 3) { last = s; $('.countdown')?.remove(); $('.stage').append(element(`<div class="countdown"><b>${s}</b></div>`)); sound.play('count'); } await wait(60); }
  $('.countdown')?.remove(); if (ended) return; if (room.now() - timing.startedAt < 1500) { sound.play('go'); banner(L('開始！', 'Go!')); }
  run.begin(); saver = setInterval(keep, 2500); reporter = setInterval(report, run.pace || 1500); addEventListener('pagehide', keep); report();
  let told = 0; const clock = setInterval(() => { if (ended || !run) return clearInterval(clock); const left = (timing.endsAt - room.now()) / 1000; run.clock?.(left); if (left <= 10 && left > 0 && Math.ceil(left) !== told) { told = Math.ceil(left); sound.play('tick'); } if (left < -4 && phase === 'play') finish(); }, 200);
}
function keep() { if (run && phase === 'play') store.set(saveKey(), run.save()); }
function report() { if (run && phase === 'play' && room.up) room.call('player:state', run.state(), { timeout: 3000 }).then(reply => run?.points?.(reply.points)).catch(() => {}); }
async function act(type, more) { for (let i = 0; i < 5; i++) try { return await room.call('game:act', { type, ...more }); } catch (error) { if (error.status && error.status < 500 && error.status !== 429) return null; await wait(800 * (i + 1)); } return null; }
let finishing = false;
async function finish() {
  if (finishing || phase !== 'play') return; finishing = true; quiz?.stop(); run?.finish?.(); sound.tune(null); sound.play('end'); banner(L('時間到！', "Time's up!"));
  const state = run?.state(); keep(); phase = 'closing'; for (let i = 0; i < 3 && state; i++) try { await room.call('player:state', state, { timeout: 900 }); break; } catch { /* the last saved score still counts */ }
  setTimeout(() => { if (!ended) stop(L('遊戲已經完結。', 'The game has ended.')); }, 9000);
}

function toast(text, art = '', kind = '') {
  const box = $('.toasts'); if (!box) return; if ([...box.children].some(t => !t.classList.contains('out') && t.lastElementChild?.textContent === text)) return; const item = element(`<div class="toast ${kind}">${art}<span>${text}</span></div>`); box.append(item); while (box.children.length > 3) box.firstChild.remove(); setTimeout(() => { item.classList.add('out'); setTimeout(() => item.remove(), 300); }, 3600);
}
function banner(text, sub = '', art = '', kind = '') {
  const stage = $('.stage'); if (!stage) return; $('.banner', stage)?.remove(); const item = element(`<div class="banner ${kind}">${art}<div><b>${text}</b>${sub ? `<span>${sub}</span>` : ''}</div></div>`); stage.append(item); setTimeout(() => item.classList.add('out'), 2300); setTimeout(() => item.remove(), 2700);
}

// ------------------------------------------------------------------ results
async function results(data) {
  if (ended) return; ended = true; clearInterval(saver); clearInterval(reporter); store.drop(saveKey()); quiz?.stop(); await wait(run ? 500 : 0); const extra = run?.summary?.(data) ?? '', head = run?.headline?.(data) ?? ''; phase = 'end'; run?.destroy(); run = null; sound.tune(null); $('.offline')?.remove();
  // With arenas, pupils are ranked among those they played with.
  const mine = data.players.find(p => p.key === me.key) || {}, rivals = me.fields && mine.field ? data.players.filter(p => p.field === mine.field) : data.players, top = rivals.slice(0, me.fields ? 8 : 5), look = p => (me.fields && game.teams?.[p.team] ? ` style="--team:${game.teams[p.team].color}"` : ''), place = me.fields ? rivals.findIndex(p => p.score === mine.score) + 1 || data.place : data.place, share = mine.answered ? Math.round(mine.correct / mine.answered * 100) : 0;
  app.innerHTML = `${bar()}<div class="end">${head ? `<section class="paper wide">${head}</section>` : ''}<section class="paper place"><p>${L('你的名次', 'Your place')}</p><h1>${place}<small>/ ${rivals.length}</small></h1><div class="big-score">${(mine.score || 0).toLocaleString()} <span>${esc(L(game.unit))}</span></div><div class="stats"><div><b>${mine.correct || 0}</b>${L('答對', 'Correct')}</div><div><b>${share}%</b>${L('準確率', 'Accuracy')}</div><div><b>${mine.bestStreak || 0}</b>${L('最長連對', 'Best streak')}</div></div></section>
    <section class="paper board"><h2>${me.fields && mine.field ? L(`第 ${mine.field} 場排行榜`, `Arena ${mine.field}`) : L('排行榜', 'Top players')}</h2><ol>${top.map(p => `<li class="${p.key === me.key ? 'me' : ''}"${look(p)}><i>${top.findIndex(q => q.score === p.score) + 1}</i><span>${esc(p.name)}</span><b>${p.score.toLocaleString()}</b></li>`).join('')}</ol></section>
    ${extra ? `<section class="paper wide">${extra}</section>` : ''}
    <section class="paper wide review"><h2>${data.review.length ? L('錯題重溫', 'Look at these again') : !mine.answered ? L('今次未有答題', 'No questions answered this time') : L('全部答對，做得好！', 'No mistakes at all. Well done!')}</h2>${data.review.map(q => `<div class="miss">${q.image ? `<img src="${esc(q.image)}" alt="">` : ''}<div><b>${esc(q.prompt)}</b><p class="yes">${line('check')}${esc(q.answer)}</p>${q.chose ? `<p class="no">${L('你選了：', 'You chose: ')}${esc(q.chose)}</p>` : ''}${q.mended ? `<em>${L('之後答對了', 'Right the next time')}</em>` : ''}</div></div>`).join('')}</section>
    <a class="btn main big" href="${hub}" data-leave>${L('返回大堂', 'Back to the lobby')}</a></div>`;
  sound.play('end'); scrollTo(0, 0);
}
start().catch(error => { console.error(error); stop(L('遊戲未能開啟，請重新載入。', 'The game could not open. Please reload.')); });
window.__arcade = { get run() { return run; }, get phase() { return phase; }, get room() { return room; }, get quiz() { return quiz; }, get timing() { return timing; } };
