import { QuizPresentation } from './QuizPresentation.js?v=20261115-intro-1';

const { t } = window.BuiI18n;
const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const host = location.pathname.includes('/host');
const preview = location.pathname.endsWith('/preview');
const storageKey = host ? 'buio:quiz:host' : 'buio:quiz:player';
const directRoom = !host && (params.get('room') || '').trim();
const roomTimeout = 4500;
const transports = ['websocket', 'polling'];
const letters = ['A', 'B', 'C', 'D'];
const TROPHY_ART = '/quiz-mode/assets/quiz-cup.webp?v=20261029-1';
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const text = (key, values) => escapeHtml(t(key, values));
let state = null, identityName = '', busy = false, connected = false, pending = false, selectedBar = null, renderKey = '';
let clockOffset = 0, errorTimer = null;
let socket = null, syncing = null, connectTimer = null, retryTimer = null, failedAttempts = 0, transportIndex = 0;
let setupRequest = null;
let pendingJoin = null, autojoin = directRoom && params.get('autojoin') === '1', autocreate = params.get('autocreate') === '1';
let recoveryMessage = '', stopped = false, checkedRound = null;
let reviewQuestion = false, lastCountdown = null;
let away = document.hidden, reportedAway = null, rosterMarkup = '';
const audio = createAudioControls();
const presentation = new QuizPresentation($('main'));
let saved;
try { saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null'); } catch { saved = null; }
const playerToken = saved?.playerToken || crypto.randomUUID?.()
  || Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');

function createAudioControls() {
  // Joining and answering are independent of the optional music dependency.
  const key = 'buio:quiz:audio:' + (host ? 'host' : 'student');
  let preferences = { music: host, effects: true, volume: .45 };
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    if (saved) preferences = { music: saved.music === true, effects: saved.effects !== false, volume: Math.max(0, Math.min(1, Number(saved.volume) || 0)) };
  } catch {}
  let engine, phase = null, urgent = false, paused = false, closed = false, unlocked = false;
  return {
    get musicEnabled() { return preferences.music; },
    get effectsEnabled() { return preferences.effects; },
    get volume() { return preferences.volume; },
    set urgent(value) { urgent = value; if (engine) engine.urgent = value; },
    setPhase(value) { phase = value; engine?.setPhase(value); },
    play(name) { engine?.play(name); },
    pause(value) { paused = Boolean(value); engine?.pause(value); },
    unlock() { unlocked = true; return engine?.unlock(); },
    destroy() { closed = true; engine?.destroy(); },
    setSettings(value) {
      preferences = value;
      if (engine) engine.setSettings(value);
      else { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} }
    },
    async load() {
      try {
        const { QuizAudio } = await import('./QuizAudio.js?v=20261028-1');
        if (closed) return;
        engine = new QuizAudio({ host });
        Object.assign(engine, { musicEnabled: preferences.music, effectsEnabled: preferences.effects, volume: preferences.volume });
        engine.setPhase(phase);
        engine.urgent = urgent;
        engine.pause(paused);
        if (unlocked) void engine.unlock();
      } catch { /* The classroom stays available when audio is unavailable. */ }
    },
  };
}

function save(value) {
  saved = value;
  try { if (value) sessionStorage.setItem(storageKey, JSON.stringify(value)); else sessionStorage.removeItem(storageKey); } catch {}
}

function error(message) {
  clearTimeout(errorTimer);
  $('error').textContent = message;
  $('error').hidden = false;
  errorTimer = setTimeout(() => { $('error').hidden = true; }, 7000);
}

function emit(event, data = {}, timeoutMs = 8000) {
  const connection = socket;
  const interrupted = () => Object.assign(new Error(t('qm.failed')), { retryable: true });
  if (!connection?.connected) return Promise.reject(interrupted());
  const started = performance.now(), id = window.BuiNetwork?.makeId();
  return new Promise((resolve, reject) => connection.timeout(timeoutMs).emit(event, { ...data, traceId: id }, (failure, response) => {
    if (failure) {
      const operation = event === 'player:answer' ? 'answer' : event === 'quiz:sync' ? 'sync' : 'socket';
      window.BuiNetwork?.report(operation, 'ack', connection.connected ? 'timeout' : 'network', performance.now() - started, { id });
      return reject(interrupted());
    }
    if (connection !== socket || stopped) return reject(interrupted());
    if (!response?.ok) return reject(new Error(response?.message || t('qm.failed')));
    resolve(response);
  }));
}

function button(id, key, className = 'primary', disabled = false) {
  return `<button id="${id}" class="${className}" type="button" ${disabled ? 'disabled' : ''}>${text(key)}</button>`;
}

function trophyArt(className = '') {
  return `<img class="trophy-art ${className}" src="${TROPHY_ART}" width="640" height="522" alt="" aria-hidden="true" decoding="async">`;
}

function answerSymbol(index) { return `<span class="answer-symbol symbol-${letters[index].toLowerCase()}" aria-hidden="true"></span>`; }

function avatar(name) {
  const characters = Array.from(String(name || '?'));
  const color = characters.reduce((total, c) => total + c.codePointAt(0), 0) % 4;
  return `<span class="quiz-avatar avatar-${letters[color].toLowerCase()}" aria-hidden="true">${escapeHtml(characters[0].toUpperCase())}</span>`;
}

function finalTitle() {
  // Equal scores share the first place; nobody wins a quiz without a point.
  const winners = (state.leaderboard || []).filter(row => row.rank === 1 && row.score > 0);
  const names = winners.length > 3 ? t('qm.championCount', { n: winners.length }) : winners.map(row => row.name).join(t('qm.nameJoin'));
  return `<div class="final-title">${trophyArt('final-trophy')}<div><span class="section-eyebrow">${text('qm.completed')}</span><h1 class="section-title">${text('qm.final')}</h1>${winners.length ? `<p class="champion-line"><span>${text(winners.length > 1 ? 'qm.champions' : 'qm.champion')}</span><strong>${escapeHtml(names)}</strong></p>` : ''}</div></div>`;
}

function controls(html = '') {
  const delivery = host && state?.coinDelivery;
  const waitingForCoins = delivery?.pending || delivery?.failed;
  $('controls').classList.toggle('has-coin-delivery', Boolean(waitingForCoins));
  if (html && waitingForCoins) html = `<div class="coin-delivery" role="status"><span>${text(delivery.failed ? 'qm.coinFailed' : 'qm.coinPending')}</span>${delivery.failed ? button('retryCoinsBtn', 'qm.retryCoins', 'secondary') : ''}</div>${html}`;
  $('controls').innerHTML = html;
  $('controls').hidden = !html;
  $('endBtn')?.addEventListener('click', () => { if (confirm(t('qm.confirmEnd'))) action('host:end'); });
  $('closeBtn')?.addEventListener('click', () => { if (confirm(t('qm.confirmClose'))) action('host:close'); });
  $('nextBtn')?.addEventListener('click', () => action('host:next'));
  $('revealBtn')?.addEventListener('click', () => action('host:reveal'));
  $('scoresBtn')?.addEventListener('click', () => action('host:leaderboard'));
  $('finishBtn')?.addEventListener('click', () => action('host:end'));
  $('retryCoinsBtn')?.addEventListener('click', () => action('host:retryRewards'));
  if (waitingForCoins) for (const id of ['nextBtn', 'closeBtn']) if ($(id)) $(id).disabled = true;
}

function coinFeedback() {
  const reward = state.me?.coinReward;
  if (!reward?.amount) return '';
  const key = { paid: 'qm.coinDeposited', pending: 'qm.coinPending', failed: 'qm.coinFailed', preview: 'qm.coinPreview' }[reward.status];
  return key ? `<p class="coin-feedback" role="status">${text(key, { n: reward.amount })}</p>` : '';
}

let pressedAt = -1000;
async function action(event) {
  // The second press of a double tap would fall on the next step.
  if (busy || !connected || performance.now() - pressedAt < 600) return;
  busy = true; pressedAt = performance.now();
  $('controls').querySelectorAll('button').forEach(b => { b.disabled = true; });
  let failed = false;
  try { await emit(event); } catch (e) {
    if (stopped) return;
    failed = true;
    if (e.retryable) await syncRoom();
    error(e.message);
  }
  finally { busy = false; if (failed && state) render(); }
}

function applyState(next) {
  const prior = state;
  if (state?.roundId !== next.roundId) { selectedBar = null; pending = false; }
  if (state?.roundId !== next.roundId || next.phase !== 'results') reviewQuestion = false;
  const previous = renderKey;
  state = next;
  recoveryMessage = '';
  audio.setPhase(state.phase);
  if (prior && prior.phase !== state.phase) {
    if (state.phase === 'results') audio.play(host ? 'reveal' : state.me.result?.correct ? 'correct' : 'wrong');
    else if (state.phase === 'leaderboard') audio.play('scores');
    else if (state.phase === 'ended') audio.play('finish');
  }
  clockOffset = state.serverNow - Date.now();
  renderKey = `${state.phase}:${state.roundId}:${state.hostConnected}:${state.me?.choice}`;
  $('roomPin').hidden = false;
  $('pinValue').textContent = state.code;
  $('identity').textContent = host ? state.hostName : state.me.name;
  const sameQuestionPad = !host && prior?.phase === 'question' && state.phase === 'question'
    && prior.roundId === state.roundId && $('answerPad');
  if ((state.phase === 'question' && previous === renderKey) || sameQuestionPad) {
    if (sameQuestionPad) {
      $('answerPad').querySelectorAll('[data-answer]').forEach(button => {
        const selected = Number(button.dataset.answer) === state.me.choice;
        button.classList.toggle('is-selected', selected);
        button.setAttribute('aria-pressed', String(selected));
      });
    }
    updateClock();
  } else render();
  renderLiveRoster();
  if (!host && state.phase === 'question' && prior?.me?.choice == null && state.me.choice != null) {
    presentation.submitted($('answerPad')?.querySelector(`[data-answer="${state.me.choice}"]`));
  }
  updateConnection();
}

function updateConnection() {
  const message = recoveryMessage || (!connected ? t(state || saved?.code || pendingJoin ? 'qm.disconnected' : 'qm.loading') : state && !state.hostConnected ? t('qm.hostOffline') : '');
  $('connectionStatus').hidden = stopped || !message;
  $('connectionMessage').textContent = message;
  audio.pause(document.hidden || !connected || (state && !state.hostConnected));
  updateClock();
}

function closeConnection() {
  clearTimeout(connectTimer);
  clearTimeout(retryTimer);
  retryTimer = null;
  setupRequest?.abort();
  setupRequest = null;
  const previous = socket;
  socket = null;
  syncing = null;
  connected = false;
  renderKey = '';
  previous?.disconnect();
}

function markConnected() {
  connected = true;
  failedAttempts = 0;
  transportIndex = 0;
  recoveryMessage = '';
}

function scheduleReconnect(message) {
  closeConnection();
  failedAttempts++;
  recoveryMessage = message || (failedAttempts >= 2 || !navigator.onLine ? t('qm.failed') : '');
  updateConnection();
  if (message || document.hidden || !navigator.onLine) return;
  const backoff = Math.min(9000, 350 * 2 ** Math.min(failedAttempts - 1, 5));
  retryTimer = setTimeout(() => {
    retryTimer = null;
    if (!document.hidden) reconnectRoom();
  }, backoff + Math.random() * 350);
}

function reconnectRoom() {
  if (stopped) return;
  closeConnection();
  recoveryMessage = navigator.onLine ? '' : t('qm.failed');
  if (navigator.onLine) {
    const transport = transports[transportIndex++ % transports.length];
    // A new Manager abandons the old Engine.IO requests, including a stuck Safari poll.
    const connection = window.io('/quiz', { autoConnect: false, forceNew: true, reconnection: false,
      transports: [transport], timeout: 5500, auth: { preview, compactQuiz: true } });
    socket = connection;
    bindRoomSocket(connection);
    // Engine.IO opening and the quiz namespace acknowledgement have different deadlines.
    connectTimer = setTimeout(() => {
      if (socket !== connection) return;
      window.BuiNetwork?.report('connect', 'connection', 'timeout', 6500);
      scheduleReconnect();
    }, 6500);
    connection.connect();
  }
  updateConnection();
}

function syncRoom() {
  if (stopped || document.hidden || !navigator.onLine) return;
  if (!socket) { reconnectRoom(); return; }
  if (!socket.connected || !connected || !state) return;
  if (syncing) return syncing;
  const connection = socket;
  const request = emit('quiz:sync', {}, 2400).then(result => {
    if (socket === connection && !stopped) applyState(result.state);
  }).catch(() => {
    if (socket === connection) scheduleReconnect();
  }).finally(() => { if (syncing === request) syncing = null; });
  syncing = request;
  return request;
}

function roundMeta() {
  return `<div class="round-meta"><span>${text('qm.question', { n: state.questionIndex + 1, total: state.questionCount })}</span><strong id="questionClock" class="clock" role="timer"></strong><span id="answerCount"></span></div><div class="time-track" aria-hidden="true"><div id="timeFill" class="time-fill"></div></div>`;
}

function updateClock() {
  if (!state) return;
  const now = Date.now() + clockOffset;
  const preparing = state.phase === 'question' && now < state.opensAt;
  const remaining = Math.max(0, Math.ceil((state.closesAt - now) / 1000));
  if (connected && state.phase === 'question' && now > state.closesAt + 1500
    && checkedRound !== state.roundId && !document.hidden) {
    checkedRound = state.roundId;
    void syncRoom();
  }
  const clock = $('questionClock');
  presentation.questionIntro({
    key: preparing ? `${state.code}:${state.roundId}` : null,
    label: t('qm.question', { n: state.questionIndex + 1, total: state.questionCount }),
    remainingMs: preparing ? state.opensAt - now : 0,
    onReady: updateClock,
  });
  if (state.phase === 'question') {
    $('main').dataset.preparing = String(preparing);
    $('main').dataset.urgent = String(!preparing && remaining > 0 && remaining <= 5);
    audio.urgent = !preparing && remaining > 0 && remaining <= 5;
    const countdown = `${state.roundId}:${preparing ? 'prepare' : 'answer'}:${preparing ? Math.ceil((state.opensAt - now) / 1000) : remaining}`;
    if (countdown !== lastCountdown) {
      if (preparing || (remaining > 0 && remaining <= 5)) {
        if (host) audio.play('countdown');
        presentation.tick(preparing ? $('introCountdown') : clock, { preparing });
      }
      if (!preparing && lastCountdown?.includes(':prepare:') && remaining > 0 && host) audio.play('go');
      lastCountdown = countdown;
    }
  } else lastCountdown = null;
  if (clock) {
    const value = preparing ? t('qm.prepare', { n: Math.ceil((state.opensAt - now) / 1000) }) : `${remaining}s`;
    if (clock.textContent !== value) clock.textContent = value;
    clock.classList.toggle('urgent', !preparing && remaining <= 5);
  }
  if ($('answerCount')) $('answerCount').textContent = t('qm.answered', { n: state.answered, total: state.total });
  if ($('timeFill')) $('timeFill').style.transform = `scaleX(${Math.max(0, Math.min(1, (state.closesAt - now) / (state.closesAt - state.opensAt)))})`;
  if (!host && state.phase === 'question') {
    const canAnswer = connected && state.hostConnected && !preparing && now < state.closesAt && state.me.choice == null && !pending;
    document.querySelectorAll('[data-answer]').forEach(b => { b.disabled = !canAnswer; });
    const status = !state.hostConnected ? t('qm.hostOffline') : pending ? t('qm.submitting') : state.me.choice != null
      ? t('qm.submitWait', { letter: letters[state.me.choice] }) : preparing ? t('qm.prepare', { n: Math.ceil((state.opensAt - now) / 1000) })
        : remaining ? t('qm.answerNow') : t('qm.timeUp');
    if ($('playerStatus') && $('playerStatus').textContent !== status) $('playerStatus').textContent = status;
  }
  if (host && !connected) $('controls').querySelectorAll('button').forEach(b => { b.disabled = true; });
}

function scoreTable(rows) {
  return `<div class="table-wrap"><table id="scoreTable"><thead><tr><th>${text('qm.rank')}</th><th>${text('qm.student')}</th><th>${text('qm.score')}</th><th>${text('qm.correctCount')}</th><th>${text('qm.gained')}</th></tr></thead><tbody>${rows.map(row => `<tr class="${row.key === state.me?.key ? 'my-row' : row.rank <= 3 ? 'top-rank' : ''}" data-rank="${row.rank}" data-player-key="${escapeHtml(row.key)}"><td><span class="rank-badge">${row.rank}</span></td><td><div class="score-person">${avatar(row.name)}<span>${escapeHtml(row.name)}${row.connected ? '' : `<small> · ${text('qm.offline')}</small>`}</span></div></td><td class="score-value" data-score="${row.score}">${row.score.toLocaleString()}</td><td>${row.correct}</td><td class="gain">+${row.gained}</td></tr>`).join('')}</tbody></table></div>`;
}

function podium() {
  const rows = state.leaderboard || [];
  return `<div class="podium">${[rows[1], rows[0], rows[2]].filter(Boolean).map(row => `<div class="podium-place ${row === rows[0] ? 'first' : row === rows[2] ? 'third' : ''}"><span class="podium-name">${escapeHtml(row.name)}</span><div class="podium-step"><strong>${row.rank}</strong><span>${text('qm.points', { n: row.score.toLocaleString() })}</span></div></div>`).join('')}</div>`;
}

const presenceLabel = p => text(!p.connected ? 'qm.offline' : p.away ? 'qm.away' : 'qm.connected');

function markPresence(node, p) {
  node.classList.toggle('offline', !p.connected || p.away);
  node.querySelector('.presence').setAttribute('aria-label', presenceLabel(p));
}

// The teacher keeps seeing who is on the page from the first question until the final result.
function renderLiveRoster() {
  if (!host) return;
  const panel = $('liveRoster');
  const roster = state && ['question', 'results', 'leaderboard'].includes(state.phase) ? state.roster : [];
  panel.hidden = !roster.length;
  const markup = roster.map(p => `<li data-player-key="${escapeHtml(p.key)}" title="${escapeHtml(p.name)}"><i class="presence" role="img"></i><span>${escapeHtml(p.name)}</span></li>`).join('');
  if (markup !== rosterMarkup) {
    rosterMarkup = markup;
    panel.classList.toggle('is-large', roster.length > 14);
    panel.innerHTML = `<h2><span>${text('qm.participants')}</span><b id="liveRosterCount"></b></h2><ul>${markup}</ul>`;
  }
  if (!roster.length) return;
  $('liveRosterCount').textContent = `${roster.filter(p => p.connected && !p.away).length}/${roster.length}`;
  panel.querySelectorAll('li').forEach((node, index) => markPresence(node, roster[index]));
}

function renderHost() {
  if (state.phase === 'lobby') {
    const connectedCount = state.roster.filter(p => p.connected).length;
    $('main').innerHTML = `<section class="lobby"><div class="lobby-header"><div><span class="section-eyebrow">${text('qm.classQuiz')}</span><h1>${escapeHtml(state.setTitle)}</h1><p class="lobby-status">${text('qm.waiting')}</p><div class="lobby-facts"><strong>${text('qm.players', { n: connectedCount })}</strong><span>${text('qm.questionCount', { n: state.questionCount })}</span></div></div>${trophyArt('lobby-trophy')}</div><div class="roster-heading"><h2>${text('qm.participants')}</h2><span>${text('qm.connected')}</span></div>${state.roster.length ? `<ul id="roster" class="roster">${state.roster.map(p => `<li class="${p.connected && !p.away ? '' : 'offline'}" data-player-key="${escapeHtml(p.key)}">${avatar(p.name)}<span class="roster-name">${escapeHtml(p.name)}</span><i class="presence" role="img" aria-label="${presenceLabel(p)}"></i></li>`).join('')}</ul>` : `<div class="waiting-state lobby-empty">${text('qm.empty')}</div>`}</section>`;
    controls(`${button('closeBtn', 'qm.close', 'secondary danger')}${button('nextBtn', 'qm.start', 'primary', !connectedCount)}`);
  } else if (state.phase === 'question') {
    const q = state.question;
    $('main').innerHTML = `<section class="question-stage ${q.image ? 'has-question-image' : ''}">${roundMeta()}<div class="question-content"><div><h1 id="questionText">${escapeHtml(q.question)}</h1>${q.image ? `<figure class="question-media"><img id="questionImage" src="${escapeHtml(q.image)}" alt="${text('qm.image')}"></figure>` : ''}</div></div><div class="answer-grid host-choices">${q.choices.map((choice, index) => `<div class="choice choice-${letters[index].toLowerCase()}">${answerSymbol(index)}<span class="choice-letter">${letters[index]}</span><span class="choice-text">${escapeHtml(choice)}</span></div>`).join('')}</div></section>`;
    bindImageErrors();
    controls(`${button('endBtn', 'qm.end', 'secondary danger')}${button('revealBtn', 'qm.reveal', 'secondary')}`);
  } else if (state.phase === 'results') {
    const max = Math.max(1, ...state.distribution.map(d => d.voters.length));
    $('main').innerHTML = `<section><div class="result-heading"><div><span class="question-count">${text('qm.question', { n: state.questionIndex + 1, total: state.questionCount })}</span><h1 id="resultsTitle" class="section-title">${text(reviewQuestion ? 'qm.reviewQuestion' : 'qm.results')}</h1></div><div class="results-tools"><div class="results-tabs" role="tablist" aria-label="${text('qm.resultsView')}"><button id="statisticsTab" role="tab" type="button" aria-controls="answerAnalysis" aria-selected="${!reviewQuestion}" tabindex="${reviewQuestion ? -1 : 0}">${text('qm.results')}</button><button id="questionTab" role="tab" type="button" aria-controls="questionReview" aria-selected="${reviewQuestion}" tabindex="${reviewQuestion ? 0 : -1}">${text('qm.reviewQuestion')}</button></div><span class="correct-label">${text('qm.correct', { letter: letters[state.correctIndex] })}</span></div></div>
      <div id="answerAnalysis" role="tabpanel" aria-labelledby="statisticsTab" ${reviewQuestion ? 'hidden' : ''}><p class="section-subtitle">${escapeHtml(state.question.question)}</p><div class="result-summary"><span>${text('qm.answered', { n: state.answered, total: state.total })}</span><strong>${text('qm.correctRate', { rate: state.total ? Math.round(state.distribution[state.correctIndex].voters.length / state.total * 100) : 0 })}</strong></div><div id="distributionChart" class="chart" role="group" aria-label="${text('qm.results')}">${state.distribution.map((d, index) => `<button class="bar-button choice-${letters[index].toLowerCase()} ${index === state.correctIndex ? 'correct-bar' : ''}" data-bar="${index}" data-empty="${!d.voters.length}" type="button" aria-pressed="${selectedBar === index}" aria-label="${text('qm.barLabel', { letter: letters[index], n: d.voters.length })}"><span class="bar-count">${d.voters.length}</span><span class="bar-fill" style="--bar-height:${d.voters.length / max * 64}%"></span><span class="bar-caption">${letters[index]}${index === state.correctIndex ? ' ✓' : ''}</span></button>`).join('')}</div><div class="distribution-choices">${state.question.choices.map(c => `<span>${escapeHtml(c)}</span>`).join('')}</div><button id="unansweredBtn" class="unanswered-button" type="button">${text('qm.unanswered', { n: state.unanswered.length })}</button><div id="voterDetails" class="voters" aria-live="polite" hidden></div></div>
      <div id="questionReview" class="question-review" role="tabpanel" aria-labelledby="questionTab" ${reviewQuestion ? '' : 'hidden'}><h2 id="reviewQuestionText">${escapeHtml(state.question.question)}</h2>${state.question.image ? `<figure class="question-media"><img id="reviewQuestionImage" src="${escapeHtml(state.question.image)}" alt="${text('qm.image')}"></figure>` : ''}<div class="answer-grid">${state.question.choices.map((choice, index) => `<div class="choice choice-${letters[index].toLowerCase()} ${index === state.correctIndex ? 'is-correct' : ''}"><span class="choice-letter">${letters[index]}${index === state.correctIndex ? ' ✓' : ''}</span><span class="choice-text">${escapeHtml(choice)}</span></div>`).join('')}</div></div></section>`;
    bindImageErrors();
    $('statisticsTab').onclick = () => setReview(false);
    $('questionTab').onclick = () => setReview(true);
    for (const tab of [$('statisticsTab'), $('questionTab')]) tab.onkeydown = event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const showQuestion = event.key === 'End' || (event.key !== 'Home' && tab.id === 'statisticsTab');
      setReview(showQuestion); $(showQuestion ? 'questionTab' : 'statisticsTab').focus();
    };
    document.querySelectorAll('[data-bar]').forEach(b => b.addEventListener('click', () => { selectedBar = Number(b.dataset.bar); renderVoters(); }));
    $('unansweredBtn').onclick = () => { selectedBar = 'unanswered'; renderVoters(); };
    if (selectedBar != null) renderVoters();
    controls(`${button('endBtn', 'qm.end', 'secondary danger')}${button('scoresBtn', 'qm.scores')}`);
  } else {
    const ended = state.phase === 'ended';
    $('main').innerHTML = `<section><div class="score-heading">${ended ? finalTitle() : `<div><span class="section-eyebrow">${text('qm.classQuiz')}</span><h1 class="section-title">${text('qm.currentScores')}</h1></div>`}${button('exportBtn', 'qm.export', 'secondary')}</div>${ended ? podium() : `<p class="section-subtitle">${text('qm.question', { n: state.questionIndex + 1, total: state.questionCount })}</p>`}${scoreTable(state.leaderboard || [])}</section>`;
    $('exportBtn').onclick = exportScores;
    controls(ended ? button('closeBtn', 'qm.close', 'secondary') : `${button('endBtn', 'qm.end', 'secondary danger')}${state.questionIndex + 1 < state.questionCount ? button('nextBtn', 'qm.next') : button('finishBtn', 'qm.finish')}`);
  }
}

function bindImageErrors() {
  $('main').querySelectorAll('.question-media img').forEach(image => image.addEventListener('error', event => {
    const message = document.createElement('p'); message.className = 'image-error'; message.textContent = t('qm.imageFailed'); event.target.replaceWith(message);
  }));
}

function setReview(value) {
  reviewQuestion = value;
  $('answerAnalysis').hidden = value; $('questionReview').hidden = !value;
  $('resultsTitle').textContent = t(value ? 'qm.reviewQuestion' : 'qm.results');
  for (const [id, active] of [['questionTab', value], ['statisticsTab', !value]]) {
    $(id).setAttribute('aria-selected', String(active)); $(id).tabIndex = active ? 0 : -1;
  }
  presentation.animate($(value ? 'questionReview' : 'answerAnalysis'), [{ opacity: .35, transform: 'translateY(8px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 240 });
}

function renderVoters() {
  const unanswered = selectedBar === 'unanswered';
  const voters = unanswered ? state.unanswered : state.distribution[selectedBar].voters;
  $('voterDetails').hidden = false;
  $('voterDetails').innerHTML = `<h2>${text(unanswered ? 'qm.unanswered' : 'qm.voters', { letter: letters[selectedBar], n: voters.length })}</h2>${voters.length ? `<ul class="voter-list">${voters.map(v => `<li>${escapeHtml(v.name)}${unanswered ? '' : `<span>${text('qm.points', { n: v.points })} · ${(v.responseMs / 1000).toFixed(1)}s</span>`}</li>`).join('')}</ul>` : `<p>${text('qm.none')}</p>`}`;
  document.querySelectorAll('[data-bar]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.bar) === selectedBar)));
}

function renderStudent() {
  controls();
  if (state.phase === 'lobby') {
    $('main').innerHTML = `<section class="waiting-state student-waiting">${trophyArt('waiting-trophy')}<span class="section-eyebrow">${text('qm.joined')}</span><h1>${text('qm.waiting')}</h1><p>${escapeHtml(state.setTitle)}</p><div class="waiting-player">${avatar(state.me.name)}<strong>${escapeHtml(state.me.name)}</strong></div><div class="waiting-answers" aria-hidden="true">${letters.map((letter, index) => `<span class="waiting-answer choice-${letter.toLowerCase()}">${answerSymbol(index)}<b>${letter}</b></span>`).join('')}</div></section>`;
  } else if (state.phase === 'question' || state.phase === 'results') {
    const q = state.question;
    const result = state.me.result;
    const revealed = state.phase === 'results';
    const message = revealed ? t(result?.correct ? 'qm.right' : result?.choice == null ? 'qm.noAnswer' : 'qm.wrong') : '';
    $('main').innerHTML = `<section class="player-round ${revealed ? 'is-revealed' : ''} ${q?.image ? 'has-question-image' : ''}"><div class="player-top"><span>${text('qm.question', { n: state.questionIndex + 1, total: state.questionCount })}</span><strong class="personal-score">${text('qm.points', { n: state.me.score.toLocaleString() })}</strong>${revealed ? '' : '<strong id="questionClock" class="clock" role="timer"></strong>'}</div>${revealed ? '' : '<div class="time-track" aria-hidden="true"><div id="timeFill" class="time-fill"></div></div>'}<div class="round-feedback ${revealed ? result?.correct ? 'feedback-correct' : 'feedback-incorrect' : ''}"><div id="playerStatus" class="player-status" role="status">${revealed ? `<span class="feedback-mark" aria-hidden="true">${result?.correct ? '✓' : '!'}</span>` : ''}${escapeHtml(message)}</div>${revealed ? `<div class="personal-result"><strong>+${result?.points || 0}</strong><span>${text('qm.personalRank', { n: state.me.rank })}</span></div>` : ''}</div>${q ? `<div class="question-content"><div><h1 id="questionText">${escapeHtml(q.question)}</h1>${q.image ? `<figure class="question-media"><img id="questionImage" src="${escapeHtml(q.image)}" alt="${text('qm.image')}"></figure>` : ''}</div></div>` : ''}<div id="answerPad" class="answer-grid answer-pad">${letters.map((letter, index) => {
      const choiceText = q?.choices?.[index];
      return `<button type="button" class="choice choice-${letter.toLowerCase()} ${state.me.choice === index ? 'is-selected' : ''} ${revealed && state.correctIndex === index ? 'is-correct' : ''}" data-answer="${index}" aria-pressed="${state.me.choice === index}" ${revealed && (state.correctIndex === index || state.me.choice === index) ? `data-mark="${escapeHtml(state.correctIndex === index ? `✓ ${t('qm.rightMark', { letter })}` : `✕ ${t('qm.yourAnswer')}`)}"` : ''} disabled>${answerSymbol(index)}<span class="choice-letter">${letter}</span>${choiceText != null ? `<span class="choice-text">${escapeHtml(choiceText)}</span>` : ''}</button>`;
    }).join('')}</div></section>`;
    bindImageErrors();
    document.querySelectorAll('[data-answer]').forEach(b => b.addEventListener('click', () => answer(Number(b.dataset.answer))));
  } else {
    const ended = state.phase === 'ended';
    $('main').innerHTML = `<section>${ended ? finalTitle() : `<h1 class="section-title">${text('qm.currentScores')}</h1>`}<div class="personal-result"><strong>${text('qm.points', { n: state.me.score.toLocaleString() })}</strong><span>${text('qm.personalRank', { n: state.me.rank })}</span></div>${ended ? podium() : ''}${scoreTable(state.leaderboard || [])}</section>`;
  }
}

function render() {
  if (!state) return;
  presentation.capturePositions();
  $('main').classList.toggle('player-main', !host);
  if (host) renderHost(); else renderStudent();
  if (host && state.phase === 'lobby') {
    const facts = document.querySelector('.lobby-facts');
    if (state.startFrom > 1) facts.insertAdjacentHTML('beforeend', `<span>${text('qm.startFromOption', { n: state.startFrom })}</span>`);
    if (state.coinRewards?.enabled) {
      facts.insertAdjacentHTML('beforeend', `<span>${text('qm.coinSetting', { n: state.coinRewards.perCorrect })}${state.coinRewards.preview ? ` · ${text('qm.coinPreviewNote')}` : ''}</span>`);
    }
  }
  if (!host && state.phase === 'results') {
    const feedback = coinFeedback();
    document.querySelector('.player-round').classList.toggle('has-coin-reward', Boolean(feedback));
    document.querySelector('.round-feedback').insertAdjacentHTML('beforeend', feedback);
  }
  presentation.present(state, { host });
  if (state.phase === 'lobby') presentation.joinedPlayers();
  updateClock();
}

async function answer(choice) {
  if (pending || !connected || !state?.hostConnected || state.phase !== 'question' || state.me.choice != null) return;
  pending = true; updateClock();
  const roundId = state.roundId;
  try {
    const result = await emit('player:answer', { roundId, choice }, 3000);
    applyAnswerConfirmation(result.confirmation);
    audio.play('submit');
  } catch (e) {
    if (e.retryable) await syncRoom();
    if (state?.roundId === roundId && state.phase === 'question' && state.me.choice == null) error(e.message);
  } finally {
    if (state?.roundId === roundId) { pending = false; updateClock(); }
  }
}

function exportScores() {
  const cell = value => `"${String(value ?? '').replace(/^[=+@\-\t\r]/, "'$&").replace(/"/g, '""')}"`;
  const rows = [[t('qm.rank'), t('qm.student'), t('qm.score'), t('qm.correctCount'), t('qm.gained')],
    ...(state.leaderboard || []).map(p => [p.rank, p.name, p.score, p.correct, p.gained])];
  const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map(row => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = `BuiO-quiz-${state.code}.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function setupHost() {
  controls();
  const controller = new AbortController();
  setupRequest = controller;
  let timer;
  let data;
  try {
    const load = async () => {
      const response = await fetch('/api/games/sets', { credentials: 'include', cache: 'no-store',
        headers: preview ? { 'x-buio-preview': '1' } : {}, signal: controller.signal });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || t('qm.failed'));
      return result;
    };
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => { controller.abort(); reject(new Error(t('qm.failed'))); }, 8000);
    });
    data = await Promise.race([load(), deadline]);
    if (controller.signal.aborted) return;
  } finally {
    clearTimeout(timer);
    if (setupRequest === controller) setupRequest = null;
  }
  const sets = data.sets.filter(set => set.games.includes('quiz'));
  $('main').innerHTML = `<section class="setup"><h1>${text('qm.title')}</h1><form id="setupForm"><label class="field">${text('qm.bank')}<select id="bankSelect">${sets.map(set => `<option value="${escapeHtml(set.id)}">${escapeHtml(set.title)} (${set.questionCount})</option>`).join('')}</select></label><div class="setup-row"><label class="field">${text('qm.seconds')}<select id="secondsSelect">${[5, 10, 15, 20, 30, 45, 60, 90, 120].map(n => `<option value="${n}" ${n === 20 ? 'selected' : ''}>${text('qm.secondsValue', { n })}</option>`).join('')}</select></label><label class="field">${text('qm.limit')}<select id="limitSelect"><option value="0">${text('qm.all')}</option>${[5, 10, 20].map(n => `<option value="${n}">${text('qm.questionCount', { n })}</option>`).join('')}</select></label></div><label class="field">${text('qm.startFrom')}<select id="startSelect"></select></label><button id="createBtn" class="primary" type="submit">${text('qm.create')}</button></form></section>`;
  const updateStartOptions = () => {
    const selected = sets.find(set => String(set.id) === $('bankSelect').value);
    const count = Math.max(1, Number(selected?.questionCount) || 1);
    $('startSelect').innerHTML = Array.from({ length: count }, (_, index) => `<option value="${index + 1}">${text('qm.startFromOption', { n: index + 1 })}</option>`).join('');
  };
  updateStartOptions();
  $('bankSelect').addEventListener('change', updateStartOptions);
  $('setupForm').onsubmit = async event => {
    event.preventDefault(); $('createBtn').disabled = true;
    try { await create({ setId: $('bankSelect').value, seconds: $('secondsSelect').value, limit: $('limitSelect').value,
      startFrom: $('startSelect').value, coinRewardEnabled: $('coinRewardToggle').checked, coinsPerCorrect: Number($('coinsPerCorrectInput').value) }); }
    catch (e) { error(e.message); if ($('createBtn')) $('createBtn').disabled = false; }
  };
  $('createBtn').insertAdjacentHTML('beforebegin', `<div class="setup-row"><label class="coin-toggle"><span><b>${text('qm.coinReward')}</b><small>${text('qm.coinRule')}</small></span><input id="coinRewardToggle" type="checkbox"></label><label class="field">${text('qm.coinsPerCorrect')}<input id="coinsPerCorrectInput" type="number" min="1" max="1000" step="1" value="10" disabled></label></div>`);
  $('coinRewardToggle').onchange = () => { $('coinsPerCorrectInput').disabled = !$('coinRewardToggle').checked; };
}

async function create(settings) {
  const result = await emit('host:create', { ...settings, hostName: identityName || t('qm.teacher') });
  save({ code: result.code, hostToken: result.hostToken });
  applyState(result.state);
}

function setupStudent() {
  if ($('joinForm')) {
    $('joinBtn').disabled = false;
    return;
  }
  controls();
  $('main').innerHTML = `<section class="setup"><h1>${text('qm.join')}</h1><form id="joinForm"><label class="field">${text('qm.code')}<input id="codeInput" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off" value="${escapeHtml(params.get('room') || saved?.code || '')}" required></label><label class="field">${text('qm.name')}<input id="nameInput" maxlength="30" autocomplete="name" value="${escapeHtml(saved?.name || identityName || (preview ? params.get('name') : '') || t('qm.previewStudent', { n: Math.floor(1000 + Math.random() * 9000) }))}" required></label><button id="joinBtn" class="primary" type="submit">${text('qm.join')}</button></form></section>`;
  const nameInput = $('nameInput');
  nameInput.dataset.initial = nameInput.value;
  $('joinForm').onsubmit = async event => {
    event.preventDefault();
    if (pendingJoin) return;
    pendingJoin = { code: $('codeInput').value.trim(), name: $('nameInput').value.trim(), playerToken };
    $('joinBtn').disabled = true;
    if (socket?.connected) await restoreRoom(socket, pendingJoin);
    else reconnectRoom();
  };
}

function setAway(value) {
  away = value;
  if (host || !connected || !state || !socket?.connected || reportedAway === away) return;
  reportedAway = away;
  socket.emit('player:away', { away });
}

async function restoreRoom(connection, target) {
  connected = false;
  updateConnection();
  try {
    const joinedAway = away;
    const result = await emit(host ? 'host:resume' : 'player:join', host ? target : { ...target, away }, roomTimeout);
    if (socket !== connection || stopped) return;
    if (host) autocreate = false;
    else {
      pendingJoin = null;
      save({ code: target.code, name: result.state.me.name, playerToken });
    }
    reportedAway = joinedAway;
    markConnected();
    applyState(result.state);
    setAway(away);
  } catch (e) {
    if (socket !== connection || stopped) return;
    if (e.retryable) {
      scheduleReconnect();
      return;
    }
    if (target === saved) save(null);
    pendingJoin = null;
    state = null;
    renderKey = '';
    $('roomPin').hidden = true;
    $('identity').textContent = '';
    renderLiveRoster();
    audio.setPhase(null);
    markConnected();
    updateConnection();
    error(e.message);
    await openSetup(connection);
  }
}

function applyAnswerConfirmation(confirmation) {
  if (!confirmation) return;
  const { roundId, choice, answered, total, serverNow } = confirmation;
  if (state?.phase === 'question' && state.roundId === roundId && state.me.choice == null) {
    applyState({ ...state, answered, total, serverNow, me: { ...state.me, choice } });
  }
}

function stopRoom(key) {
  stopped = true;
  closeConnection();
  audio.pause(true); audio.setPhase(null); presentation.destroy();
  pendingJoin = null; save(null); state = null;
  updateConnection();
  $('roomPin').hidden = true; controls(); renderLiveRoster();
  $('main').innerHTML = `<div class="waiting-state"><h1>${text(key)}</h1><a href="${$('backLink').href}">${text('qm.back')}</a></div>`;
}

async function openRoom(connection) {
  const resuming = saved?.code && (!directRoom || directRoom === saved.code) ? saved : null;
  if (autojoin && !resuming) {
    pendingJoin = { code: directRoom, name: (preview && params.get('name')) || identityName, playerToken };
  }
  autojoin = false;
  const target = pendingJoin || resuming;
  if (target) return restoreRoom(connection, target);
  markConnected();
  updateConnection();
  await openSetup(connection);
}

async function openSetup(connection) {
  try {
    if (!host) setupStudent();
    else if (autocreate) {
      autocreate = false;
      await create({ setId: params.get('setId') || 'demo', seconds: params.get('seconds'), limit: params.get('limit'),
        startFrom: params.get('startFrom'), coinRewardEnabled: params.get('coinReward') === '1', coinsPerCorrect: Number(params.get('coinsPerCorrect') || 10) });
    } else if (!$('setupForm')) await setupHost();
  } catch (e) {
    if (socket !== connection || stopped) return;
    error(e.message);
    recoveryMessage = t('qm.failed');
    updateConnection();
  }
}

function bindRoomSocket(connection) {
  const on = (event, handler) => connection.on(event, (...args) => {
    if (socket === connection && !stopped) handler(...args);
  });
  on('quiz:identity', ({ name }) => {
    identityName = name || '';
    const input = $('nameInput');
    if (input && identityName && !saved?.name && input.value === input.dataset.initial) input.value = identityName;
  });
  on('quiz:state', next => { if (connected) applyState(next); });
  on('quiz:answer-confirmed', confirmation => { if (connected) applyAnswerConfirmation(confirmation); });
  on('quiz:host-status', ({ code, roundId, hostConnected, serverNow }) => {
    if (connected && state?.code === code && state.roundId === roundId) applyState({ ...state, hostConnected, serverNow });
  });
  on('quiz:presence', ({ code, key, away: left }) => {
    const player = connected && host && state?.code === code && state.roster.find(p => p.key === key);
    if (!player) return;
    player.away = left;
    const lobbyCard = [...document.querySelectorAll('#roster li')].find(node => node.dataset.playerKey === key);
    if (lobbyCard) markPresence(lobbyCard, player);
    renderLiveRoster();
  });
  on('quiz:progress', update => {
    if (connected && state?.phase === 'question' && update.roundId === state.roundId) {
      if (host && update.answered > state.answered) audio.play('answer');
      Object.assign(state, update); updateClock();
    }
  });
  on('disconnect', () => scheduleReconnect());
  on('connect_error', e => {
    if (e.message === 'timeout') window.BuiNetwork?.report('connect', 'connection', 'timeout', connection.io.timeout());
    scheduleReconnect(e.data?.code === 'AUTH_REQUIRED' ? e.message : '');
  });
  on('quiz:replaced', () => stopRoom('qm.replaced'));
  on('quiz:closed', () => stopRoom('qm.closed'));
  on('connect', () => {
    clearTimeout(connectTimer);
    void openRoom(connection);
  });
}

$('backLink').href = preview ? `/games/preview?role=${host ? 'teacher' : 'student'}` : '/games';
$('fullscreenBtn').onclick = async () => {
  try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); }
  catch (e) { error(e.message); }
};
document.addEventListener('fullscreenchange', () => { $('fullscreenBtn').textContent = t(document.fullscreenElement ? 'qm.exitFullscreen' : 'qm.fullscreen'); });
if (!document.documentElement.requestFullscreen) $('fullscreenBtn').hidden = true;
$('musicToggle').checked = audio.musicEnabled;
$('effectsToggle').checked = audio.effectsEnabled;
$('volumeSlider').value = Math.round(audio.volume * 100);
const applyAudioSettings = () => audio.setSettings({ music: $('musicToggle').checked, effects: $('effectsToggle').checked, volume: Number($('volumeSlider').value) / 100 });
$('musicToggle').addEventListener('change', applyAudioSettings);
$('effectsToggle').addEventListener('change', applyAudioSettings);
$('volumeSlider').addEventListener('input', applyAudioSettings);
for (const event of ['pointerdown', 'keydown']) document.addEventListener(event, () => { void audio.unlock(); }, { passive: true });
$('reconnectQuiz').onclick = reconnectRoom;
document.addEventListener('visibilitychange', () => {
  audio.pause(document.hidden || !connected || (state && !state.hostConnected));
  setAway(document.hidden);
  if (!document.hidden) void syncRoom();
});
// Another window or split-screen app leaves the page visible; a brief focus change is ignored.
window.addEventListener('blur', () => {
  setTimeout(() => { if (!document.hasFocus()) setAway(true); }, 300);
});
for (const event of ['focus', 'pointerdown', 'keydown']) window.addEventListener(event, () => setAway(false), { passive: true });
window.addEventListener('online', () => { void syncRoom(); });
window.addEventListener('offline', () => { if (!stopped) scheduleReconnect(); });
window.addEventListener('pageshow', event => { if (event.persisted) void syncRoom(); });
window.addEventListener('focus', () => { void syncRoom(); });
document.addEventListener('click', event => { if (!$('audioSettings').contains(event.target)) $('audioSettings').open = false; });
document.addEventListener('keydown', event => { if (event.key === 'Escape') $('audioSettings').open = false; });
window.addEventListener('pagehide', event => {
  if (event.persisted) {
    audio.pause(true);
    closeConnection();
  } else {
    audio.destroy();
    presentation.destroy();
  }
});
setInterval(updateClock, 100);
reconnectRoom();
window.BuiBoot?.ready();
void audio.load();
