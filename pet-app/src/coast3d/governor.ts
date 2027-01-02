/** What drawing the same views cost at two sizes, for affordable(). */
export interface Trial {pixels:number;ms:number}
/** The share of a frame the graphics chip may fill on a cool device in a still scene: the rest is for heat, classmates and busier views. */
const SHARE=.62,SMALL=.2;

/**
 * How many pixels this device can shade in time, from the same views drawn at two sizes while the loading card is up.
 * The difference between the two is the pixels' own price; what is left over is the price of everything else. `js` is
 * how long the page took to send them, which is the processor's time and no business of the chip's.
 * It is an upper limit and no more. Loading is a short burst on a chip at full speed: an iPhone timed so at half a
 * millisecond a megapixel needed twenty a minute later, warm. What a device keeps up is learnt in play (below).
 */
export function affordable({low,high,js,frame,least,most}:{low:Trial;high:Trial;js:number;frame:number;least:number;most:number}) {
  // Should something else have been at work on the chip, the two can come out alike. Where even the smaller picture
  // takes it longer than a whole frame, half of that at least is put down to the pixels: never the sharpest on a doubtful answer.
  const alone=low.ms-js,doubt=alone>frame?alone/(low.pixels/1e6)*.5:0;
  const each=Math.max(doubt,(high.ms-low.ms)/Math.max(.01,(high.pixels-low.pixels)/1e6));
  const rest=Math.max(0,low.ms-each*low.pixels/1e6-js);
  // Where the pixels are the small part of it, taking them away would blur the picture and hardly help.
  const pixels=each<.05?most:Math.max(frame*SHARE-rest,frame*SMALL)/each*1e6;
  return Math.round(Math.min(most,Math.max(least,pixels)));
}

/** How spare the scenery is from the start, by how much of a frame the page takes to send the busiest views. */
export const startingLevel=(js:number,frame:number)=>js>frame*.75?2:js>frame*.42?1:0;

const BURST_MS=500,WINDOW_MS=6000,SPACING_MS=1600,REST_MS=20000,REST_MOST_MS=240000,SPELL=24;
const TARGET_MS=1000/55, RECOVER_MS=45000, SAVE_MS=15000, QUICK_RELIEF_MS=700;
// A 120 Hz phone can skip alternate callbacks. At 90–110 Hz that would fall below 55.
export const PHONE_MIN_FRAME_MS=8.8;
export const SPAREST=3;

/** A capable desktop GPU says little about the cost of submitting the scene.
 * The first hidden picture also pays for initial uploads. Only start lighter
 * when even the quickest of two or more subsequent pictures is too slow. */
export function desktopStartingLevel(hidden:readonly number[]) {
  if(hidden.length<3)return 0;
  const best=Math.min(...hidden.slice(1));
  return best>24?SPAREST:best>TARGET_MS?2:0;
}

/** When the browser starts delivering a steady 30 Hz, check whether ordinary game
 * frames still finish within the 55 fps budget. Never stop drawing to run the test.
 * A zero-timeout fence check observes submitted GPU work without waiting for it. */
export class FrameCapProbe {
  private frames=0;
  private early=0;
  private release?:()=>void;

  afterFrame(gl:WebGL2RenderingContext,gapMs:number,startedAt:number):boolean|undefined {
    this.dispose();
    if(gapMs<26||gapMs>=40)return false;
    if(this.frames>=5)return this.early>=3;
    const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    if(!fence)return false;
    this.frames++;
    // Leave room for timer jitter. At the end of a RAF callback the browser flushes WebGL.
    const timer=setTimeout(()=>{
      try{
        if(performance.now()-startedAt>TARGET_MS||gl.isContextLost())return;
        const status=gl.clientWaitSync(fence,0,0);
        if(status===gl.ALREADY_SIGNALED||status===gl.CONDITION_SATISFIED)this.early++;
      }finally{this.dispose();}
    },Math.max(0,startedAt+15-performance.now()));
    this.release=()=>{clearTimeout(timer);gl.deleteSync(fence);};
  }

  dispose(){this.release?.();this.release=undefined;}
}

/**
 * Pressure from the page itself thins the scenery first. GPU pressure may also reduce the town's
 * pixel budget. Desktops have a fixed pair of output sizes controlled by level, so use zero for both
 * pixel arguments. Recover detail first. Try a small increase in pixels only after sustained, active
 * play with headroom, and stop trying if the higher setting didn't hold.
 * A 30, 60 or 120 Hz screen is judged by the same windows of time.
 * A steady 30 fps with spare CPU time can indicate Low Power Mode. The caller checks
 * for GPU headroom on the next few frames (wantsProbe) and answers with settleCap().
 */
export class SceneryGovernor {
  level:number;
  /** Pixels the town is shaded at. */
  pixels:number;
  /** How often they have been cut this visit. */
  cuts=0;
  private readonly begun:number;
  /** The sparest the visit has needed. */
  worst:number;
  wantsProbe=false;
  private readonly late:number[]=[];
  private readonly spell:number[]=[];
  private span=0;
  private shortWork=0;
  private recoveryMs=0;
  private stableMs=0;
  private playedMs=0;
  private saved:number;
  private triedHigher=false;
  private raisedAt=-Infinity;
  private recoverTo:number;
  private lastChange=-Infinity;
  private calmSince?:number;
  private eased=-Infinity;
  private rest=REST_MS;
  private probeAt=-Infinity;
  private probeWait=120000;
  private fast=0;
  /** `base`: the level a slow processor has from the start; calm never goes below it. */
  constructor({pixels,least,capped=false,base=0,initial=base,recoverTo=0}:{pixels:number;least:number;capped?:boolean;base?:number;initial?:number;recoverTo?:number}) {
    this.pixels=this.begun=Math.max(least,pixels);this.least=least;this.capped=capped;this.base=base;
    this.level=this.worst=Math.min(SPAREST,Math.max(base,initial));
    this.recoverTo=recoverTo;this.saved=this.pixels;
  }
  private readonly least:number;
  private readonly base:number;
  private capped:boolean;
  get held(){return this.capped;}

  /** Consume a change only after the new setting has held up while travelling.
   * Long idle periods, a 30 Hz display or an unfinished load do not count. */
  takeRecommendation():number|undefined {
    if(!this.begun||this.stableMs<SAVE_MS)return;
    if(this.saved!==this.pixels)return this.saved=this.pixels;
    if(!this.triedHigher&&!this.cuts&&this.worst<2&&this.playedMs>=300000){
      this.triedHigher=true;
      return Math.round(this.pixels*1.15);
    }
  }

  /** A hidden tab, the still map or a jump says nothing about play. */
  pause() {
    this.late.length=this.spell.length=0;
    this.shortWork=this.span=this.recoveryMs=this.stableMs=this.fast=0;this.calmSince=undefined;this.wantsProbe=false;
  }

  /** The long average used for streaming can still be below budget after a whole
   * burst of expensive draws. Use the shorter estimate only for pressure, never
   * to raise quality. Limit an isolated stall's influence to about two frames. */
  submitted(ms:number) {
    this.shortWork+=.24*(Math.min(34,ms)-this.shortWork);
  }

  settleCap(capped:boolean) {
    this.wantsProbe=false;this.pause();
    if(capped)this.capped=true;
  }

  /**
   * One frame, `gap` ms after the one before. True when the level or the pixels have changed. `settled`: nothing is
   * being fetched or built meanwhile. workMs is the recent CPU-side frame cost, including driver submission.
   */
  tick(gap:number,now:number,settled=true,workMs=0,active=false):boolean {
    if(!(gap>0)||!Number.isFinite(gap)||this.wantsProbe)return false;
    if(this.capped){
      this.fast=gap<22?this.fast+1:0;
      if(this.fast>=15){
        // Previous 30 Hz samples must not trigger relief just as 60 Hz returns.
        this.capped=false;this.pause();this.probeAt=-Infinity;this.probeWait=120000;
      }
    }
    this.calmSince??=now;
    // Clip outliers for the sustained test. A single GC pause should not turn the following
    // 23 normal frames into evidence of a slow GPU. Bursts still use the original gaps.
    this.span+=Math.min(21,gap);
    this.spell.push(gap);if(this.spell.length>SPELL)this.span-=Math.min(21,this.spell.shift()!);
    const sustained=!this.capped&&this.spell.length===SPELL&&this.span>SPELL*TARGET_MS+.01;
    const lateMs=this.capped?40:21;
    const pressureWork=Math.max(workMs,this.shortWork);
    const busy=pressureWork>=(this.capped?24:12);
    const late=this.late;
    while(late.length&&now-late[0]>=WINDOW_MS)late.shift();
    // A 90 Hz browser alternating 11 and 22 ms is delivering 60 fps.
    // Do not count every second frame as a miss. Keep full stalls and
    // ordinary 60 Hz pacing subject to the usual burst test.
    const missed=gap>lateMs&&!(gap<28&&this.spell.some(g=>g<15)&&
      this.spell.reduce((sum,g)=>sum+g,0)<=this.spell.length*TARGET_MS);
    if(missed)late.push(now);
    // Requiring thousands of *consecutive* perfect frames traps even a 59.9 fps
    // device at its lowest setting. Tolerate two isolated misses per six seconds,
    // but don't credit a missed frame towards the active-play timers.
    const n=late.length, pressure=sustained||n>2||gap>50;
    if(pressure)this.calmSince=now;
    const stable=settled&&!this.capped&&!pressure;
    if(!stable)this.stableMs=0;
    else if(active&&!missed){this.stableMs+=gap;this.playedMs+=gap;}
    if(!stable||workMs>=10||this.level>this.base)this.recoveryMs=0;
    else if(active&&!missed)this.recoveryMs+=gap;
    const burst=n>=4&&now-late[n-4]<=BURST_MS;
    const often=this.begun===0?n>=6&&now-late[n-6]<=1000:n>=(this.capped?5:7);
    // On entering a crowded harbour the first step can still cost an entire frame
    // just to submit. Reassess once the current scenery transition has finished.
    const overloaded=settled&&!this.capped&&pressureWork>=16.7&&(burst||sustained);
    // At 60 Hz a GPU rendering at 45 fps can deliver 16, 16, 33 ms repeatedly.
    // Clipping the 33s to discount single stalls hides that pattern. Allow a
    // quicker step after the scenery has changed if fresh misses keep coming
    // with clear CPU headroom. Never use a single long frame to size this step.
    const repeats=missed&&settled&&!this.capped&&this.pixels>this.least&&this.level>0&&
      pressureWork<10&&this.spell.length===SPELL&&n>=6&&now-late[n-6]<=600;
    const spacing=(overloaded&&this.level<SPAREST)||repeats?QUICK_RELIEF_MS:SPACING_MS;
    if((burst||often||sustained)&&now-this.lastChange>=spacing){
      const last=this.spell.slice(-16),short=sustained||repeats||last.filter(g=>g>lateMs).length>=10;
      // Steady at thirty may be the display's own doing (Low Power Mode): look before giving anything up for it.
      const atThirty=(g:number)=>g>30&&g<37;
      if(pressureWork<TARGET_MS&&!this.capped&&now>=this.probeAt&&last.slice(-4).every(atThirty)){
        if(last.length>=10&&last.slice(-10).every(atThirty)){
          this.wantsProbe=true;this.probeAt=now+this.probeWait;this.probeWait*=2;
        }
        // Give a 30 Hz run time to establish itself even if it has already raised the average.
        return false;
      }
      // Four late frames in a row may be the beginning of it: wait for the rest of the sixteen before judging.
      if(settled&&!short&&last.slice(-4).every(g=>g>lateMs)&&!busy)return false;
      this.lastChange=now;late.length=0;this.recoveryMs=this.stableMs=0;
      if(now-this.raisedAt<RECOVER_MS)this.recoverTo=0;
      const floor=this.base?Math.max(this.least,this.begun*.6):this.least;
      // Late on and off, and still so with the scenery thinned twice: only a little too many pixels, but too many.
      // Submission time includes driver stalls. Once scenery is exhausted, a large unexplained
      // part of the frame can still be GPU work. Near the CPU limit alone keep pixels intact.
      const mixed=busy&&this.level===SPAREST&&short&&last.length>=10&&
        last.filter(g=>g>Math.max(21,pressureWork*1.75)).length>=10;
      const spare=settled&&(!busy||mixed)&&this.pixels>floor*1.02&&(short||often&&this.level>=Math.min(SPAREST,this.base+2));
      const thin=this.level<SPAREST&&(!spare||this.level<(this.base?SPAREST:1)||this.pixels<this.begun*.62);
      if(spare&&!(this.base&&thin)){
        // The latest frames say how far off it is: at 30 a second half the pixels have to go, at 50 a sixth.
        const recent=repeats?this.spell:last.slice(-12);
        const mean=recent.reduce((a,b)=>a+(repeats?Math.min(33.3,b):b),0)/recent.length;
        this.pixels=Math.round(Math.max(floor,this.pixels*(short?Math.min(.86,Math.max(.5,(this.capped?33.3:16.7)/mean)):.88)));
        this.cuts++;
        if(!thin)return true;
      }
      if(thin){
        // Thinned again soon after the last relief: leave it longer this time, rather than come and go.
        if(now-this.eased<30000)this.rest=Math.min(REST_MOST_MS,this.rest*2);
        const steps=overloaded?(pressureWork>20?SPAREST:2):1;
        this.level=Math.min(SPAREST,this.level+steps);
        this.worst=Math.max(this.worst,this.level);
        return true;
      }
      return false;
    }
    if(settled&&!busy&&this.level>this.base&&now-this.calmSince>=this.rest&&now-this.lastChange>=this.rest){
      this.level--;this.lastChange=this.eased=now;
      return true;
    }
    if(this.recoveryMs>=RECOVER_MS&&this.pixels<this.recoverTo){
      this.pixels=Math.round(Math.min(this.recoverTo,this.pixels*1.12));
      this.recoveryMs=this.stableMs=0;this.raisedAt=this.lastChange=now;
      return true;
    }
    return false;
  }
}
