import type { AudioEngine } from '../audio';
import { nearestTrail, terrain } from '../coast3d/island';
import { Recording, type MusicTrack, type FieldTrack } from './recording';
import { Tunes, pieceAt } from './tunes';
import type { Sounds } from './sounds';
import type { TownWorld } from './town';

export interface CoastFrame {
  x: number; y: number; z: number; speed: number;
  district: string; special?: 'sky' | 'sea' | 'snow';
  light: string; focused: boolean; fishing: boolean;
  gait: string; stepped: boolean; swimming: boolean; flying: boolean;
}
const specialMusic: Partial<Record<string, MusicTrack>> = {
  sea:'reef', sky:'sky', snow:'snow', future:'future', harbour:'harbour'
};
const localDetails: Record<string,string> = {
  garden:'windbell', market:'stall', observatory:'starlight', marina:'rigging',
  village:'leaf', future:'transit', harbour:'rigging', sky:'windbell', sea:'bubbles', snow:'ice'
};
const falloff = (d:number,r:number) => Math.max(0,1-d/r) ** 1.5;

export class CoastScore {
  private tunes: Tunes;
  private beds = new Map<FieldTrack,Recording>();
  private district = '';
  private candidate = '';
  private dwell = 0;
  private timer = 0;
  private detail = 4;
  private stride = 0;
  private wet = false;
  private previous = '';
  private airborne = 0;
  private lastFocus = false;
  private stopped = false;
  constructor(private audio:AudioEngine, private sound:Sounds, private world:TownWorld,
    private clock:()=>{hour:number;month:number}) {
    this.tunes = new Tunes(audio);
  }

  update(dt:number,f:CoastFrame) {
    if (this.stopped) return;
    const zone = f.special || f.district;
    // A short crossing of the nearest-landmark boundary shouldn't restart the score.
    if (zone !== this.candidate) { this.candidate = zone; this.dwell = 0; }
    this.dwell += dt;
    if (zone !== this.district && (!this.district || f.special || ['sky','sea','snow'].includes(this.district) || this.dwell >= 1.6)) {
      this.district = zone;
      this.timer = 0;
      this.detail = 2.5;
    }
    if (this.wet !== f.swimming) {
      if (this.previous && !f.focused) this.sound.play(f.swimming ? 'splash' : 'water');
      this.wet = f.swimming;
    }
    this.motion(dt,f);
    if ((this.timer -= dt) > 0 && f.focused === this.lastFocus) return;
    this.timer = .35;
    this.lastFocus = f.focused;
    const speech = typeof window !== 'undefined' && window.speechSynthesis?.speaking;
    const quiet = f.focused || speech;
    const {hour,month} = this.clock();
    const night = this.world.night() > .5 || f.light === 'night';
    const piece = night ? 'night' : f.light === 'dusk' ? 'evening'
      : pieceAt(hour < 5 || hour >= 17 ? 12 : hour,month === 12 || month < 3);
    const music = specialMusic[this.district] ?? (piece === 'day' || piece === 'snow' ? 'moonbay' : undefined);
    this.tunes.play(piece, music, quiet ? .24 : f.fishing ? .46 : night ? .7 : 1);
    this.environment(f,quiet ? .28 : 1);
    if (quiet || f.fishing || (this.detail -= .35) > 0) return;
    this.detail = 10 + Math.random()*11;
    const landmark = localDetails[this.district];
    if (landmark && (f.special || this.district === 'future' || Math.random() < .65))
      this.sound.play(landmark,.94 + Math.random()*.12);
    else if (f.light !== 'rain' && !f.flying) this.sound.play(night ? 'cricket' : 'bird',.9+Math.random()*.23);
  }

  private environment(f:CoastFrame,scale:number) {
    const levels: Partial<Record<FieldTrack,number>> = {};
    const {x,y,z,special} = f;
    if (special === 'sea') levels.submerged = .29;
    else if (special === 'sky' || special === 'snow') levels.alpine = special === 'sky' ? .17 : .26;
    else {
      const nearSea = (r:number) => this.world.water(x+r,z)==='sea' || this.world.water(x-r,z)==='sea'
        || this.world.water(x,z+r)==='sea' || this.world.water(x,z-r)==='sea';
      const high = 1/(1+Math.max(0,y-4)*.18);
      const shore = f.swimming || nearSea(3) ? .34 : nearSea(10) ? .16 : nearSea(17) ? .065 : 0;
      levels.surf = shore * high;
      // World-space locations of the fountain, waterfall and garden pond.
      const distance = (a:number,b:number) => Math.hypot(x-a,z-b,Math.max(0,y-8));
      levels.cascade = Math.max(.45*falloff(distance(121,88),23), .60*falloff(distance(145.9,52.8),34),
        .11*falloff(Math.abs(distance(62,134)-14),9));
      if (f.light === 'rain') levels.rain = .21;
      if (f.flying) levels.alpine = Math.min(.27,.055 + f.speed*.012);
    }
    const out = this.audio.ambientOutlet();
    for (const [key,bed] of this.beds) {
      if ((levels[key] ?? 0) < .012) { bed.stop(); this.beds.delete(key); }
    }
    if (!out) return;
    for (const [key,level] of Object.entries(levels) as [FieldTrack,number][]) {
      if (level < .012) continue;
      let bed = this.beds.get(key);
      if (!bed) this.beds.set(key,bed=new Recording());
      bed.start(key,out.context,out.node,level*scale);
    }
  }

  private motion(dt:number,f:CoastFrame) {
    const before = this.previous;
    this.previous = f.gait;
    if (f.focused || f.fishing || f.special==='sea' || f.swimming) { this.airborne = this.stride = 0; return; }
    if (f.gait === 'jump' || f.gait === 'fly') {
      this.airborne += dt;
      this.stride = 0;
      return;
    }
    if (this.airborne > .32 && before !== 'idle') {
      this.sound.play(f.special==='snow' ? 'snow' : 'land',.96+Math.random()*.08);
      this.stride = -.4;
    }
    this.airborne = 0;
    if (f.gait !== 'walk' && f.gait !== 'run') { this.stride = 0; return; }
    this.stride += Math.min(5.4, f.speed / (f.gait==='run' ? 1.08 : .84))*dt;
    if (this.stride < 1) return;
    this.stride -= 1;
    const {x,z} = f;
    if (f.special==='snow') return this.sound.play('snow');
    if (f.special==='sky' || f.stepped || this.district==='future') return this.sound.play('stone');
    const hit = nearestTrail(x,z);
    if (hit.distance <= hit.trail.width/2 && hit.trail.surface==='wood') return this.sound.play('wood');
    const surface = terrain(x,z,true);
    this.sound.play(surface.stone>.38 || surface.rock>.5 ? 'stone' : surface.sand>.23 ? 'sand' : 'step');
  }
  stop() {
    this.stopped = true;
    this.tunes.stop();
    for (const bed of this.beds.values()) bed.stop();
    this.beds.clear();
  }
}
