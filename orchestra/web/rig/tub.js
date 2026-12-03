// The bathtub a wet-voiced player sits in: a claw-foot tub in lines, its water, and the drops the notes throw up.
// Everything is a function of t and the part's onsets. Frame: the figure's (body cm, x forward, y up, floor at FLOOR).
import { FLOOR } from "./performer.js";

/** the tub's inside floor, rim and waterline (cm), and its half length and width at the rim */
export const TUB = { x: 18, floor: FLOOR + 14, rim: FLOOR + 66, water: FLOOR + 52, a: 72, b: 38 };
const N = 4.2;                                               // the outline's superellipse power
const sup = (a, b, u) => { const c = Math.cos(u), s = Math.sin(u), e = 2 / N; return [a * Math.sign(c) * Math.abs(c) ** e, b * Math.sign(s) * Math.abs(s) ** e]; };
/** the tub's outline at height v (0 its floor, 1 its rim): narrower below, its back sloping */
const outline = (v, u, out = 0) => {
  const k = 0.74 + 0.26 * v ** 0.6, [x, z] = sup(TUB.a * k + out, TUB.b * k + out, u);
  return [TUB.x + x + (x < 0 ? -1 : 0.2) * 6 * v, TUB.floor + (TUB.rim - TUB.floor) * v, z];
};
const fract = (x) => x - Math.floor(x);
const rnd = (k, s) => fract(Math.sin(k * 127.1 + s * 311.7) * 43758.5453);
const DROPS = 40, LIFE = 0.75, RINGS = 5;

const WATER_VERT = /* glsl */`
uniform float uT, uLevel; uniform vec2 uAt; uniform vec4 uHit[${RINGS}];
varying vec2 vP; varying float vH; varying vec3 vN; varying vec3 vV;
#include <common>
#include <fog_pars_vertex>
float high(vec2 p) {
  float h = .5 * sin(p.x * .09 + uT * 1.3) + .4 * sin(p.y * .13 - uT * 1.7), d = distance(p, uAt);
  h += uLevel * 2.2 * exp(-d * .05) * sin(d * .55 - uT * 11.);
  for (int i = 0; i < ${RINGS}; i++) { float a = uHit[i].x, r = (d - a * 70.) / 7.; h += uHit[i].y * 2.6 * exp(-a * 3.2 - r * r) * cos(r * 3.5); }
  return h;
}
void main() {
  vec2 p = position.xz; float h = high(p), e = 1.5; vP = p; vH = h;
  vN = normalMatrix * normalize(vec3(h - high(p + vec2(e, 0.)), e, h - high(p + vec2(0., e))));
  vec4 mvPosition = modelViewMatrix * vec4(position.x, position.y + h, position.z, 1.); vV = -mvPosition.xyz;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const WATER_FRAG = /* glsl */`
varying vec2 vP; varying float vH; varying vec3 vN; varying vec3 vV; uniform vec3 uColor;
#include <common>
#include <fog_pars_fragment>
void main() {
  vec3 n = normalize(vN), v = normalize(vV); if (dot(n, v) < 0.) n = -n;
  float rim = pow(1. - abs(dot(n, v)), 3.), spec = pow(max(0., dot(reflect(-normalize(vec3(.3, .9, .35)), n), v)), 40.);
  vec2 g = abs(fract(vP / 9. - .5) - .5) / max(fwidth(vP / 9.), vec2(1e-4)); float wire = 1. - smoothstep(.2, 1.2, min(g.x, g.y));
  vec3 col = uColor * (.2 + .55 * rim + .3 * wire + .1 * max(vH, 0.)) + vec3(.9, 1., 1.) * spec * .7;
  gl_FragColor = vec4(min(col, vec3(1.)), clamp(.3 + .5 * rim + .3 * wire + spec, 0., .85));
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      gl_FragColor.rgb *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      gl_FragColor.rgb *= 1. - smoothstep(fogNear, fogFar, vFogDepth);
    #endif
  #endif
}`;

/** opts: accent. `group` goes under the figure's root; update(t, level, score, at): the note's level, the player's
 *  score (its onsets) and where the bubbles surface ([x, z], cm). */
export function createTub(THREE, opts = {}) {
  const group = new THREE.Group(), geoms = [], mats = [];
  const keep = (list, x) => (list.push(x), x);
  const white = new THREE.Color("#dfeaf2"), accent = new THREE.Color(opts.accent ?? "#5fd0ff");
  const lineMat = keep(mats, new THREE.LineBasicMaterial({ color: white, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false }));
  const faint = keep(mats, new THREE.LineBasicMaterial({ color: white, transparent: true, opacity: 0.17, depthWrite: false, toneMapped: false }));
  const pts = [], thin = [], ring = (to, v, out = 0, m = 72) => { for (let i = 0; i < m; i++) to.push(...outline(v, 2 * Math.PI * i / m, out), ...outline(v, 2 * Math.PI * (i + 1) / m, out)); };
  ring(pts, 1, 0); ring(pts, 1, 3.5); ring(pts, 0.96, 3.5); ring(pts, 0);
  for (const v of [0.2, 0.4, 0.6, 0.8]) ring(thin, v, 0.6);
  for (let k = 0; k < 28; k++) { const u = 2 * Math.PI * k / 28; for (let i = 0; i < 8; i++) thin.push(...outline(i / 8, u, 0.6), ...outline((i + 1) / 8, u, 0.6)); }
  for (const sx of [1, -1]) for (const sz of [1, -1]) {          // claw feet
    const x = TUB.x + sx * 42, z = sz * 20, f = TUB.floor, seg = [[x, f, z], [x + sx * 7, f - 5, z + sz * 4], [x + sx * 3, FLOOR + 5, z + sz * 2], [x + sx * 7, FLOOR, z + sz * 4]];
    for (let i = 0; i < 3; i++) for (const o of [-1.6, 1.6]) pts.push(seg[i][0], seg[i][1], seg[i][2] + o, seg[i + 1][0], seg[i + 1][1], seg[i + 1][2] + o);
    for (const o of [-4, 0, 4]) pts.push(seg[2][0], seg[2][1], seg[2][2], seg[3][0], FLOOR, seg[3][2] + o);
  }
  { // the tap, over the foot end
    const x = TUB.x + TUB.a + 8, y = TUB.rim, P = [[x, y - 8, 0], [x, y + 10, 0], [x - 4, y + 14, 0], [x - 14, y + 14, 0], [x - 16, y + 9, 0]];
    for (let i = 0; i + 1 < P.length; i++) for (const o of [-1.3, 1.3]) pts.push(P[i][0], P[i][1], o, P[i + 1][0], P[i + 1][1], o);
    for (const o of [-9, 9]) pts.push(x, y + 2, 0, x, y + 2, o, x - 3, y + 2, o, x + 3, y + 2, o, x, y - 1, o, x, y + 5, o);
  }
  const lines = (p, m) => { const g = keep(geoms, new THREE.BufferGeometry()); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); const l = new THREE.LineSegments(g, m); l.renderOrder = 3; group.add(l); return l; };
  lines(pts, lineMat); lines(thin, faint);
  // porcelain: a dark glassy skin, so the tub reads as a thing while the player in it still shows
  {
    const M = 48, H = 8, pos = [], idx = [];
    for (let j = 0; j <= H; j++) for (let i = 0; i <= M; i++) pos.push(...outline(j / H, 2 * Math.PI * i / M));
    for (let j = 0; j < H; j++) for (let i = 0; i < M; i++) { const a = j * (M + 1) + i; idx.push(a, a + 1, a + M + 1, a + 1, a + M + 2, a + M + 1); }
    const g = keep(geoms, new THREE.BufferGeometry()); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, keep(mats, new THREE.MeshBasicMaterial({ color: 0x1d3340, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })));
    m.renderOrder = -1; group.add(m);
  }
  // the water
  const v = (TUB.water - TUB.floor) / (TUB.rim - TUB.floor), RI = 26, SE = 64, pos = [], idx = [];
  for (let r = 0; r <= RI; r++) for (let i = 0; i <= SE; i++) { const o = outline(v, 2 * Math.PI * i / SE); pos.push(TUB.x + (o[0] - TUB.x) * r / RI, TUB.water, o[2] * r / RI); }
  for (let r = 0; r < RI; r++) for (let i = 0; i < SE; i++) { const a = r * (SE + 1) + i; idx.push(a, a + 1, a + SE + 1, a + 1, a + SE + 2, a + SE + 1); }
  const wg = keep(geoms, new THREE.BufferGeometry()); wg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); wg.setIndex(idx);
  const U = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]);
  Object.assign(U, { uT: { value: 0 }, uLevel: { value: 0 }, uAt: { value: new THREE.Vector2(-30, 0) }, uColor: { value: new THREE.Color("#6fc3e8").lerp(accent, 0.2) }, uHit: { value: Array.from({ length: RINGS }, () => new THREE.Vector4(9, 0, 0, 0)) } });
  const wm = keep(mats, new THREE.ShaderMaterial({ uniforms: U, vertexShader: WATER_VERT, fragmentShader: WATER_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true, toneMapped: false }));
  const water = new THREE.Mesh(wg, wm); water.renderOrder = 5; group.add(water);
  // the drops, as short streaks
  const dp = new Float32Array(DROPS * 6), dg = keep(geoms, new THREE.BufferGeometry()); dg.setAttribute("position", new THREE.BufferAttribute(dp, 3).setUsage(THREE.DynamicDrawUsage));
  const drops = new THREE.LineSegments(dg, keep(mats, new THREE.LineBasicMaterial({ color: 0xcdefff, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }))); drops.frustumCulled = false; drops.renderOrder = 6; group.add(drops);

  return {
    group,
    update(t, level, score, at = [-30, 0]) {
      U.uT.value = t % 600; U.uLevel.value = level; U.uAt.value.set(at[0], at[1]);
      const on = score.onsets; let k = -1;
      { let lo = 0, hi = on.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (on[m] <= t) { k = m; lo = m + 1; } else hi = m - 1; } }
      for (let i = 0; i < RINGS; i++) { const a = k - i >= 0 ? t - on[k - i] : 9; U.uHit.value[i].set(a, a < 2.5 ? 1 : 0, 0, 0); }
      const each = DROPS / RINGS;
      for (let i = 0; i < RINGS; i++) for (let j = 0; j < each; j++) {
        const n = (i * each + j) * 6, a = k - i >= 0 ? t - on[k - i] : 9, s = (k - i) * 31 + j, up = 80 + 90 * rnd(s, 1), dir = 2 * Math.PI * rnd(s, 2), out = 12 + 34 * rnd(s, 3);
        const y = (u) => up * u - 490 * u * u;
        for (const [o, u] of [[0, a], [3, a - 0.018]]) {
          const live = a < LIFE && u > 0 && y(u) > 0 && !score.reduced;
          dp[n + o] = live ? at[0] + Math.cos(dir) * (4 + out * u) : 0; dp[n + o + 1] = live ? TUB.water + y(u) : TUB.floor; dp[n + o + 2] = live ? at[1] + Math.sin(dir) * (4 + out * u) : 0;
        }
        if (!(a < LIFE && a - 0.018 > 0 && y(a) > 0) || score.reduced) dp.fill(0, n, n + 6);
      }
      dg.attributes.position.needsUpdate = true;
    },
    dispose() { for (const g of geoms) g.dispose(); for (const m of mats) m.dispose(); group.removeFromParent(); },
  };
}
