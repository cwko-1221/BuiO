/** Dynamic resolution for phones, tablets and computers using the compact renderer. */
export interface GovernorSettings {
  least: number;
  most: number;
  start: number;
  /** Determined from unloaded frames. A 30 Hz display must not be penalised for missing 60 Hz. */
  capped: boolean;
}

const BURST_MS = 500, WINDOW_MS = 6000, SPACING_MS = 600;
const PROVEN_MS = 60000, CREEP_MS = 180000;
const TRIAL_MS = 30000;

/** Count only real misses in time windows. A 30/60/120 Hz screen gets the same recovery timers. */
export class FrameGovernor {
  budget: number;
  ceiling: number;
  drops = 0;
  starved = false;
  proven?: number;
  private readonly late: number[] = [];
  private lastChange = -Infinity;
  private calmSince?: number;
  private heldSince?: number;
  private lastDrop = -Infinity;
  private lastCreep = -Infinity;
  private beforeRaise?: number;
  private capped: boolean;
  private fast = 0;
  private stalls = 0;

  get displayLimit() { return this.settings.most; }

  constructor(private readonly settings: GovernorSettings) {
    this.budget = Math.min(settings.most, Math.max(settings.least, settings.start));
    this.ceiling = settings.most;
    this.capped = settings.capped;
  }

  /** The limits follow the actual buffer after a rotation or split-screen resize.
   * Keep any performance ceiling learned below the old display limit. */
  resize(least: number, most: number) {
    const old = this.settings;
    if (most === old.most && least === old.least) return;
    const displayLimited = this.ceiling >= old.most;
    this.ceiling = displayLimited ? most : Math.min(most, Math.max(least, this.ceiling));
    this.budget = Math.min(this.ceiling, Math.max(least, this.budget));
    old.least = least;
    old.most = most;
    this.pause();
    this.proven = undefined;
  }

  /** Time in a hidden tab or on the static map cannot prove that a level is smooth. */
  pause() {
    this.late.length = 0;
    this.calmSince = this.heldSince = this.beforeRaise = undefined;
    this.fast = 0;
    this.stalls = 0;
  }

  tick(gapMs: number, now: number): number | undefined {
    if (!(gapMs > 0) || !Number.isFinite(gapMs)) return;
    if (this.capped) {
      this.fast = gapMs < 22 ? this.fast + 1 : 0;
      if (this.fast >= 15) this.capped = false;
    }
    this.calmSince ??= now;
    this.heldSince ??= now;
    const misses = this.late;
    while (misses.length && now - misses[0] >= WINDOW_MS) misses.shift();
    if (gapMs > (this.capped ? 40 : 21)) {
      this.calmSince = now;
      misses.push(now);
    }

    // Four misses close together need a quick correction. A slower drift needs
    // several more misses: a single GC/shadow hitch every other second isn't overload.
    const n = misses.length;
    // On a saturated device even four frames may not fit into half a second.
    this.stalls = gapMs >= 100 ? this.stalls + 1 : 0;
    const burst = this.stalls >= 3 || n >= 4 && now - misses[n - 4] <= BURST_MS;
    const sustained = n >= (this.capped ? 5 : 8);
    if ((burst || sustained) && (this.beforeRaise !== undefined || now - this.lastChange >= SPACING_MS)) {
      if (this.starved) return;
      const undo = now - this.lastChange < TRIAL_MS ? this.beforeRaise : undefined;
      this.pause();
      this.lastChange = this.lastDrop = now;
      this.drops++;
      if (this.budget <= this.settings.least * 1.001) {
        this.starved = true;
        this.proven = undefined;
        return;
      }
      this.ceiling = undo ?? Math.max(this.settings.least, Math.min(this.ceiling, this.budget * (burst ? .85 : .99)));
      this.budget = undo ?? Math.max(this.settings.least, this.budget * (burst ? .82 : .9));
      if (this.proven && this.proven > this.budget) this.proven = undefined;
      return this.budget;
    }
    if (now - this.lastDrop >= CREEP_MS && now - this.lastCreep >= CREEP_MS && this.ceiling < this.settings.most) {
      this.lastCreep = now;
      this.ceiling = Math.min(this.settings.most, this.ceiling * 1.05);
    }
    if (!this.starved && now - this.heldSince >= PROVEN_MS && !sustained) this.proven = this.budget;
    if (now - this.calmSince < (this.drops ? 10000 : 3000)) return;
    if (this.starved) {
      this.starved = false;
      this.pause();
      this.lastChange = now;
    } else if (this.budget < this.ceiling * .999) {
      this.pause();
      this.lastChange = now;
      this.beforeRaise = this.budget;
      this.budget = Math.min(this.ceiling, this.budget * 1.12);
      return this.budget;
    }
  }
}
