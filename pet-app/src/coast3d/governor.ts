/** What drawing the same views cost at two sizes, for affordable(). */
export interface Trial {pixels:number;ms:number}
/** The share of a frame the graphics chip may fill on a cool device in a still scene: the rest is for heat, classmates and busier views. */
const SHARE=.62,SMALL=.2;

/**
 * How many pixels this device can shade in time, from the same views drawn at two sizes while the loading card is up.
 * The difference between the two is the pixels' own price; what is left over is the price of everything else. `js` is
 * how long the page took to send them, which is the processor's time and no business of the chip's.
 * The answer is for the whole visit: the picture never changes its sharpness during play.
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
 * Keeps play smooth without touching the picture's sharpness. Late frames thin the scenery a level at a time (nearer
 * likenesses, shorter reach, then a smaller circle of shadow), each eased in; calm brings it back, more slowly each
 * time it proves too soon. A 30, 60 or 120 Hz screen is judged by the same windows of time.
 * At the sparest level, frames steady at 30 a second on an idle page may be Low Power Mode begun during play. Only a
 * few frames with nothing drawn can tell, so the caller is asked to look (wantsProbe) and answers with settleCap().
 */
export class SceneryGovernor {
  level:number;
  /** The sparest level was not enough: the next visit should shade fewer pixels. */
  strained=false;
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
  private short=0;
  private fast=0;
  /** `base`: the level a slow processor has from the start; calm never goes below it. */
  constructor(private capped=false,private readonly base=0) {this.level=this.worst=base;}
  get held(){return this.capped;}

  /** A hidden tab, the still map or a jump says nothing about play. */
  pause() {this.late.length=this.spell.length=0;this.calmSince=undefined;this.fast=0;}

  settleCap(capped:boolean) {
    this.wantsProbe=false;this.pause();
    if(capped){this.capped=true;this.strained=false;this.short=0;}
  }

  /** One frame, \`gap\` ms after the one before. True when the level has changed. */
  tick(gap:number,now:number):boolean {
    if(!(gap>0)||!Number.isFinite(gap))return false;
    if(this.capped){this.fast=gap<22?this.fast+1:0;if(this.fast>=15)this.capped=false;}
    this.calmSince??=now;
    this.spell.push(gap);if(this.spell.length>SPELL)this.spell.shift();
    const late=this.late;
    while(late.length&&now-late[0]>=WINDOW_MS)late.shift();
    if(gap>(this.capped?40:21)){this.calmSince=now;late.push(now);}
    const n=late.length,burst=n>=4&&now-late[n-4]<=BURST_MS,often=n>=(this.capped?5:7);
    if((burst||often)&&now-this.lastChange>=SPACING_MS){
      const steady=!this.capped&&this.spell.length>=SPELL&&this.spell.every(g=>g>30&&g<37);
      this.lastChange=now;late.length=0;
      if(this.level<SPAREST){
        // Thinned again soon after the last relief: leave it longer this time, rather than come and go.
        if(now-this.eased<30000)this.rest=Math.min(REST_MOST_MS,this.rest*2);
        this.level++;this.worst=Math.max(this.worst,this.level);
        return true;
      }
      if(steady&&now>=this.probeAt){this.wantsProbe=true;this.probeAt=now+this.probeWait;this.probeWait*=2;}
      if(++this.short>=4)this.strained=true;
      return false;
    }
    if(this.level>this.base&&now-this.calmSince>=this.rest&&now-this.lastChange>=this.rest){
      this.level--;this.lastChange=this.eased=now;this.short=0;
      return true;
    }
    return false;
  }
}
