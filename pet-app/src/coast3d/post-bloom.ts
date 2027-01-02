import * as T from 'three';
import { SEA_VIEW } from './terrain';

/**
 * Lightweight 4-level Dual-Filter Kawase Selective HDR Bloom + Genshin Anime Color Grading.
 * Desktop-only (auto-bypassed on compact/phone/reducedGraphics) so iPad stays ultra-fast while
 * desktop gets authentic luminous cloud rims, water glints, sunset glow, window/lamp haloes,
 * and vibrant warm-highlight / cool-shadow anime split-toning (< 0.7 ms on discrete GPUs).
 */
export class GenshinPost {
  private readonly quadScene = new T.Scene();
  private readonly quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quadGeo: T.BufferGeometry;
  private readonly quadMesh: T.Mesh;

  private sceneRT: T.WebGLRenderTarget;
  private readonly mips: T.WebGLRenderTarget[] = [];
  private readonly upMips: T.WebGLRenderTarget[] = [];

  private readonly brightMat: T.ShaderMaterial;
  private readonly downMat: T.ShaderMaterial;
  private readonly upMat: T.ShaderMaterial;
  private readonly compMat: T.ShaderMaterial;
  /** The world under water is finished in its own shaders (tone and haze as a screen has them): drawn here, then copied. */
  private readonly plainRT: T.WebGLRenderTarget;
  private readonly copyMat: T.ShaderMaterial;

  private width = 0;
  private height = 0;
  private readonly size = new T.Vector2();

  constructor(private readonly renderer: T.WebGLRenderer) {
    // Full-screen triangle (3 vertices, zero diagonal seam).
    this.quadGeo = new T.BufferGeometry();
    this.quadGeo.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quadGeo.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));

    const rtOpts = (msaa = 0): T.RenderTargetOptions => ({
      type: T.HalfFloatType,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      format: T.RGBAFormat,
      depthBuffer: msaa > 0,
      stencilBuffer: false,
      samples: msaa,
    });

    const isWebGL2 = renderer.capabilities.isWebGL2;
    this.sceneRT = new T.WebGLRenderTarget(1, 1, {
      ...rtOpts(isWebGL2 ? 4 : 0),
      depthBuffer: true,
      stencilBuffer: true, // The weave things fade through (fade.ts).
      resolveDepthBuffer: false, // Bloom samples colour only. Keep full multisample depth during the scene pass.
      resolveStencilBuffer: false,
    });

    for (let i = 0; i < 4; i++) {
      this.mips.push(new T.WebGLRenderTarget(1, 1, rtOpts(0)));
      this.upMips.push(new T.WebGLRenderTarget(1, 1, rtOpts(0)));
    }

    const vs = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

    // 1. Selective linear-space bright-pass extraction.
    // NOTE: Three.js WebGLRenderTarget (HalfFloatType, LinearSRGBColorSpace) already stores linear RGB!
    // Never apply pow(2.2) here — keep daylight threshold strictly above diffuse clouds/horizon so clouds
    // stay crisp painterly cream-and-periwinkle while true emissives, lanterns, windows, fireflies & sun glints bloom like silk!
    this.brightMat = new T.ShaderMaterial({
      vertexShader: vs,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tScene: { value: null },
        dusk: SEA_VIEW.dusk,
        dark: SEA_VIEW.dark,
        rain: SEA_VIEW.rain,
      },
      fragmentShader: `
        uniform sampler2D tScene;
        uniform float dusk, dark, rain;
        varying vec2 vUv;
        void main() {
          vec3 lin = max(texture2D(tScene, vUv).rgb, vec3(0.0));
          float luma = dot(lin, vec3(0.2126, 0.7152, 0.0722));
          // Daylight threshold 0.93 sits strictly above diffuse cumulus clouds & horizon mist;
          // dusk & night lower threshold cleanly so glowing windows, lanterns, moon & fireflies bloom softly.
          float thresh = mix(0.935, 0.38, max(dusk * 0.50, dark));
          // Warm golden-amber emissions (windows, lamps, moon, fireflies) bloom softly without triggering blue sky or white clouds.
          float warm = max(0.0, lin.r - lin.b * 1.12) * smoothstep(0.32, 0.75, lin.r);
          float energy = luma + warm * mix(0.14, 0.56, max(dusk * 0.65, dark));
          float knee = 0.22;
          float soft = clamp((energy - thresh + knee) / (2.0 * knee), 0.0, 1.0);
          soft = soft * soft * knee;
          float contrib = max(energy - thresh, soft) / max(energy, 0.0001);
          vec3 outCol = lin * clamp(contrib, 0.0, 1.35) * (1.0 - rain * 0.45);
          gl_FragColor = vec4(min(outCol, vec3(1.8)), 1.0);
        }`,
    });

    // 2. Dual-filter Kawase downsample blur.
    this.downMat = new T.ShaderMaterial({
      vertexShader: vs,
      depthTest: false,
      depthWrite: false,
      uniforms: { tSrc: { value: null }, texel: { value: new T.Vector2() } },
      fragmentShader: `
        uniform sampler2D tSrc;
        uniform vec2 texel;
        varying vec2 vUv;
        void main() {
          vec4 sum = texture2D(tSrc, vUv) * 4.0;
          sum += texture2D(tSrc, vUv - texel);
          sum += texture2D(tSrc, vUv + texel);
          sum += texture2D(tSrc, vUv + vec2(texel.x, -texel.y));
          sum += texture2D(tSrc, vUv - vec2(texel.x, -texel.y));
          gl_FragColor = sum * 0.125;
        }`,
    });

    // 3. Dual-filter Kawase upsample tent blur + level accumulation.
    this.upMat = new T.ShaderMaterial({
      vertexShader: vs,
      depthTest: false,
      depthWrite: false,
      uniforms: { tLow: { value: null }, tHigh: { value: null }, texel: { value: new T.Vector2() }, blend: { value: 0.72 } },
      fragmentShader: `
        uniform sampler2D tLow, tHigh;
        uniform vec2 texel;
        uniform float blend;
        varying vec2 vUv;
        void main() {
          vec2 d = texel * 1.35;
          vec4 acc = texture2D(tLow, vUv + vec2(-d.x * 2.0, 0.0))
                   + texture2D(tLow, vUv + vec2( d.x * 2.0, 0.0))
                   + texture2D(tLow, vUv + vec2(0.0, -d.y * 2.0))
                   + texture2D(tLow, vUv + vec2(0.0,  d.y * 2.0));
          acc += (texture2D(tLow, vUv + vec2(-d.x, -d.y))
                + texture2D(tLow, vUv + vec2( d.x, -d.y))
                + texture2D(tLow, vUv + vec2(-d.x,  d.y))
                + texture2D(tLow, vUv + vec2( d.x,  d.y))) * 2.0;
          gl_FragColor = texture2D(tHigh, vUv) + (acc / 12.0) * blend;
        }`,
    });

    // 4. Final Genshin Anime Composite: true linear-space selective bloom + high-key airy finish + single sRGB output!
    this.compMat = new T.ShaderMaterial({
      vertexShader: vs,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tScene: { value: null },
        tBloom: { value: null },
        dusk: SEA_VIEW.dusk,
        dark: SEA_VIEW.dark,
        rain: SEA_VIEW.rain,
        amount: { value: 1 },
        film: { value: 0 },
      },
      fragmentShader: `
        uniform sampler2D tScene, tBloom;
        uniform float dusk, dark, rain, amount, film;
        varying vec2 vUv;
        // three.js' own ACES curve (tonemapping_pars_fragment), at the exposure the view sets.
        vec3 filmCurve(vec3 c) {
          const mat3 toFilm = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
          const mat3 fromFilm = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
          c = toFilm * (c * ${(renderer.toneMappingExposure / 0.6).toFixed(5)});
          c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
          return clamp(fromFilm * c, 0.0, 1.0);
        }
        void main() {
          // sceneRT holds linear light, not tone-mapped. The map is shown through the film curve alone, as it always
          // was; everywhere else the glow and grading below shape the light.
          vec3 lin = max(texture2D(tScene, vUv).rgb, vec3(0.0));
          if (film > 0.5) { gl_FragColor = vec4(filmCurve(lin), 1.0);
            #include <colorspace_fragment>
            return; }
          vec3 plain = lin;
          vec3 bloom = texture2D(tBloom, vUv).rgb;

          // Refined selective Genshin bloom: feather-light daylight sheen, silky golden glow at dusk/night.
          float bloomAmt = mix(0.095, 0.28, max(dusk * 0.58, dark)) * (1.0 - rain * 0.35);
          vec3 bloomTint = mix(vec3(1.02, 1.00, 0.96), vec3(1.10, 0.92, 0.74), max(dusk * 0.75, dark * 0.65));
          lin += bloom * bloomTint * bloomAmt;

          // Airy high-key Mondstadt/Fontaine shadow lift (prevents dark shadow crush across day, dusk, and night!).
          float lum = dot(lin, vec3(0.2126, 0.7152, 0.0722));
          float shMask = 1.0 - smoothstep(0.01, 0.26, lum);
          vec3 airyLift = mix(vec3(0.014, 0.022, 0.036), vec3(0.028, 0.020, 0.044), dusk);
          airyLift = mix(airyLift, vec3(0.010, 0.018, 0.038), dark);
          lin += airyLift * shMask;

          // Ultra-refined Genshin anime vibrance (+5% max; never clips blues or fries sunset oranges!).
          float maxC = max(lin.r, max(lin.g, lin.b));
          float minC = min(lin.r, min(lin.g, lin.b));
          float sat = (maxC - minC) / max(maxC, 0.001);
          float vib = mix(0.055, 0.025, max(dusk, dark)) * (1.0 - sat * 0.80);
          lin = mix(vec3(lum), lin, 1.0 + vib);

          // Soft highlight shoulder compression so added bloom stays silky.
          lin = lin / (1.0 + max(vec3(0.0), lin - vec3(0.95)) * 0.42);

          // Whisper-soft vignette (barely perceptible).
          vec2 p = vUv * 2.0 - 1.0;
          float vig = 1.0 - dot(p * vec2(0.72, 0.90), p * vec2(0.72, 0.90)) * mix(0.045, 0.10, dark);
          lin *= vig;
          // Partly there while quality changes: the plain scene is what the canvas shows without this pass.
          lin = mix(plain, lin, amount);

          gl_FragColor = vec4(clamp(lin, 0.0, 1.0), 1.0);
          #include <colorspace_fragment>
        }`,
    });

    this.plainRT = new T.WebGLRenderTarget(1, 1, {
      type: T.UnsignedByteType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, colorSpace: T.SRGBColorSpace,
      depthBuffer: true, stencilBuffer: true, samples: 4, resolveDepthBuffer: false, resolveStencilBuffer: false,
    });
    // Marked as an XR target, three.js gives it the screen's own output (see upscale.ts).
    this.plainRT.texture.internalFormat = 'RGBA8';
    (this.plainRT as T.WebGLRenderTarget & { isXRRenderTarget: boolean }).isXRRenderTarget = true;
    this.copyMat = new T.ShaderMaterial({
      vertexShader: vs, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tScene: { value: this.plainRT.texture } },
      fragmentShader: 'uniform sampler2D tScene; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(tScene, vUv).rgb, 1.0); }',
    });

    this.quadMesh = new T.Mesh(this.quadGeo, this.compMat);
    this.quadMesh.frustumCulled = false;
    this.quadScene.add(this.quadMesh);
  }

  private ensureSize() {
    this.renderer.getDrawingBufferSize(this.size);
    const w = Math.max(2, Math.floor(this.size.x));
    const h = Math.max(2, Math.floor(this.size.y));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.sceneRT.setSize(w, h);
    let mw = Math.max(2, w >> 1);
    let mh = Math.max(2, h >> 1);
    for (let i = 0; i < this.mips.length; i++) {
      this.mips[i].setSize(mw, mh);
      this.upMips[i].setSize(mw, mh);
      mw = Math.max(2, mw >> 1);
      mh = Math.max(2, mh >> 1);
    }
  }

  // Rendering to linear HDR selects different shader programs from the canvas. Started here, they are built in the
  // background (KHR_parallel_shader_compile); left for a first draw, they are built there one at a time and hold the page.
  // `plain`: for drawPlain instead.
  compile(root: T.Object3D, camera: T.Camera, targetScene: T.Scene | null = null, plain = false) {
    this.ensureSize();
    const previous = this.renderer.getRenderTarget();
    try {
      this.renderer.setRenderTarget(plain ? this.plainRT : this.sceneRT);
      // Every program is asked for here, before this returns: the target only has to be set while it runs.
      this.renderer.compile(root, camera, targetScene);
    } finally {
      this.renderer.setRenderTarget(previous);
    }
  }

  /** How much of the glow and grading is laid on, 0 to 1: eased by the view when quality changes, never switched. */
  set amount(value: number) { this.compMat.uniforms.amount.value = value; }

  /**
   * Every picture a computer draws goes through here, with the glow or without, so that each material needs one shader
   * and not a second one for drawing straight to the screen (that was half of 902). `film`: the map, which takes the
   * film curve and no glow.
   */
  render(scene: T.Scene, camera: T.Camera, film = false) {
    this.ensureSize();
    const glow = !film && this.compMat.uniforms.amount.value > 0;
    this.compMat.uniforms.film.value = film ? 1 : 0;
    const r = this.renderer;
    const prevAutoClear = r.autoClear;
    r.autoClear = true;

    // 1. Render main 3D scene into MSAA HalfFloat render target.
    r.setRenderTarget(this.sceneRT);
    r.render(scene, camera);

    // Each fullscreen triangle overwrites its target. Keep the scene statistics
    // through the composite instead of reporting only its single triangle.
    const autoReset = r.info.autoReset;
    r.info.autoReset = false;
    r.autoClear = false;
    try {
      if (!glow) { this.composite(null); return; }
      // 2. Selective bright-pass extraction into mip 0 (1/2 res).
      this.brightMat.uniforms.tScene.value = this.sceneRT.texture;
      this.quadMesh.material = this.brightMat;
      r.setRenderTarget(this.mips[0]);
      r.render(this.quadScene, this.quadCam);

      // 3. Downsample pyramid (1/4 -> 1/8 -> 1/16).
      this.quadMesh.material = this.downMat;
      for (let i = 1; i < this.mips.length; i++) {
        const prev = this.mips[i - 1];
        this.downMat.uniforms.tSrc.value = prev.texture;
        this.downMat.uniforms.texel.value.set(1 / prev.width, 1 / prev.height);
        r.setRenderTarget(this.mips[i]);
        r.render(this.quadScene, this.quadCam);
      }

      // 4. Upsample pyramid with tent accumulation back to mip 0.
      this.quadMesh.material = this.upMat;
      let current = this.mips[this.mips.length - 1];
      for (let i = this.mips.length - 2; i >= 0; i--) {
        const high = this.mips[i];
        this.upMat.uniforms.tLow.value = current.texture;
        this.upMat.uniforms.tHigh.value = high.texture;
        this.upMat.uniforms.texel.value.set(1 / current.width, 1 / current.height);
        this.upMat.uniforms.blend.value = i === 0 ? 0.65 : 0.78;
        r.setRenderTarget(this.upMips[i]);
        r.render(this.quadScene, this.quadCam);
        current = this.upMips[i];
      }

      // 5. Final anime composite directly to screen.
      this.composite(current.texture);
    } finally {
      r.info.autoReset = autoReset;
      r.autoClear = prevAutoClear;
    }
  }

  /** Under water: no glow, and the screen's own shaders, which only what is seen there has (view.ts). */
  drawPlain(scene: T.Scene, camera: T.Camera) {
    this.ensureSize();
    const r = this.renderer;
    if (this.plainRT.width !== this.width || this.plainRT.height !== this.height) this.plainRT.setSize(this.width, this.height);
    r.setRenderTarget(this.plainRT);
    r.render(scene, camera);
    const autoReset = r.info.autoReset;
    r.info.autoReset = false;
    try {
      this.quadMesh.material = this.copyMat;
      r.setRenderTarget(null);
      r.render(this.quadScene, this.quadCam);
    } finally { r.info.autoReset = autoReset; }
  }

  private composite(bloom: T.Texture | null) {
    this.compMat.uniforms.tScene.value = this.sceneRT.texture;
    this.compMat.uniforms.tBloom.value = bloom;
    this.quadMesh.material = this.compMat;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.quadScene, this.quadCam);
  }

  dispose() {
    this.sceneRT.dispose();
    this.plainRT.dispose();
    this.copyMat.dispose();
    for (const rt of this.mips) rt.dispose();
    for (const rt of this.upMips) rt.dispose();
    this.quadGeo.dispose();
    this.brightMat.dispose();
    this.downMat.dispose();
    this.upMat.dispose();
    this.compMat.dispose();
  }
}
