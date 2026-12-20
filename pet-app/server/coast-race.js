'use strict';
/**
 * The snowmobile race down the Dragon Run (src/coast3d/snow/race.ts plays it). Four starting seats a class; whoever sits
 * in one may press start, and all who sit there then race. The server keeps the seats, the clock and the points: a pupil's
 * device says which checkpoint or star it has reached, and what that is worth is decided here.
 */
const SEATS = 4, CHECKPOINTS = 18, STARS = 51;
const COUNT_MS = 4000, LIMIT_MS = 180000, LAST_CALL_MS = 60000, SHOW_MS = 1200;
const POINTS = { checkpoint: 100, perfect: 50, combo: 10, star: 20, air: 10, place: [300, 200, 120, 60], second: 10, par: 80 };
/** No snowmobile is quicker than this from one checkpoint to the next, nor down the whole run. */
const LEAST_GAP_MS = 350, LEAST_RUN_MS = 16000;

class Race {
  constructor() {
    this.seats = Array(SEATS).fill(null);
    this.phase = 'idle';
    this.goAt = 0;
    this.racers = new Map();
    this.results = null;
    this.number = 0;
  }

  seatOf(player) { return this.seats.indexOf(player); }

  /** What the class is told; times are given as milliseconds from now, as no two clocks agree. */
  view(now = Date.now()) {
    return {
      race: this.number,
      phase: this.phase,
      seats: this.seats.map(p => p && { id: p.id, name: p.name }),
      ...(this.phase === 'idle' ? {} : { go: this.goAt - now }),
      racers: [...this.racers.values()].map(({ player, seat, score, checkpoint, hits, perfects, stars, time, place, out }) =>
        ({ id: player.id, name: player.name, seat, score, checkpoint, hits, perfects, stars: stars.size, time, place, out })),
    };
  }

  /** A free seat, or the one asked for; only while nobody is racing. */
  sit(player, wanted) {
    if (this.phase !== 'idle') return { ok: false, why: 'running' };
    const had = this.seatOf(player);
    if (had >= 0 && (wanted === had || !Number.isInteger(wanted))) return { ok: true, seat: had };
    const free = i => Number.isInteger(i) && i >= 0 && i < SEATS && !this.seats[i];
    const seat = free(wanted) ? wanted : this.seats.findIndex(p => !p);
    if (seat < 0) return { ok: false, why: 'full' };
    if (had >= 0) this.seats[had] = null;
    this.seats[seat] = player;
    return { ok: true, seat };
  }

  /** Out of the seat, or out of the race. Answers whether anything changed. */
  leave(player, now = Date.now()) {
    let changed = false;
    const seat = this.seatOf(player);
    if (seat >= 0) { this.seats[seat] = null; changed = true; }
    const racer = this.racers.get(player);
    if (racer && this.phase !== 'idle' && !racer.out && racer.time === null) { racer.out = true; changed = true; this.settle(now); }
    return changed;
  }

  start(player, now = Date.now()) {
    if (this.phase !== 'idle' || this.seatOf(player) < 0) return false;
    this.phase = 'count';
    this.number++;
    this.goAt = now + COUNT_MS;
    this.firstHome = 0;
    this.racers = new Map(this.seats.flatMap((p, seat) => p
      ? [[p, { player: p, seat, score: 0, checkpoint: -1, hits: 0, combo: 0, perfects: 0, stars: new Set(), air: 0, airAt: 0, time: null, place: null, out: false, at: 0 }]] : []));
    return true;
  }

  /** Something reached. Answers with the points it brought, or null when it cannot be so. */
  reach(player, what, now = Date.now()) {
    const racer = this.racers.get(player);
    if (!racer || racer.out || racer.time !== null || this.phase === 'idle' || now < this.goAt - 250) return null;
    const { checkpoint, star, air, finish } = what ?? {};
    if (Number.isInteger(checkpoint)) {
      if (checkpoint <= racer.checkpoint || checkpoint >= CHECKPOINTS || now - Math.max(racer.at, this.goAt) < LEAST_GAP_MS) return null;
      racer.combo = checkpoint === racer.checkpoint + 1 ? racer.combo + 1 : 1;
      racer.checkpoint = checkpoint;
      racer.hits++;
      racer.at = now;
      const perfect = what.perfect === true, combo = Math.min(5, racer.combo - 1) * POINTS.combo;
      if (perfect) racer.perfects++;
      return this.add(racer, POINTS.checkpoint + (perfect ? POINTS.perfect : 0) + combo, { perfect, combo: racer.combo });
    }
    if (Number.isInteger(star)) {
      if (star < 0 || star >= STARS || racer.stars.has(star)) return null;
      racer.stars.add(star);
      return this.add(racer, POINTS.star);
    }
    if (Number.isFinite(air)) {
      if (air < .3 || now - racer.airAt < 900 || racer.air >= 20) return null;
      racer.airAt = now;
      racer.air++;
      return this.add(racer, Math.min(5, Math.floor(air / .25)) * POINTS.air);
    }
    if (finish === true) {
      const time = now - this.goAt;
      if (time < LEAST_RUN_MS) return null;
      racer.time = time;
      racer.place = [...this.racers.values()].filter(r => r.place !== null).length + 1;
      this.firstHome ||= now;
      const points = (POINTS.place[racer.place - 1] ?? 0) + Math.max(0, Math.round(POINTS.par - time / 1000)) * POINTS.second;
      const answer = this.add(racer, points, { place: racer.place, time });
      this.settle(now);
      return answer;
    }
    return null;
  }

  add(racer, points, more = {}) {
    racer.score += points;
    return { points, score: racer.score, ...more };
  }

  /** Everybody home, or gone: the seats are free again and the result stands until the next race. */
  settle(now) {
    if (this.phase === 'idle' || [...this.racers.values()].some(r => r.time === null && !r.out)) return false;
    this.endAt ||= now + SHOW_MS;
    return true;
  }

  /** Moves the race on with the clock; answers whether the class must hear of it. */
  tick(now = Date.now()) {
    if (this.phase === 'count' && now >= this.goAt) {
      this.phase = 'run';
      // Off they go: nobody sits there any more.
      this.seats.fill(null);
      return true;
    }
    if (this.phase === 'idle') return false;
    if (now > this.goAt + LIMIT_MS || (this.firstHome && now > this.firstHome + LAST_CALL_MS)) {
      for (const r of this.racers.values()) if (r.time === null) r.out = true;
      this.settle(now);
    }
    if (!this.endAt || now < this.endAt) return false;
    this.phase = 'idle';
    this.seats.fill(null);
    this.endAt = 0;
    return true;
  }
}

module.exports = { Race, COUNT_MS, LIMIT_MS, LAST_CALL_MS, POINTS, CHECKPOINTS, STARS };
