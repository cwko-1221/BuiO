type Low={time:number;frames:number;district:string;x:number;z:number;y:number;calls:number;work:number;maxGap:number;triangles:number};

/** Only used by the optional on-device performance display. Consider every complete
 * second following a submitted frame, including the gap after it. Keep the slowest
 * such second in the last minute, with its location. */
export class FrameHistory {
  private readonly recent:{at:number;work:number;gap:number;triangles:number}[]=[];
  private readonly lows:Low[]=[];
  get worst(){return this.lows[0];}
  pause(){this.recent.length=0;}

  frame(now:number,district:string,at:{x:number;z:number;y?:number},calls:number,work=0,triangles=0){
    while(this.lows.length&&now-this.lows[0].time>60000)this.lows.shift();
    const gap=this.recent.length?now-this.recent[this.recent.length-1].at:now;
    while(this.recent.length&&now-this.recent[0].at>=1000){
      const end=this.recent.shift()!.at+1000;
      const frames=this.recent.length+(now===end?1:0);
      // A newer, equally slow interval outlives every faster one behind it.
      while(this.lows.length&&this.lows[this.lows.length-1].frames>=frames)this.lows.pop();
      // Include only submissions in (start, end]. The next frame may be
      // much later. Count the part of its gap that falls inside the window.
      let total=now===end?work:0, tris=now===end?triangles:0, maxGap=end-(now-gap);
      for(const row of this.recent){
        total+=row.work;tris+=row.triangles;maxGap=Math.max(maxGap,row.gap);
      }
      this.lows.push({time:end,frames,district,x:Math.round(at.x),z:Math.round(at.z),y:Math.round(at.y??0),
        calls,work:total/Math.max(1,frames),maxGap,triangles:Math.round(tris/Math.max(1,frames))});
    }
    this.recent.push({at:now,work,gap:this.recent.length?gap:0,triangles});
  }
}
