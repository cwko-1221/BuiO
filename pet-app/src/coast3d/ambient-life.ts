import * as T from 'three';
import { SEA_VIEW } from './terrain';
import { cottagePlots, moonPlacement, objects } from './assets';
import { terrain } from './island';

type Clock = { value: number };

function rng(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/**
 * 1. Soaring Coastal Seagulls (1 lightweight InstancedMesh draw call).
 * Gracefully flap & glide in sweeping thermal circles above Moonbay bay, marina, and lighthouse.
 */
export function createSeagulls(clock: Clock, compact: boolean) {
  const count = compact ? 10 : 18;
  // Sculpted stylized seagull silhouette: tapered body + swept hinged wings (x-distance drives wing flap).
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new T.Color();
  const pt = (x: number, y: number, z: number, hex: number) => {
    pos.push(x, y, z);
    c.setHex(hex);
    col.push(c.r, c.g, c.b);
    return pos.length / 3 - 1;
  };
  // Body diamond
  const nose = pt(0, 0.02, 0.36, 0xf2a644);
  const chest = pt(0, -0.04, 0.10, 0xffffff);
  const back = pt(0, 0.07, 0.04, 0xf4f7fc);
  const tailL = pt(-0.11, 0.02, -0.34, 0xdfe6f0);
  const tailR = pt(0.11, 0.02, -0.34, 0xdfe6f0);
  const lRoot = pt(-0.08, 0.03, 0.06, 0xf8fbff);
  const rRoot = pt(0.08, 0.03, 0.06, 0xf8fbff);
  idx.push(nose, chest, lRoot, nose, rRoot, chest, nose, back, rRoot, nose, lRoot, back);
  idx.push(back, tailL, lRoot, back, rRoot, tailR, back, tailR, tailL, chest, tailL, tailR);
  // Swept left & right wings (inner white + outer slate-grey tips)
  for (const s of [-1, 1]) {
    const root = s < 0 ? lRoot : rRoot;
    const midF = pt(s * 0.44, 0.06, 0.12, 0xf4f8ff);
    const midB = pt(s * 0.40, 0.03, -0.10, 0xd8e2ee);
    const tip = pt(s * 0.88, -0.02, -0.14, 0x5c6e85);
    const tail = s < 0 ? tailL : tailR;
    if (s < 0) idx.push(root, midF, midB, root, midB, tail, midF, tip, midB);
    else idx.push(root, midB, midF, root, tail, midB, midF, midB, tip);
  }

  const geo = new T.InstancedBufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  // Per-bird orbit center, radius, altitude, speed, phase.
  const centers: readonly [number, number, number, number][] = [
    [122, 92, 34, 24],
    [198, 96, 26, 20],
    [66, 118, 28, 22],
    [148, 232, 30, 26],
    [172, 48, 22, 28],
  ];
  const random = rng(3109);
  const orbitA = new Float32Array(count * 4); // cx, cz, radius, alt
  const orbitB = new Float32Array(count * 4); // speed, phase, scale, flapPhase
  for (let i = 0; i < count; i++) {
    const [cx, cz, r, h] = centers[i % centers.length];
    orbitA.set([cx + (random() - 0.5) * 18, cz + (random() - 0.5) * 18, r * (0.72 + random() * 0.55), h + random() * 14], i * 4);
    const dir = i % 2 ? 1 : -1;
    orbitB.set([dir * (0.14 + random() * 0.11), random() * 6.283, 0.92 + random() * 0.42, random() * 6.283], i * 4);
  }
  geo.setAttribute('orbitA', new T.InstancedBufferAttribute(orbitA, 4));
  geo.setAttribute('orbitB', new T.InstancedBufferAttribute(orbitB, 4));
  geo.instanceCount = count;

  const mat = new T.ShaderMaterial({
    uniforms: { clock, dusk: SEA_VIEW.dusk, dark: SEA_VIEW.dark, rain: SEA_VIEW.rain },
    side: T.DoubleSide,
    vertexShader: `
      attribute vec4 orbitA, orbitB;
      attribute vec3 color;
      uniform float clock;
      varying vec3 vCol;
      varying float vLit;
      void main() {
        float ang = orbitB.y + clock * orbitB.x;
        float ca = cos(ang), sa = sin(ang);
        float bob = sin(ang * 2.0 + orbitB.w) * 1.4;
        vec3 center = vec3(orbitA.x + ca * orbitA.z, orbitA.w + bob, orbitA.y + sa * orbitA.z);
        // Glide periodically, then flap briskly — authentic coastal gull rhythm!
        float glideMask = smoothstep(-0.15, 0.55, sin(clock * 0.55 + orbitB.w));
        float flap = sin(clock * 7.8 + orbitB.w * 2.1) * glideMask * 0.34 - (1.0 - glideMask) * 0.08;
        vec3 p = position * orbitB.z;
        float span = abs(position.x);
        p.y += flap * span * span * 1.55;
        // Bank gracefully into the turn.
        float bank = -sign(orbitB.x) * 0.28;
        float cb = cos(bank), sb = sin(bank);
        p.xy = vec2(p.x * cb - p.y * sb, p.x * sb + p.y * cb);
        // Align nose (+Z) with orbit tangent.
        vec2 fwd = normalize(vec2(-sa * sign(orbitB.x), ca * sign(orbitB.x)));
        vec2 right = vec2(fwd.y, -fwd.x);
        vec3 world = center + vec3(right.x * p.x + fwd.x * p.z, p.y, right.y * p.x + fwd.y * p.z);
        vCol = color;
        vLit = 0.65 + 0.35 * smoothstep(-0.2, 0.6, normal.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }`,
    fragmentShader: `
      uniform float dusk, dark, rain;
      varying vec3 vCol;
      varying float vLit;
      void main() {
        vec3 dayC = vCol * mix(vec3(0.76, 0.86, 1.05), vec3(1.18, 1.12, 1.02), vLit);
        vec3 duskC = vCol * mix(vec3(0.56, 0.42, 0.68), vec3(1.38, 0.86, 0.56), vLit);
        vec3 nightC = vCol * vec3(0.18, 0.28, 0.48) * vLit;
        vec3 c = mix(dayC, duskC, dusk);
        c = mix(c, vec3(0.55, 0.64, 0.74) * vLit, rain * 0.6);
        c = mix(c, nightC, dark);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

  const mesh = new T.Mesh(geo, mat);
  mesh.name = 'coastal-seagulls';
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * 2. Drifting Cherry Blossom Petals & Golden Autumn Leaves (1 GPU InstancedMesh draw call).
 * Spirals gently down from pink blossom & gold-leaf trees across Moonbay Coast.
 */
export function createFallingPetals(clock: Clock, compact: boolean) {
  const trees = objects.filter(o => o.id === 'pink-tree' || o.id === 'gold-tree');
  const perTree = compact ? 3 : 6;
  const total = Math.min(compact ? 110 : 260, trees.length * perTree);
  const random = rng(7411);

  const quad = new T.BufferGeometry();
  // Organic diamond-shaped petal card
  quad.setAttribute('position', new T.Float32BufferAttribute([
    0, 0.055, 0,
    -0.042, 0, 0.012,
    0, -0.055, 0,
    0.042, 0, -0.012,
  ], 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);

  const geo = new T.InstancedBufferGeometry();
  geo.setAttribute('position', quad.getAttribute('position'));
  geo.setIndex(quad.getIndex());
  quad.dispose();

  const home = new Float32Array(total * 4); // x, baseY, z, heightSpan
  const meta = new Float32Array(total * 4); // phase, speed, kind(0=pink,1=gold), scale
  for (let i = 0; i < total; i++) {
    const t = trees[i % trees.length];
    const baseY = terrain(t.x, t.z).y;
    const r = 0.6 + random() * 3.4;
    const a = random() * 6.283;
    home.set([t.x + Math.cos(a) * r, baseY + 0.35, t.z + Math.sin(a) * r, 3.6 + random() * 2.8], i * 4);
    meta.set([random() * 6.283, 0.14 + random() * 0.11, t.id === 'gold-tree' ? 1 : 0, 0.85 + random() * 0.65], i * 4);
  }
  geo.setAttribute('home', new T.InstancedBufferAttribute(home, 4));
  geo.setAttribute('meta', new T.InstancedBufferAttribute(meta, 4));
  geo.instanceCount = total;

  const mat = new T.ShaderMaterial({
    uniforms: { clock, dusk: SEA_VIEW.dusk, dark: SEA_VIEW.dark, rain: SEA_VIEW.rain },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `
      attribute vec4 home, meta;
      uniform float clock;
      varying float vKind, vAlpha, vShimmer;
      void main() {
        float life = fract(meta.x * 0.159 + clock * meta.y);
        float y = home.y + (1.0 - life) * home.w;
        float sway = clock * 1.4 + meta.x * 3.1;
        vec3 center = vec3(
          home.x + sin(sway) * 0.95 + life * 2.4,
          y,
          home.z + cos(sway * 0.82) * 0.85 + life * 0.9
        );
        float dist = distance(cameraPosition, center);
        float vis = (1.0 - smoothstep(26.0, 48.0, dist)) * smoothstep(0.0, 0.12, life) * (1.0 - smoothstep(0.84, 1.0, life));
        // Tumbling 3D flutter rotation.
        float rx = clock * 2.6 + meta.x * 5.0;
        float ry = clock * 1.9 + meta.x * 3.7;
        vec3 p = position * meta.w * step(0.01, vis);
        float cx = cos(rx), sx = sin(rx), cy = cos(ry), sy = sin(ry);
        p.yz = vec2(p.y * cx - p.z * sx, p.y * sx + p.z * cx);
        p.xz = vec2(p.x * cy - p.z * sy, p.x * sy + p.z * cy);
        vKind = meta.z;
        vAlpha = vis * 0.92;
        vShimmer = 0.5 + 0.5 * sin(rx);
        gl_Position = projectionMatrix * viewMatrix * vec4(center + p, 1.0);
      }`,
    fragmentShader: `
      uniform float dusk, dark, rain;
      varying float vKind, vAlpha, vShimmer;
      void main() {
        if (vAlpha < 0.02) discard;
        vec3 pink = mix(vec3(1.0, 0.72, 0.82), vec3(1.15, 0.92, 0.96), vShimmer);
        vec3 gold = mix(vec3(0.98, 0.66, 0.18), vec3(1.18, 0.92, 0.42), vShimmer);
        vec3 col = mix(pink, gold, vKind);
        col = mix(col, col * vec3(1.18, 0.76, 0.64), dusk);
        col = mix(col, col * vec3(0.32, 0.44, 0.70), dark);
        gl_FragColor = vec4(col, vAlpha * (1.0 - rain * 0.8));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

  const mesh = new T.Mesh(geo, mat);
  mesh.name = 'falling-petals';
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return mesh;
}

/**
 * 3. Cozy Cottage Chimney Hearth Smoke (1 GPU billboarded InstancedMesh draw call).
 * Lazy curling warm-ivory smoke wisps drifting gently from village & harbour stone chimneys.
 */
export function createChimneySmoke(clock: Clock) {
  const chimneys: [number, number, number][] = [];
  for (const plot of cottagePlots) {
    const y = terrain(plot.x, plot.z).y + 5.8 * plot.scale * plot.stretch[1];
    const c = Math.cos(plot.yaw), s = Math.sin(plot.yaw);
    // Chimney offset slightly off ridge center.
    chimneys.push([plot.x + c * 1.9, y, plot.z - s * 1.9]);
  }
  // Harbour hearth chimneys
  chimneys.push([138.1, terrain(138.1, 225.4).y + 9.4, 225.4]);
  chimneys.push([153.9, terrain(153.9, 219.2).y + 9.2, 219.2]);

  const puffsPerChimney = 7;
  const total = chimneys.length * puffsPerChimney;
  const quad = new T.PlaneGeometry(1, 1);
  const geo = new T.InstancedBufferGeometry();
  geo.setAttribute('position', quad.getAttribute('position'));
  geo.setAttribute('uv', quad.getAttribute('uv'));
  geo.setIndex(quad.getIndex());
  quad.dispose();

  const origin = new Float32Array(total * 4); // x, y, z, phase
  for (let i = 0; i < chimneys.length; i++) {
    const [x, y, z] = chimneys[i];
    for (let k = 0; k < puffsPerChimney; k++) {
      origin.set([x, y, z, k / puffsPerChimney + i * 0.17], (i * puffsPerChimney + k) * 4);
    }
  }
  geo.setAttribute('origin', new T.InstancedBufferAttribute(origin, 4));
  geo.instanceCount = total;

  const mat = new T.ShaderMaterial({
    uniforms: { clock, dusk: SEA_VIEW.dusk, dark: SEA_VIEW.dark, rain: SEA_VIEW.rain },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec4 origin;
      uniform float clock;
      varying vec2 vUv;
      varying float vAlpha;
      void main() {
        float life = fract(origin.w + clock * 0.085);
        vec3 center = origin.xyz + vec3(
          life * 3.1 + sin(life * 5.0 + origin.w * 6.28) * 0.55,
          life * 6.4,
          life * 1.1 + cos(life * 4.2 + origin.w * 6.28) * 0.42
        );
        float size = mix(0.68, 2.75, pow(life, 0.78));
        vec4 mv = viewMatrix * vec4(center, 1.0);
        mv.xy += position.xy * size;
        vUv = uv;
        float distFade = 1.0 - smoothstep(65.0, 145.0, -mv.z);
        vAlpha = smoothstep(0.0, 0.14, life) * (1.0 - smoothstep(0.50, 1.0, life)) * 0.36 * distFade;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float dusk, dark, rain;
      varying vec2 vUv;
      varying float vAlpha;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float puff = pow(1.0 - r * r, 2.2);
        vec3 col = mix(vec3(0.96, 0.97, 1.0), vec3(1.12, 0.78, 0.62), dusk);
        col = mix(col, vec3(0.24, 0.32, 0.52), dark);
        gl_FragColor = vec4(col, vAlpha * puff * (1.0 - rain * 0.5));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

  const mesh = new T.Mesh(geo, mat);
  mesh.name = 'chimney-smoke';
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

/**
 * 4. Soft Volumetric-Feel Genshin Tyndall Sunbeams / God Rays ("耶穌光").
 * Slanted translucent light shafts streaming down at the sun angle over iconic landmarks.
 * Subtly pearlescent gold by day, dramatic amber shafts at dusk, silvery moonlight shafts at night.
 */
export function createSunbeams(clock: Clock, compact: boolean) {
  const spots: readonly [number, number, number, number][] = [
    [moonPlacement.x, moonPlacement.y + 4, moonPlacement.z, 1.25], // Crescent Square moon
    [164, 10, 56, 1.10], // Waterfall & Jade Observatory stairs
    [126, 4, 148, 0.95], // Pineshade Village meadow
    [52, 4, 86, 0.90],   // Windbell Gardens gazebo
    [146, 5, 240, 1.00], // Starsail Harbour compass square
    [66, 6, 54, 0.88],   // Tangerine Market
  ];
  const used = compact ? spots.slice(0, 4) : spots;
  const shaftsPerSpot = 2;
  const total = used.length * shaftsPerSpot;

  const baseGeo = new T.PlaneGeometry(1, 1);
  const geo = new T.InstancedBufferGeometry();
  geo.setAttribute('position', baseGeo.getAttribute('position'));
  geo.setAttribute('uv', baseGeo.getAttribute('uv'));
  geo.setIndex(baseGeo.getIndex());
  baseGeo.dispose();

  const beamA = new Float32Array(total * 4); // x, y, z, scale
  const beamB = new Float32Array(total * 4); // yawOffset, phase, width, height
  for (let i = 0; i < used.length; i++) {
    const [x, y, z, s] = used[i];
    for (let k = 0; k < shaftsPerSpot; k++) {
      const idx = i * shaftsPerSpot + k;
      beamA.set([x + (k - 0.5) * 5.2, y + 14.5 * s, z + (k - 0.5) * 2.8, s], idx * 4);
      beamB.set([k * 1.15 + i * 0.7, i * 1.9 + k * 2.7, (11.5 + k * 3.2) * s, (34 + k * 6) * s], idx * 4);
    }
  }
  geo.setAttribute('beamA', new T.InstancedBufferAttribute(beamA, 4));
  geo.setAttribute('beamB', new T.InstancedBufferAttribute(beamB, 4));
  geo.instanceCount = total;

  const mat = new T.ShaderMaterial({
    uniforms: { clock, dusk: SEA_VIEW.dusk, dark: SEA_VIEW.dark, rain: SEA_VIEW.rain },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    vertexShader: `
      attribute vec4 beamA, beamB;
      uniform float clock, dusk;
      varying vec2 vUv;
      varying float vFade, vPhase;
      void main() {
        // Align ray axis with scene directional sun vector (tilts lower & more dramatic at dusk!).
        vec3 sunAxis = normalize(vec3(-0.63, mix(0.73, 0.34, dusk), 0.295));
        vec3 center = beamA.xyz;
        vec3 toCam = normalize(cameraPosition - center);
        // Cylindrical billboard around the sun ray axis so the shaft stays volumetric from any orbit angle!
        vec3 side = normalize(cross(sunAxis, toCam));
        vec3 world = center + side * (position.x * beamB.z) + sunAxis * (position.y * beamB.w);
        vUv = uv;
        vPhase = beamB.y;
        float dist = distance(cameraPosition, center);
        // Fade gracefully when too close, too far, or looking straight down from aerial overview.
        float distMask = smoothstep(7.0, 20.0, dist) * (1.0 - smoothstep(95.0, 175.0, dist));
        float elevMask = 1.0 - smoothstep(28.0, 52.0, cameraPosition.y);
        // Stronger when looking roughly toward the sun direction (authentic forward-scatter Tyndall feel).
        vec3 viewDir = normalize(center - cameraPosition);
        float sunAlign = 0.55 + 0.45 * pow(max(0.0, dot(viewDir, sunAxis)), 1.5);
        vFade = distMask * elevMask * sunAlign;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }`,
    fragmentShader: `
      uniform float clock, dusk, dark, rain;
      varying vec2 vUv;
      varying float vFade, vPhase;
      void main() {
        // Soft Gaussian lateral falloff + gentle internal streaming streaks + smooth top/bottom feather.
        float x = abs(vUv.x * 2.0 - 1.0);
        float across = pow(max(0.0, 1.0 - x * x), 2.3);
        float streak = 0.70 + 0.30 * sin(vUv.x * 16.0 + vPhase + sin(clock * 0.28 + vPhase) * 1.4);
        float along = smoothstep(0.0, 0.36, vUv.y) * (1.0 - smoothstep(0.66, 1.0, vUv.y));
        float pulse = 0.86 + 0.14 * sin(clock * 0.45 + vPhase * 1.7);

        vec3 dayCol = vec3(1.0, 0.96, 0.78);
        vec3 duskCol = vec3(1.18, 0.76, 0.42);
        vec3 nightCol = vec3(0.45, 0.70, 1.15);
        vec3 col = mix(dayCol, duskCol, dusk);
        col = mix(col, nightCol, dark);

        float strength = mix(0.11, 0.19, dusk);
        strength = mix(strength, 0.075, dark);
        float alpha = across * streak * along * pulse * vFade * strength * (1.0 - rain * 0.92);
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(col * alpha, alpha);
      }`,
  });

  const mesh = new T.Mesh(geo, mat);
  mesh.name = 'genshin-sunbeams';
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  return mesh;
}
