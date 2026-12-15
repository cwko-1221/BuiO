import * as T from 'three';
import { detectDeviceTier } from './device';
import { SEA_VIEW } from './terrain';

function hash2(ix: number, iy: number, period: number, seed: number) {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function tileableNoise(u: number, v: number, period: number, seed: number) {
  const fx = u * period, fy = v * period;
  const ix = Math.floor(fx), iy = Math.floor(fy);
  const tx = fx - ix, ty = fy - iy;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const a = hash2(ix, iy, period, seed);
  const b = hash2(ix + 1, iy, period, seed);
  const c = hash2(ix, iy + 1, period, seed);
  const d = hash2(ix + 1, iy + 1, period, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/** Tileable inverted Worley cellular billow noise (classic AAA Perlin-Worley cauliflower cloud puffs!). */
function tileableWorleyBillow(u: number, v: number, cells: number, seed: number) {
  const fx = u * cells, fy = v * cells;
  const ix = Math.floor(fx), iy = Math.floor(fy);
  let minD2 = 9.0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx, cy = iy + dy;
      const px = cx + 0.15 + 0.70 * hash2(cx, cy, cells, seed);
      const py = cy + 0.15 + 0.70 * hash2(cx, cy, cells, seed + 19.3);
      const ddx = fx - px, ddy = fy - py;
      const d2 = ddx * ddx + ddy * ddy;
      if (d2 < minD2) minD2 = d2;
    }
  }
  return Math.max(0, 1 - Math.sqrt(minD2) * 1.12);
}

/** Seamless 256x256 AAA Perlin-Worley cloud atlas:
 *  R = macro Perlin-Worley cumulus lobes,
 *  G = medium cauliflower Worley billows,
 *  B = crisp high-frequency puff erosion,
 *  A = delicate high-altitude cirrus wisps.
 */
function createCloudNoiseTexture(size = 256) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // R: Macro Perlin-Worley cumulus coverage & plump cloud domes
      const perlin =
        tileableNoise(u, v, 3, 1.3) * 0.54 +
        tileableNoise(u, v, 6, 5.7) * 0.30 +
        tileableNoise(u, v, 12, 11.9) * 0.16;
      const worleyMacro =
        tileableWorleyBillow(u, v, 4, 21.1) * 0.65 +
        tileableWorleyBillow(u, v, 8, 37.7) * 0.35;
      const r = perlin * 0.56 + worleyMacro * 0.44;

      // G: Crisp Worley cauliflower puff domes
      const g =
        tileableWorleyBillow(u, v, 7, 51.3) * 0.58 +
        tileableWorleyBillow(u, v, 14, 67.9) * 0.42;

      // B: Fine crisp edge detail for sunlit cumulus rims
      const b =
        tileableWorleyBillow(u, v, 16, 83.1) * 0.55 +
        tileableNoise(u, v, 32, 97.5) * 0.45;

      // A: Stretched delicate cirrus wisps
      const warpU = u + (tileableNoise(u, v, 3, 109.1) - 0.5) * 0.18;
      const warpV = v + (tileableNoise(u, v, 3, 127.7) - 0.5) * 0.08;
      const cirrus =
        tileableNoise(warpU, warpV * 2.4, 5, 139.3) * 0.62 +
        tileableNoise(warpU * 1.5, warpV * 3.8, 12, 151.9) * 0.38;

      const idx = (y * size + x) * 4;
      data[idx] = Math.round(Math.min(1, Math.max(0, r)) * 255);
      data[idx + 1] = Math.round(Math.min(1, Math.max(0, g)) * 255);
      data[idx + 2] = Math.round(Math.min(1, Math.max(0, b)) * 255);
      data[idx + 3] = Math.round(Math.min(1, Math.max(0, cirrus)) * 255);
    }
  }
  const tex = new T.DataTexture(data, size, size, T.RGBAFormat);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export function createSkyDome() {
  const clock = { value: 0 };
  const uReflect = { value: 0 };
  const tier = detectDeviceTier();
  const compactSky = tier !== 'desktop';
  const cloudSteps = compactSky ? 3 : 5;
  const noiseTex = createCloudNoiseTexture(256);

  const material = new T.ShaderMaterial({
    uniforms: {
      clock,
      uReflect,
      dusk: SEA_VIEW.dusk, rain: SEA_VIEW.rain, dark: SEA_VIEW.dark,
      tNoise: { value: noiseTex },
    },
    side: T.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        // At the very back, so that the clouds are only worked out where nothing stands in front.
        gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww;
      }`,
    fragmentShader: `
      uniform float clock;
      uniform float uReflect;
      uniform float dark,dusk,rain;
      uniform sampler2D tNoise;
      varying vec3 vDir;

      // Project view ray onto a curved planetary shell at altitude H above the island
      vec2 shellProject(vec3 dir, float H) {
        float R = 22.0;
        float t = -R * dir.y + sqrt(R * R * dir.y * dir.y + 2.0 * R * H + H * H);
        return dir.xz * t;
      }

      // 3D sculpted Nubis / Perlin-Worley cumulus density with exact macro early-out (skips detail fetches on clear blue sky)
      float sampleCumulus(vec2 uv, float h, float t) {
        vec2 wind = vec2(t * 0.0038, -t * 0.0015);
        float heightProfile = smoothstep(0.0, 0.16, h) * (1.0 - smoothstep(0.52, 1.0, h) * 0.68);
        float threshold = 0.423 + h * 0.094 - rain*.092;
        vec4 sBase = texture2D(tNoise, uv * 0.28 + wind);
        float macroCoverage = (sBase.r * 0.66 + sBase.g * 0.34) * heightProfile;
        if (macroCoverage <= threshold) return 0.0;
        vec4 sBill = texture2D(tNoise, uv * 0.68 - wind * 1.15 + vec2(0.31, 0.17) + h * vec2(0.08, -0.05));
        ${compactSky
          ? 'float billowErosion = (1.0 - (sBill.g * 0.72 + sBill.b * 0.28)) * (0.15 + 0.13 * h);'
          : `vec4 sFine = texture2D(tNoise, uv * 1.45 + wind * 1.65 + vec2(0.67, 0.43));
        float billowErosion = (1.0 - (sBill.g * 0.65 + sFine.b * 0.35)) * (0.15 + 0.13 * h);`}
        float shape = macroCoverage - billowErosion;
        return smoothstep(threshold, threshold + 0.047, shape);
      }

      // Fast 1-tap macro density for soft directional sun self-shadowing
      float sampleCumulusShadow(vec2 uv, float h, float t) {
        vec2 wind = vec2(t * 0.0038, -t * 0.0015);
        float heightProfile = smoothstep(0.0, 0.16, h) * (1.0 - smoothstep(0.52, 1.0, h) * 0.68);
        vec4 sBase = texture2D(tNoise, uv * 0.28 + wind);
        float macroCoverage = (sBase.r * 0.66 + sBase.g * 0.34) * heightProfile;
        float threshold = 0.447 + h * 0.098 - rain*.092;
        return smoothstep(threshold, threshold + 0.12, macroCoverage);
      }

      void main() {
        vec3 dir = normalize(vDir);
        float y = max(dir.y, 0.0);
        // Align sun with scene DirectionalLight; drops toward the horizon during golden-hour dusk.
        vec3 sunDir = normalize(vec3(-.63, mix(.73, .22, dusk), .295));
        float sunCos = max(dot(dir, sunDir), 0.0);

        // Bright luminous horizon fading to rich Mondstadt/Fontaine azure zenith.
        vec3 horizonLin = vec3(.74, 1.06, 1.48);
        vec3 midSkyLin  = vec3(.055, .40, 1.24);
        vec3 zenithLin  = vec3(.022, .115, .60);

        vec3 sky = mix(horizonLin, midSkyLin, smoothstep(-.045, .20, y));
        sky = mix(sky, zenithLin, smoothstep(.14, .66, y));

        // Warm golden Mie solar scatter + crisp sunlit halo.
        float horizonGlow = pow(sunCos, 2.5) * (1.0 - smoothstep(0.0, 0.42, y));
        sky += vec3(0.36, 0.25, 0.12) * horizonGlow * 0.56;
        float sunHalo = pow(sunCos, 9.0) * 0.28 + pow(sunCos, 80.0) * 0.62;
        float sunDisc = smoothstep(0.9984, 0.9994, sunCos);
        sky += vec3(1.05, 0.94, 0.72) * sunHalo + vec3(1.55, 1.42, 1.12) * sunDisc;

        // Track cloud opacity so stars shine only through clear night sky.
        float cloudMask = 0.0;
        float cloudLitVal = 0.0;

        // 2. High-altitude cirrus wisps + adaptive 3D Volumetric Cumulus Cloud Deck
        if (dir.y > 0.015) {
          bool reflectPass = uReflect > 0.5;
          if (!reflectPass) {
            vec2 cirrusP = shellProject(dir, 2.25) * 0.055 + vec2(clock * 0.0014, -clock * 0.0005);
            float c1 = texture2D(tNoise, cirrusP).a;
            float c2 = texture2D(tNoise, cirrusP * 2.1 + vec2(0.41, 0.19)).a;
            float cirrus = smoothstep(0.64, 0.92, c1 * 0.65 + c2 * 0.45) * smoothstep(0.08, 0.32, y) * 0.14;
            sky = mix(sky, mix(vec3(0.88, 0.95, 1.04), vec3(1.05, 0.98, 0.88), pow(sunCos, 2.0)), cirrus);
          }

          vec3 accumLight = vec3(0.0);
          float transmittance = 1.0;
          vec2 sunOff = normalize(sunDir.xz + vec2(0.0001)) * 0.26;
          float hg = pow(sunCos, 6.0) * 0.62 + pow(sunCos, 2.0) * 0.15;
          float denom = reflectPass ? 3.0 : float(${cloudSteps});
          float alphaGain = reflectPass ? 0.92 : (0.72 * 8.0 / float(${cloudSteps}));

          for (int i = 0; i < ${cloudSteps}; i++) {
            if (reflectPass && i >= 3) break;
            float h = (float(i) + 0.5) / denom;
            float alt = mix(0.86, 1.92, h);
            vec2 uv = shellProject(dir, alt) * 0.29;
            float d = sampleCumulus(uv, h, clock);
            if (d > 0.005) {
              float dSun = sampleCumulusShadow(uv + sunOff, min(0.98, h + 0.20), clock);
              float sunTrans = exp(-dSun * 2.25);
              float heightLit = smoothstep(0.04, 0.84, h);
              float lit = clamp(sunTrans * (0.46 + 0.54 * heightLit) + heightLit * 0.24, 0.0, 1.0);

              // Luminous anime cumulus palette: soft sky-periwinkle bellies, creamy-gold crowns.
              vec3 bellyCol = mix(vec3(0.32, 0.50, 0.78), vec3(0.44, 0.62, 0.88), smoothstep(0.0, 0.38, y));
              vec3 midCloud = vec3(0.92, 1.12, 1.48);
              vec3 crownCol = vec3(2.22, 2.14, 1.96);
              float crest = texture2D(tNoise, uv * 0.71 + vec2(0.12, -0.28) + clock * 0.0009).g;
              float facets = lit + 0.22 * (crest - 0.46) + 0.09 * (1.0 - d);
              vec3 sampleCol = mix(bellyCol, midCloud, smoothstep(0.24, 0.52, facets));
              sampleCol = mix(sampleCol, crownCol, smoothstep(0.50, 0.76, facets));
              sampleCol += vec3(1.12, 0.98, 0.78) * hg * sunTrans * (1.0 - d * 0.36);

              float stepAlpha = clamp(d * alphaGain, 0.0, 0.95);
              accumLight += transmittance * sampleCol * stepAlpha;
              cloudLitVal += transmittance * facets * stepAlpha;
              transmittance *= (1.0 - stepAlpha);
              if (transmittance < 0.03) break;
            }
          }

          float cloudAlpha = 1.0 - transmittance;
          if (cloudAlpha > 0.002) {
            vec3 cloudRgb = accumLight / max(cloudAlpha, 0.001);
            cloudLitVal /= max(cloudAlpha, 0.001);
            float horizonFade = smoothstep(0.015, 0.16, y);
            cloudRgb = mix(horizonLin * 1.04, cloudRgb, 0.36 + 0.64 * horizonFade);
            cloudMask = smoothstep(.03, .90, cloudAlpha) * horizonFade;
            sky = mix(sky, cloudRgb, cloudMask);
          }
        } else {
          sky = mix(horizonLin, vec3(0.32, 0.56, 0.58), (1.0 - smoothstep(-0.25, 0.0, dir.y)));
        }

        if (dusk > 0.001) {
          // Dramatic Genshin golden-hour dusk: blazing amber horizon -> peach-coral -> twilight violet zenith.
          vec3 dHoriz = vec3(2.05, 0.76, 0.34);
          vec3 dMid   = vec3(1.18, 0.42, 0.46);
          vec3 dZen   = vec3(0.14, 0.11, 0.36);
          vec3 sunsetSky = mix(dHoriz, dMid, smoothstep(-0.04, 0.20, y));
          sunsetSky = mix(sunsetSky, dZen, smoothstep(0.16, 0.62, y));
          sunsetSky += vec3(2.2, 0.96, 0.32) * pow(sunCos, 4.5) * (1.0 - smoothstep(0.0, 0.55, y));
          sunsetSky += vec3(2.8, 1.75, 0.75) * pow(sunCos, 48.0);
          // Rim-lit golden clouds over soft rose-violet cloud bellies.
          vec3 duskCloudBelly = mix(vec3(0.36, 0.23, 0.48), vec3(0.86, 0.42, 0.48), smoothstep(0.15, 0.65, cloudLitVal));
          vec3 duskCloudRim = vec3(2.45, 1.28, 0.58) * (0.62 + 0.55 * pow(sunCos, 2.0));
          vec3 duskCloud = mix(duskCloudBelly, duskCloudRim, smoothstep(0.45, 0.78, cloudLitVal));
          sunsetSky = mix(sunsetSky, duskCloud, cloudMask);
          sky = mix(sky, sunsetSky, dusk);
        }

        if (rain > 0.001) {
          float overcast = dot(sky, vec3(0.27, 0.51, 0.22));
          sky = mix(sky, vec3(0.24, 0.34, 0.52) * (0.42 + 0.72 * overcast), rain);
        }

        if (dark > 0.002) {
          // Enchanting starry Genshin night: deep sapphire zenith, glowing horizon, Milky Way + twinkling stars + silver moon halo.
          vec3 nHoriz = vec3(0.036, 0.072, 0.175);
          vec3 nMid   = vec3(0.012, 0.028, 0.095);
          vec3 nZen   = vec3(0.005, 0.010, 0.044);
          vec3 night = mix(nHoriz, nMid, smoothstep(-0.02, 0.24, y));
          night = mix(night, nZen, smoothstep(0.22, 0.72, y));

          // Soft silvery-cyan moon aura high in the northern sky.
          vec3 moonDir = normalize(vec3(0.28, 0.46, -0.84));
          float moonCos = max(dot(dir, moonDir), 0.0);
          night += vec3(0.14, 0.24, 0.44) * pow(moonCos, 6.0) + vec3(0.55, 0.74, 1.05) * pow(moonCos, 64.0) + vec3(1.6, 1.8, 2.1) * smoothstep(0.9986, 0.9994, moonCos);

          // Delicate diagonal Milky Way stardust ribbon.
          float galactic = exp(-pow(dot(dir, normalize(vec3(0.62, -0.35, 0.70))) * 3.4, 2.0)) * smoothstep(0.06, 0.32, y);
          vec2 mwUv = vec2(atan(dir.z, dir.x) * 1.1, dir.y * 2.8);
          float mwNoise = texture2D(tNoise, mwUv * 0.45).r * texture2D(tNoise, mwUv * 1.15 + vec2(0.3, 0.7)).g;
          night += vec3(0.08, 0.14, 0.28) * galactic * (0.45 + 1.1 * mwNoise) * (1.0 - cloudMask * 0.85);

          // Procedural multi-scale twinkling starfield (visible in clear gaps between night clouds).
          float clearSky = (1.0 - cloudMask * 0.92) * smoothstep(0.03, 0.18, y);
          if (clearSky > 0.02) {
            vec2 skyUv = vec2(atan(dir.z, dir.x) / 6.283185 + 0.5, asin(clamp(dir.y, -1.0, 1.0)) / 3.141592 + 0.5);
            // Bright anchor stars + fine stardust layer.
            for (int layer = 0; layer < 2; layer++) {
              float scale = layer == 0 ? 115.0 : 210.0;
              vec2 g = skyUv * vec2(scale * 2.0, scale);
              vec2 id = floor(g);
              vec2 f = fract(g) - 0.5;
              float h1 = fract(sin(dot(id, vec2(127.1, 311.7)) + float(layer) * 43.0) * 43758.5453);
              float h2 = fract(sin(dot(id, vec2(269.5, 183.3)) + float(layer) * 19.0) * 43758.5453);
              float thresh = layer == 0 ? 0.968 : 0.955;
              if (h1 > thresh) {
                vec2 starPos = (vec2(h2, fract(h1 * 37.3)) - 0.5) * 0.62;
                float dStar = length(f - starPos);
                float core = smoothstep(layer == 0 ? 0.17 : 0.13, 0.0, dStar);
                float twinkle = 0.62 + 0.38 * sin(clock * (1.8 + h2 * 2.6) + h1 * 62.8);
                vec3 sCol = mix(vec3(0.75, 0.88, 1.15), vec3(1.15, 0.96, 0.72), fract(h2 * 13.7));
                night += sCol * core * twinkle * (layer == 0 ? 1.55 : 0.82) * clearSky;
              }
            }
          }

          // Moonlit silver-rimmed indigo night clouds.
          vec3 nCloudBelly = vec3(0.022, 0.044, 0.115);
          vec3 nCloudRim   = vec3(0.11, 0.19, 0.36) + vec3(0.16, 0.25, 0.42) * pow(moonCos, 3.0);
          vec3 nCloud = mix(nCloudBelly, nCloudRim, smoothstep(0.35, 0.78, cloudLitVal));
          night = mix(night, nCloud, cloudMask * 0.84);
          sky = mix(sky, night, dark);
        }

        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

  const geometry = new T.SphereGeometry(440, 20, 12);
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'moonbay-sky-dome';
  mesh.renderOrder = 10;
  mesh.frustumCulled = false;

  return {
    mesh,
    clock,
    setReflectMode(active: boolean) {
      uReflect.value = active ? 1 : 0;
    },
    release() {
      geometry.dispose();
      material.dispose();
      noiseTex.dispose();
    },
  };
}
