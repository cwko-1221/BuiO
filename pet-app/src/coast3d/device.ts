export type DeviceTier = 'phone' | 'tablet' | 'desktop';

/** iPadOS also presents a Macintosh UA in desktop mode. */
export function appleTouchDevice() {
  return /iPad|iPhone|iPod/i.test(navigator.userAgent) ||
    /Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
}

/** What the device is. How much it can draw is a separate matter: see detectDeviceTier. */
function deviceShape(): DeviceTier {
  if (typeof window === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  // Desktop Safari UA and a trackpad are both common on an iPad. Neither a narrow
  // split view nor a fine pointer should opt these devices out of memory limits.
  if (/iPhone|iPod/i.test(ua)) return 'phone';
  if (appleTouchDevice()) return 'tablet';
  if (/Android.*Mobile|Mobile Safari/i.test(ua)) return 'phone';
  const coarsePrimary = matchMedia('(pointer: coarse)').matches;
  const finePrimary = matchMedia('(pointer: fine)').matches && matchMedia('(hover: hover)').matches;
  const shortScreen = Math.min(window.screen?.width || 9999, window.screen?.height || 9999);
  const shortView = Math.min(window.innerWidth || 9999, window.innerHeight || 9999);
  const shortSide = Math.min(shortScreen, shortView);
  if ((coarsePrimary || /Android/i.test(ua)) && shortSide < 600) return 'phone';
  if (/Android/i.test(ua) || (coarsePrimary && !finePrimary)) return 'tablet';
  return 'desktop';
}

/** Graphics built into the processor, or none at all: what most school computers have. */
const BUILT_IN = /swiftshader|llvmpipe|softpipe|software|basic render|mali|adreno|powervr|videocore|uhd graphics|hd graphics|iris|intel\(r\) graphics|radeon\(tm\) graphics|radeon graphics|vega \d+ graphics|radeon\(tm\) r\d graphics|geforce (gt |mx|9\d\dm|8\d\dm|[2-7]\d0m?\b)/i;
/** Cards known to manage the full town. Asleep to save power, even these can fail a short trial, so go by the name. */
const CAPABLE = /rtx|gtx (9[6-8]0(?!m)|10[5-8]0|16[56]0)|radeon rx|radeon pro|arc\(tm\)|apple m\d|quadro p[2-6]\d{3}/i;
/** A card that needs longer than this for the trial sum would struggle with the full town. */
const SLOW_MS = 2.2;

/** Time a fixed piece of shading, over and over until the card has woken from its idle speed; the best round counts. */
function trial(gl: WebGL2RenderingContext) {
  const program = gl.createProgram()!;
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, '#version 300 es\nvoid main(){gl_Position=vec4(vec2(gl_VertexID%2,gl_VertexID/2)*4.-1.,0.,1.);}'],
    [gl.FRAGMENT_SHADER, `#version 300 es
      precision highp float; uniform float seed; out vec4 colour;
      void main(){vec4 v=vec4(gl_FragCoord.xy*.013,seed,1.);for(int i=0;i<160;i++)v=fract(v.yzwx*1.37+v*v.wxyz*.73+.11);colour=v;}`],
  ] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return Infinity;
  gl.useProgram(program); gl.viewport(0, 0, 1024, 1024);
  const seed = gl.getUniformLocation(program, 'seed'), pixel = new Uint8Array(4), begin = performance.now();
  let best = Infinity;
  for (let round = 0; round < 400; round++) {
    const from = performance.now();
    gl.uniform1f(seed, round * .37); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    if (round) best = Math.min(best, performance.now() - from);
    if (best <= SLOW_MS || performance.now() - begin > 450) break;
  }
  return best;
}

let weak: boolean | undefined;
export const graphicsTrial: { renderer: string; ms: number } = { renderer: '', ms: 0 };
/** Software drivers can accept an entire trial at 60 Hz, then block for seconds
 * while working through the queue. Don't submit a calibration burst to them. */
export function softwareGraphics(gl: WebGLRenderingContext | WebGL2RenderingContext) {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  return /swiftshader|llvmpipe|softpipe|software rasterizer|basic render driver/i.test(String(name));
}
/**
 * A computer can look like a desktop and draw like an old tablet. Judge the card, not the mouse. When in doubt the
 * answer is "weak": the light town looks nearly the same, while the full one on a weak card stutters.
 * `?graphics=lite` and `?graphics=full` settle it by hand, so that a fast machine can show what pupils get.
 */
function weakGraphics(): boolean {
  if (weak !== undefined) return weak;
  const asked = new URLSearchParams(location.search).get('graphics');
  if (asked === 'lite' || asked === 'full') return weak = asked === 'lite';
  if ((navigator.hardwareConcurrency || 8) <= 4) return weak = true;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1024;
  let gl: WebGL2RenderingContext | null = null;
  try {
    gl = canvas.getContext('webgl2', { antialias: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) return weak = true;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    graphicsTrial.renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
    weak = !CAPABLE.test(graphicsTrial.renderer)
      && (BUILT_IN.test(graphicsTrial.renderer) || (graphicsTrial.ms = trial(gl)) > SLOW_MS);
  } catch { weak = true; }
  finally { gl?.getExtension('WEBGL_lose_context')?.loseContext(); }
  return weak;
}

/** How richly to draw: a weak computer gets the tablet's town. */
export function detectDeviceTier(): DeviceTier {
  const shape = deviceShape();
  return shape === 'desktop' && typeof window !== 'undefined' && weakGraphics() ? 'tablet' : shape;
}
/** A weak computer has a tablet's card but an ordinary screen: pixels are larger, so it needs more of them. */
export function wideScreen() { return deviceShape() === 'desktop'; }
