// 墨彩大作戰: the pupil's controls and gauges around the battle.
import { L, $, $$, esc, element, icon, line, atlas, sheet, time, clamp, press } from '../../shell/kit.js';
import { Twin } from '../../shell/stick.js';
import { Field, R } from './field.js';
import { A, makeScene } from './scene.js';
import { SOUNDS, song } from './sound.js';

/** A sprite without the empty space around it, which the battle needs but a button does not. */
export function snug(name, frame, size) { const s = sheet(A + name), f = s?.frames[frame]?.frame; if (!f) return `<i class="pic" style="width:${size}px;height:${size}px"></i>`; const k = size / Math.max(f.w, f.h); return `<i class="pic" style="width:${size}px;height:${size}px"><i style="left:${(size - f.w * k) / 2}px;top:${(size - f.h * k) / 2}px;width:${f.w * k}px;height:${f.h * k}px;background:url(${s.url}) ${-f.x * k}px ${-f.y * k}px/${s.size.w * k}px ${s.size.h * k}px"></i></i>`; }
const { TEAMS, WEAPONS, SPECIALS, CARDS } = R, LOOKS = [['小狗', 'Puppy'], ['葉貓', 'Leaf Cat'], ['竹熊貓', 'Bamboo Panda'], ['企鵝', 'Penguin'], ['月兔', 'Moon Rabbit'], ['倉鼠', 'Hamster']];
const UI = A + 'ui', pic = (name, size, extra) => icon(UI, 'ui-' + name, size, extra), CARD_PIC = { tank: 'save', star: 'battery' }, hero = (look, size) => snug('hero', `hero-${look}-s-i`, size), tool = (id, size, team = 1) => snug('gear', `${id}-${team}-se`, size);
export const load = (map, size, onProgress) => { const names = ['hero', 'gear', 'things', 'king', 'ui', ...(map ? ['props-' + map, 'floor-' + R.floor(map, size)] : [])]; let done = 0; return Promise.all(names.map(name => atlas(A + name).then(() => onProgress?.(++done / names.length)))); };
const key = name => `<kbd>${name}</kbd>`, pips = (n, of = 5) => `<i class="pips">${Array.from({ length: of }, (_, i) => `<u class="${i < n ? 'on' : ''}"></u>`).join('')}</i>`;
/** What the waiting room says about teams and maps, for pupils and teacher. */
export const teams = TEAMS.slice(1).map(t => ({ name: t.name, color: t.css, dark: t.css }));
export const place = id => ({ kind: 'map-' + id, name: R.MAPS[id].name, level: R.MAPS[id].level, text: R.MAPS[id].text });
/** How the arena was shared out, for the results of pupils and teacher. */
export function territory(shared, name = '') {
  const teams = Array.from({ length: shared.teams }, (_, i) => i + 1).sort((a, b) => shared.count[b] - shared.count[a]), share = t => shared.count[t] / shared.open * 100;
  return `<h2>${L(`${L(TEAMS[teams[0]].name)}佔地最多！`, `${L(TEAMS[teams[0]].name)} covered the most!`)}${name ? `<small>${name}</small>` : ''}</h2><div class="turf">${teams.map((t, i) => `<div style="--c:${TEAMS[t].css}"><b>${L(TEAMS[t].name)}</b><span><i style="width:${(share(t) / Math.max(1, share(teams[0])) * 100).toFixed(1)}%"></i></span><strong>${share(t).toFixed(1)}%</strong>${shared.prizes?.[i] ? `<em>${L('每人', 'each')} +${shared.prizes[i]}</em>` : '<em></em>'}</div>`).join('')}</div>`;
}

export default {
  name: ['墨彩大作戰', 'Ink Splash Battle'], unit: ['分', 'points'], phaser: true, lead: ['分隊噴墨搶地盤。墨水用完就答題，答對即時加滿。', 'Paint the floor for your team. Out of ink? A right answer fills the tank.'],
  teams, place,
  async load({ onProgress }) { await load(null, null, onProgress); },
  /** The floor of an arena, in the size it will have with the pupils who sit there now; at the start the right one is made sure of. */
  async warmFields(fields, own) { for (const field of [own, ...fields.list.filter(f => f !== own)]) if (field) await load(field.place, R.arenaSize(fields.teams, field.players.length)).catch(() => {}); },
  lobby(el, { choices, keep }) {
    const team = 1, weapon = WEAPONS[choices.weapon] ? choices.weapon : 'spray', special = SPECIALS[choices.special] ? choices.special : 'rain', look = choices.look ?? 0; keep({ weapon, special, look });
    el.innerHTML = `<ol class="how"><li>${pic('tank', 62)}<b>${L('噴墨搶地盤', 'Paint the floor')}</b>${L('自己的顏色愈多愈好', 'The more of your colour, the better')}</li><li>${pic('star', 62)}<b>${L('答題加墨', 'Answer for ink')}</b>${L('答對即時加滿，還有星星', 'A right answer fills up, and earns a star')}</li><li>${pic('burst', 62)}<b>${L('三星放大招', 'Three stars: special')}</b>${L('一次過染出一大片', 'Paint a huge patch at once')}</li></ol>
      <h2>${L('選擇噴墨工具', 'Choose your tool')}</h2><div class="cards tools4">${Object.entries(WEAPONS).map(([id, w]) => `<button class="card${id === weapon ? ' on' : ''}" data-weapon="${id}" aria-pressed="${id === weapon}">${tool(id, 84, team)}<b>${L(w.name)}</b><small>${L(w.text)}</small><dl><dt>${L('闊度', 'Width')}</dt><dd>${pips(w.stats[0])}</dd><dt>${L('射程', 'Reach')}</dt><dd>${pips(w.stats[1])}</dd><dt>${L('速度', 'Speed')}</dt><dd>${pips(w.stats[2])}</dd></dl></button>`).join('')}</div>
      <h2>${L('選擇大招', 'Choose your special')}</h2><div class="cards three">${Object.entries(SPECIALS).map(([id, s]) => `<button class="card row3${id === special ? ' on' : ''}" data-special="${id}" aria-pressed="${id === special}">${pic(id, 58)}<span><b>${L(s.name)}</b><small>${L(s.text)}</small></span></button>`).join('')}</div>
      <h2>${L('選擇隊員', 'Choose your hero')}</h2><div class="cards looks">${LOOKS.map((name, i) => `<button class="card${i === look ? ' on' : ''}" data-look="${i}" aria-pressed="${i === look}">${hero(i, 92)}<b>${L(name)}</b></button>`).join('')}</div>`;
    el.onclick = event => { const card = event.target.closest('.card'); if (!card) return; const [kind] = Object.keys(card.dataset), value = card.dataset[kind]; for (const other of $$(`[data-${kind}]`, el)) { other.classList.toggle('on', other === card); other.setAttribute('aria-pressed', other === card); } keep({ [kind]: kind === 'look' ? Number(value) : value }); };
  },
  async start(ctx) { const run = new Run(ctx); await run.open(); return run; },
};

class Run {
  constructor(ctx) { this.ctx = ctx; this.sound = ctx.sound; this.sound.add(SOUNDS); this.live = this.over = this.busy = this.held = false; this.told = new Set(); this.last = {}; this.leftNow = 999; this.offs = []; }
  async open() {
    const { ctx } = this, { choices } = ctx; await ctx.act('kit', { weapon: choices.weapon, special: choices.special, look: choices.look ?? 0 }); const sync = await this.sync(); if (this.over) return; if (!sync) throw new Error('No battle to join'); await load(sync.map, sync.size); this.field = new Field(sync); this.field.frozen = true;
    for (const type of ['heroes', 'drops', 'took', 'pop', 'special', 'warn', 'spin', 'jump', 'event', 'won', 'bossOver', 'out', 'back', 'push', 'bump']) this.offs.push(ctx.room.on('ink:' + type, data => this.field.heard(type, data)));
    this.offs.push(ctx.room.on('game:frame', text => this.field.frame(text)), ctx.room.on('ink:me', mine => this.field.own(mine)), ctx.room.on('back', () => this.again()));
    this.drawHud(); await this.boot(); this.sender = setInterval(() => this.send(), 100);
  }
  async sync() { const reply = await this.ctx.act('sync'); return reply?.grid ? reply : null; }
  /** After a gap in the frames or a dropped connection, the whole picture is asked for again. */
  async again() { if (this.asking || this.over) return; this.asking = true; this.askedAt = performance.now(); try { const sync = await this.sync(); if (sync && !this.over) { const down = this.field.me.down; this.field.load(sync); if (down && !sync.mine.down) this.field.tell('back', {}); } } finally { this.asking = false; } }
  send() { const { field, ctx } = this; if (this.live && !this.over && ctx.room.up && field.me) ctx.room.socket.emit('game:input', field.report()); else field.sent.length = 0; const since = performance.now() - (this.askedAt ??= performance.now()); if (field.lost ? since > 2500 : since > 45000) this.again(); }
  boot() {
    return new Promise((resolve, reject) => {
      const view = $('#view'), size = () => { const r = view.getBoundingClientRect(), fine = this.ctx.lite ? 1 : Math.min(2, window.devicePixelRatio || 1), cap = Math.min(1, (this.ctx.lite ? 800 : 2200) / Math.max(1, r.width * fine)); return [Math.max(320, Math.round(r.width * fine * cap)), Math.max(240, Math.round(r.height * fine * cap))]; }, [width, height] = size();
      const Scene = makeScene(), fail = setTimeout(() => reject(new Error('The scene did not start')), 25000), hooks = { ready: () => { clearTimeout(fail); resolve(); }, step: dt => this.step(dt) };
      this.game = new Phaser.Game({ type: Phaser.AUTO, parent: view, width, height, backgroundColor: '#2a2450', audio: { noAudio: true }, banner: false, scale: { mode: Phaser.Scale.NONE }, render: { antialias: true, antialiasGL: !this.ctx.lite, powerPreference: 'high-performance' }, fps: { target: 60, min: 20 }, scene: [] }); this.game.scene.add('ink', Scene, true, { field: this.field, hooks, lite: this.ctx.lite });
      this.fit = () => { const [w, h] = size(); this.game?.scale.resize(w, h); }; addEventListener('resize', this.fit); this.watch = new ResizeObserver(this.fit); this.watch.observe(view); this.game.events.once('ready', () => { this.game.renderer.on?.('losewebgl', () => { this.lost = true; }); this.game.renderer.on?.('restorewebgl', () => { this.lost = false; this.field.redraw = 'all'; }); });
    });
  }
  get scene() { const s = this.game?.scene.getScene('ink'); return s?.king ? s : null; }
  begin() { this.live = true; this.field.frozen = false; this.sound.tune('battle', song('battle')); const me = this.field.me; if (me.down) this.washed(); else if (me.rights || me.painted) this.ctx.toast(L('歡迎回來，繼續噴墨！', 'Welcome back. Keep painting!')); }

  // ------------------------------------------------------------------ gauges
  /** The tank in the colour of the team. */
  tank(size) { return snug('gear', `pack-${this.field.me.team}-s`, size); }
  drawHud() {
    const hud = $('#hud'), { field } = this, me = field.me; $('.stage').style.setProperty('--team', TEAMS[me.team].css);
    hud.innerHTML = `<div class="gauges"><div class="ink">${this.tank(46)}<div class="tube"><i id="inkBar"></i><b id="inkText"></b></div></div><div class="stars" id="stars"></div><div class="marks" id="marks"></div></div>
      <div class="middle"><b id="clock"></b><div class="turfbar" id="turf"></div><span id="lead"></span></div>
      <div class="purse"><div class="score"><b id="score">0</b><small>${L('分', 'pts')}</small></div><div class="corner"><button class="round" data-sound aria-label="${L('聲音', 'Sound')}">${line(this.sound.muted ? 'mute' : 'sound')}</button><button class="round" data-full aria-label="${L('全螢幕', 'Full screen')}">${line('full')}</button><button class="round" data-leave aria-label="${L('離開', 'Leave')}">${line('close')}</button></div><canvas id="mini" width="${field.map.w}" height="${field.map.h}" aria-label="${L('小地圖', 'Small map')}"></canvas></div>
      <div class="boss" id="boss" hidden><b>${L('墨魔王', 'The Ink King')}</b><div><i></i></div></div>
      <div class="keys2"><button class="swap" id="swap" hidden>${tool(me.weapon, 46, me.team)}<span>${L('換工具', 'Swap tool')}</span>${key('R')}</button><button class="big2" id="special" aria-label="${L(SPECIALS[me.special].name)}">${pic(me.special, 64)}<b>${L(SPECIALS[me.special].name)}</b>${key('E')}</button><button class="act" id="act">${this.tank(44)}<span>${L('答題加墨', 'Answer for ink')}</span>${key('F')}</button></div>`;
    press($('#act'), () => this.refill()); press($('#special'), () => this.special()); press($('#swap'), () => this.swap());
    const actions = { KeyF: () => this.refill(), Enter: () => this.refill(), KeyE: () => this.special(), KeyQ: () => this.special(), KeyR: () => this.swap() };
    this.stick = new Twin($('.stage'), { actions, origin: () => { const p = this.scene?.toPage(this.field.me.x, this.field.me.y - 20) || { x: .5, y: .5 }; return { x: p.x * innerWidth, y: p.y * innerHeight }; } }); this.mini = $('#mini').getContext('2d'); this.miniData = this.mini.createImageData(field.map.w, field.map.h);
  }
  set(name, value, act) { if (this.last[name] !== value) { this.last[name] = value; act(value); } }
  gauges(dt) {
    const { field } = this, me = field.me, t = field.time, free = field.flood > t, need = R.starsFor(me); this.set('ink', Math.round(me.ink * 2), v => { $('#inkBar').style.width = v / 2 + '%'; $('#inkText').textContent = Math.ceil(v / 2) + '%'; }); const low = me.ink < 18 && !free && !me.down; this.set('low', low, v => $('.stage').classList.toggle('low', v)); this.set('free', free, v => $('.stage').classList.toggle('free', v));
    this.set('stars', `${me.stars}/${need}`, () => { $('#stars').innerHTML = Array.from({ length: need }, (_, i) => `<i class="${i < me.stars ? 'on' : ''}">${line('star', true)}</i>`).join('') + (me.stars > need ? `<b>+${me.stars - need}</b>` : ''); $('#special').classList.toggle('ready', me.stars >= need); });
    const marks = [['powerEnd', 'quick', ['強化墨水', 'Power ink']], ['goldEnd', 'wide', ['連對：大墨跡', 'Streak: big splats']], ['bigEnd', 'wide', ['大噴頭', 'Big nozzle']], ['fastEnd', 'shoes', ['快跑', 'Speed']]].filter(([k]) => me[k] > t).map(([k, art, name]) => [k, art, name, Math.ceil(me[k] - t)]); if (me.behind) marks.push(['behind', 'boom', ['追趕加成', 'Catch-up boost'], '']); this.set('marks', JSON.stringify(marks), () => { $('#marks').innerHTML = marks.map(([, art, name, s]) => `<span>${pic(art, 26)}${L(name)}${s === '' ? '' : ` <b>${s}</b>`}</span>`).join(''); });
    this.shown ??= me.score; if (this.shown !== Math.round(me.score)) { const d = me.score - this.shown; this.shown = Math.abs(d) < 2 ? Math.round(me.score) : this.shown + Math.sign(d) * Math.ceil(Math.abs(d) * .16); $('#score').textContent = Math.round(this.shown).toLocaleString(); }
    const shares = Array.from({ length: field.teams }, (_, i) => field.share(i + 1)), sum = shares.reduce((a, b) => a + b, 0) || 1; this.set('turf', shares.map(s => Math.round(s * 100)).join(), () => { $('#turf').innerHTML = shares.map((s, i) => `<i style="flex:${Math.max(.09, s / sum)};background:${TEAMS[i + 1].css}">${Math.round(s * 100)}%</i>`).join(''); const near = s => Math.round(s * 100), place = shares.filter(s => near(s) > near(shares[me.team - 1])).length + 1, level = shares.some((s, i) => i !== me.team - 1 && near(s) === near(shares[me.team - 1])); $('#lead').textContent = field.double ? L('雙倍得分！', 'Double points!') : place === 1 && level ? L('不分上下！', 'Neck and neck!') : place === 1 ? L(`${L(TEAMS[me.team].name)}領先！`, `${L(TEAMS[me.team].name)} leads!`) : L(`${L(TEAMS[me.team].name)}第 ${place} 名，快追！`, `${L(TEAMS[me.team].name)}: ${place === 2 ? '2nd' : place === 3 ? '3rd' : '4th'}. Catch up!`); });
    this.set('home', !me.down && !this.busy && R.baseAt(field.map, me.x, me.y, field.teams) === me.team && this.live, v => { $('#swap').hidden = !v; }); this.set('weapon', me.weapon, v => { $('#swap .pic').outerHTML = tool(v, 46, me.team); });
    this.set('boss', field.boss ? Math.ceil(field.boss.hp * 200) : null, v => { $('#boss').hidden = v === null; if (v !== null) $('#boss i').style.width = v / 2 + '%'; }); this.set('fight', !!field.boss, v => { $('.stage').toggleAttribute('data-fight', v); this.room = null; }); if (this.scene) { this.room ??= ($(field.boss ? '#boss' : '.middle').getBoundingClientRect().bottom + 6) / innerHeight; this.scene.headroom = this.room; } this.set('bad', me.hpShare < .45 && !me.down, v => $('.stage').classList.toggle('bad', v)); this.set('down', me.down, v => $('.stage').classList.toggle('washed', v));
    if ((this.miniAt = (this.miniAt || 0) - dt) < 0) { this.miniAt = .25; this.drawMini(); }
  }
  drawMini() {
    const { field, mini, miniData } = this, d = miniData.data, wall = field.map.wall, hex = this.hexes ??= [[236, 232, 226], ...TEAMS.slice(1).map(t => [t.color >> 16, t.color >> 8 & 255, t.color & 255]), [61, 28, 120]]; const { w, h } = field.map; for (let i = 0; i < w * h; i++) { const at = Math.floor(i / w) * R.W + i % w, c = wall[at] ? [96, 90, 120] : hex[field.grid[at]]; d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 235; } mini.putImageData(miniData, 0, 0);
    const dot = (x, y, r, c) => { mini.fillStyle = c; mini.beginPath(); mini.arc(x / R.CELL, y / R.CELL, r, 0, 7); mini.fill(); }; for (const z of field.zones) { mini.strokeStyle = '#ffd23d'; mini.lineWidth = 1.6; mini.beginPath(); mini.arc(z.x / R.CELL, z.y / R.CELL, z.r / R.CELL, 0, 7); mini.stroke(); } for (const b of field.drops) dot(b.x, b.y, 1.1, '#fff'); if (field.boss) { dot(field.boss.x, field.boss.y, 4, '#fff'); dot(field.boss.x, field.boss.y, 3, '#3d1c78'); } for (const h of field.heroes.values()) if (h.team === field.me.team && !h.mine && !h.down) dot(h.x, h.y, 1.2, '#1c1838'); dot(field.me.x, field.me.y, 2.8, '#1c1838'); dot(field.me.x, field.me.y, 1.9, '#fff');
  }

  // ------------------------------------------------------------------ questions, specials and upgrades
  async refill() { if (!this.live || this.busy || this.over || this.held || $('.ask')) return; const { me } = this.field; if (me.down) return this.washed(); await this.ask(this.field.boss ? L('答對就加滿墨水，攻擊力大增！', 'Get it right for full, stronger ink!') : me.stars >= R.starsFor(me) ? L('答對就加滿墨水', 'Get it right to fill the tank') : L('答對就加滿墨水，再加一粒星', 'Get it right for full ink and a star'), 'tank'); }
  /** Washed out: the way back is a question. */
  async washed() { if (this.busy || this.over || !this.live) return; const { field } = this; for (let i = 0; field.me.down && !this.over && i < 4; i++) { const result = await this.ask(L('答對：墨缸全滿，帶着護盾重返戰場', 'Get it right: back with a full tank and a shield'), 'shield'); if (this.over) return; if (!result) { await this.ctx.act('home'); return; } await new Promise(r => setTimeout(r, 700)); } }
  async ask(title, art) {
    const { field } = this, { me } = field; this.busy = true; me.asking = true; this.stick.off = true; this.stick.clear(); const streak = this.streak || 0; const result = await this.ctx.quiz.ask({ title, art: art === 'tank' ? this.tank(40) : pic(art, 40) }); this.busy = false; me.asking = false; this.stick.off = this.held; if (this.over) return null; me.vx = me.vy = 0; field.dry = 0;
    if (result) { this.streak = result.streak; if (result.correct) { if (!me.down) field.me.ink = 100; this.sound.play('i:fill'); this.once('power', '強化墨水！威力更大，染色雙倍得分', 'Power ink! It hits harder and paint scores double', 'quick'); if (result.streak >= 3 && streak < 3) this.ctx.toast(L('連對三題！墨跡變大', 'Three in a row! Bigger splats'), pic('wide', 34), 'gold'); } else if (!result.rushed) this.ctx.toast(L('加了少量墨水，再試一題吧', 'Only a little ink. Try another one'), this.tank(34)); }
    return result;
  }
  async special() {
    const { field } = this, { me } = field; if (!this.live || this.busy || this.over || this.held || me.down || me.leap || this.firing) return; const need = R.starsFor(me); if (me.stars < need) { this.sound.play('i:no'); this.ctx.toast(L(`還欠 ${need - me.stars} 粒星。答對題目就有星`, `${need - me.stars} more ${need - me.stars > 1 ? 'stars' : 'star'} needed. Right answers earn them`), pic('star', 34)); return; }
    this.firing = true; try { const reply = await this.ctx.act('special', { a: +me.a.toFixed(3) }); if (reply?.mine) field.own(reply.mine); } finally { this.firing = false; }
  }
  /** A few big cards over the game. The hero waits in a bubble, and a thumb that was already down cannot choose by accident. */
  choose(title, items, { close = false } = {}) {
    const { field } = this, { me } = field; this.busy = me.asking = this.stick.off = true; this.stick.clear();
    return new Promise(resolve => {
      const box = element(`<section class="pick" role="dialog" aria-modal="true" aria-label="${title}"><div><h2>${title}</h2><div class="pick-row n${items.length}">${items.map((it, i) => `<button data-pick="${it.id}" class="${it.on ? 'on' : ''}">${it.art}<strong>${it.name}</strong><small>${it.text}</small>${key(i + 1)}</button>`).join('')}</div>${close ? `<button class="pick-close" data-pick="">${L('不用換', 'Keep mine')}</button>` : ''}</div></section>`), at = performance.now(), ready = () => performance.now() - at > 350, stop = new AbortController(), o = { signal: stop.signal }; let held = null;
      const done = id => { if (stop.signal.aborted) return; stop.abort(); this.unpick = null; box.classList.remove('in'); setTimeout(() => box.remove(), 200); this.busy = false; me.asking = this.stick.off = this.held; me.vx = me.vy = 0; field.dry = 0; resolve(id || null); }; this.unpick = () => done(null);
      box.addEventListener('pointerdown', e => { const b = e.target.closest('[data-pick]'); held = b && ready() ? { b, id: e.pointerId, x: e.clientX, y: e.clientY } : null; }, o); box.addEventListener('pointerup', e => { if (held?.id === e.pointerId && e.target.closest('[data-pick]') === held.b && Math.hypot(e.clientX - held.x, e.clientY - held.y) < 26) done(held.b.dataset.pick); }, o); box.addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (b && !e.detail && ready()) done(b.dataset.pick); }, o);
      addEventListener('keydown', e => { const n = Number(e.key), it = items[n - 1]; if (it && !e.repeat && !this.held && ready()) { e.preventDefault(); done(it.id); } else if (close && e.key === 'Escape') { e.preventDefault(); done(null); } }, o);
      $('.stage').append(box); requestAnimationFrame(() => box.classList.add('in'));
    });
  }
  async upgrade() { const { me } = this.field, id = await this.choose(L('選一張強化卡', 'Pick an upgrade'), me.offer.map(id => ({ id, art: pic(CARD_PIC[id] || id, 84), name: L(CARDS[id].name), text: L(CARDS[id].text) }))); if (id) await this.take(id); if (me.down) this.washed(); }
  /** At the home base a pupil may change tool. */
  async swap() {
    const { field } = this, { me } = field; if (!this.live || this.busy || this.over || this.held || me.down || R.baseAt(field.map, me.x, me.y, field.teams) !== me.team) return;
    const weapon = await this.choose(L('換一件噴墨工具', 'Swap your tool'), Object.entries(WEAPONS).map(([id, w]) => ({ id, art: tool(id, 84, me.team), name: L(w.name), text: L(w.text), on: id === me.weapon })), { close: true }); if (!weapon || weapon === me.weapon || this.over) return;
    const reply = await this.ctx.act('swap', { weapon }); if (reply?.mine) { field.own(reply.mine); me.weapon = weapon; this.sound.play('i:card'); this.ctx.toast(L(`換了${L(WEAPONS[weapon].name)}`, `Now using ${L(WEAPONS[weapon].name)}`), tool(weapon, 34, me.team), 'gold'); }
  }
  async take(id) { const { field } = this; if (this.taking || !field.me.offer?.includes(id)) return; this.taking = true; field.me.offer = []; this.sound.play('i:card'); this.ctx.toast(L(CARDS[id].name) + L('：', ': ') + L(CARDS[id].text), pic(CARD_PIC[id] || id, 34), 'gold'); try { const reply = await this.ctx.act('card', { id }); if (reply?.mine) field.own(reply.mine); } finally { this.taking = false; } }

  // ------------------------------------------------------------------ the loop
  step(dt) {
    const { field } = this, { me } = field, still = this.held || !this.live || this.leftNow <= 0; field.frozen = still || this.busy; field.zoom = (innerHeight / (this.scene?.viewH || innerHeight)); const input = still || this.busy ? { x: 0, y: 0, fire: false, aim: null, far: 1 } : this.stick.read(); field.touchAim = this.stick.last === 'mouse'; field.aimFar = input.pixels ? clamp(input.pixels / field.zoom / R.CELL, 3, field.gear().reach) : input.far && input.fire ? field.gear().reach * clamp(input.far, .35, 1) : null; field.step(dt, input);
    for (const e of field.drain()) this.heard(e); this.gauges(dt); if (this.live && !this.over) { if (field.dry > 1.1 && !this.busy && !this.held) { field.dry = 0; this.refill(); } if (me.offer?.length && !this.busy && !this.held && !this.taking && !me.down && !$('.quiz')) this.upgrade(); this.hints(); }
  }
  /** The page shows a dialog over the game: the hero stands still in a bubble behind it. */
  hold(on) { this.held = on; this.field.me.asking = on || this.busy; this.stick.off = on || this.busy; if (on) this.stick.clear(); }
  once(id, zh, en, art = '', kind = '') { if (this.told.has(id)) return false; this.told.add(id); this.ctx.toast(L(zh, en), art && (art === 'tank' ? this.tank(34) : pic(art, 34)), kind); return true; }
  hints() {
    const { field } = this, { me } = field, t = this.ctx.total() - this.leftNow, touch = this.stick.touch; if (this.nextTip > field.time) return; const tip = (...a) => { if (this.once(...a)) { this.nextTip = field.time + 3; return true; } return false; };
    if (t > .5 && tip('go', touch ? '左邊拖動：行走。右邊按住：噴墨' : '方向鍵或 WASD 行走。按住滑鼠或空白鍵噴墨', touch ? 'Left side: walk. Hold the right side: paint' : 'Walk with the arrows or WASD. Hold the mouse or Space to paint')) return; if (t > 9 && tip('swim', '停火時走在自己顏色上會潛墨，又快又難發現', 'Stop shooting on your own colour to dive: faster and hard to see', 'shoes')) return;
    if (me.ink < 45 && tip('refill', '墨水少了，按「答題加墨」', 'Ink is getting low. Press “Answer for ink”', 'tank')) return; if (t > 30 && this.last.home && tip('swap', '在自己的基地，可以換工具', 'You can swap your tool at your own base')) return; if (me.stars >= R.starsFor(me) && tip('special', '星星夠了！放大招吧', 'Enough stars! Use your special', me.special, 'gold')) return; if ([...field.things.values()].some(c => Math.hypot(c.x - me.x, c.y - me.y) < 380) && tip('blot', '墨漬怪會吃掉顏色，噴走牠有獎', 'Blots eat paint. Splash them for points')) return; if (field.drops.some(c => Math.hypot(c.x - me.x, c.y - me.y) < 360)) tip('drop', '走近泡泡，拾取道具', 'Walk into a bubble to pick it up');
  }
  heard(e) {
    const { field, sound, ctx } = this, { me } = field; this.scene?.show(e); const pan = e.x === undefined ? 0 : clamp((e.x - me.x) / 700, -1, 1), near = e.x === undefined || Math.hypot(e.x - me.x, e.y - me.y) < 900, play = (n, loud = 1) => near && sound.play('i:' + n, pan, loud);
    if (e.type === 'fire') sound.play('i:' + e.weapon); if (e.type === 'others' && near) sound.play('i:' + e.weapon, pan, .3); if (e.type === 'rolling' && !((this.rolls = (this.rolls || 0) + 1) % 7)) sound.play('i:roll'); if (e.type === 'splash' && (e.big || e.mine)) play(e.big ? 'boom' : 'splat', e.mine ? 1 : .4); if (e.type === 'hit' && e.mine) play('hit'); if (e.type === 'hurt' && e.hard) sound.play('i:hurt');
    if (['pop', 'took', 'special', 'warn', 'leap', 'bump', 'star', 'bossLand', 'newDrops'].includes(e.type) && (e.type !== 'took' || e.mine)) play({ special: 'sp-' + e.kind, newDrops: 'float' }[e.type] || e.type);
    if (e.type === 'dry') { sound.play('i:no'); ctx.toast(L('墨水用完！按住噴墨就會出題目', 'Out of ink! Keep firing to get a question'), this.tank(34), 'warn'); } if (e.type === 'sticky') this.once('sticky', '踩着對手的墨會變慢，先噴走它', 'Rival ink slows you down. Paint over it first'); if (e.type === 'offer') { sound.play('i:offer'); } if (e.type === 'behind') this.once('behind', '落後的隊伍，墨跡會大一點！', 'The team behind gets bigger splats!', 'boom', 'gold'); if (e.type === 'belt') this.once('belt', '輸送帶會帶你走，順着它跑更快', 'Belts carry you. Run along with them'); if (e.type === 'bump' && e.mine) this.once('mover', '小心橡皮擦！它會撞開你，又擦走顏色', 'Mind the eraser! It shoves you and rubs out paint', '', 'warn');
    if (e.type === 'out') { if (e.mine) { sound.play('i:out'); setTimeout(() => this.washed(), 1100); } else if (e.byMe) sound.play('i:ko'); else play('pop', .5); } if (e.type === 'back') sound.play('i:back');
    if (e.type === 'event') { const say = { zone: [L('黃金畫布！', 'Golden canvas!'), L('40 秒後，圈內顏色最多的隊伍有獎', 'In 40 seconds, the team with most paint inside wins a prize'), 'map'], zones: [L('兩塊黃金畫布！', 'Two golden canvases!'), L('上下兩邊都有，分頭去搶！', 'Top and bottom. Split up!'), 'map'], boss: [e.level > 1 ? L('憤怒的墨魔王！', 'The Ink King is furious!') : L('墨魔王出現！', 'The Ink King appears!'), L('打得最多的隊伍，會染滿整個中央', 'The team that hits hardest paints the whole middle'), 'boom'], rush: [L('最後一分鐘！', 'Final minute!'), L('雙倍得分，墨水暫時用不完！', 'Double points, and endless ink for now!'), 'star'] }[e.kind]; ctx.banner(say[0], say[1], pic(say[2], 60), e.kind === 'boss' ? 'warn' : 'gold'); sound.play(e.kind === 'boss' ? 'i:king' : 'i:event'); if (e.kind === 'boss') sound.tune('king', song('king')); if (e.kind === 'rush') sound.tune('rush', song('rush')); }
    if (e.type === 'won') { const ours = e.team === me.team; ctx.toast(ours ? L('我們贏得黃金畫布！+60 分、一粒星、墨水全滿', 'We won the canvas! +60, a star and full ink') : L(`${L(TEAMS[e.team].name)}贏得黃金畫布`, `${L(TEAMS[e.team].name)} won the canvas`), pic('star', 34), ours ? 'gold' : ''); sound.play(ours ? 'i:win' : 'i:lose'); }
    if (e.type === 'bossOver') { sound.tune(field.double ? 'rush' : 'battle', song(field.double ? 'rush' : 'battle')); if (!e.team) ctx.toast(L('墨魔王逃走了', 'The Ink King got away')); else { const ours = e.team === me.team; ctx.banner(L('墨魔王倒下！', 'The Ink King is down!'), ours ? L('中央是我們的了！', 'The middle is ours!') : L(`${L(TEAMS[e.team].name)}染滿了中央`, `${L(TEAMS[e.team].name)} painted the middle`), pic('burst', 60), ours ? 'gold' : ''); sound.play('i:kingDown'); } }
  }

  // ------------------------------------------------------------------ what the page asks for
  clock(left) { this.leftNow = left; const el = $('#clock'); if (el) { el.textContent = time(left); el.classList.toggle('hurry', left < 30); } }
  shared() {} news() {} peers() {} save() { return { in: true }; } state() { const { me } = this.field; return { score: me.score, rights: me.rights }; }
  finish() { this.live = false; this.unpick?.(); this.field.frozen = true; this.stick.off = true; }
  summary(data) { const { me } = this.field, cards = Object.entries(me.cards || {}).filter(([, n]) => n); const own = data.shared.fields[this.ctx.field()?.id]; return `${own ? territory(own) : ''}<h2>${L('你的戰績', 'Your battle')}</h2><div class="deeds"><p><b>${me.painted.toLocaleString()}</b>${L('染色格數', 'squares painted')}</p><p><b>${me.outs}</b>${L('擊倒', 'splashes')}</p>${cards.length ? `<ul>${cards.map(([id, n]) => `<li>${pic(CARD_PIC[id] || id, 44)}<span>${L(CARDS[id].name)}${n > 1 ? ` ×${n}` : ''}</span></li>`).join('')}</ul>` : ''}</div>`; }
  destroy() { this.over = true; this.unpick?.(); this.live = false; clearInterval(this.sender); this.offs.forEach(off => off()); this.stick?.close(); this.watch?.disconnect(); removeEventListener('resize', this.fit); this.game?.destroy(true); this.game = null; }
}
