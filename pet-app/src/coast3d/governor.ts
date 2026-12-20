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
/** Half the pixels and still as slow: the pixels are not what this device is short of time for. Where the page itself
 * fills the frame that is the likelier reason to begin with, so it is settled sooner and asks for a clearer gain. */
const FAIR_TRIAL = .5, NO_BETTER = .92, BUSY_TRIAL = .68, BUSY_NO_BETTER = .8;
/** Slow spells are compared with slow spells: the frames just before each cut, not the calm ones in between. */
const SPELL = 24;
const HOLD_MS = 60000, HOLD_MOST_MS = 480000, REST_MS = 10000, REST_MOST_MS = 120000;

/**
 * Count only real misses in time windows. A 30/60/120 Hz screen gets the same recovery timers.
 *
 * Fewer pixels help only a device whose graphics chip is the one that is late. A phone whose processor is late (too
 * many things to send) used to be walked down to the blurriest picture for nothing. So a run of cuts is a trial: if
 * half the pixels are no faster, the sharpness it began with comes back, the scenery is thinned instead, and pixels
 * are left alone for a while. Frames steady at 30 a second whatever is drawn are Low Power Mode, begun during play.
 */
export class FrameGovernor {
  budget: number;
  ceiling: number;
  drops = 0;
  /** The caller should thin the scenery. */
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
  /** The gaps of the latest frames since the last change. */
  private readonly spell: number[] = [];
  /** The cuts under trial: where they began, and how slow it was then. */
  private trial?: { budget: number; ceiling: number; gap: number; cuts: number };
  private holdUntil = -Infinity;
  /** A trial showed the pixels not to matter. It stands for as long as the page itself is still that busy. */
  private idlePixels = false;
  private hold = HOLD_MS;
  private rest = REST_MS;
  private thinnedAt = -Infinity;
  private eased = -Infinity;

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
    this.settle();
    this.trial = undefined;
  }

  private settle() {
    this.late.length = 0;
    this.calmSince = this.heldSince = this.beforeRaise = undefined;
    this.fast = this.stalls = this.spell.length = 0;
  }

  private thin(now: number) {
    // Thinned again soon after the last relief: leave it longer this time, rather than come and go.
    this.rest = now - this.eased < 30000 ? Math.min(REST_MOST_MS, this.rest * 2) : REST_MS;
    this.starved = true;
    this.thinnedAt = now;
    this.proven = undefined;
  }

  /** workMs: how long the page itself takes over a frame, smoothed. */
  tick(gapMs: number, now: number, workMs = 0): number | undefined {
    if (!(gapMs > 0) || !Number.isFinite(gapMs)) return;
    if (this.capped) {
      this.fast = gapMs < 22 ? this.fast + 1 : 0;
      if (this.fast >= 15) this.capped = false;
    }
    this.calmSince ??= now;
    this.heldSince ??= now;
    this.spell.push(gapMs);
    if (this.spell.length > SPELL) this.spell.shift();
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
      const floor = this.budget <= this.settings.least * 1.001;
      if (workMs < (this.capped ? 20 : 10)) this.idlePixels = false;
      if (now < this.holdUntil || this.idlePixels || this.starved && floor && !this.trial) return;
      const undo = now - this.lastChange < TRIAL_MS ? this.beforeRaise : undefined;
      const spell = this.spell, gap = spell.reduce((a, b) => a + b, 0) / spell.length;
      const steady = spell.filter(g => g > 30 && g < 37).length >= spell.length * .9;
      const busy = workMs > (this.capped ? 25 : 12.5);
      this.settle();
      this.lastChange = this.lastDrop = now;
      this.drops++;
      if (undo !== undefined) {
        this.ceiling = this.budget = undo;
        if (this.proven && this.proven > undo) this.proven = undefined;
        return undo;
      }
      // The page alone fills the frame: thin the scenery first, and see whether that is enough.
      if (!this.starved && busy) {
        this.thin(now);
        return;
      }
      const trial = this.trial;
      if (trial) {
        // The frames before the first cut were still partly calm ones; those after it show how slow it really was.
        if (trial.cuts++ === 1) trial.gap = Math.max(trial.gap, gap);
        if ((floor || this.budget <= trial.budget * (busy ? BUSY_TRIAL : FAIR_TRIAL)) && gap >= trial.gap * (busy ? BUSY_NO_BETTER : NO_BETTER)) {
          this.trial = undefined;
          this.budget = trial.budget;
          this.ceiling = trial.ceiling;
          if (steady && !busy) {
            this.capped = true;
            this.starved = false;
          } else {
            this.idlePixels = true;
            this.holdUntil = now + this.hold;
            this.hold = Math.min(HOLD_MOST_MS, this.hold * 2);
            if (!this.starved) this.thin(now);
          }
          return this.budget;
        }
      }
      if (floor) {
        this.trial = undefined;
        if (!this.starved) this.thin(now);
        return;
      }
      this.trial ??= { budget: this.budget, ceiling: this.ceiling, gap, cuts: 1 };
      this.ceiling = Math.max(this.settings.least, Math.min(this.ceiling, this.budget * (burst ? .85 : .99)));
      this.budget = Math.max(this.settings.least, this.budget * (burst ? .82 : .9));
      if (this.proven && this.proven > this.budget) this.proven = undefined;
      return this.budget;
    }
    if (now - this.lastDrop >= CREEP_MS && now - this.lastCreep >= CREEP_MS && this.ceiling < this.settings.most) {
      this.lastCreep = now;
      this.ceiling = Math.min(this.settings.most, this.ceiling * 1.05);
    }
    if (!this.starved && now - this.heldSince >= PROVEN_MS && !sustained) this.proven = this.budget;
    const calm = now - this.calmSince;
    // Smooth for a good while: the cuts were worth it. A short calm may only be an emptier street.
    if (calm >= 20000) this.trial = undefined;
    if (calm < (this.drops ? REST_MS : 3000)) return;
    if (this.starved) {
      if (calm < this.rest || now - this.thinnedAt < this.rest) return;
      this.starved = false;
      this.eased = now;
      this.settle();
      this.lastChange = now;
    } else if (this.budget < this.ceiling * .999) {
      this.settle();
      this.lastChange = now;
      this.beforeRaise = this.budget;
      this.budget = Math.min(this.ceiling, this.budget * 1.12);
      return this.budget;
    }
  }
}
