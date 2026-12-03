// Volumetric gas for the concert stage: shaded 3D plumes leaving each player's valve, differing by composition.
//
//   const gas = createGas(THREE, { quality: "full" });  scene.add(gas.group);
//   gas.addEmitter({ id, member, song, at: (t) => ({ pos, dir }), flow: (t) => litresPerSecond, level: (t) => 0..1,
//                    bath: { waterY }, floorY, scale });
//   gas.update(camera, t);                              // each frame; renderer.render after
//   const h = gas.haze(t);                              // the room's haze at t: { amount, color (linear), density }
//
// A frame is a pure function of t: puff k of an emitter leaves at the lattice time k·dt, and everything about it later is
// closed form in its age. `at` is asked once and `flow` three times per lattice time (kept in a ring, so seeking only refills it).
// Each puff is an ellipsoid of noise raymarched on its own quad, lit from above, sorted back to front in one draw.
//
// What lingers: a share of what each player has let out so far pools around their feet (or on the bath's water), and all
// of it together tints the room. Both come from each emitter's running total of flow, a prefix sum over fixed 0.1 s
// buckets filled in order on demand (a cache of a pure function of t, so a cold seek and a played frame agree).
//
// What is real: the composition ranges, molar masses, and the density ratio that sets which way and how hard a plume goes.
// What is staged: the false colours (these gases are colourless), the plumes' sizes and lives.

// Sources (dry fractions by volume):
//  [1] Sensors 2022, 22, 838 (PMC8840200), table 1, from the meta-analysis Dig Dis Sci 2022 (PubMed 34623578):
//      N2 26-88 %, O2 0-20, H2 0.2-49, CO2 0.7-27, CH4 0-30.3.
//  [2] Suarez, Furne, Springfield & Levitt, Am J Physiol 1997, 272:G1028: 16 people; the main gas was CO2 in seven, H2 in
//      six, N2 in three. BioNumbers 113401: CO2 5-50 % of the volume; so CO2 goes to 50 here, past [1]'s 27.
//  [3] Tomlin, Lowis & Read, Gut 1991, 32:665: 3 of 10 people made methane.
//  [4] Suarez, Springfield & Levitt, Gut 1998, 43:100: H2S 1.06 µmol/l (SEM 0.2, n 16, so SD 0.8): 0.26-1.86 is ±1 SD,
//      7-47 ppm at 37 °C. Nothing at that level could be seen: its colour is exaggerated some thousands of times.
// Water: saturated at 37 °C (47 of 760 mmHg).
export const RANGES = { N2: [0.26, 0.88], O2: [0, 0.2], H2: [0.002, 0.49], CO2: [0.007, 0.5], CH4: [0, 0.303], H2S: [6.6e-6, 47.4e-6] };
/** molar mass (g/mol), label, false colour (linear), and how strongly its colour counts per mole */
export const SPECIES = {
  N2: { mass: 28.014, label: "N₂", color: [0.46, 0.58, 0.72], weight: 0.25 },
  O2: { mass: 31.998, label: "O₂", color: [0.4, 0.7, 0.9], weight: 0.25 },
  H2: { mass: 2.016, label: "H₂", color: [0.48, 0.16, 1.0], weight: 3.4 },
  CO2: { mass: 44.009, label: "CO₂", color: [0.62, 0.85, 1.0], weight: 1.0 },
  CH4: { mass: 16.043, label: "CH₄", color: [1.0, 0.43, 0.02], weight: 7 },
  H2S: { mass: 34.08, label: "H₂S", color: [0.66, 0.88, 0.02], weight: 4e4 },
  H2O: { mass: 18.015, label: "H₂O", color: [0.85, 0.9, 0.95], weight: 0.5 },
};
const AIR = 28.965, T_AIR = 293.15, T_GUT = 310.15, WET = 47 / 760, MOLAR_VOLUME = 25.45;   // l/mol at 37 °C

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
/** 0..1 from a lattice index and a salt */
const hash2 = (k, s) => { let h = Math.imul(k | 0, 374761393) + Math.imul(s | 0, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

// the five diets: the dry mix's centre, inside the ranges above (N2 takes the rest), and how its plume is drawn
const CHARACTERS = {
  fog:     { H2: 0.04, CO2: 0.46, CH4: 0,    O2: 0.02,  H2S: 0.45, life: 4.2, size: 1.05, grow: 1.2, dense: 1.1,  rough: 0.75, reach: 0.55 },
  wisp:    { H2: 0.45, CO2: 0.14, CH4: 0,    O2: 0.01,  H2S: 0.2,  life: 2.0, size: 0.6,  grow: 0.75, dense: 1.35, rough: 1.4,  reach: 1.0 },
  sulphur: { H2: 0.1,  CO2: 0.22, CH4: 0,    O2: 0.015, H2S: 0.95, life: 3.0, size: 1.05, grow: 1.1,  dense: 1.25, rough: 1.0,  reach: 0.7 },
  amber:   { H2: 0.06, CO2: 0.12, CH4: 0.27, O2: 0.01,  H2S: 0.25, life: 2.6, size: 0.9,  grow: 1.0,  dense: 1.0,  rough: 1.05, reach: 0.8 },
  air:     { H2: 0.02, CO2: 0.06, CH4: 0,    O2: 0.1,   H2S: 0.1,  life: 2.2, size: 0.85, grow: 1.1,  dense: 0.7,  rough: 1.2,  reach: 0.85 },
};
/** which diet: silent ones are sulphurous, low drums and basses CO2-rich, high bright parts H2-rich; three in ten make methane */
function characterOf(m) {
  const tone = m.tone ?? 0.5, h = hash(m.id);
  if (m.sbd) return "sulphur";
  if (tone < 0.24) return "fog";
  const s = m.section;
  if (s === "strings" || s === "brass") return tone > 0.66 ? (h < 0.6 ? "wisp" : "amber") : h < 0.5 ? "amber" : h < 0.75 ? "sulphur" : "fog";
  if (s === "percussion") return tone > 0.6 ? "wisp" : h < 0.5 ? "sulphur" : "fog";
  if (s === "choir") return tone < 0.4 ? "sulphur" : h < 0.3 ? "amber" : h < 0.55 ? "wisp" : h < 0.8 ? "sulphur" : "air";
  return h < 0.3 ? "amber" : h < 0.6 ? "air" : "wisp";
}
/** What a roster member's gas is: the same every time for the same member and song. */
export function mixOf(member, song = "") {
  const kind = characterOf(member), C = CHARACTERS[kind], tone = member.tone ?? 0.5;
  const near = (k, spread) => { const [lo, hi] = RANGES[k], u = hash(`${song}/${member.id}/${k}`) * 2 - 1; return clamp(C[k] * (1 + spread * u), lo, hi); };
  const dry = { H2: near("H2", 0.12), CO2: near("CO2", 0.1 + 0.05 * (1 - tone)), CH4: C.CH4 ? near("CH4", 0.12) : 0, O2: near("O2", 0.4), H2S: 0 };
  const umol = 0.26 + 1.6 * clamp(C.H2S * (0.85 + 0.15 * hash(`${song}/${member.id}/s`)) + 0.02 * (member.surface ?? 0), 0, 1);
  dry.H2S = umol * 1e-6 * MOLAR_VOLUME;
  dry.N2 = 1 - dry.H2 - dry.CO2 - dry.CH4 - dry.O2 - dry.H2S;
  const fractions = { H2O: WET };
  for (const k in dry) fractions[k] = dry[k] * (1 - WET);
  let molarMass = 0, w = 0;
  const color = [0, 0, 0];
  for (const k in fractions) {
    const s = SPECIES[k], c = fractions[k] * s.weight * (k === "H2S" ? (dry.H2S / RANGES.H2S[1]) ** 2 : 1);   // H2S: only a strong one shows
    molarMass += fractions[k] * s.mass; w += c;
    for (let i = 0; i < 3; i++) color[i] += c * s.color[i];
  }
  for (let i = 0; i < 3; i++) color[i] /= w;
  // the mean of several hues is grey: push away from its own mean so a mix keeps a colour
  const grey = (color[0] + color[1] + color[2]) / 3;
  for (let i = 0; i < 3; i++) color[i] = clamp(grey + 1.35 * (color[i] - grey), 0.02, 1);
  const density = (molarMass / AIR) * (T_AIR / T_GUT);
  const label = ["N2", "CO2", "H2", "CH4", "O2"].filter((k) => dry[k] >= 0.005).sort((a, b) => dry[b] - dry[a])
    .map((k) => `${SPECIES[k].label} ${Math.round(100 * dry[k])}`).join(" · ") + ` · H₂S ${Math.round(1e6 * dry.H2S)} ppm`;
  return { fractions, dry, molarMass, density, color, absorb: color.map((c) => 1 - 0.7 * c), label, character: kind, methane: dry.CH4 > 0, look: C };
}
/** vertical speed (stage units/s) a plume settles to: + up. From the density ratio and √(g′R) at R = 0.12 m, taken at 85 %. */
export function buoyantSpeed(density) {
  const g = 9.81 * (1 - density), v = 0.85 * Math.sqrt(Math.abs(g) * 0.12);
  return Math.sign(g) * v;
}

const STRIDE = 20;                       // floats per drawn puff
const BAKE = 48;                         // the noise volume's side
/** tiling fractal value noise, 0..255 */
function bakeNoise(n = BAKE) {
  const out = new Uint8Array(n * n * n), sm = (u) => u * u * (3 - 2 * u);
  for (const [period, gain, salt] of [[6, 0.55, 1], [12, 0.29, 2], [24, 0.16, 3]]) {
    const g = new Float32Array(period ** 3).map((_, i) => hash2(i, salt)), cell = n / period;
    for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
      const X = x / cell, Y = y / cell, Z = z / cell, a = X | 0, b = Y | 0, c = Z | 0, u = sm(X - a), v = sm(Y - b), w = sm(Z - c);
      const a1 = (a + 1) % period, b1 = (b + 1) % period * period, c1 = (c + 1) % period * period * period, b0 = b * period, c0 = c * period * period;
      const l = (p, q, k) => p + (q - p) * k;
      const s = l(l(l(g[a + b0 + c0], g[a1 + b0 + c0], u), l(g[a + b1 + c0], g[a1 + b1 + c0], u), v), l(l(g[a + b0 + c1], g[a1 + b0 + c1], u), l(g[a + b1 + c1], g[a1 + b1 + c1], u), v), w);
      out[i] += Math.round(255 * gain * s);
    }
  }
  return out;
}

const VERT = /* glsl */ `
attribute vec4 aPos;      // centre, radius
attribute vec4 aAxis;     // the long axis, its stretch
attribute vec4 aTint;     // colour, opacity
attribute vec4 aMore;     // flattening along y, seed, floor, light from the valve
attribute vec4 aKind;     // 0 gas 1 bubble, age 0..1, roughness, vapour
varying vec3 vWorld;
varying vec4 vPos, vAxis, vTint, vMore, vKind;
varying float vFogDepth, vNear;
void main() {
  vPos = aPos; vAxis = aAxis; vTint = aTint; vMore = aMore; vKind = aKind;
  vec3 c = aPos.xyz, toCam = cameraPosition - c, f = normalize(toCam);
  float r = aPos.w, s = max(1.0, aAxis.w), q = aMore.x;
  // a quad fitted to the ellipsoid: along the axis's shadow on the screen (the world's y for one lying flat)
  vec3 ax = q < 0.98 ? vec3(0.0, 1.0, 0.0) : aAxis.xyz;
  float along = dot(ax, f), cross2 = 1.0 - along * along;
  vec3 up = ax - f * along;
  up = cross2 > 1e-4 ? up / sqrt(cross2) : normalize(abs(f.y) < 0.9 ? cross(f, vec3(1.0, 0.0, 0.0)) : cross(f, vec3(0.0, 0.0, 1.0)));
  vec3 side = cross(up, f);
  float e = q < 0.98 ? q : s, hu = r * sqrt(e * e * cross2 + along * along), hs = r;
  if (q < 0.98 && s > 1.01) { hu = r * s; hs = r * s; }
  float dist = length(toCam);
  vNear = smoothstep(0.8 * r, 2.2 * r, dist);
  vec3 w = c + 1.06 * (side * position.x * hs + up * position.y * hu);
  vWorld = w;
  vec4 mv = viewMatrix * vec4(w, 1.0);
  gl_Position = projectionMatrix * mv;
  vFogDepth = -mv.z;
  // depth-tested a little in front of its middle, and further for a puff on the floor, so neither body nor floor cuts it in a line
  float near = min(r * mix(0.3, 1.0, smoothstep(0.02, 0.4, 1.0 - q)), 0.4 * dist);
  vec4 pulled = projectionMatrix * (viewMatrix * vec4(w + f * near, 1.0));
  gl_Position.z = pulled.z / pulled.w * gl_Position.w;
  if (aTint.w < 0.002) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const FRAG = /* glsl */ `
precision highp float;
precision highp sampler3D;
uniform sampler3D uNoise;
uniform vec3 uKey, uKeyDir, uRim, uRimDir, uSky, uFogColor;
uniform float uTime, uGain, uFogDensity;
varying vec3 vWorld;
varying vec4 vPos, vAxis, vTint, vMore, vKind;
varying float vFogDepth, vNear;
vec3 squash(vec3 p) {                                   // the ellipsoid to the unit ball
  p.y /= vMore.x;
  return p + vAxis.xyz * dot(p, vAxis.xyz) * (1.0 / vAxis.w - 1.0);
}
vec3 enc(vec3 c) { c = max(c, 0.0); c = c / (1.0 + 0.35 * c); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
float field(vec3 p, vec3 w) {
  float shape = max(0.0, 1.0 - dot(p, p));
  float n = texture(uNoise, w).r;
  // more of it eaten away towards the edge, and as it ages
  return shape * smoothstep(0.0, 0.22, n - 0.64 + 0.42 * shape - 0.1 * vKind.z * vKind.y);
}
void main() {
  vec3 rd = normalize(vWorld - cameraPosition), o = (cameraPosition - vPos.xyz) / vPos.w;
  vec3 P = squash(o), D = squash(rd);
  float a = dot(D, D), b = dot(P, D), disc = b * b - a * (dot(P, P) - 1.0);
  if (disc <= 0.0) discard;
  disc = sqrt(disc);
  float t0 = max(0.0, (-b - disc) / a), t1 = (-b + disc) / a;
  if (t1 <= t0) discard;
  float fog = exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
  if (vKind.x > 0.5) {                                  // a bubble: a bright edge, a glint, a trace of its gas inside
    vec3 n = normalize(P + D * t0);
    float rim = pow(1.0 - abs(dot(n, normalize(-D))), 2.2), glint = pow(max(0.0, dot(n, normalize(uKeyDir - rd))), 40.0);
    float al = vTint.w * clamp(0.1 + 0.8 * rim + glint, 0.0, 1.0) * vNear;
    gl_FragColor = vec4(enc(mix(uFogColor, vTint.rgb * 0.45 + vec3(0.25, 0.34, 0.4) * rim + glint, fog)) * al, al);
    return;
  }
  float ds = (t1 - t0) / float(STEPS);
  float jit = 0.36 + 0.28 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  // the noise stays with the puff and turns over slowly as it ages
  vec3 off = vec3(vMore.y, fract(vMore.y * 7.31), fract(vMore.y * 3.77)) + vec3(0.0, -0.05, 0.03) * uTime;
  float freq = 0.26 * (0.7 + 0.5 * vKind.z), T = 1.0;
  vec3 sum = vec3(0.0), tint = vTint.rgb;
  float lit = vMore.w;
  for (int i = 0; i < STEPS; i++) {
    float t = t0 + (float(i) + jit) * ds;
    vec3 p = P + D * t, w = (o + rd * t);
    // scrubbed by the floor over a hand's depth
    float y = vPos.y + w.y * vPos.w, above = smoothstep(0.0, 0.1, y - vMore.z);
    vec3 nw = w * freq + off;
    nw += 0.07 * (texture(uNoise, nw * 0.5 + 0.37).rrr - 0.5) * vec3(1.0, 2.0, -1.0);   // folded, so it curls
    float d = field(p, nw) * above;
    if (d > 0.004) {
      float dl = field(squash(w + uKeyDir * 0.3), nw + uKeyDir * 0.3 * freq);
      float shade = exp(-3.2 * dl) * (0.55 + 0.45 * exp(-1.2 * max(0.0, 0.5 - 0.5 * p.y)));
      vec3 scatter = uKey * shade + uSky * (0.6 + 0.4 * p.y) + uRim * pow(max(0.0, dot(normalize(w + 1e-4), uRimDir)), 2.0) * shade;
      vec3 c = tint * scatter + mix(tint, vec3(1.0), 0.25 * lit) * lit * (0.35 + 0.65 * d);
      c += vKind.w * shade * vec3(0.22);
      float al = 1.0 - exp(-d * ds * 3.0 * vTint.w * uGain);
      sum += T * al * c;
      T *= 1.0 - al;
    }
  }
  float A = 1.0 - T;
  if (A < 0.004) discard;
  vec3 col = enc(mix(uFogColor, sum / A, fog));
  A *= vNear * mix(0.35, 1.0, fog);
  gl_FragColor = vec4(col * A, A);
}`;

const QUALITY = {
  full: { dt: 0.085, steps: 6, max: 560, bubbles: 3, life: 1, pool: 3 },
  lite: { dt: 0.14, steps: 3, max: 240, bubbles: 2, life: 0.75, pool: 1 },
};
const BUCKET = 0.1;                      // s: the running totals' step
const RECENT = 40;                       // s: how long a pool remembers a burst beyond its permanent share
/** the room's fog with nothing let out (stage.js's FogExp2(0x05090d, 0.019), linear) and how far the haze takes it */
export const HAZE = { base: [0.0015, 0.0027, 0.004], density: 0.019, top: 0.041, glow: 0.14, full: 420 };
/** plumes for a stage of players; `reduced` (prefers-reduced-motion; a value or a function): slower, thinner, no flashes */
/**
 * The jet a note leaves with, from the valve's own state at that instant (the Fig. 2 trace):
 *  speed: exit speed by Bernoulli, v = sqrt(2P/rho), so it goes as the square root of the mouth pressure; given
 *         against a typical 2.4 kPa, so 1 is an ordinary note, about 1.4 a fortissimo and about 0.6 a whisper.
 *  open:  the plume's starting width against an ordinary note, as the square root of the aperture (mm): a wide-open
 *         low blat starts fat, a pinched high note thin.
 *  cone:  the half-angle (radians) the puffs fan out over, growing with the opening; a free jet spreads at about
 *         12 degrees, and a wide, flapping aperture throws its puffs wider than that.
 */
export function jetOf(pressure, aperture) {
  const speed = clamp(Math.sqrt(Math.max(0, +pressure || 0) / 2.4), 0.35, 1.6);
  const open = clamp(Math.sqrt(Math.max(0, +aperture || 0) / 0.8), 0.35, 2.2);
  return { speed, open, cone: 0.08 + 0.15 * open };
}
export function createGas(THREE, { quality = "full", reduced: wantsReduced = false, duration = 0, tint = null } = {}) {
  let reduced = typeof wantsReduced === "function" ? !!wantsReduced() : !!wantsReduced, gain = 1;
  const Q = QUALITY[quality] ?? QUALITY.full, dt = Q.dt, emitters = [];
  const group = new THREE.Group();
  // scratch, sized once: rows in build order, then sorted into the instance buffer
  const rows = new Float32Array(Q.max * STRIDE), depth = new Float32Array(Q.max), order = new Uint16Array(Q.max);
  const buffer = new THREE.InstancedInterleavedBuffer(new Float32Array(Q.max * STRIDE), STRIDE, 1);
  buffer.setUsage(THREE.DynamicDrawUsage);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  ["aPos", "aAxis", "aTint", "aMore", "aKind"].forEach((n, i) => geo.setAttribute(n, new THREE.InterleavedBufferAttribute(buffer, 4, 4 * i)));
  geo.instanceCount = 0;
  const noise = new THREE.Data3DTexture(bakeNoise(), BAKE, BAKE, BAKE);
  noise.format = THREE.RedFormat; noise.unpackAlignment = 1;
  noise.minFilter = noise.magFilter = THREE.LinearFilter;
  noise.wrapS = noise.wrapT = noise.wrapR = THREE.RepeatWrapping;
  noise.needsUpdate = true;
  const U = {
    uNoise: { value: noise }, uTime: { value: 0 }, uGain: { value: 1 },
    uKey: { value: new THREE.Vector3(1.0, 0.98, 0.94) }, uKeyDir: { value: new THREE.Vector3(-0.25, 0.9, 0.35).normalize() },
    uRim: { value: new THREE.Vector3(0.9, 0.5, 0.22) }, uRimDir: { value: new THREE.Vector3(0.5, 0.3, -0.8).normalize() },
    uSky: { value: new THREE.Vector3(0.2, 0.24, 0.3) }, uFogColor: { value: new THREE.Vector3(0.0015, 0.0027, 0.004) }, uFogDensity: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, uniforms: U, defines: { STEPS: Q.steps }, transparent: true, depthWrite: false, depthTest: true, toneMapped: false,
    side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.raycast = () => {};
  mesh.onBeforeRender = (_, scene) => {
    U.uFogDensity.value = scene.fog?.isFogExp2 ? scene.fog.density : 0;
    if (scene.fog) U.uFogColor.value.set(scene.fog.color.r, scene.fog.color.g, scene.fog.color.b);   // the haze's colour
  };
  group.add(mesh);

  let count = 0;
  // the lattice: what puff k left with, from the ring
  function cell(e, k) {
    const s = ((k % e.n) + e.n) % e.n;
    if (e.keys[s] === k) return s;
    e.keys[s] = k;
    const t = k * dt;
    let f = 0;
    if (t >= 0) for (let i = 0; i < 3; i++) f += Math.max(0, +e.flow(t + (i - 1) * dt / 3) || 0) / 3;
    e.q[s] = t < 0 ? 0 : f;
    if (e.q[s] > 1e-3) {
      const p = e.at(t), o = 3 * s;
      for (let i = 0; i < 3; i++) { e.pos[o + i] = p.pos[i]; e.dir[o + i] = p.dir[i]; }
      const L = Math.hypot(e.dir[o], e.dir[o + 1], e.dir[o + 2]) || 1;
      for (let i = 0; i < 3; i++) e.dir[o + i] /= L;
      e.lv[s] = clamp(+e.level(t) || 0, 0, 1);
      const j = e.jet ? e.jet(t) : null, J = j ? jetOf(j.pressure, j.aperture) : { speed: 1, open: 1, cone: 0.2 };
      e.sp[s] = J.speed; e.op[s] = J.open;
      // fan this puff out inside the note's cone, about the outlet's axis
      const d = [e.dir[o], e.dir[o + 1], e.dir[o + 2]], g1 = 6.28 * hash2(k, e.salt + 4), g2 = J.cone * Math.sqrt(hash2(k, e.salt + 5));
      let p1 = [d[1] * 0 - d[2] * 1, d[2] * 0 - d[0] * 0, d[0] * 1 - d[1] * 0];
      if (Math.hypot(...p1) < 0.2) p1 = [0, d[2], -d[1]];
      const l1 = Math.hypot(...p1) || 1; p1 = p1.map((v) => v / l1);
      const p2 = [d[1] * p1[2] - d[2] * p1[1], d[2] * p1[0] - d[0] * p1[2], d[0] * p1[1] - d[1] * p1[0]];
      const c = Math.cos(g2), sn = Math.sin(g2);
      for (let i = 0; i < 3; i++) e.dir[o + i] = c * d[i] + sn * (Math.cos(g1) * p1[i] + Math.sin(g1) * p2[i]);
    }
    return s;
  }
  function put(e, x, y, z, r, ax, ay, az, st, alpha, q, seed, floor, lit, kind, age, rough, vapour) {
    if (count >= Q.max || alpha < 0.004) return;
    const o = count * STRIDE, c = e.tint, pale = kind ? 0.5 : 0.35 * vapour;
    rows[o] = x; rows[o + 1] = y; rows[o + 2] = z; rows[o + 3] = r;
    rows[o + 4] = ax; rows[o + 5] = ay; rows[o + 6] = az; rows[o + 7] = st;
    rows[o + 8] = c[0] + (0.85 - c[0]) * pale; rows[o + 9] = c[1] + (0.9 - c[1]) * pale; rows[o + 10] = c[2] + (0.95 - c[2]) * pale; rows[o + 11] = alpha;
    rows[o + 12] = q; rows[o + 13] = seed; rows[o + 14] = floor; rows[o + 15] = lit;
    rows[o + 16] = kind; rows[o + 17] = age; rows[o + 18] = rough; rows[o + 19] = vapour;
    count++;
  }
  function build(e, t) {
    const L = e.look, S = e.scale, now = reduced ? 0 : clamp(+e.level(t) || 0, 0, 1);
    const last = Math.floor(t / dt), first = Math.max(0, Math.ceil((t - e.span) / dt));
    for (let k = first; k <= last; k++) {
      const s = cell(e, k), f = e.q[s];
      if (f <= 1e-3) continue;
      let a = t - k * dt;
      const o = 3 * s, h1 = hash2(k, e.salt), h2 = hash2(k, e.salt + 1), h3 = hash2(k, e.salt + 2);
      let X = e.pos[o], Y = e.pos[o + 1], Z = e.pos[o + 2], dx = e.dir[o], dy = e.dir[o + 1], dz = e.dir[o + 2], floor = e.floorY, vapour = 0;
      const blow = Math.sqrt(f / (f + 1.2));                        // 0..1: how hard it left
      if (e.waterY !== null && Y < e.waterY) {
        // up through the water first, as bubbles, wobbling
        const rise = (0.75 + 0.2 * h1) * S, tb = Math.min(1.6, (e.waterY - Y) / rise), push = 0.16 * S * blow;
        if (a < tb) {
          const u = a / tb;
          for (let b = 0; b < Q.bubbles; b++) {
            const g1 = hash2(k, e.salt + 7 + 3 * b), g2 = hash2(k, e.salt + 8 + 3 * b), w = 6.28 * (g1 + a * 2.2), spread = (0.03 + 0.06 * u) * S;
            put(e, X + dx * push * (1 - Math.exp(-6 * a)) + spread * Math.cos(6.28 * g1) + 0.012 * S * Math.sin(w), Math.min(e.waterY - 0.008, Y + (e.waterY - Y) * u * (0.85 + 0.15 * g2)), Z + dz * push * (1 - Math.exp(-6 * a)) + spread * Math.sin(6.28 * g1) + 0.012 * S * Math.cos(w),
              (0.014 + 0.03 * g2 * (0.4 + blow)) * S * (0.8 + 0.5 * u), 0, 1, 0, 1, 0.75 * Math.min(1, 8 * u), 1, g1, -1e3, 0, 1, u, 0, 0);
          }
          continue;
        }
        X += dx * push * (1 - Math.exp(-6 * tb)) + 0.05 * S * (h1 - 0.5); Z += dz * push * (1 - Math.exp(-6 * tb)) + 0.05 * S * (h2 - 0.5); Y = e.waterY + 0.02 * S;
        a -= tb; dx = 0.35 * (h1 - 0.5); dy = 0.5; dz = 0.35 * (h3 - 0.5); floor = e.waterY; vapour = 0.8;
      }
      const life = e.life * (0.85 + 0.3 * h3), u = a / life;
      if (u >= 1) continue;
      // out along the outlet, dragged to a stop; then its own weight, easing in and thinning with dilution
      const tau = 0.28, reach = L.reach * S * (0.25 + 0.75 * blow) * e.sp[s] * (0.9 + 0.2 * h1) * (reduced ? 0.7 : 1), e1 = Math.exp(-a / tau), go = reach * (1 - e1), vel = reach * e1 / tau;
      const bt = 0.45, climb = (reduced ? 0.6 : 1) * e.lift * S * (a - bt * (1 - Math.exp(-a / bt)));
      const r = (0.045 + 0.05 * blow) * L.size * S * (0.65 + 0.35 * e.op[s]) * (1 + 4.4 * L.grow * Math.pow(u, 0.7) * (0.55 + 0.45 * h2));
      const sway = (reduced ? 0.3 : 1) * 0.16 * S * u, ph = 6.28 * e.seed + 1.7 * a + 0.35 * k * dt;
      let x = X + dx * go + (h1 - 0.5) * 0.9 * r + sway * Math.sin(ph), y = Y + dy * go + climb + (h2 - 0.5) * 0.9 * r, z = Z + dz * go + (h3 - 0.5) * 0.9 * r + sway * Math.cos(1.3 * ph + 1);
      // a heavy puff that has reached the floor spreads over it instead of going on down
      const rest = floor + 0.42 * r, under = Math.max(0, rest - y);
      let flat = 1;
      if (under > 0) {
        const land = under / (under + 0.35 * S), az = 6.28 * h1, out = 1.5 * land * S * (0.2 + 0.8 * h2);
        x += out * Math.cos(az) + 0.35 * out * dx; z += out * Math.sin(az) + 0.35 * out * dz;
        y = rest; flat = 1 - 0.65 * land;
      }
      const stretch = 1 + Math.max(0, 0.8 * vel * dt / r - 0.2) * flat * flat;
      const fade = Math.min(1, a / 0.05) * Math.pow(1 - u, e.waterY === null && e.lift < 0 ? 1.3 : 2) * (0.35 + 0.65 * blow);
      const lit = 0.75 * now * Math.exp(-a / 0.22) + (reduced ? 0 : 0.25 * e.lv[s] * Math.exp(-a / 0.5));
      put(e, x, y, z, r * (under > 0 ? 1.2 - 0.2 * flat : 1), dx / e1len(dx, dy, dz), dy / e1len(dx, dy, dz), dz / e1len(dx, dy, dz), stretch, 1.15 * L.dense * fade, flat, h1 + e.seed, floor, lit, 0, u, L.rough, vapour * (1 - u));
    }
  }
  // the running totals: cum[j] litres let out by j·BUCKET, rec[j] the same forgetting over RECENT s
  const KEEP = Math.exp(-BUCKET / RECENT);
  function fill(e, j) {
    if (j >= e.cum.length) {
      const n = Math.max(j + 1, 2 * e.cum.length), c = new Float64Array(n), r = new Float64Array(n);
      c.set(e.cum); r.set(e.rec); e.cum = c; e.rec = r;
    }
    for (let i = e.filled; i < j; i++) {
      const f = Math.max(0, +e.flow((i + 0.5) * BUCKET) || 0) * BUCKET;
      e.cum[i + 1] = e.cum[i] + f; e.rec[i + 1] = e.rec[i] * KEEP + f;
    }
    if (j > e.filled) e.filled = j;
  }
  /** litres e has let out by t (e.C), and its recent share (e.R) */
  function total(e, t) {
    const x = clamp(t, 0, duration > 0 ? duration : Infinity) / BUCKET, j = Math.floor(x), u = x - j;
    if (!(x > 0)) { e.C = 0; e.R = 0; return; }
    fill(e, j + 1);
    e.C = e.cum[j] + u * (e.cum[j + 1] - e.cum[j]);
    e.R = e.rec[j] + u * (e.rec[j + 1] - e.rec[j]);
    if (duration > 0 && t > duration) e.R *= Math.exp(-(t - duration) / RECENT);
  }
  let pooled = 0;
  /** what has settled round e's feet: a few big flat puffs, wider and thicker as it has let out more, never past its knees */
  function pool(e, t) {
    if (!e.feet) return;
    const A = e.share * e.C, s1 = 1 - Math.exp(-A / 30), s2 = 1 - Math.exp(-e.share * e.R / 6), p = 0.7 * s1 + 0.3 * s2;
    if (p < 0.02) return;
    const S = e.scale, wet = e.waterY !== null, floor = wet ? e.waterY : e.floorY;
    const breathe = 1 + (reduced ? 0.015 : 0.05) * Math.sin(0.55 * t + 6.28 * e.seed) + (reduced ? 0 : 0.025 * Math.sin(1.31 * t + 3.1 * e.seed));
    let r = S * (0.35 + 1.0 * s1 + 0.2 * s2) * breathe;
    if (wet) r = Math.min(r, 0.42 * S);
    const h = S * (0.07 + 0.16 * s1 + 0.04 * s2) * (e.lift < 0 ? 1 : 0.75), q = clamp(h / r, 0.12, 0.6);
    const a = (reduced ? 0.8 : 1) * (0.22 + 0.65 * p) * e.look.dense, lift = e.lift < 0 ? 0 : 0.04 * S;
    for (let i = 0; i < Q.pool; i++) {
      // the first in the middle; the others lobes, drifting slowly round it as it grows
      const lobe = i > 0, ang = 6.28 * (e.seed + i / Q.pool) + (reduced ? 0 : 0.015 * t), d = lobe ? 0.62 * r * (0.4 + 0.6 * s1) : 0;
      const rr = lobe ? r * (0.5 + 0.15 * hash2(i, e.salt + 11)) : r, aa = lobe ? a * 0.8 * s1 : a;
      const x = e.feet[0] + d * Math.cos(ang), z = e.feet[1] + d * Math.sin(ang), y = floor + lift + 0.45 * rr * q;
      const before = count;
      put(e, x, y, z, rr, 0, 1, 0, 1, aa, rr === r ? q : clamp(h / rr, 0.12, 0.6), e.seed + 0.37 * i, floor, 0, 0, 0.35, e.look.rough, wet ? 0.55 : 0);
      pooled += count - before;
    }
  }
  const hz = { amount: 0, tint: [0, 0, 0], color: [0, 0, 0], density: HAZE.density };
  /** the room at t: an output-weighted blend of every mixture let out so far, thicker with the song's progress and the
   *  total (both never fall, so neither does the haze's amount or density) */
  function haze(t) {
    let sum = 0, r = 0, g = 0, b = 0;
    for (let i = 0; i < emitters.length; i++) {
      const e = emitters[i]; total(e, t);
      const c = e.mix.color; sum += e.C; r += e.C * c[0]; g += e.C * c[1]; b += e.C * c[2];
    }
    const done = duration > 0 ? clamp(t / duration, 0, 1) : 0, gas = 1 - Math.exp(-sum / HAZE.full);
    const amount = (reduced ? 0.6 : 1) * Math.pow(done, 1.25) * (0.35 + 0.65 * gas);
    if (sum > 1e-6) { r /= sum; g /= sum; b /= sum; } else { r = g = b = 0.5; }
    // keep it a colour: away from its own grey, as mixOf does
    const grey = (r + g + b) / 3;
    hz.tint[0] = clamp(grey + 2.2 * (r - grey), 0.02, 1); hz.tint[1] = clamp(grey + 2.2 * (g - grey), 0.02, 1); hz.tint[2] = clamp(grey + 2.2 * (b - grey), 0.02, 1);
    for (let i = 0; i < 3; i++) hz.color[i] = HAZE.base[i] + (HAZE.glow * hz.tint[i] - HAZE.base[i]) * amount;
    hz.amount = amount;
    hz.density = HAZE.density + (HAZE.top - HAZE.density) * amount;
    return hz;
  }
  return {
    group,
    addEmitter({ id, member, song, at, outlet, flow, level, jet, bath, floorY = 0, scale = 1, feet = null }) {
      const pose = at ?? outlet?.at ?? ((t) => { const o = outlet(t); return o.at ? o.at(t) : o; });
      const mix = mixOf(member, song), life = mix.look.life * Q.life, seed = hash(`${song}/${id}`), span = 1.15 * life + (bath ? 1.6 : 0), n = Math.ceil(span / dt) + 4;
      const e = {
        id, mix, tint: tint ? mix.color.map((c, i) => 0.2 * c + 0.8 * tint[i]) : mix.color, look: mix.look, at: pose, flow, jet, level: level ?? (() => 0), waterY: bath ? bath.waterY : null, floorY, scale, life, span, n, seed, salt: (seed * 1e6) | 0,
        feet: feet ? [feet[0], feet[1]] : null, cum: new Float64Array(duration > 0 ? Math.ceil(duration / BUCKET) + 2 : 1024), rec: null, filled: 0, C: 0, R: 0,
        lift: buoyantSpeed(mix.density), keys: new Float64Array(n).fill(NaN), q: new Float32Array(n), lv: new Float32Array(n), sp: new Float32Array(n), op: new Float32Array(n), pos: new Float32Array(3 * n), dir: new Float32Array(3 * n),
      };
      e.rec = new Float64Array(e.cum.length);
      e.share = e.lift < 0 ? 1 : 0.45;           // heavy gas stays down; most of a light one goes up into the room
      emitters.push(e);
      return { id, mix, set({ floorY, bath, scale, feet } = {}) { if (feet !== undefined) e.feet = feet ? [feet[0], feet[1]] : null; if (floorY !== undefined) e.floorY = floorY; if (bath !== undefined) e.waterY = bath ? bath.waterY : null; if (scale !== undefined) e.scale = scale; }, invalidate() { e.keys.fill(NaN); } };
    },
    /** the gas at t, seen from the camera */
    update(camera, t) {
      const want = typeof wantsReduced === "function" ? !!wantsReduced() : !!wantsReduced;
      if (want !== reduced) { reduced = want; for (const e of emitters) e.keys.fill(NaN); }   // the poses differ too
      U.uGain.value = gain * (reduced ? 0.6 : 1);
      count = 0; pooled = 0;
      U.uTime.value = t;
      // the pools first, so a crowded frame drops fresh puffs rather than them
      for (let i = 0; i < emitters.length; i++) { total(emitters[i], t); pool(emitters[i], t); }
      for (let i = 0; i < emitters.length; i++) build(emitters[i], t);
      const m = camera.matrixWorldInverse.elements;
      for (let i = 0; i < count; i++) { const o = i * STRIDE; depth[i] = m[2] * rows[o] + m[6] * rows[o + 1] + m[10] * rows[o + 2]; }
      // furthest first (view z is negative ahead); equal depths keep their order
      for (let i = 0; i < count; i++) { let j = i; const d = depth[i]; while (j > 0 && depth[order[j - 1]] > d) { order[j] = order[j - 1]; j--; } order[j] = i; }
      const A = buffer.array;
      for (let i = 0; i < count; i++) for (let o = order[i] * STRIDE, p = i * STRIDE, j = 0; j < STRIDE; j++) A[p + j] = rows[o + j];
      geo.instanceCount = count;
      mesh.visible = count > 0;
      buffer.clearUpdateRanges?.();
      buffer.addUpdateRange?.(0, count * STRIDE);
      buffer.needsUpdate = true;
    },
    /** nothing here depends on the canvas's size; kept so the caller can treat it like the valve */
    resize() {},
    haze,
    setLook(l = {}) { if (l.gain !== undefined) gain = l.gain; },
    /** the puffs drawn last, back to front (for tests) */
    puffs() { return buffer.array.slice(0, count * STRIDE); },
    get count() { return count; },
    /** how many of them were the pools */
    get pooled() { return pooled; },
    stride: STRIDE,
    dispose() { geo.dispose(); mat.dispose(); noise.dispose(); group.removeFromParent(); emitters.length = 0; },
  };
}
const e1len = (x, y, z) => Math.hypot(x, y, z) || 1;
