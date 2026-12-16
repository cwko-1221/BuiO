/**
 * Dynamic resolution for tablets, phones and weak computers: how many pixels the town is shaded at, from the gaps
 * between the frames actually shown. Nothing else is trusted: the processor's own timings miss a busy graphics chip,
 * and one view at loading misses the heavier ones a turn of the camera brings.
 *
 * At 60 Hz a frame that needs a little over 16.7 ms is shown a whole refresh late, so a slightly heavy view does not
 * read as 55 fps but as 30 to 45. Several late frames in the last half second mean the view is too heavy: shade fewer
 * pixels at once, and make the level that failed the ceiling for a while. A few late frames scattered over six
 * seconds (a view only just too heavy, felt as a stutter each time the turning camera passes it) take a smaller
 * step down. A lone late frame every few seconds (a shadow redraw, the browser tidying memory) changes nothing.
 * Pixels come back a little at a time after calm: every 3 s until the first slow view of a visit (the start may well
 * be too careful), every 10 s after it. A raise that proves too much is undone, never retried until the ceiling
 * creeps up again after three quiet minutes. A level kept a minute without trouble is "proven": the caller stores it
 * and the next visit starts there.
 */
export interface GovernorSettings {
  /** Fewest pixels the town may be shaded at. */
  least:number;
  /** Most pixels worth shading on this screen. */
  most:number;
  /** Where to begin: the sharpest level the loading trial passed. */
  start:number;
  /** Low Power Mode holds the browser to 30 frames a second: only gaps past that are late. */
  capped:boolean;
}

const WINDOW=30, LATE_IN_WINDOW=4, DROP=.82, LONG_WINDOW=360, LATE_IN_LONG=3, NUDGE=.9, CEILING_BELOW_FAILURE=.85, RAISE=1.12;
const RAISE_TRIAL_MS=30000, CALM_BEFORE_RAISE_MS=10000, QUICK_CALM_MS=3000, PROVEN_MS=60000, SPACING_MS=400, CEILING_CREEP_MS=180000, CEILING_CREEP=1.05;
/** A gap this long is a tab coming back or a page-wide pause, not the town's cost. */
const IGNORE_GAP_MS=250;

export class FrameGovernor {
  budget:number;
  ceiling:number;
  /** How many times this visit the view proved too heavy. */
  drops=0;
  /** Still too heavy at the fewest pixels: the caller should thin the scenery as well. */
  starved=false;
  private readonly late:boolean[]=[];
  private lastChange=-Infinity;
  private lastLate=-Infinity;
  private lastDrop=-Infinity;
  private lastCreep=-Infinity;
  /** The level before the last raise, while that raise is still on trial. */
  private beforeRaise?:{budget:number;at:number};
  private provenSince=0;
  /** The sharpest level held a full minute without a slow view this visit, if any. */
  proven?:number;
  private readonly lateMs:number;
  private readonly settings:GovernorSettings;

  constructor(settings:GovernorSettings) {
    this.settings=settings;
    this.budget=Math.min(settings.most,Math.max(settings.least,settings.start));
    this.ceiling=settings.most;
    this.lateMs=settings.capped?40:21;
    this.provenSince=-Infinity;
  }

  /** One shown frame, gapMs after the one before it. Returns the new budget when it changes. */
  tick(gapMs:number,now:number):number|undefined {
    if(gapMs>IGNORE_GAP_MS||gapMs<=0){this.late.length=0;return undefined;}
    if(this.provenSince<0)this.provenSince=now;
    if(now-this.provenSince>=PROVEN_MS&&now-this.lastChange>=PROVEN_MS&&(this.proven??0)<this.budget)this.proven=this.budget;
    const isLate=gapMs>this.lateMs;
    this.late.push(isLate);
    if(this.late.length>LONG_WINDOW)this.late.shift();
    if(isLate)this.lastLate=now;
    let recent=0,all=0;
    for(let i=0;i<this.late.length;i++)if(this.late[i]){all++;if(i>=this.late.length-WINDOW)recent++;}
    const burst=recent>=LATE_IN_WINDOW, scattered=all>=LATE_IN_LONG;

    if((burst||scattered)&&now-this.lastChange>=SPACING_MS){
      this.late.length=0;this.provenSince=now;
      this.lastChange=this.lastDrop=now;this.drops++;
      if(this.budget<=this.settings.least*1.001){this.starved=true;return undefined;}
      // A raise that proves too much is simply undone, and the level that was fine becomes the ceiling.
      const undo=this.beforeRaise&&now-this.beforeRaise.at<RAISE_TRIAL_MS?this.beforeRaise.budget:undefined;
      this.beforeRaise=undefined;
      if(undo!==undefined){this.ceiling=undo;this.budget=undo;return this.budget;}
      this.ceiling=Math.max(this.settings.least,Math.min(this.ceiling,this.budget*(burst?CEILING_BELOW_FAILURE:.99)));
      this.budget=Math.max(this.settings.least,this.budget*(burst?DROP:NUDGE));
      return this.budget;
    }
    // Three quiet minutes since the last failure (the crowd has gone, the device has cooled): allow a little more.
    if(now-this.lastDrop>=CEILING_CREEP_MS&&now-this.lastCreep>=CEILING_CREEP_MS&&this.ceiling<this.settings.most){
      this.lastCreep=now;
      this.ceiling=Math.min(this.settings.most,this.ceiling*CEILING_CREEP);
    }
    const calm=this.drops?CALM_BEFORE_RAISE_MS:QUICK_CALM_MS;
    if(this.late.length>=WINDOW&&now-this.lastLate>=calm&&now-this.lastChange>=calm){
      if(this.starved){this.starved=false;this.lastChange=now;return undefined;}
      if(this.budget<this.ceiling*.999){
        this.lastChange=now;
        this.beforeRaise={budget:this.budget,at:now};
        this.budget=Math.min(this.ceiling,this.budget*RAISE);
        return this.budget;
      }
    }
    return undefined;
  }
}
