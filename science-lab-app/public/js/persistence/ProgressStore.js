const STORAGE_KEY = 'buio-science-lab:v1';
const SETTINGS_KEY = 'buio-science-lab:settings:v1';

function safeParse(value, fallback) {
  try { return value ? JSON.parse(value) : fallback; } catch { return fallback; }
}

const newest = (a, b) => Math.max(a || 0, b || 0) || null;
// Entries written before the server kept progress carry no session time.
const sessionTime = (entry) => entry.sessionAt || entry.session?.updatedAt || entry.lastPlayedAt || 0;
// Only an explicit false means the server has it, so older entries are sent once.
const unsent = (entry) => entry.dirty !== false;

// The device copy. It is written first, so a lesson never waits for the network;
// ProgressSync carries the unsent entries to the server and brings back others.
export class ProgressStore {
  onChange = null;
  #revisions = new Map();

  constructor(studentId = 'local') {
    this.studentId = String(studentId || 'local').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'local';
    this.key = `${STORAGE_KEY}:${this.studentId}`;
    this.data = this.#load();
  }

  #load() {
    const raw = safeParse(localStorage.getItem(this.key), null);
    if (!raw || raw.version !== 1) return { version: 1, experiments: {}, updatedAt: Date.now() };
    return { version: 1, experiments: raw.experiments || {}, updatedAt: raw.updatedAt || Date.now() };
  }

  saveSession(experimentId, state, steps) {
    const previous = this.data.experiments[experimentId] || {};
    const changed = JSON.stringify(previous.session) !== JSON.stringify(state);
    this.data.experiments[experimentId] = {
      ...previous,
      session: state,
      lastPlayedAt: Date.now(),
      attempts: (previous.attempts || 0) + (state.complete && !previous.session?.complete ? 1 : 0),
      ...(changed ? this.#changed(experimentId, steps) : {}),
    };
    this.#write();
    if (changed) this.onChange?.(false);
  }

  markComplete(experimentId, state, score, steps) {
    const previous = this.data.experiments[experimentId] || {};
    this.data.experiments[experimentId] = {
      ...previous,
      ...this.#changed(experimentId, steps),
      completed: true,
      bestScore: Math.max(previous.bestScore || 0, Number(score) || 1),
      session: state,
      completedAt: Date.now(),
      lastPlayedAt: Date.now(),
      attempts: Math.max(1, previous.attempts || 0),
    };
    this.#write();
    this.onChange?.(true);
  }

  #changed(experimentId, steps) {
    this.#revisions.set(experimentId, (this.#revisions.get(experimentId) || 0) + 1);
    return { sessionAt: Date.now(), stepsDone: steps?.done || 0, stepsTotal: steps?.total || 0, dirty: true };
  }

  /** Entries the server has not confirmed. Times go out as ages, so a device
   *  with a wrong clock still compares correctly with the others. */
  pending() {
    const age = (time) => (time ? Math.max(0, Date.now() - time) : null);
    return Object.entries(this.data.experiments).filter(([, entry]) => unsent(entry)).map(([experimentId, entry]) => ({
      revision: this.#revisions.get(experimentId) || 0,
      entry: {
        experimentId,
        completed: Boolean(entry.completed),
        bestScore: entry.bestScore || 0,
        completedAgeMs: age(entry.completedAt),
        playedAgeMs: age(entry.lastPlayedAt),
        sessionAgeMs: age(sessionTime(entry)),
        stepsDone: entry.stepsDone ?? entry.session?.currentStep ?? 0,
        stepsTotal: entry.stepsTotal ?? 0,
        // A finished step-by-step experiment always starts afresh, so its long
        // action history is of no further use to anyone.
        session: entry.session?.complete && Array.isArray(entry.session.actionHistory) ? null : entry.session || null,
      },
    }));
  }

  /** Confirm a sent batch, except where the student has moved on since. */
  markSynced(batch) {
    for (const { entry, revision } of batch) {
      const current = this.data.experiments[entry.experimentId];
      if (current && (this.#revisions.get(entry.experimentId) || 0) === revision) current.dirty = false;
    }
    this.#write();
  }

  /** Bring in what the server holds. Completions and best scores only ever add
   *  up; the session comes from whichever side played last. */
  applyRemote(rows, clockOffset = 0) {
    const local = (time) => (time ? time + clockOffset : null);
    const remoteIds = new Set(rows.map((row) => row.experimentId));
    for (const [id, entry] of Object.entries(this.data.experiments)) if (!remoteIds.has(id)) entry.dirty = true;
    for (const row of rows) {
      const mine = this.data.experiments[row.experimentId] || { dirty: false };
      const keepMine = unsent(mine) && sessionTime(mine) > (local(row.sessionAt) || 0);
      const merged = {
        ...mine,
        completed: Boolean(mine.completed || row.completed),
        bestScore: Math.max(mine.bestScore || 0, row.bestScore || 0),
        completedAt: newest(mine.completedAt, local(row.completedAt)),
        lastPlayedAt: newest(mine.lastPlayedAt, local(row.lastPlayedAt)),
        dirty: unsent(mine) && (keepMine || (Boolean(mine.completed) && !row.completed) || (mine.bestScore || 0) > (row.bestScore || 0)),
      };
      if (!keepMine) {
        Object.assign(merged, { sessionAt: local(row.sessionAt), stepsDone: row.stepsDone, stepsTotal: row.stepsTotal });
        if (row.session) merged.session = row.session; else delete merged.session;
      }
      this.data.experiments[row.experimentId] = merged;
    }
    this.#write();
  }

  getExperiment(experimentId) {
    return this.data.experiments[experimentId] || null;
  }

  getSession(experimentId) {
    return this.getExperiment(experimentId)?.session || null;
  }

  getCompletedCount(validIds = null) {
    const allow = validIds ? new Set(validIds) : null;
    return Object.entries(this.data.experiments)
      .filter(([id, entry]) => (!allow || allow.has(id)) && entry.completed)
      .length;
  }

  getLastPlayed(validIds = null) {
    const allow = validIds ? new Set(validIds) : null;
    return Object.entries(this.data.experiments)
      .filter(([id, entry]) => (!allow || allow.has(id)) && entry.lastPlayedAt)
      .sort((a, b) => b[1].lastPlayedAt - a[1].lastPlayedAt)[0]?.[0] || null;
  }

  clearSession(experimentId) {
    const entry = this.data.experiments[experimentId];
    if (!entry) return;
    delete entry.session;
    this.#write();
  }

  #write() {
    this.data.updatedAt = Date.now();
    try { localStorage.setItem(this.key, JSON.stringify(this.data)); } catch { /* private mode or quota */ }
  }

  static loadSettings() {
    return {
      sound: true,
      reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      highContrast: false,
      quality: 'auto',
      ...safeParse(localStorage.getItem(SETTINGS_KEY), {}),
    };
  }

  static saveSettings(settings) {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* ignore */ }
  }
}
