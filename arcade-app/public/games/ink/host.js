// 墨彩大作戰 on the classroom screen: the whole arena, live, with everybody in it.
import { L, $, esc, element, icon } from '../../shell/kit.js';
import { Field, R } from './field.js';
import { A, makeScene } from './scene.js';
import { load, snug, territory, teams, place } from './client.js';
import { SOUNDS, song } from './sound.js';
const { TEAMS } = R, team = t => `<em style="color:${TEAMS[t].css}">${L(TEAMS[t].name)}</em>`;
let engine; const phaser = () => engine ||= window.Phaser ? Promise.resolve() : new Promise((resolve, reject) => { const tag = document.createElement('script'); tag.src = '/vendor/phaser/4.2.1/phaser.min.js'; tag.onload = resolve; tag.onerror = () => { engine = null; tag.remove(); reject(new Error('Phaser')); }; document.head.append(tag); });

export default {
  name: ['墨彩大作戰', 'Ink Splash Battle'], unit: ['分', 'points'], lead: ['分隊噴墨搶地盤，幾場同時開始。墨水用完要答題，答得好的隊伍噴得最多。', 'Teams race to paint the floor, in several arenas at once. Ink comes from answering.'],
  columns: [{ name: ['隊伍', 'Team'], value: p => (TEAMS[p.team + 1] && p.field ? L(`第 ${p.field} 場 ${L(TEAMS[p.team + 1].name)}`, `Arena ${p.field}, ${L(TEAMS[p.team + 1].name)}`) : '–') }, { name: ['染色格數', 'Squares painted'], value: p => p.painted ?? 0 }, { name: ['擊倒', 'Splashes'], value: p => p.outs ?? 0 }],
  warm() { phaser().catch(() => {}); load().catch(() => {}); },
  teams, place,
  avatar: p => snug('hero', `hero-${p.look || 0}-s-i`, 120),
  summary: data => { const all = Object.entries(data.shared.fields); return all.length ? `<div class="turfs">${all.map(([id, arena]) => `<section>${territory(arena, all.length > 1 ? L(`第 ${id} 場`, `Arena ${id}`) : '')}</section>`).join('')}</div>` : ''; },
  mount(el, ctx) {
    const { room, sound } = ctx; let field, game, shown = 0, chosen = 0, turnAt = 0, turning = false, arenas = {}, over = false, alive = true, players = [], asking = false, askedAt = 0; const offs = [];
    el.innerHTML = `<div class="arena"><div class="arena-map"><div class="arena-view"></div><div class="arena-tabs"></div><div class="ticker" aria-live="polite"></div><p class="arena-wait">${L('正在鋪好畫布…', 'Rolling out the canvas…')}</p></div><aside class="arena-side"><section class="arena-teams"></section><section class="arena-rank"><h2>${L('排行榜', 'Ranking')}</h2><ol></ol></section></aside></div>`; sound.add(SOUNDS);
    const view = $('.arena-view', el), ticker = $('.ticker', el), rank = $('.arena-rank ol', el), bars = $('.arena-teams', el);
    const look = async id => (await room.call('host:look', { field: id || shown })).look;
    function tell(text, art = '', gold) { const row = element(`<div class="${gold ? 'gold' : ''}">${art ? icon(A + 'ui', 'ui-' + art, 44) : ''}<span>${text}</span></div>`); ticker.append(row); while (ticker.children.length > 2) ticker.firstChild.remove(); setTimeout(() => row.remove(), 6000); }
    function board() { const rows = Math.max(3, Math.floor((rank.parentElement.clientHeight - 48) / 45)); rank.innerHTML = players.slice(0, rows).map(p => `<li class="${p.connected ? '' : 'off'}"><i>${players.findIndex(q => q.score === p.score) + 1}</i>${snug('hero', `hero-${p.look || 0}-s-i`, 38)}<u style="background:${TEAMS[p.team + 1]?.css || '#ccc'}"></u><span>${esc(p.name)}${p.field && Object.keys(arenas).length > 1 ? `<small>${L(`第 ${p.field} 場`, `Arena ${p.field}`)}</small>` : ''}</span><b>${p.score.toLocaleString()}</b></li>`).join(''); }
    let turf = ''; function teams() { if (!field) return; const share = t => Math.round(field.share(t) * 100), order = Array.from({ length: field.teams }, (_, i) => i + 1), best = Math.max(1, ...order.map(share)), now = order.map(share).join(); if (now === turf) return; turf = now; if (bars.dataset.for !== shown + '/' + field.teams) { bars.dataset.for = shown + '/' + field.teams; bars.innerHTML = order.map(t => `<div style="--c:${TEAMS[t].css}"><b>${L(TEAMS[t].name)}</b><strong></strong><span><i></i></span></div>`).join(''); } order.forEach((t, i) => { const row = bars.children[i]; $('strong', row).textContent = share(t) + '%'; $('i', row).style.width = share(t) / best * 100 + '%'; row.classList.toggle('top', share(t) === best); }); }
    function heard(e) {
      game?.scene.getScene('ink')?.show(e); if (e.type === 'special') sound.play('i:sp-' + e.kind, 0, .5); if (e.type === 'bossLand') sound.play('i:bossLand');
      if (e.type === 'event') { const say = { zone: [L('黃金畫布！40 秒後看哪隊顏色最多', 'Golden canvas! Most paint inside in 40 seconds wins'), 'map'], zones: [L('兩塊黃金畫布！上下分頭去搶', 'Two golden canvases! Top and bottom'), 'map'], boss: [L('墨魔王出現！打得最多的隊伍會染滿中央', 'The Ink King! The team that hits hardest paints the middle'), 'boom'], rush: [L('最後一分鐘！雙倍得分', 'Final minute! Double points'), 'star'] }[e.kind]; tell(say[0], say[1], true); sound.play(e.kind === 'boss' ? 'i:king' : 'i:event'); if (e.kind === 'boss') sound.tune('king', song('king')); if (e.kind === 'rush') sound.tune('rush', song('rush')); }
      if (e.type === 'won') { tell(`${team(e.team)} ${L('贏得黃金畫布！', 'won the golden canvas!')}`, 'star', true); sound.play('i:win'); } if (e.type === 'bossOver') { const tune = field.double ? 'rush' : 'battle'; sound.tune(tune, song(tune)); if (e.team) { tell(`${team(e.team)} ${L('打倒墨魔王，染滿了中央！', 'beat the Ink King and painted the middle!')}`, 'burst', true); sound.play('i:kingDown'); } else tell(L('墨魔王逃走了', 'The Ink King got away')); }
    }
    async function again() { if (asking || !alive || performance.now() - askedAt < 2500) return; asking = true; askedAt = performance.now(); try { const sync = await look(); if (alive && sync) field.load(sync); } catch { /* asked again at the next gap */ } finally { asking = false; } }
    /** One button for each arena, with the paint of its teams, so that all are seen at a glance. */
    let tabText = ''; function tabs() { const all = Object.entries(arenas), html = all.length < 2 ? '' : all.map(([id, a]) => `<button data-arena="${id}" class="${Number(id) === shown ? 'on' : ''}" aria-pressed="${Number(id) === shown}">${L(`第 ${id} 場`, `Arena ${id}`)}<span>${Array.from({ length: a.teams }, (_, i) => `<i style="flex:${a.count[i + 1]};background:${TEAMS[i + 1].css}"></i>`).join('')}</span></button>`).join(''); if (html !== tabText) $('.arena-tabs', el).innerHTML = tabText = html; const top = html ? 70 : 0; if (watch.inset.top !== top) { watch.inset.top = top; game?.scene.getScene('ink')?.resize?.(); } }
    /** Goes to another arena with a short fade, once its floor is here. */
    async function show(id) {
      if (turning || !game || id === shown || !arenas[id]) return; turning = true;
      try { const a = arenas[id]; await load(a.map, a.size); view.classList.add('away'); await new Promise(done => setTimeout(done, 290)); if (!alive) return; const sync = await look(id); if (!alive || !sync) return; shown = sync.field; field = new Field(sync); turf = ''; tabs(); teams(); game.scene.getScene('ink').scene.restart({ field, hooks, lite: ctx.lite, watch }); }
      catch (error) { console.warn(error); view.classList.remove('away'); } finally { turning = false; turnAt = Date.now() + 22000; }
    }
    el.addEventListener('click', event => { const b = event.target.closest('[data-arena]'); if (b) { chosen = Date.now(); show(Number(b.dataset.arena)); } });
    let hooks; const watch = { inset: { top: 0, bottom: 0 }, height: () => view.clientHeight }, turner = setInterval(() => { const ids = Object.keys(arenas).map(Number); if (!over && ids.length > 1 && Date.now() > turnAt && Date.now() - chosen > 90000) show(ids[(ids.indexOf(shown) + 1) % ids.length]); }, 1000);
    async function open() {
      const first = await look(); if (!alive) return; await Promise.all([phaser(), load(first.map, first.size)]); const sync = await look(first.field); if (!alive) return; shown = sync.field; turnAt = Date.now() + 22000; field = new Field(sync); tabs();
      for (const type of ['heroes', 'drops', 'took', 'pop', 'special', 'warn', 'spin', 'jump', 'event', 'won', 'bossOver', 'out', 'back', 'bump']) offs.push(room.on('ink:' + type, data => field.heard(type, data))); offs.push(room.on('room:closing', () => { over = true; }), room.on('game:frame', text => { if (over) return; field.frame(text); if (field.lost || performance.now() - askedAt > 45000) again(); }), room.on('back', () => { askedAt = -9e9; again(); }));
      const size = () => { const r = view.getBoundingClientRect(), d = ctx.lite ? 1 : Math.min(2, devicePixelRatio || 1), cap = Math.min(1, (ctx.lite ? 900 : 2560) / Math.max(1, r.width * d)); return [Math.max(320, Math.round(r.width * d * cap)), Math.max(200, Math.round(r.height * d * cap))]; }, [width, height] = size();
      game = new Phaser.Game({ type: Phaser.AUTO, parent: view, width, height, backgroundColor: '#2a2450', audio: { noAudio: true }, banner: false, scale: { mode: Phaser.Scale.NONE }, render: { antialias: true, antialiasGL: !ctx.lite, powerPreference: 'high-performance' }, fps: { target: 60, min: 15 }, scene: [] });
      hooks = { ready: () => { $('.arena-wait', el)?.remove(); view.classList.remove('away'); sound.tune('battle', song(field.double ? 'rush' : 'battle')); }, step: dt => { if (over || turning) return; field.step(dt); for (const e of field.drain()) heard(e); teams(); } }; game.scene.add('ink', makeScene(), true, { field, hooks, lite: ctx.lite, watch });
      const fit = new ResizeObserver(() => { const [w, h] = size(); game?.scale.resize(w, h); }); fit.observe(view); offs.push(() => fit.disconnect()); game.events.once('ready', () => game.renderer.on?.('restorewebgl', () => { field.redraw = 'all'; }));
    }
    const begin = async () => { for (let i = 0; alive; i++) try { return await open(); } catch (error) { console.warn(error); offs.splice(0).forEach(off => off()); await new Promise(r => setTimeout(r, Math.min(8000, 1500 * (i + 1)))); } }; begin();
    return { update(list, shared) { players = list; arenas = shared.fields || {}; board(); tabs(); }, peers() {}, news() {}, destroy() { alive = false; clearInterval(turner); offs.forEach(off => off()); sound.tune(null); game?.destroy(true); game = null; }, get field() { return field; }, get game() { return game; } };
  },
};
