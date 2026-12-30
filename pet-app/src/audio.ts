type SoundName = 'brawlBlock' | 'brawlHeavy' | 'brawlWarning' | 'tap' | 'buy' | 'coin' | 'arcadeDrop' | 'arcadeLand' | 'arcadeRattle' | 'arcadeTiming' | 'arcadePayout' | 'arcadeKeepsake' | 'arcadeStroke' | 'hatch' | 'evolve' | 'feed' | 'happy' | 'step' | 'attack' | 'skill' | 'hurt' | 'win' | 'lose' | 'decorate' | 'reaction';

import {brawlSound} from '../lib/brawl/sound.mjs';
import {skySound,SKY_CUES} from '../lib/sky-sound.mjs';
import {fishingSound,FISHING_CUES} from '../lib/fishing-sound.mjs';
import { readPreference, writePreference } from './preferences';

function savedVolume(key: string, fallback: number) {
  const saved = readPreference(key);
  const level = saved?.trim() ? Number(saved) : fallback;
  return Number.isFinite(level) && level >= 0 && level <= 1 ? level : fallback;
}
const THEMES: Record<string, { tempo: number; root: number; scale: number[]; pattern: number[] }> = {
  brawl: { tempo: 118, root: 55, scale: [0,2,3,7,9], pattern: [0,0,3,2,4,3,2,1] },
  bedroom: { tempo: 92, root: 60, scale: [0,2,4,7,9], pattern: [0,2,4,2,1,3,4,3] },
  shop: { tempo: 116, root: 65, scale: [0,2,4,7,9], pattern: [0,1,2,4,3,2,1,3] },
  arcade: { tempo: 128, root: 72, scale: [0,2,4,7,9], pattern: [0,4,2,3,4,2,1,3] },
  flight: { tempo: 124, root: 62, scale: [0,3,5,7,10], pattern: [0,2,4,3,2,1,3,4,0,2,3,4,2,1,0,3] },
  banana: { tempo: 106, root: 65, scale: [0,2,4,7,9], pattern: [0,3,2,1,4,2,3,1] },
  fishing: { tempo: 72, root: 60, scale: [0,2,4,7,9], pattern: [0,2,4,2,1,3,2,1] },
  'fishing-fight': { tempo: 112, root: 57, scale: [0,2,3,7,10], pattern: [0,2,3,1,4,2,3,1] },
};

export class AudioEngine {
  private context?: AudioContext;
  private master?: GainNode;
  private music?: GainNode;
  private ambience?: GainNode;
  ambientOutlet() {
    return this.context && this.ambience && this.enabled && !this.isDocumentHidden()
      ? {context: this.context, node: this.ambience} : null;
  }
  private sfxGain?: GainNode;
  private timer = 0;
  private step = 0;
  private nextNoteTime = 0;
  private theme = 'bedroom';
  private accessLocked = false;
  private musicPaused = false;
  private skyBuffers = new Map<string,AudioBuffer>();
  private skyBus?:DynamicsCompressorNode;
  private skyVoices = new Set<AudioBufferSourceNode>();
  skySoundsPlayed = 0;
  private fishingBuffers=new Map<string,AudioBuffer>();
  private fishingVoices=new Set<AudioBufferSourceNode>();
  fishingSoundsPlayed=0;
  private noiseBuffers=new Map<number,AudioBuffer>();
  prepareFishingSounds(){const c=this.context;if(!c)return;for(const cue of FISHING_CUES)if(!this.fishingBuffers.has(cue)){const samples=fishingSound(cue,c.sampleRate),buffer=c.createBuffer(1,samples.length,c.sampleRate);buffer.copyToChannel(samples,0);this.fishingBuffers.set(cue,buffer);}}
  fishing(cue:string){const c=this.context,b=this.fishingBuffers.get(cue);if(!c||!b||!this.sfxGain||c.state!=='running'||!this.enabled||this.isDocumentHidden()||this.sfxLevel<=0||this.fishingVoices.size>=8)return;const source=c.createBufferSource();source.buffer=b;source.connect(this.sfxGain);this.fishingVoices.add(source);this.fishingSoundsPlayed++;source.onended=()=>{this.fishingVoices.delete(source);source.disconnect();};source.start();}
  stopFishingSounds(){for(const source of this.fishingVoices){try{source.stop();}catch{}}this.fishingVoices.clear();}
  getTheme() { return this.theme; }
  setMusicPaused(paused:boolean) { this.musicPaused=paused; this.updateLevels(); this.syncMusicLoop(); }
  stopSkySounds() { for(const voice of this.skyVoices) { try { voice.stop(); } catch { /* Already ended. */ } } this.skyVoices.clear(); }
  async prepareSkySounds() {
    const context=this.context;if(!context)return;
    for(const cue of SKY_CUES)if(!this.skyBuffers.has(cue)){
      const samples=skySound(cue,context.sampleRate),buffer=context.createBuffer(1,samples.length,context.sampleRate);buffer.copyToChannel(samples,0);this.skyBuffers.set(cue,buffer);
      await new Promise<void>(resolve=>window.setTimeout(resolve,0));
    }
  }
  sky(cue:string,pan=0,level=1) {
    const context=this.context,destination=this.sfxGain;
    if(!context||!destination||context.state!=='running'||!this.enabled||this.isDocumentHidden()||this.sfxLevel<=0||this.skyVoices.size>=18)return;
    let buffer=this.skyBuffers.get(cue);
    if(!buffer){const samples=skySound(cue,context.sampleRate);buffer=context.createBuffer(1,samples.length,context.sampleRate);buffer.copyToChannel(samples,0);this.skyBuffers.set(cue,buffer);}
    if(!this.skyBus){this.skyBus=context.createDynamicsCompressor();this.skyBus.threshold.value=-18;this.skyBus.knee.value=12;this.skyBus.ratio.value=8;this.skyBus.attack.value=.003;this.skyBus.release.value=.12;this.skyBus.connect(destination);}
    const source=context.createBufferSource(),gain=context.createGain(),panner=context.createStereoPanner();source.buffer=buffer;
    gain.gain.value=Math.max(0,Math.min(.8,level*.48));panner.pan.value=Math.max(-.7,Math.min(.7,pan));source.connect(gain).connect(panner).connect(this.skyBus);this.skyVoices.add(source);this.skySoundsPlayed++;
    source.onended=()=>{this.skyVoices.delete(source);source.disconnect();gain.disconnect();panner.disconnect();};source.start();
  }
  setAccessLocked(locked: boolean) { this.accessLocked = locked; this.updateLevels(); this.syncMusicLoop(); }
  private brawlBuffers=new Map<string,AudioBuffer>();
  private brawlVoices=0;
  brawlSoundsPlayed=0;
  enabled = readPreference('pet-audio-muted') !== '1';
  musicLevel = savedVolume('pet-music-level', .36);
  sfxLevel = savedVolume('pet-sfx-level', .58);

  constructor() {
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private readonly onVisibilityChange = () => {
    this.updateLevels();
    this.syncMusicLoop();
  };
  private readonly onAudioStateChange = () => this.syncMusicLoop();

  private isDocumentHidden() {
    return this.accessLocked || (typeof document !== 'undefined' && document.hidden);
  }

  private stopMusicLoop() {
    if (!this.timer) return;
    window.clearTimeout(this.timer);
    this.timer = 0;
  }

  private syncMusicLoop() {
    const canPlay = !!this.context && this.theme !== 'quiet'
      && this.context.state === 'running'
      && this.enabled
      && !this.musicPaused
      && this.musicLevel > 0
      && !this.isDocumentHidden();
    if (canPlay) {
      if (!this.timer) this.startLoop();
    } else {
      this.stopMusicLoop();
    }
  }

  async unlock() {
    if (!this.context) {
      const Context=window.AudioContext||(window as Window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
      if(!Context)return;
      this.context = new Context();
      this.context.addEventListener('statechange', this.onAudioStateChange);
      this.master = this.context.createGain(); this.music = this.context.createGain(); this.sfxGain = this.context.createGain();
      this.master.connect(this.context.destination);
      const mix = (window as Window & {BuiSound?: {bus(target: GainNode, channel: string): GainNode}}).BuiSound;
      this.music.connect(mix?.bus(this.master, 'music') ?? this.master);
      this.sfxGain.connect(mix?.bus(this.master, 'effects') ?? this.master);
      this.ambience = this.context.createGain();
      this.ambience.connect(mix?.bus(this.master, 'ambience') ?? this.master);
      this.updateLevels();
    }
    if (this.context.state === 'suspended') await this.context.resume();
    this.syncMusicLoop();
  }

  setEnabled(value: boolean) {
    this.enabled = value;
    writePreference('pet-audio-muted', value ? '0' : '1');
    this.updateLevels();
    this.syncMusicLoop();
  }
  setLevels(music: number, sfx: number) {
    this.musicLevel = music;
    this.sfxLevel = sfx;
    writePreference('pet-music-level', String(music));
    writePreference('pet-sfx-level', String(sfx));
    this.updateLevels();
    this.syncMusicLoop();
  }
  private jetSound?: { source: AudioBufferSourceNode; low: BiquadFilterNode; gain: GainNode };
  /** The roar of a robot's jets, from 0 (off) to about 1: one sound that swells and dies, not a new one each time. */
  jet(level: number) {
    const context = this.context, quiet = level < .02;
    if (!context || !this.sfxGain || (quiet && !this.jetSound)) return;
    const now = context.currentTime;
    if (!this.jetSound) {
      if (!this.enabled || context.state !== 'running') return;
      const length = context.sampleRate * 2, buffer = context.createBuffer(1, length, context.sampleRate), data = buffer.getChannelData(0);
      // Brown noise, its end faded into its beginning so that the loop has no seam.
      let last = 0; const fade = context.sampleRate * .2, raw = new Float32Array(length + fade);
      for (let i = 0; i < raw.length; i++) { last = (last + .02 * (Math.random() * 2 - 1)) / 1.02; raw[i] = last * 3.2; }
      for (let i = 0; i < length; i++) data[i] = i < fade ? raw[i] * i / fade + raw[length + i] * (1 - i / fade) : raw[i];
      const source = context.createBufferSource(), low = context.createBiquadFilter(), gain = context.createGain();
      source.buffer = buffer; source.loop = true; low.type = 'lowpass'; low.frequency.value = 300; gain.gain.value = 0;
      source.connect(low).connect(gain).connect(this.sfxGain); source.start();
      this.jetSound = { source, low, gain };
    }
    const { source, low, gain } = this.jetSound;
    gain.gain.setTargetAtTime(quiet ? 0 : Math.min(1.2, level) * .34, now, .12);
    low.frequency.setTargetAtTime(220 + 620 * Math.min(1.2, level), now, .15);
    if (quiet) { this.jetSound = undefined; source.stop(now + .7); source.onended = () => { source.disconnect(); low.disconnect(); gain.disconnect(); }; }
  }
  private loops=new Map<string,{stop(at:number):void;set(level:number,now:number):void}>();
  /** A sound that goes on for as long as something does: made when first heard, let go when it has died away. */
  private sustain(name:string,level:number,make:(context:AudioContext,out:GainNode)=>(level:number,now:number)=>AudioScheduledSourceNode[],loud:number) {
    const context=this.context,quiet=level<.02,known=this.loops.get(name);
    if(!context||!this.sfxGain||(quiet&&!known))return;
    const now=context.currentTime;
    if(quiet){known!.set(0,now);known!.stop(now+.6);this.loops.delete(name);return;}
    if(known){known.set(level,now);return;}
    if(!this.enabled||context.state!=='running')return;
    const gain=context.createGain();gain.gain.value=0;gain.connect(this.sfxGain);
    const tune=make(context,gain),sources=tune(level,now);
    const set=(l:number,at:number)=>{gain.gain.setTargetAtTime(Math.min(1.2,l)*loud,at,.1);if(l)tune(l,at);};
    sources[0].onended=()=>gain.disconnect();set(level,now);
    this.loops.set(name,{set,stop:at=>{for(const s of sources)s.stop(at);}});
  }
  /** Small electric car: a low motor and a softer gear harmonic, both tracking wheel speed. */
  car(level:number) {
    this.sustain('car',level,(context,out)=>{
      const motor=context.createOscillator(), gears=context.createOscillator(), partial=context.createGain();
      motor.type='triangle'; partial.gain.value=.21;
      motor.connect(out); gears.connect(partial).connect(out);
      motor.start(); gears.start();
      const voices=[motor,gears];
      return (speed,at)=>{
        motor.frequency.setTargetAtTime(68+speed*118,at,.13);
        gears.frequency.setTargetAtTime(204+speed*359,at,.16);
        return voices;
      };
    },.085);
  }
  /** The whirr of an electric snowmobile, higher the faster it goes. */
  sled(level:number) {
    this.sustain('sled',level,(context,out)=>{
      const low=context.createBiquadFilter(),a=context.createOscillator(),b=context.createOscillator(),part=context.createGain();low.type='lowpass';part.gain.value=.4;a.type='sawtooth';b.type='triangle';
      a.connect(low);b.connect(part).connect(low);low.connect(out);a.start();b.start();
      return (l,now)=>{a.frequency.setTargetAtTime(62+150*l,now,.12);b.frequency.setTargetAtTime(188+520*l,now,.12);low.frequency.setTargetAtTime(260+900*l,now,.12);return [a,b];};
    },.10);
  }
  /** Skis hissing over snow. */
  glide(level:number) {
    this.sustain('glide',level,(context,out)=>{
      const length=context.sampleRate*2,buffer=context.createBuffer(1,length,context.sampleRate),data=buffer.getChannelData(0);
      for(let i=0;i<length;i++)data[i]=Math.random()*2-1;
      const source=context.createBufferSource(),band=context.createBiquadFilter();source.buffer=buffer;source.loop=true;band.type='bandpass';band.Q.value=.6;source.connect(band).connect(out);source.start();
      return (l,now)=>{band.frequency.setTargetAtTime(900+2600*l,now,.1);return [source];};
    },.15);
  }
  /** The countdown's beeps, and the long one that lets go. */
  beep(high:boolean) {
    if(!this.context||this.context.state!=='running'||!this.sfxGain||!this.enabled||this.isDocumentHidden())return;
    this.tone(high?1046:523,high?.55:.16,'square',.07,this.sfxGain,0);this.tone(high?1568:784,high?.5:.12,'triangle',.08,this.sfxGain,0);
  }
  /** A bright note that climbs with every star and checkpoint in a row. */
  chime(step:number) {
    if(!this.context||this.context.state!=='running'||!this.sfxGain||!this.enabled||this.isDocumentHidden())return;
    const scale=[0,2,4,7,9,12,14,16,19,21],note=523*Math.pow(2,scale[Math.max(0,step)%scale.length]/12);
    this.tone(note,.18,'triangle',.15,this.sfxGain,0);this.tone(note*1.5,.22,'sine',.09,this.sfxGain,.07);
  }
  /** A soft thump of packed snow. */
  snow(level=1) {
    if(!this.context||this.context.state!=='running'||!this.sfxGain||!this.enabled||this.isDocumentHidden())return;
    this.tone(150-40*level,.10,'sine',.16*level,this.sfxGain,0);this.noise(.10,.10*level,this.sfxGain,0,0);
  }
  /** Where the small sounds of the house and island are played, or nothing while sound is off. */
  outlet() { return this.context && this.context.state === 'running' && this.sfxGain && this.enabled && !this.isDocumentHidden() && this.sfxLevel > 0 ? { context: this.context, node: this.sfxGain } : null; }
  /** The same for music that is written elsewhere; the built-in loop rests while its theme is 'quiet'. */
  musicOutlet() { return this.context && this.context.state === 'running' && this.music && this.enabled && !this.musicPaused && !this.isDocumentHidden() && this.musicLevel > 0 ? { context: this.context, node: this.music } : null; }
  private updateLevels() {
    if (!this.master || !this.music || !this.sfxGain) return;
    this.master.gain.value = this.enabled && !this.isDocumentHidden() ? .85 : 0;
    this.music.gain.value = this.musicPaused ? 0 : this.musicLevel;
    this.sfxGain.gain.value = this.sfxLevel;
    if (this.ambience) this.ambience.gain.value = this.sfxLevel;
  }

  setTheme(theme: string) { const next=THEMES[theme]||theme==='quiet'?theme:'bedroom';if(next===this.theme)return;this.stopMusicLoop();this.theme=next;this.step=0;this.syncMusicLoop(); }
  brawl(cue:string,pan=0,level=1){
    const context=this.context,destination=this.sfxGain;
    if(!context||!destination||context.state!=='running'||!this.enabled||this.isDocumentHidden()||this.brawlVoices>=24)return;
    let buffer=this.brawlBuffers.get(cue);
    if(!buffer){const samples=brawlSound(cue,context.sampleRate);buffer=context.createBuffer(1,samples.length,context.sampleRate);buffer.copyToChannel(samples as Float32Array<ArrayBuffer>,0);this.brawlBuffers.set(cue,buffer);}
    const source=context.createBufferSource(),gain=context.createGain(),panner=context.createStereoPanner();source.buffer=buffer;
    gain.gain.value=Math.max(0,Math.min(.85,level*.55));panner.pan.value=Math.max(-.7,Math.min(.7,pan));
    source.connect(gain).connect(panner).connect(destination);this.brawlVoices++;this.brawlSoundsPlayed++;
    source.onended=()=>{this.brawlVoices--;source.disconnect();gain.disconnect();panner.disconnect();};source.start();
  }
  private startLoop() {
    if (!this.context || !this.enabled || this.musicPaused || this.musicLevel <= 0 || this.isDocumentHidden()) return;
    this.nextNoteTime = this.context.currentTime + .02;
    const scheduleBeat = (delay: number) => {
      const theme = THEMES[this.theme];
      const duration = 60 / theme.tempo / 2;
      const index = theme.pattern[this.step % theme.pattern.length];
      const midi = theme.root + theme.scale[index % theme.scale.length] + (this.step % 16 > 11 ? 12 : 0);
      this.tone(440 * Math.pow(2, (midi - 69) / 12), duration * .82, 'triangle', .08, this.music, delay);
      if (this.step % 4 === 0) this.tone(440 * Math.pow(2, (theme.root - 24 - 69) / 12), duration * 1.8, 'sine', .06, this.music, delay);
      if (this.step % 2 === 0 && !this.theme.startsWith('fishing')) this.noise(.025, .025, this.music, 0, delay);
      if(this.theme.startsWith('fishing')&&this.step%8===0){
        for(const offset of [0,4,7])this.tone(440*Math.pow(2,(theme.root+offset-12-69)/12),duration*6,'sine',.018,this.music,delay);
      }
      if(this.theme==='brawl'){
        if(this.step%4===0)this.tone(62,.15,'sine',.22,this.music,delay);
        if(this.step%4===2)this.noise(.09,.075,this.music,0,delay);
        this.noise(.018,.026,this.music,0,delay);
        if(this.step%8===0)for(const offset of [0,3,7])this.tone(440*Math.pow(2,(theme.root+offset-69)/12),duration*5,'triangle',.035,this.music,delay);
      }
      if(this.theme==='fishing-fight'&&this.step%2===0)this.tone(this.step%4?85:62,.13,'sine',.055,this.music,delay);
      if(this.theme==='flight'){
        if(this.step%4===0)for(const offset of [0,3,7])this.tone(440*Math.pow(2,(theme.root+offset-69)/12),duration*3.5,'sine',.024,this.music,delay);
        if(this.step%2===0)this.tone(78,duration*.85,'sine',.045,this.music,delay);
        if(this.step%4===2)this.noise(.055,.026,this.music,0,delay);
      }
      this.step += 1;
      this.nextNoteTime += duration;
    };
    const tick = () => {
      this.timer = 0;
      if (!this.context || !this.enabled || this.musicPaused || this.musicLevel <= 0 || this.isDocumentHidden()) return;
      const now = this.context.currentTime;
      if (this.nextNoteTime < now - .25) this.nextNoteTime = now + .02;
      while (this.nextNoteTime < now + .22) scheduleBeat(Math.max(0, this.nextNoteTime - now));
      this.timer = window.setTimeout(tick, 90);
    };
    tick();
  }

  private tone(
    frequency: number,
    duration: number,
    type: OscillatorType,
    gain: number,
    destination = this.sfxGain,
    delay = 0,
    pan = 0,
  ) {
    if (!this.context || !destination) return;
    const oscillator = this.context.createOscillator(); const envelope = this.context.createGain();
    const start = this.context.currentTime + delay; oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, start);
    envelope.gain.setValueAtTime(.0001, start); envelope.gain.exponentialRampToValueAtTime(Math.max(.001, gain), start + .015); envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
    oscillator.connect(envelope);
    const stereoPan = Number.isFinite(pan) ? Math.max(-.72, Math.min(.72, pan)) : 0;
    let panner: StereoPannerNode | undefined;
    if (stereoPan && typeof this.context.createStereoPanner === 'function') {
      panner = this.context.createStereoPanner();
      panner.pan.setValueAtTime(stereoPan, start);
      envelope.connect(panner).connect(destination);
    } else envelope.connect(destination);
    oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); panner?.disconnect(); };
    oscillator.start(start); oscillator.stop(start + duration + .03);
  }
  private noise(duration: number, gain: number, destination = this.sfxGain, pan = 0, delay = 0) {
    if (!this.context || !destination) return;
    const length = Math.max(1, Math.floor(this.context.sampleRate * duration));
    let buffer = this.noiseBuffers.get(length);
    if (!buffer || buffer.sampleRate !== this.context.sampleRate) {
      buffer = this.context.createBuffer(1, length, this.context.sampleRate);
      const channel = buffer.getChannelData(0);
      for (let index = 0; index < length; index += 1) channel[index] = Math.random() * 2 - 1;
      this.noiseBuffers.set(length, buffer);
    }
    const start = this.context.currentTime + delay;
    const source = this.context.createBufferSource(); const envelope = this.context.createGain();
    source.buffer = buffer;
    envelope.gain.setValueAtTime(gain, start);
    envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
    source.connect(envelope);
    const stereoPan = Number.isFinite(pan) ? Math.max(-.72, Math.min(.72, pan)) : 0;
    let panner: StereoPannerNode | undefined;
    if (stereoPan && typeof this.context.createStereoPanner === 'function') {
      panner = this.context.createStereoPanner();
      panner.pan.setValueAtTime(stereoPan, start);
      envelope.connect(panner).connect(destination);
    } else envelope.connect(destination);
    source.onended = () => { source.disconnect(); envelope.disconnect(); panner?.disconnect(); };
    source.start(start);
  }

  private pusherStroke(direction: 'forward' | 'return', voice: number, strokeDurationSeconds: number) {
    if (!this.context || !this.sfxGain) return;
    const start = this.context.currentTime;
    // Follow most of the model's smooth travel, then fade before its end pause. This keeps the
    // motor cue attached to the moving plate without overlapping the opposite stroke.
    const physicalDuration = Number.isFinite(strokeDurationSeconds)
      ? Math.max(.3, Math.min(5, strokeDurationSeconds))
      : 1.95;
    const duration = physicalDuration * .84;
    const attack = Math.min(.06, duration * .05);
    const pitch = 1 + ((voice % 5) - 2) * .018;
    const base = direction === 'forward' ? 86 : 101;
    const lowpass = this.context.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(direction === 'forward' ? 440 : 500, start);
    lowpass.frequency.exponentialRampToValueAtTime(185, start + duration);
    const envelope = this.context.createGain();
    envelope.gain.setValueAtTime(.0001, start);
    envelope.gain.exponentialRampToValueAtTime(.006, start + attack);
    envelope.gain.exponentialRampToValueAtTime(.0055, start + duration * .76);
    envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
    lowpass.connect(envelope).connect(this.sfxGain);
    const motor = this.context.createOscillator();
    motor.type = 'triangle';
    motor.frequency.setValueAtTime(base * pitch, start);
    motor.frequency.exponentialRampToValueAtTime(base * .68 * pitch, start + duration);
    const overtone = this.context.createOscillator();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(base * 2.08 * pitch, start);
    overtone.frequency.exponentialRampToValueAtTime(base * 1.52 * pitch, start + duration);
    motor.connect(lowpass);
    overtone.connect(lowpass);
    motor.onended = () => { motor.disconnect(); overtone.disconnect(); lowpass.disconnect(); envelope.disconnect(); };
    motor.start(start); overtone.start(start);
    motor.stop(start + duration + .02); overtone.stop(start + duration + .02);
  }

  /** Paint or water running out of a bucket, with the gurgle of it. */
  pour(seconds = 1.2) {
    const c = this.context;
    if (!this.enabled || !c || c.state !== 'running' || this.isDocumentHidden() || !this.sfxGain || this.sfxLevel <= 0) return;
    const samples = Math.ceil(c.sampleRate * seconds), buffer = c.createBuffer(1, samples, c.sampleRate), out = buffer.getChannelData(0);
    let low = 0, band = 0;
    for (let i = 0; i < samples; i++) {
      const t = i / c.sampleRate, cut = .10 + .05 * Math.sin(t * 31 + 2 * Math.sin(t * 13));
      low += cut * (Math.random() * 2 - 1 - low); band += .02 * (low - band);
      out[i] = (low - band) * 1.5 * Math.min(1, t * 12) * Math.min(1, (seconds - t) * 5) * (.75 + .25 * Math.sin(t * 47));
    }
    const source = c.createBufferSource(), gain = c.createGain();
    source.buffer = buffer; gain.gain.value = .30; source.connect(gain).connect(this.sfxGain); source.start();
    source.onended = () => { source.disconnect(); gain.disconnect(); };
  }
  sfx(name: SoundName, voice = 0, pan = 0, strokeDurationSeconds = 1.95) {
    if (!this.enabled || !this.context || this.context.state !== 'running' || this.isDocumentHidden()) return;
    if (name === 'arcadeStroke') {
      this.pusherStroke(voice < 3 ? 'forward' : 'return', voice, strokeDurationSeconds);
      return;
    }
    const timingRise = Number.isFinite(voice) ? Math.min(7, Math.max(0, Math.floor(voice) - 1)) : 0;
    const shift = name === 'arcadeTiming'
      ? 1 + timingRise * .018
      : 1 + ((voice % 7) - 3) * .035;
    const notes: Partial<Record<SoundName, number[]>> = {
      brawlBlock:[350,720],brawlHeavy:[145,100,65],brawlWarning:[660,880,660],
      tap: [540], buy: [420,620,840], coin: [820,1080], arcadeDrop: [220,440,660], arcadeLand: [880,1320], arcadeRattle: [659,988], arcadeTiming: [1175,1568], arcadePayout: [659,784,988,1318], arcadeKeepsake: [784,988,1175,1568], hatch: [280,420,620,920], evolve: [330,440,660,880,1180],
      feed: [380,520], happy: [620,820,980], step: [160], attack: [240,180], skill: [420,680], hurt: [180,130],
      win: [440,554,660,880], lose: [330,260,196], decorate: [360,540], reaction: [620,780,1040],
    };
    const wave: OscillatorType = ['hurt','attack','arcadeDrop'].includes(name) ? 'sawtooth' : ['arcadeLand','arcadeRattle','arcadeTiming','arcadeKeepsake'].includes(name) ? 'sine' : 'triangle';
    const gain = name === 'arcadeDrop' ? .075 : name === 'arcadeLand' ? .055 : name === 'arcadeRattle' ? .032 : name === 'arcadeTiming' ? .045 : name === 'arcadeKeepsake' ? .07 : name === 'arcadePayout' ? .095 : .12;
    (notes[name] || [440]).forEach((frequency, index) => this.tone(frequency * shift,
      ['arcadeLand','arcadeRattle','arcadeTiming'].includes(name) ? .075 : name === 'arcadeKeepsake' ? .14 : .12 + index * .025,
      wave, gain, this.sfxGain,
      index * (name === 'arcadeKeepsake' ? .055 : ['arcadePayout','arcadeLand','arcadeRattle','arcadeTiming'].includes(name) ? .045 : .07), pan));
    if (['attack','skill','hatch','evolve'].includes(name)) this.noise(.07, .035);
    else if (name === 'arcadeDrop') this.noise(.045, .018);
    else if (name === 'arcadeLand') this.noise(.018, .006, this.sfxGain, pan);
    else if (name === 'arcadeRattle') this.noise(.025, .007, this.sfxGain, pan);
    else if (name === 'arcadeKeepsake') this.noise(.06, .009);
  }
}

export const audio = new AudioEngine();
