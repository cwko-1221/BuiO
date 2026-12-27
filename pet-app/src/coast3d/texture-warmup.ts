import type { Texture, WebGLRenderer } from 'three';

/** A downloaded <img> can still cost an entire frame (or several) to decode
 * inside texImage2D. Start one decode at a time. Never upload from a promise
 * callback, which could run during a map, a context loss or after departure. */
export class TextureWarmup {
  private readonly queue = new Map<Texture, 'new' | 'decoding' | 'ready'>();
  private readonly forget = ({target}: {target: Texture}) => {
    target.removeEventListener('dispose', this.forget);
    this.queue.delete(target);
  };

  constructor(private readonly warmed: WeakSet<Texture>) {}

  add(texture: Texture) {
    if (!texture.image || texture.isRenderTargetTexture || !texture.source.dataReady ||
        this.warmed.has(texture) || this.queue.has(texture)) return;
    this.queue.set(texture, 'new');
    texture.addEventListener('dispose', this.forget);
  }

  /** Called at the end of a normal frame. The first draw of a visible model
   * may have uploaded the image while it waited. Skip those, with a bounded
   * amount of bookkeeping and at most one new upload per frame. */
  step(renderer: WebGLRenderer) {
    if (!this.queue.size) return;
    let checked = 0;
    for (const [texture, state] of this.queue) {
      if (++checked > 16) return;
      const image = texture.image as HTMLImageElement | undefined;
      const props = renderer.properties.get(texture) as { __version?: number };
      if (!image || !texture.source.dataReady || this.warmed.has(texture) ||
          (texture.version > 0 && texture.version === props.__version)) {
        this.forget({target: texture});
        continue;
      }
      if (state === 'decoding') return;
      if (state === 'new' && typeof image.decode === 'function') {
        this.queue.set(texture, 'decoding');
        const ready = () => {
          if (this.queue.has(texture)) this.queue.set(texture, 'ready');
        };
        void image.decode().then(ready, ready);
        return;
      }
      this.forget({target: texture});
      renderer.initTexture(texture);
      this.warmed.add(texture);
      return;
    }
  }

  clear() {
    for (const texture of this.queue.keys()) this.forget({target: texture});
  }
}
