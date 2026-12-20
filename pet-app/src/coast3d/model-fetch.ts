import type { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export type ModelFetch = (loader: GLTFLoader, url: string) => Promise<GLTF>;

/** Keep a failed download distinct from malformed assets and renderer failures. */
export class ModelDownloadError extends Error {}

function checkAbort(signal: AbortSignal) {
  if (signal.aborted) throw signal.reason ?? new DOMException("Aborted", "AbortError");
}

function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    checkAbort(signal);
    const abort = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => { signal.removeEventListener("abort", abort); resolve(); }, ms);
    signal.addEventListener("abort", abort, { once: true });
  });
}

async function fetchModel(url: string, signal: AbortSignal) {
  for (let attempt = 0; ; attempt++) {
    checkAbort(signal);
    const request = new AbortController();
    const abort = () => request.abort(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(() => request.abort(), 15000);
    try {
      const response = await fetch(url, { signal: request.signal });
      if (response.ok) return await response.arrayBuffer();
      void response.body?.cancel().catch(() => {});
      if (attempt === 1 || (response.status < 500 && ![408, 429].includes(response.status))) return Promise.reject(Error("Model download failed (" + response.status + "): " + url));
    } catch (error) {
      checkAbort(signal);
      if (attempt === 1) throw error;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
    }
    await pause(700 + Math.random() * 600, signal);
  }
}

// One queue covers the walker, scenery and residents. Leaving the town aborts queued and active downloads.
export function createModelFetch(controller: AbortController, concurrency: number, { failFast = true, compact = false } = {}): ModelFetch {
  const { signal } = controller;
  const lanes = Array.from({ length: concurrency }, () => Promise.resolve());
  let next = 0;
  return (loader, url) => {
    const lane = next++ % lanes.length;
    const model = lanes[lane].then(async () => {
      const resource = new URL(url, location.href);
      if (resource.origin === location.origin && /^\/pet\/assets\/[^/]+\.glb$/.test(resource.pathname)) {
        // The full ones are asked for by a name of their own too: the network in front of the school's server had kept an
        // unpacked copy of some of them under the plain address, three times the size, for a year.
        resource.searchParams.set('quality', compact ? 'compact-v1' : 'full-v2');
      }
      const bytes = await fetchModel(resource.href, signal).catch(error => {
        checkAbort(signal);
        throw new ModelDownloadError(String(error));
      });
      checkAbort(signal);
      return loader.parseAsync(bytes, new URL(".", resource).href);
    }).catch(error => {
      if (failFast && !signal.aborted) controller.abort(error);
      throw error;
    });
    lanes[lane] = model.then(() => {}, () => {});
    return model;
  };
}
