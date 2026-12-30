// Decode on first use. Share buffers across visits, never share a live source.
export type MusicTrack = 'cottage' | 'moonbay' | 'reef' | 'sky' | 'snow' | 'harbour' | 'future';
export type FieldTrack = 'surf' | 'cascade' | 'submerged' | 'alpine' | 'rain';
type Track = MusicTrack | FieldTrack;
const buffers = new Map<Track, Promise<AudioBuffer>>();
function load(track: Track, context: AudioContext) {
  let pending = buffers.get(track);
  if (pending) { buffers.delete(track); buffers.set(track,pending); }
  if (!pending) {
    pending = fetch('/shared/art/sound/' + track + '.mp3').then(response => {
      if (!response.ok) throw new Error('Sound unavailable');
      return response.arrayBuffer();
    }).then(bytes => context.decodeAudioData(bytes));
    buffers.set(track, pending);
    // Keep only a small working set on tablets. Playing sources retain their own buffer.
    if (buffers.size > 3) buffers.delete(buffers.keys().next().value!);
    pending.catch(() => { if (buffers.get(track) === pending) buffers.delete(track); });
  }
  return pending;
}
export class Recording {
  private request?: Track;
  private source?: AudioBufferSourceNode;
  private gain?: GainNode;
  private level = 0;
  private ticket = 0;

  start(track: Track, context: AudioContext, destination: GainNode, level: number, ready?: () => void, failed?: () => void) {
    this.volume(level);
    if (this.request === track) return;
    this.stop();
    this.request = track;
    const ticket = this.ticket;
    load(track, context).then(buffer => {
      if (ticket !== this.ticket || context.state === 'closed') return;
      const source = this.source = context.createBufferSource();
      const gain = this.gain = context.createGain();
      source.buffer = buffer;
      source.loop = true;
      source.connect(gain).connect(destination);
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(this.level, context.currentTime, .42);
      source.onended = () => { source.disconnect(); gain.disconnect(); };
      source.start();
      ready?.();
    }).catch(() => { if (ticket === this.ticket) failed?.(); });
  }
  volume(value: number) {
    if (value === this.level) return;
    this.level = value;
    if (this.gain) this.gain.gain.setTargetAtTime(value, this.gain.context.currentTime, .55);
  }
  stop() {
    this.ticket++;
    this.request = undefined;
    if (this.source && this.gain) {
      const now = this.source.context.currentTime;
      this.gain.gain.setTargetAtTime(0, now, .18);
      this.source.stop(now + 1.3);
    }
    this.source = this.gain = undefined;
  }
}
