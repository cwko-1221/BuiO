'use strict';

// 深海尋寶隊: what the server keeps. Each dive runs on the pupil's own device; what the class does together is here:
// the museum built from everybody's pieces, two giant chests, a rare call for help and the treasure rain at the end.
const SITES = ['reef', 'wreck', 'temple'], RELICS_PER_SITE = 6, UPGRADES = 6;
const VALUE = { reef: 1, wreck: 1.25, temple: 1.5 };
/** A call for help is meant to be a rare moment: one at a time, well apart, and never the same pupils again soon. */
const SOS = { first: 75, every: 100, victim: 240, helper: 180, wait: 16, hold: 40, near: 1600, most: 3, worth: 100, late: 45, share: .4 /* calls to each minute of the lesson, at most */, prize: [60, 120, 200] };
/** Two teams race for the giant chest: each has its own locks, as many as suit its size, and the first to open them all takes it. */
const GIANT = { seconds: 90, prize: [800, 1500], each: 60, locks: 1.25 };
const EVENTS = { shoal: 38, frenzy: 35, dark: 35, whale: 40, volcano: 35 };   // seconds; the same names as in content.js
/** Shots at classmates. The one aimed at decides on their own screen whether it hit, so a slow connection never robs anybody unseen. */
const TAKE = { harpoon: 1, missile: 2, ink: 1, net: 3 }, BATTLE = { first: 45, late: 8, safe: 40, again: 75, near: 1500, pause: 2.5, wait: 45, least: 30, splash: 460, bounty: 80 };
/** One boss for each arena, the same numbers as BOSS in content.js. hp is for one pupil; `most` is how long somebody may hold back a torpedo count. */
const BOSS = { seconds: 75, rest: 90, again: 30, win: 1000, other: 600, grow: .35, hp: { reef: 30, wreck: 36, temple: 42 }, cannon: 4 };
/** The last minute: treasure falls between the two ships, and whoever touches it first has it. */
const DROPS = { each: .22 /* a second for each pupil */, worth: [60, 90, 140], lucky: 3 /* pieces that count double after a right answer */, last: 17, until: 10 }, FISH = { win: 150, other: 40 };
/** Prizes grow with what a dive earns: first, second and last third of the lesson. The same as in content.js. */
const STAGE = [1, 2, 3], BOSS_STAGE = [1, 1.4, 2], QUIET = 14 /* seconds without anything new, at most, when there is room for one more event */, stageOf = (room, now) => clamp(Math.floor((now - room.startedAt) / (room.endsAt - room.startedAt) * 3), 0, 2);
const RAIN_SECONDS = 60, FRESH_MS = 25_000, WHOLE = 80, SHELF = 200;
/** More than anybody can earn by playing: the quickest pupils who are nearly always right make about 95 a second in the reef and 140 in the temple. */
const most = (seconds, site) => 2500 + seconds * 110 * (VALUE[site] || 1);
const int = (value, max) => Math.max(0, Math.min(max, Math.round(Number(value) || 0)));
const relicOk = id => { const match = /^(reef|wreck|temple)-([0-5])$/.exec(id); return match && Number(match[2]) < RELICS_PER_SITE; };
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
/** The pupils who can meet: the same arena, in the same sea. */
const zone = player => player.field || player.state.site, together = (a, b) => zone(a) === zone(b) && a.state.site === b.state.site, rivals = (a, b) => together(a, b) && (a.team == null || a.team !== b.team), mates = (a, b) => together(a, b) && (a.team == null || a.team === b.team);
const layerOf = y => clamp(Math.floor(y / 1600), 0, 2);

/** How many pupils must each bring a piece of a relic: enough to last most of the lesson, for any size of class. */
function piecesFor(players, fixed, minutes) { const here = fixed ? players : Math.ceil(players / 2); return clamp(Math.round(here * .25 * minutes / 10), 1, 10); }
const needOf = (shared, id) => { const all = shared.piecesAt?.[id.split('-')[0]] ?? shared.pieces; return id.endsWith('-5') ? Math.max(1, Math.ceil(all / 3)) : all; };
const online = players => players.filter(player => player.connected);
/** A right answer given a moment ago can be spent once, on a lock or a rescue. */
function spend(player, now) { if (!player.rightAt || now - player.rightAt > FRESH_MS) return false; player.rightAt = 0; return true; }

/** Something new about once a minute: shuffled, never the same twice running, and never on top of a giant chest or the last minute. */
function programme(room, random = Math.random) {
  const length = (room.endsAt - room.startedAt) / 1000, giants = [length / 3, length * 2 / 3], list = []; let deck = [], last = '';
  for (let at = 50; at < length - RAIN_SECONDS - 20;) {
    const busy = giants.find(g => at < g + GIANT.seconds + 8 && at + 48 > g); if (busy !== undefined && length >= 400) { at = busy + GIANT.seconds + 8; continue; }
    if (!deck.length) { deck = Object.keys(EVENTS).map(kind => [random(), kind]).sort((a, b) => a[0] - b[0]).map(pair => pair[1]); if (deck[0] === last) deck.push(deck.shift()); }
    last = deck.shift(); list.push({ at: room.startedAt + at * 1000, kind: last }); at += 66;
  }
  // The fishing match is the event the teams play against each other: always one in the second half.
  const late = list.filter(e => e.at >= room.startedAt + length * 500), calm = late.filter(e => ![-1, 1].some(d => list[list.indexOf(e) + d]?.kind === 'shoal')); if (late.length && !late.some(e => e.kind === 'shoal')) { const pick = calm[0] || late[late.length - 1], old = pick.kind, at = list.indexOf(pick); pick.kind = 'shoal'; for (const d of [-1, 1]) if (list[at + d]?.kind === 'shoal') list[at + d].kind = old; }
  return list;
}
function aim(shared, from, to, weapon, api, more) { const id = shared.shotId = (shared.shotId || 0) + 1; shared.shots.set(id, { id, from: from.key, to: to.key, weapon, until: api.now + BATTLE.wait * 1000 }); api.send(to, 'dive:shot', { type: 'in', id, weapon, key: from.key, name: from.name, x: from.state.x, y: from.state.y, ...more }); return id; }
function endGiant(shared, { news }) {
  const { n, sites } = shared.giant; shared.giant = null;
  for (const [at, chest] of Object.entries(sites)) news({ type: 'giantOver', site: chest.site, zone: at, n, by: chest.by, each: GIANT.each });
}
const arena = (players, at) => online(players()).filter(player => String(zone(player)) === String(at));
/** What each team's count is worth when one is a pupil short. */
function fair(counts, all) { const size = [0, 1].map(team => all.filter(player => (player.team ?? 0) === team).length), most = Math.max(...size); return counts.map((n, team) => (size[team] ? Math.round(n * most / size[team]) : n)); }
const bossView = (boss, now) => ({ on: boss.until > now, left: Math.max(0, (boss.until - now) / 1000), hp: boss.hp, max: boss.max, down: Math.max(0, (boss.backAt - now) / 1000), wait: Math.max(0, (boss.againAt - now) / 1000), dmg: boss.dmg });
function tellBoss(shared, at, { players, send, now }) { for (const p of arena(players, at)) send(p, 'dive:boss', bossView(shared.bosses[at], now)); }
function restBoss(shared, at, api) { const boss = shared.bosses[at]; Object.assign(boss, { until: 0, againAt: api.now + BOSS.again * 1000 }); api.news({ type: 'bossRest', zone: at, site: boss.site, hp: boss.hp, max: boss.max }); tellBoss(shared, at, api); }
function endShoal(shared, api, room) {
  for (const [at, fish] of Object.entries(shared.fish)) { const all = arena(api.players, at); if (!all.length) continue; const count = fair(fish, all), value = (VALUE[all[0].place || all[0].state.site] || 1) * STAGE[stageOf(room, api.now)]; api.news({ type: 'shoal', zone: at, count, won: count[0] === count[1] ? -1 : count[0] > count[1] ? 0 : 1, win: Math.round(FISH.win * value), other: Math.round(FISH.other * value) }); }
  shared.fish = {};
}
function endCall(shared, api, how) {
  const call = shared.sos, all = api.players(); shared.sos = null;
  for (const player of all) if (player.key === call.key || call.asked.includes(player.key)) api.send(player, 'dive:sos', { type: how, id: call.id });
}

module.exports = {
  /** At most eight pupils to a sea, in two teams with a ship each; the places take turns unless the teacher chose one. */
  fields: settings => ({ most: 8, teams: 2, shown: 3, places: SITES, fixed: SITES.includes(settings.site) ? settings.site : null }),
  SOS, GIANT, EVENTS, BATTLE, BOSS, DROPS, piecesFor, programme, most,
  open: settings => ({ site: settings.site, museum: {}, pieces: 1, rain: false, giant: null, event: null, sos: null, calls: 0, calledAt: 0, saves: 0, banked: 0, shots: new Map(), heists: 0, bosses: {}, fish: {}, drops: new Map(), dropId: 0 }),
  start(shared, { players }, room) {
    const length = room.endsAt - room.startedAt; shared.pieces = piecesFor(players().length, SITES.includes(shared.site), room.settings.minutes);
    if (room.fields) shared.piecesAt = Object.fromEntries(SITES.map(site => [site, piecesFor(Math.max(1, players().filter(player => player.place === site).length), true, room.settings.minutes)]));
    shared.plan = [1 / 3, 2 / 3].map((part, n) => ({ at: room.startedAt + length * part, n })); shared.events = programme(room); shared.calledAt = room.startedAt + (SOS.first - SOS.every) * 1000;
  },
  tick(shared, api, room) {
    const { now, news, players } = api, left = api.left();
    if (shared.giant && now >= shared.giant.until) endGiant(shared, api);
    if (shared.event && now >= shared.event.until) { if (shared.event.kind === 'shoal') endShoal(shared, api, room); shared.event = null; }
    if (shared.event || shared.giant) shared.busyAt = now; else if (shared.fill !== false && now - (shared.busyAt ??= now) > QUIET * 1000 && now - room.startedAt > 50_000 && left > RAIN_SECONDS + 45 && !(shared.events?.[0]?.at < now + 45_000) && !(shared.plan?.[0]?.at < now + 45_000)) { const next = Object.keys(EVENTS).filter(kind => kind !== shared.lastEvent && kind !== shared.events?.[0]?.kind); (shared.events ??= []).unshift({ at: now, kind: next[Math.floor(Math.random() * next.length)] }); }
    for (const [at, boss] of Object.entries(shared.bosses)) { if (boss.until && (now >= boss.until || left <= RAIN_SECONDS)) restBoss(shared, at, api); if (boss.backAt && now >= boss.backAt) { delete shared.bosses[at]; for (const p of arena(players, at)) api.send(p, 'dive:boss', { on: false, left: 0, hp: BOSS.hp[boss.site], max: BOSS.hp[boss.site], down: 0, wait: 0, dmg: [0, 0] }); } }
    if (shared.events?.length && now >= shared.events[0].at) { const { kind } = shared.events.shift(); shared.lastEvent = kind; if (left > EVENTS[kind]) { shared.event = { kind, until: now + EVENTS[kind] * 1000 }; news({ type: 'event', kind, seconds: EVENTS[kind] }); } }
    if (shared.plan?.length && now >= shared.plan[0].at) {
      const { n } = shared.plan.shift(), sites = {};
      for (const at of new Set(online(players()).map(zone))) { const all = online(players()).filter(player => zone(player) === at), here = all.length, site = all[0].place || all[0].state.site; if (here) sites[at] = { site, by: {}, teams: Object.fromEntries([...new Set(all.map(player => player.team ?? 0))].sort().map(team => { const size = all.filter(player => (player.team ?? 0) === team).length, need = Math.max(2, Math.ceil(size * GIANT.locks)); return [team, { need, done: 0, cap: size < 3 ? need : Math.ceil(need / size) + 1 }]; })) }; }
      shared.giant = { n, until: now + GIANT.seconds * 1000, sites }; news({ type: 'giant', n, seconds: GIANT.seconds });
    }
    // The last minute: treasure near the surface is worth double, so nobody is left with nothing to do. More time stops it again.
    if (left <= RAIN_SECONDS && left > 5 && !shared.rain) { shared.rain = true; news({ type: 'rain' }); } else if (left > RAIN_SECONDS + 5) shared.rain = false;
    if (shared.rain && left > DROPS.until) for (const at of new Set(online(players()).map(zone))) {
      const all = arena(players, at), value = VALUE[all[0].place || all[0].state.site] || 1; shared.owed ??= {}; shared.owed[at] = (shared.owed[at] || 0) + Math.min(3, (now - (shared.rainedAt || now - 1000)) / 1000) * DROPS.each * Math.max(4, all.length); const list = [];
      while (shared.owed[at] >= 1) { shared.owed[at]--; const id = ++shared.dropId, roll = Math.random(), drop = { id, x: Math.round(1700 + Math.random() * 1400), y: Math.round(90 + Math.random() * 330), value: Math.round(DROPS.worth[roll < .5 ? 0 : roll < .85 ? 1 : 2] * value), age: 0 }; shared.drops.set(id, { ...drop, at, until: now + DROPS.last * 1000 }); list.push(drop); }
      if (list.length) for (const p of all) api.send(p, 'dive:rain', { list });
    }
    shared.rainedAt = now; for (const drop of shared.drops.values()) if (now > drop.until + 2000) shared.drops.delete(drop.id);
    for (const shot of shared.shots.values()) if (now > shot.until) { shared.shots.delete(shot.id); const from = players().find(p => p.key === shot.from); if (from) api.send(from, 'dive:shot', { type: 'end', id: shot.id, how: 'gone', items: [] }); }
    const call = shared.sos; if (call && (now >= call.until || !players().some(player => player.key === call.key && player.connected))) endCall(shared, api, 'over');
  },
  view: shared => ({ bosses: Object.fromEntries(Object.entries(shared.bosses).map(([at, boss]) => [at, bossView(boss, Date.now())])), fish: shared.fish, museum: shared.museum, pieces: shared.pieces, rain: shared.rain, giant: shared.giant, event: shared.event, banked: shared.banked, saves: shared.saves, heists: shared.heists }),
  join: shared => ({ site: SITES.includes(shared.site) ? shared.site : null, x: 0, y: 0, depth: 0, deepest: 0, doing: 'ship', dives: 0, cargo: 0, relics: 0, saves: 0, loots: 0, worth: 0, look: 0 }),
  clean(raw, before, player, room) {
    const site = player.place || (SITES.includes(room.settings.site) ? room.settings.site : SITES.includes(raw.site) ? raw.site : before.site);
    // A pupil's total cannot rise faster than a very good run could earn it.
    const elapsed = Math.max(5, (Date.now() - room.startedAt) / 1000), score = Math.min(int(raw.score, 1e6), most(elapsed, site));
    room.shared.banked += Math.max(0, Math.round(score - player.score));
    return { score, site, x: int(raw.x, 4800), y: int(raw.y, 4800), depth: int(raw.depth, 999), deepest: Math.max(before.deepest, int(raw.depth, 999)), doing: ['ship', 'dive', 'quiz', 'boss', 'sos'].includes(raw.doing) ? raw.doing : 'ship',
      dives: int(raw.dives, 999), cargo: int(raw.cargo, 99), relics: before.relics, saves: before.saves, loots: before.loots || 0, harm: before.harm || 0, fixed: before.fixed || 0, worth: int(raw.worth, 99999), look: int(raw.look, 5), level: int(raw.level, UPGRADES * 4) };
  },
  row: state => state,
  peer: (state, player) => [player.key, player.name, state.site, state.x, state.y, state.look, state.doing, state.level || 0, state.worth || 0, player.safeUntil > Date.now() ? 1 : 0, player.team ?? null],
  answered(shared, player, result, { now }) { if (result.mended) player.state.fixed = (player.state.fixed || 0) + 1; if (result.correct) { player.rightAt = now; if (shared.rain) player.lucky = DROPS.lucky; } else player.wrongAt = now; },
  /** Positions travel often enough to aim by. */
  beat: 700,
  act(shared, player, { type, id, x, y, worth, weapon, how, items }, api, room) {
    const { now, news, players } = api, state = player.state;
    if (type === 'relic' && relicOk(id)) {
      // Everybody who brings a relic home adds a piece, once each; the last piece finishes it for the whole class.
      const site = id.split('-')[0], need = needOf(shared, id), relic = shared.museum[id] ||= { n: 0, need, by: [], keys: [], whole: false }, mine = !relic.keys.includes(player.key); let finished = false, shelf = false;
      if (mine) {
        relic.keys.push(player.key); relic.by.push(player.name); relic.n++; state.relics++; finished = !relic.whole && relic.n >= relic.need;
        if (finished) { relic.whole = true; shelf = Array.from({ length: RELICS_PER_SITE }, (_, i) => shared.museum[`${site}-${i}`]).every(item => item?.whole); news({ type: 'relic', id, name: player.name, by: relic.by, keys: relic.keys, plus: WHOLE }); if (shelf) news({ type: 'shelf', site, plus: SHELF }); }
      }
      return { mine, n: relic.n, need: relic.need, whole: relic.whole };
    }
    if (type === 'challenge') {
      const at = zone(player), site = player.place || state.site; let boss = shared.bosses[at]; if (api.left() < RAIN_SECONDS + 20) return { no: 'late' }; if (shared.plan?.[0]?.at < now + 25_000) return { no: 'giant' }; if (!BOSS.hp[site] || boss && (boss.until || now < boss.againAt || boss.backAt)) return { no: 'wait' };
      if (!boss) { const max = Math.round(BOSS.hp[site] * (1 + BOSS.grow * (arena(players, at).length - 1))); boss = shared.bosses[at] = { site, hp: max, max, dmg: [0, 0], by: {}, backAt: 0, againAt: 0, until: 0 }; }
      boss.until = now + BOSS.seconds * 1000; news({ type: 'bossWake', zone: at, site, name: player.name, key: player.key }); tellBoss(shared, at, api); return { ok: true };
    }
    if (type === 'strike') {
      const at = zone(player), boss = shared.bosses[at]; if (!boss?.until || state.site !== boss.site) return {}; let harm = 0;
      if (how === 'cannon') harm = spend(player, now) ? BOSS.cannon : 0; else if (!(player.torpAt > now - 700)) { player.torpAt = now; harm = clamp(int(worth, 3), 1, 3); } if (!harm) return {};
      harm = Math.min(harm, boss.hp); boss.hp -= harm; boss.dmg[player.team ?? 0] += harm; boss.by[player.key] = (boss.by[player.key] || 0) + harm; state.harm = (state.harm || 0) + harm;
      if (boss.hp <= 0) { const count = fair(boss.dmg, arena(players, at)), won = count[0] === count[1] ? -1 : count[0] > count[1] ? 0 : 1; Object.assign(boss, { until: 0, backAt: now + BOSS.rest * 1000 }); news({ type: 'bossDown', zone: at, site: boss.site, won, count, by: boss.by, win: Math.round(BOSS.win * VALUE[boss.site] * BOSS_STAGE[stageOf(room, now)]), other: Math.round(BOSS.other * VALUE[boss.site] * BOSS_STAGE[stageOf(room, now)]) }); }
      tellBoss(shared, at, api); return {};
    }
    if (type === 'grab') { const drop = shared.drops.get(id); if (!drop || String(drop.at) !== String(zone(player)) || now > drop.until + 1500) return { gone: true }; shared.drops.delete(id); for (const p of arena(players, drop.at)) if (p !== player) api.send(p, 'dive:rain', { gone: id }); const twice = player.lucky > 0; if (twice) player.lucky--; return { value: drop.value * (twice ? 2 : 1), ...(twice ? { lucky: player.lucky } : {}) }; }
    if (type === 'fish') { if (shared.event?.kind !== 'shoal') return {}; const at = zone(player), fish = shared.fish[at] ??= [0, 0]; if (player.fishAt > now - 400) return {}; player.fishAt = now; fish[player.team ?? 0] += clamp(int(worth, 9), 0, 9); const all = arena(players, at), count = fair(fish, all); for (const p of all) api.send(p, 'dive:fish', { count }); return {}; }
    if (type === 'fire') {
      const target = players().find(p => p.key === id && p !== player && p.connected), t = target?.state, no = why => ({ no: why }), since = (now - room.startedAt) / 1000;
      if (!room.settings.battle || !TAKE[weapon]) return no('off'); if (since < BATTLE.first) return no('early'); if (api.left() < BATTLE.late || !t || !rivals(target, player) || t.doing !== 'dive' || Math.hypot(t.x - state.x, t.y - state.y) > BATTLE.near) return no('far');
      /* not straight after a mistake either: that is when a pupil is at their weakest */ const open = p => !(p.safeUntil > now) && !(p.wrongAt > now - 8000) && !((player.shotAt?.[p.key] || 0) > now - BATTLE.again * 1000) && ![...shared.shots.values()].some(s => s.to === p.key); if (player.firedAt && now - player.firedAt < BATTLE.pause * 1000) return no('wait'); if ((t.worth || 0) < BATTLE.least) return no('empty'); if (!open(target)) return no('safe');
      const all = [target, ...(weapon === 'ink' ? online(players()).filter(p => p !== player && p !== target && rivals(p, player) && p.state.doing === 'dive' && p.state.worth >= BATTLE.least && open(p) && Math.hypot(p.state.x - t.x, p.state.y - t.y) < BATTLE.splash).slice(0, 2) : [])];
      player.firedAt = now; player.shotAt ||= {}; return { ids: all.map(p => { player.shotAt[p.key] = now; return [aim(shared, player, p, weapon, api), p.key]; }) };
    }
    if (type === 'shotEnd') {
      const shot = shared.shots.get(id); if (!shot || shot.to !== player.key) return {}; shared.shots.delete(id); const from = players().find(p => p.key === shot.from); how = ['hit', 'dodge', 'block', 'mirror', 'decoy'].includes(how) ? how : 'gone';
      const won = how === 'hit' && Array.isArray(items) ? items.slice(0, TAKE[shot.weapon] + 2).map(i => ({ kind: /^[a-z]{2,10}$/.test(i?.kind) && i.kind !== 'relic' ? i.kind : 'coin', value: int(i?.value, 2500) })) : []; let bounty = 0; const near = players().filter(p => together(p, player)), low = near.length >= 4 && near.filter(p => p.score > player.score).length >= near.length / 2, safe = BATTLE.safe * (low ? 2 : 1);
      if (how === 'hit') { player.safeUntil = now + safe * 1000; shared.heists++; if (from) { from.state.loots = (from.state.loots || 0) + won.length; const all = players().filter(p => together(p, player)); if (all.length >= 4 && all.filter(p => p.score > player.score).length < 2) { bounty = Math.round(BATTLE.bounty * VALUE[state.site]); news({ type: 'heist', zone: zone(player), name: from.name, who: player.name, bounty }); } } }
      if (from) { api.send(from, 'dive:shot', { type: 'end', id, how, name: player.name, key: player.key, items: won, bounty }); if (how === 'mirror' && from.connected && from.state.doing === 'dive') aim(shared, player, from, 'harpoon', api, { mirror: true }); }
      return how === 'hit' ? { safe } : {};
    }
    if (type === 'giant') {
      const at = zone(player), chest = shared.giant?.sites[at], team = player.team ?? 0, own = chest?.teams[team]; if (!own || (chest.by[player.key] || 0) >= own.cap || !spend(player, now)) return { done: own?.done ?? 0, mine: chest?.by[player.key] || 0, no: true };
      own.done++; const mine = chest.by[player.key] = (chest.by[player.key] || 0) + 1; for (const p of online(players())) if (zone(p) === at) api.send(p, 'dive:giant', { team, done: own.done, need: own.need, name: player.name, key: player.key });
      if (own.done >= own.need) { delete shared.giant.sites[at]; const gone = !Object.keys(shared.giant.sites).length; news({ type: 'giantOpen', site: state.site, zone: at, team, n: shared.giant.n, by: chest.by, each: GIANT.each, keys: players().filter(p => zone(p) === at && (p.team ?? 0) === team).map(p => p.key), prize: Math.round(GIANT.prize[shared.giant.n] * VALUE[state.site]) }); if (gone) { shared.giant = null; shared.busyAt = now; } }
      return { done: own.done, mine };
    }
    if (type === 'sos') {
      const most = Math.max(1, Math.round(room.settings.minutes * SOS.share));
      if (shared.sos || api.left() < SOS.late || shared.calls >= most || now - shared.calledAt < SOS.every * 1000 || player.calledAt && now - player.calledAt < SOS.victim * 1000 || !(worth >= SOS.worth)) return { seconds: 0 };
      const at = { x: int(x, 4800), y: int(y, 4800) }, asked = online(players()).filter(p => p !== player && mates(p, player) && p.state.doing === 'dive' && !(p.askedAt && now - p.askedAt < SOS.helper * 1000)).map(p => [Math.hypot(p.state.x - at.x, p.state.y - at.y), p]).filter(([d]) => d < SOS.near).sort((a, b) => a[0] - b[0]).slice(0, SOS.most).map(([, p]) => p);
      if (!asked.length) return { seconds: 0 };
      shared.calls++; shared.calledAt = now; player.calledAt = now; for (const p of asked) p.askedAt = now;
      const call = shared.sos = { id: shared.calls, key: player.key, name: player.name, site: state.site, look: state.look, ...at, asked: asked.map(p => p.key), until: now + SOS.wait * 1000, holder: null, prize: Math.round(SOS.prize[layerOf(at.y)] * VALUE[state.site]) };
      for (const p of asked) api.send(p, 'dive:sos', { type: 'call', id: call.id, key: call.key, name: call.name, look: call.look, x: call.x, y: call.y, seconds: SOS.wait, prize: call.prize });
      return { id: call.id, seconds: SOS.wait, asked: asked.length };
    }
    const call = shared.sos; if (!call || call.id !== id) return { gone: true };
    const others = () => players().filter(p => p !== player && (p.key === call.key || call.asked.includes(p.key)));
    if (type === 'giveUp' && call.key === player.key) { endCall(shared, api, 'over'); return {}; }
    if (!call.asked.includes(player.key)) return { gone: true };
    if (type === 'reach') {
      if (call.holder && call.holder !== player.key) return { gone: true };
      call.holder = player.key; player.rightAt = 0; call.until = now + SOS.hold * 1000; for (const p of others()) api.send(p, 'dive:sos', { type: 'reached', id: call.id, name: player.name, seconds: SOS.hold }); return { held: true };
    }
    if (type === 'miss' && call.holder === player.key) { call.holder = null; call.until = now + SOS.wait * 1000; for (const p of others()) api.send(p, 'dive:sos', { type: 'again', id: call.id, seconds: SOS.wait }); return { seconds: SOS.wait }; }
    if (type === 'save' && call.holder === player.key && spend(player, now)) {
      state.saves++; shared.saves++; shared.sos = null; for (const p of others()) api.send(p, 'dive:sos', { type: p.key === call.key ? 'saved' : 'over', id: call.id, name: player.name });
      news({ type: 'saved', zone: zone(player), name: player.name, who: call.name }); return { saved: true, prize: call.prize };
    }
    return { gone: true };
  },
};
