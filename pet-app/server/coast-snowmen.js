'use strict';
/**
 * The snowmen a class has built in the Snow Kingdom (src/coast3d/snow/snowmen.ts draws them). Kept in memory for the
 * day, by class: they outlast everybody leaving, but not the server starting anew. Each pupil has room for three and
 * the class for forty; the oldest melts first.
 */
const DAY_MS = 24 * 60 * 60 * 1000, EACH = 3, MOST = 40;
/** Hats, scarves and faces there are (the same numbers as in snowmen.ts). */
const LOOKS = [5, 5, 3];
const ISLE = { x: 400, z: 128, r: 132 };

function readSnowman(value) {
  const at = value?.at, look = value?.look, stage = value?.stage;
  if (!Array.isArray(at) || at.length !== 4 || !at.every(Number.isFinite) || !Number.isInteger(stage) || stage < 0 || stage > 4) return null;
  if (!Array.isArray(look) || look.length !== 3 || !look.every((n, i) => Number.isInteger(n) && n >= 0 && n < LOOKS[i])) return null;
  const [x, y, z, yaw] = at;
  if (Math.hypot(x - ISLE.x, z - ISLE.z) > ISLE.r || y < 0 || y > 105 || Math.abs(yaw) > 7) return null;
  return { at: at.map(n => Math.round(n * 100) / 100), look: [...look], stage };
}

class Snowmen {
  constructor() {
    this.classes = new Map();
    this.nextId = 0;
  }

  /** `studentId` stays here: the class hears only the builder's name. */
  static row({ id, name, at, stage, look }) { return { id, name, at, stage, look }; }

  rows(key, now = Date.now()) {
    const list = this.classes.get(key);
    if (!list) return [];
    const fresh = list.filter(s => now - s.since < DAY_MS);
    if (fresh.length) this.classes.set(key, fresh);
    else this.classes.delete(key);
    return fresh.map(Snowmen.row);
  }

  /**
   * One more ball, a change of hat, or (stage 0) given up. A pupil builds one at a time, so whatever is told belongs to
   * the one not yet dressed. Returns what the class should hear: the snowman and any that melted to make room.
   */
  put(key, player, value, now = Date.now()) {
    const told = readSnowman(value);
    if (!told) return null;
    this.rows(key, now);
    const list = this.classes.get(key) ?? [], gone = [];
    let mine = list.find(s => s.studentId === player.studentId && s.stage < 4);
    if (told.stage === 0) {
      if (!mine) return { row: null, gone };
      list.splice(list.indexOf(mine), 1);
      return { row: null, gone: [mine.id] };
    }
    if (told.stage === 1 && mine) {
      // Begun anew after a lost connection: the unfinished one gives way.
      list.splice(list.indexOf(mine), 1);
      gone.push(mine.id);
      mine = undefined;
    }
    if (mine) Object.assign(mine, { stage: Math.max(mine.stage, told.stage), at: [mine.at[0], mine.at[1], mine.at[2], told.at[3]], look: told.look, since: now });
    else {
      mine = { id: ++this.nextId, studentId: player.studentId, name: player.name, ...told, since: now };
      list.push(mine);
      const own = list.filter(s => s.studentId === player.studentId);
      const spare = own.length > EACH ? own[0] : list.length > MOST ? list[0] : null;
      if (spare) { list.splice(list.indexOf(spare), 1); gone.push(spare.id); }
    }
    this.classes.set(key, list);
    return { row: Snowmen.row(mine), gone };
  }
}

module.exports = { Snowmen, readSnowman };
