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
export const SPAREST=3;

/**
 * Keeps play smooth. Late frames cost pixels, as many at once as the lateness asks for, and then scenery a level at a
 * time (nearer likenesses, shorter reach, a smaller circle of shadow), eased in. Calm brings the scenery back, more
 * slowly each time it proves too soon. The sharpness only ever goes down during a visit, never up: the picture settles
 * within the first minutes and then stays, and the next visit begins where this one held (view.ts keeps it).
 * A page that is slow by itself (`base`) gains less from fewer pixels, so there the scenery goes first.
 * A 30, 60 or 120 Hz screen is judged by the same windows of time.
 * At the sparest level, frames steady at 30 a second on an idle page may be Low Power Mode begun during play. Only a
 * few frames with nothing drawn can tell, so the caller is asked to look (wantsProbe) and answers with settleCap().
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
  private lastChange=-Infinity;
  private calmSince?:number;
  private eased=-Infinity;
  private rest=REST_MS;
  private probeAt=-Infinity;
  private probeWait=120000;
  private fast=0;
  /** `base`: the level a slow processor has from the start; calm never goes below it. */
  constructor({pixels,least,capped=false,base=0}:{pixels:number;least:number;capped?:boolean;base?:number}) {
    this.pixels=this.begun=Math.max(least,pixels);this.least=least;this.capped=capped;this.base=base;this.level=this.worst=base;
  }
  private readonly least:number;
  private readonly base:number;
  private capped:boolean;
  get held(){return this.capped;}

  /** A hidden tab, the still map or a jump says nothing about play. */
  pause() {this.late.length=this.spell.length=0;this.calmSince=undefined;this.fast=0;}

  settleCap(capped:boolean) {
    this.wantsProbe=false;this.pause();
    if(capped)this.capped=true;
  }

  /**
   * One frame, `gap` ms after the one before. True when the level or the pixels have changed. `settled`: nothing is
   * being fetched or built meanwhile. Pixels do not come back, so they go only for a lateness that is not passing.
   */
  tick(gap:number,now:number,settled=true):boolean {
    if(!(gap>0)||!Number.isFinite(gap))return false;
    if(this.capped){this.fast=gap<22?this.fast+1:0;if(this.fast>=15)this.capped=false;}
    this.calmSince??=now;
    this.spell.push(gap);if(this.spell.length>SPELL)this.spell.shift();
    const late=this.late;
    while(late.length&&now-late[0]>=WINDOW_MS)late.shift();
    if(gap>(this.capped?40:21)){this.calmSince=now;late.push(now);}
    const n=late.length,burst=n>=4&&now-late[n-4]<=BURST_MS,often=n>=(this.capped?5:7);
    if((burst||often)&&now-this.lastChange>=SPACING_MS){
      const last=this.spell.slice(-16),short=last.filter(g=>g>(this.capped?40:21)).length>=10;
      // Steady at thirty may be the display's own doing (Low Power Mode): look before giving anything up for it.
      const steady=!this.capped&&last.length>=10&&last.slice(-10).every(g=>g>30&&g<37);
      if(steady&&now>=this.probeAt){this.wantsProbe=true;this.probeAt=now+this.probeWait;this.probeWait*=2;return false;}
      // Four late frames in a row may be the beginning of it: wait for the rest of the sixteen before judging.
      if(settled&&!short&&last.slice(-4).every(g=>g>(this.capped?40:21))&&this.pixels>this.least)return false;
      this.lastChange=now;late.length=0;
      const floor=this.base?Math.max(this.least,this.begun*.6):this.least;
      // Late on and off, and still so with the scenery thinned twice: only a little too many pixels, but too many.
      const spare=settled&&this.pixels>floor*1.02&&(short||often&&this.level>=Math.min(SPAREST,this.base+2));
      const thin=this.level<SPAREST&&(!spare||this.level<(this.base?SPAREST:1)||this.pixels<this.begun*.62);
      if(spare&&!(this.base&&thin)){
        // The latest frames say how far off it is: at 30 a second half the pixels have to go, at 50 a sixth.
        const recent=last.slice(-12),mean=recent.reduce((a,b)=>a+b,0)/recent.length;
        this.pixels=Math.round(Math.max(floor,this.pixels*(short?Math.min(.86,Math.max(.5,(this.capped?33.3:16.7)/mean)):.88)));
        this.cuts++;
        if(!thin)return true;
      }
      if(thin){
        // Thinned again soon after the last relief: leave it longer this time, rather than come and go.
        if(now-this.eased<30000)this.rest=Math.min(REST_MOST_MS,this.rest*2);
        this.level++;this.worst=Math.max(this.worst,this.level);
        return true;
      }
      return false;
    }
    if(this.level>this.base&&now-this.calmSince>=this.rest&&now-this.lastChange>=this.rest){
      this.level--;this.lastChange=this.eased=now;
      return true;
    }
    return false;
  }
}
