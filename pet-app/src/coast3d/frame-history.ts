type Low={time:number;frames:number;district:string;x:number;z:number;calls:number};

/** Only used by the optional on-device performance display. Consider every complete
 * second following a submitted frame, including the gap after it. Keep the slowest
 * such second in the last minute, with its location. */
export class FrameHistory {
  private readonly recent:number[]=[];
  private readonly lows:Low[]=[];
  get worst(){return this.lows[0];}
  pause(){this.recent.length=0;}

  frame(now:number,district:string,at:{x:number;z:number},calls:number){
    while(this.lows.length&&now-this.lows[0].time>60000)this.lows.shift();
    while(this.recent.length&&now-this.recent[0]>=1000){
      const end=this.recent.shift()!+1000;
      const frames=this.recent.length+(now===end?1:0);
      // A newer, equally slow interval outlives every faster one behind it.
      while(this.lows.length&&this.lows[this.lows.length-1].frames>=frames)this.lows.pop();
      this.lows.push({time:end,frames,district,x:Math.round(at.x),z:Math.round(at.z),calls});
    }
    this.recent.push(now);
  }
}
