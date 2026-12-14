// How each player of the Fart Orchestra moves on the rig: a song's recorded traces and note onsets turned into poses.
//
//   const score = performerScore(meta, "riff");                         // once per member (score-meta.json)
//   const sampler = createSampler(meta, tracesMeta, tracesBytes);       // once per song (traces.json, traces.bin)
//   const state = sampler.state("riff", t);                             // the Fig. 2 state, plus `drive` (smoothed)
//   const p = performerPose(roleOf(songId, member), t, state, score);   // a partial Pose, with `root` and `props`
//   rig.pose(pose(p));  figure.position.set(p.root.x, p.root.y, p.root.z);  figure.rotation.y = p.root.turn in radians
//   props.update(p);                                                    // createProps(): the stools, under `figure`
//
// Everything is a pure function of (role, t, state, score): no history, no Math.random, so a video frame can be drawn cold.
// Hips, feet and hands are placed in centimetres (feet planted, hands on the hips or the knees) and the joint angles
// are solved from them in closed form. The joint conventions, the pelvic roll, the scapulohumeral rhythm and the ranges of
// motion are CHIMERA's rig (src/rig/{rig,pose}.ts, commit 1061b98, MIT, Copyright (c) 2026 Jameson Hodge: see
// ../../tools/chimera-heads/CHIMERA-LICENSE), and the measurements below are its body.rig.bin's (CC0, MakeHuman).
// Frame: body cm, x forward, y up, z out of the body's right side; the floor is at FLOOR.
import { angelRole } from "./angel.js";
import { roamAt } from "./roam.js";

export const ROLES = ["lead", "rhythm", "bass", "kick", "snare", "hat", "singer", "seated", "bath", "idle", "strings", "winds", "keys", "orchestral-percussion", "chorister"];
export const FLOOR = -82.2;

/** The role a roster member plays; `bath`: the song's players in bathtubs (layout.js). */
export function roleOf(song, member, bath = []) {
  const id = member.id;
  if (bath.includes(id)) return "bath";
  if (song === "one-winged-angel") return angelRole(member.section);
  if (song === "through-the-fire-and-flames") {
    return { ember: "lead", frost: "lead", brand: "lead", rhythm: "rhythm", rime: "rhythm", cb: "bass",
      pno: "keys", glass: "keys", organ: "keys", horn: "winds", clarion: "winds", shriek: "winds", howl: "winds", cantus: "chorister" }[id]
      ?? "orchestral-percussion";
  }
  if (song === "thunderstruck") {
    const r = { riff: "lead", riff2: "lead", riff3: "lead", solo: "lead", rhythm: "rhythm", cb: "bass", bd: "kick", snare: "snare", cym: "hat" }[id];
    if (r) return r;
  }
  if (song === "cant-flush-this") {
    const r = { bd: "kick", snare: "snare", cym: "hat", cb: "bass", pno: "keys", sop: "winds" }[id];
    if (r) return r;
  }
  if (id === "snare" || id === "timp" || id === "bells") return "snare";
  if (id === "bd") return "kick";
  if (id === "cym") return "hat";
  return member.section === "choir" ? "singer" : "seated";
}

// ------------------------------------------------------------------ small maths
const RAD = Math.PI / 180;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, u) => a + (b - a) * u;
const smooth = (x) => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
const ramp = (a, b, x) => smooth((x - a) / (b - a));
const fract = (x) => x - Math.floor(x);
const wave = (b) => Math.cos(2 * Math.PI * b);               // 1 on every beat
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) / 4294967296; };
const V = (x, y, z) => [x, y, z];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => mul(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));
const mix3 = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
// quaternions [x, y, z, w]
const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const qinv = (q) => [-q[0], -q[1], -q[2], q[3]];
const qrot = (q, v) => {
  const tx = 2 * (q[1] * v[2] - q[2] * v[1]), ty = 2 * (q[2] * v[0] - q[0] * v[2]), tz = 2 * (q[0] * v[1] - q[1] * v[0]);
  return [v[0] + q[3] * tx + q[1] * tz - q[2] * ty, v[1] + q[3] * ty + q[2] * tx - q[0] * tz, v[2] + q[3] * tz + q[0] * ty - q[1] * tx];
};
const qx = (d) => [Math.sin(d * RAD / 2), 0, 0, Math.cos(d * RAD / 2)];
const qy = (d) => [0, Math.sin(d * RAD / 2), 0, Math.cos(d * RAD / 2)];
const qz = (d) => [0, 0, Math.sin(d * RAD / 2), Math.cos(d * RAD / 2)];
/** the turn taking x, y, z to three given orthonormal axes */
function qbasis(X, Y, Z) {
  const t = X[0] + Y[1] + Z[2];
  if (t > 0) { const s = 2 * Math.sqrt(t + 1); return [(Y[2] - Z[1]) / s, (Z[0] - X[2]) / s, (X[1] - Y[0]) / s, s / 4]; }
  if (X[0] > Y[1] && X[0] > Z[2]) { const s = 2 * Math.sqrt(1 + X[0] - Y[1] - Z[2]); return [s / 4, (Y[0] + X[1]) / s, (Z[0] + X[2]) / s, (Y[2] - Z[1]) / s]; }
  if (Y[1] > Z[2]) { const s = 2 * Math.sqrt(1 + Y[1] - X[0] - Z[2]); return [(Y[0] + X[1]) / s, s / 4, (Z[1] + Y[2]) / s, (Z[0] - X[2]) / s]; }
  const s = 2 * Math.sqrt(1 + Z[2] - X[0] - Y[1]); return [(Z[0] + X[2]) / s, (Z[1] + Y[2]) / s, s / 4, (X[1] - Y[0]) / s];
}

// ------------------------------------------------------------------ the score
/** What a member's movement needs of score-meta.json. Pure data; make it once. */
export function performerScore(meta, id, opts = {}) {
  const spans = meta.noteSpans?.[id] ?? [], onsets = [];
  for (let i = 0; i < spans.length; i += 2) if (!onsets.length || spans[i] - onsets[onsets.length - 1] > 0.02) onsets.push(spans[i]);
  // fast hits alternate hands, from the right
  const R = [], L = [];
  let left = true, prev = -9;
  for (const t of onsets) { left = t - prev < 0.2 ? !left : false; (left ? L : R).push(t); prev = t; }
  const barLen = 240 / meta.bpm, origin = meta.barOrigin ?? { bar: 39, time: meta.bar39Time ?? 0 };
  const downbeats = meta.downbeats?.length ? meta.downbeats : Array.from({ length: Math.ceil(meta.duration / barLen) + 2 }, (_, k) => (origin.time % barLen) + k * barLen);
  const score = { id, onsets, right: R, left: L, downbeats, sections: meta.sections ?? [], duration: meta.duration, seed: hash(id), reduced: !!opts.reduced, cross: opts.cross ?? null, roam: opts.roam ?? null };
  score.cues = leadCues(score);
  score.walks = walkCues(score);
  return score;
}
/** beats since the first downbeat, following the drum stem's bar lines */
export function beatAt(score, t) {
  const d = score.downbeats, n = d.length - 1;
  if (t <= d[0]) return 4 * (t - d[0]) / (d[1] - d[0]);
  if (t >= d[n]) return 4 * n + 4 * (t - d[n]) / (d[n] - d[n - 1]);
  const k = lastAt(d, t);
  return 4 * (k + (t - d[k]) / (d[k + 1] - d[k]));
}
/** index of the last of a sorted list at or before t (−1: none) */
function lastAt(list, t) {
  let lo = 0, hi = list.length - 1, at = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (list[m] <= t) { at = m; lo = m + 1; } else hi = m - 1; }
  return at;
}
/** The lead players' bars, matched to the stage camera's cues (the record's video, David Mallet, 1990): the sagging-neck
 *  camera gets the droop, the glass floor the duckwalk; the solo adds the swagger and a drop to one knee. */
function leadCues(score) {
  const out = [], d = score.downbeats, named = new Map(score.sections.map((s) => [s.name, s]));
  if (!named.has("Guitar Solo")) return out;
  for (const s of score.sections) {
    for (let k = Math.max(0, lastAt(d, s.start + 0.05)), c = 0; k + 1 < d.length && d[k] < s.end - 0.05; k++, c++) {
      let kind = null;
      if (score.id === "solo") {
        if (s.name !== "Guitar Solo") continue;
        // with somewhere to go (score.cross), the solo opens with a duckwalk across the stage and back: one cue of four bars
        if (score.cross && c < 4) { if (c === 0 && k + 4 < d.length) out.push({ kind: "cross", t0: d[k], t1: d[k + 4], bar: k }); continue; }
        kind = (score.cross ? ["knee", "swagger", "swagger", "droop"] : ["swagger", "duck", "droop", "swagger", "knee"])[(score.cross ? c - 4 : c) % (score.cross ? 4 : 5)];
      }
      else if (s.name === "Intro") kind = c >= 8 && c < 11 ? "duck" : null;  // bouncing on the beat from the first bar
      else if (s.name === "Thunder!") kind = [null, "droop", null, "duck"][c % 4];
      else if (s.name.startsWith("Verse")) kind = c % 8 === 3 ? "droop" : null;
      else if (s.name.includes("Chorus")) kind = c % 8 === 2 ? "duck" : null;
      // only a bar the player plays in; the two outer riffs duckwalk in mirror image
      const o = lastAt(score.onsets, d[k + 1] - 0.05);
      if (kind && o >= 0 && score.onsets[o] >= d[k] - 0.05) out.push({ kind, t0: d[k], t1: d[k + 1], bar: score.id === "riff3" ? k + 1 : k });
    }
  }
  return out;
}
/** The rhythm guitar and bass step up to the backing microphones for the choruses and back to the amps after them. */
function walkCues(score) {
  const out = [];
  if (!score.sections.some((s) => s.name === "Guitar Solo")) return out;
  for (const s of score.sections) if (s.name.includes("Chorus") || s.name === "It's Alright") {
    out.push({ t0: s.start - 1.5, t1: s.start + 0.1, d: 1 }, { t0: s.end - 0.1, t1: s.end + 1.5, d: -1 });
  }
  return out;
}
/** a drummer's seat over its landing: 0 on every hit, 1 at the top of a wound-up stroke */
function lift(onsets, t) {
  const k = lastAt(onsets, t), a = k < 0 ? 9 : t - onsets[k], b = k + 1 < onsets.length ? onsets[k + 1] - t : 9;
  return smooth(a / 0.16) * smooth(b / 0.1) * (0.4 + 0.6 * (1 - smooth((b - 0.12) / 0.45)));
}
/** the shake of recent onsets, 0..~1 */
function jolt(onsets, t) {
  let j = 0;
  for (let k = lastAt(onsets, t); k >= 0 && t - onsets[k] < 0.6; k--) { const x = (t - onsets[k]) / 0.07; j += x * x * Math.exp(2 - 2 * x); }
  return j / (1 + 0.5 * j);
}
/** 0..1: how near t is to a note of the part, fading over two seconds either side of its playing */
function presence(score, t) {
  const o = score.onsets, k = lastAt(o, t), a = k < 0 ? 9 : t - o[k], b = k + 1 < o.length ? o[k + 1] - t : 9;
  return Math.max(1 - ramp(0.8, 2.2, a), 1 - ramp(0.3, 1.2, b));
}

// ------------------------------------------------------------------ the traces
const HEAT_TAU = 0.4, HEAT_ON = 0.12;
/** The recorded traces as Fig. 2 states: index.html's sampleTraces in its fixed-frame form (a pure function of t), and
 *  `drive` = { p, l, slow, f }: pressure and level smoothed over a tenth of a second and normalised to the member's own
 *  loud notes, the level over 0.4 s, and the pitch's place in the member's range (0..1). */
export function createSampler(meta, tm, bin) {
  const n = tm.members.length, F = tm.fields.length, at = Object.fromEntries(tm.fields.map((f, i) => [f, i]));
  const top = tm.frames - 1, sc = tm.scale, roster = new Map(meta.roster.map((m) => [m.id, m])), norms = new Map();
  const read = (f, i, j) => bin[(f * n + i) * F + j];
  const normOf = (i) => {
    if (!norms.has(i)) {
      const hist = new Uint32Array(256), hp = new Uint32Array(256); let c = 0, lo = 255, hi = 0;
      for (let f = 0; f <= top; f++) { const l = read(f, i, at.level), p = read(f, i, at.P), q = read(f, i, at.f0); if (l > 2) { hist[l]++; hp[p]++; c++; if (q) { if (q < lo) lo = q; if (q > hi) hi = q; } } }
      const pct = (h) => { let s = 0; for (let v = 0; v < 256; v++) { s += h[v]; if (s >= 0.92 * c) return Math.max(8, v); } return 255; };
      norms.set(i, { l: pct(hist), p: pct(hp), lo, hi: Math.max(hi, lo + 12) });
    }
    return norms.get(i);
  };
  const drive = (i, t) => {
    const N = normOf(i), x = t * tm.fps, d = { p: 0, l: 0, slow: 0, f: 0.4 };
    let wf = 0, ws = 0, wq = 0.02, sq = 0.4 * 0.02;
    for (let f = Math.ceil(x - 12); f <= Math.floor(x + 12); f++) {
      const g = clamp(f, 0, top), u = (f - x) / 12, hs = 0.5 + 0.5 * Math.cos(Math.PI * u), l = read(g, i, at.level) / N.l;
      ws += hs; d.slow += hs * Math.min(1.25, l);
      const q = read(g, i, at.f0), k = q ? hs * Math.min(1, l) : 0;
      wq += k; sq += k * clamp((q - N.lo) / (N.hi - N.lo), 0, 1);
      if (Math.abs(f - x) < 4) { const w = 0.5 + 0.5 * Math.cos(Math.PI * (f - x) / 4); wf += w; d.l += w * Math.min(1.25, l); d.p += w * Math.min(1.25, read(g, i, at.P) / N.p); }
    }
    d.p /= wf; d.l /= wf; d.slow /= ws; d.f = sq / wq;
    return d;
  };
  return {
    has: (id) => tm.members.includes(id),
    state(id, t) {
      const m = roster.get(id) ?? {}, i = tm.members.indexOf(id);
      const st = { aperture: 0, pressure: 0, flow: 0, f0: 0, level: 0, progress: 0, tone: m.tone ?? 0.5, surface: m.surface ?? 0, sbd: !!m.sbd, playing: false, heat: 0, drive: { p: 0, l: 0, slow: 0, f: 0.4 } };
      if (i < 0) return st;
      const x = clamp(t * tm.fps, 0, top), f = Math.floor(x), fr = x - f, g = Math.min(top, f + 1);
      const val = (j) => lerp(read(f, i, j), read(g, i, j), fr);
      const hz = (q) => (q ? 20 * Math.pow(4000 / 20, q / 255) : 0);
      const lvl = (val(at.level) / 255) * sc.level;
      let k = 0, j = f, src = null;
      if (t >= 0 && t <= meta.duration) {
        if (lvl > 0.008 || val(at.P) > 2) { k = 1; src = [val(at.ap), val(at.P), val(at.flow), lvl]; }
        else for (const tail = Math.ceil(-Math.log(HEAT_ON) * HEAT_TAU * tm.fps); j >= Math.max(0, f - tail); j--) {
          const l = (read(j, i, at.level) / 255) * sc.level;
          if (l <= 0.008 && read(j, i, at.P) <= 2) continue;
          k = Math.exp(-(t - j / tm.fps) / HEAT_TAU); src = [read(j, i, at.ap), read(j, i, at.P), read(j, i, at.flow), l]; break;
        }
      }
      if (src && k > HEAT_ON) {
        st.playing = true; st.heat = k;
        st.aperture = (src[0] / 255) * sc.ap * k; st.pressure = (src[1] / 255) * sc.P * (k === 1 ? 1 : 0.4 + 0.6 * k); st.flow = (src[2] / 255) * sc.flow * k;
        st.level = src[3] * k; st.f0 = hz(read(j, i, at.f0));
        const sp = meta.noteSpans?.[id] ?? []; let lo = 0, hi = (sp.length >> 1) - 1, a = -1;
        while (lo <= hi) { const c = (lo + hi) >> 1; if (sp[2 * c] <= t) { a = c; lo = c + 1; } else hi = c - 1; }
        if (a >= 0) st.progress = clamp((t - sp[2 * a]) / Math.max(0.01, sp[2 * a + 1]), 0, 1);
      }
      st.drive = drive(i, t);
      return st;
    },
  };
}
function driveOf(state) {
  if (!state) return { p: 0, l: 0, slow: 0, f: 0.4 };
  if (state.drive) return state.drive;
  const p = clamp((state.pressure || 0) / 4.2, 0, 1.2), l = clamp((state.level || 0) / 0.7, 0, 1.2);
  return { p, l, slow: l, f: state.f0 > 0 ? clamp(Math.log2(state.f0 / 40) / 5, 0, 1) : 0.4 };
}

// ------------------------------------------------------------------ the skeleton, solved
const HIPS = [0.84, 1.56, 0];
const TRUNK = [["spine1", [-3.72, 17.72, 0]], ["spine2", [0.89, 6.98, 0]], ["chest", [-0.86, 5.99, 0]], ["upperchest", [-2.16, 13.55, 0]]];
const SHARE = { flex: [0.32, 0.28, 0.22, 0.18], bend: [0.25, 0.25, 0.25, 0.25], twist: [0.1, 0.2, 0.3, 0.4] };
const HIP = [-1.6, 8.47, 10.85], THIGH = [3.45, -41.61, 0], SHIN = [-1.17, -43.61, 0];
const LT = Math.hypot(THIGH[0], THIGH[1]), LS = Math.hypot(SHIN[0], SHIN[1]);
const KNEE0 = (Math.atan2(THIGH[1], THIGH[0]) - Math.atan2(SHIN[1], SHIN[0])) / RAD;
const CLAV = [7.25, 13.29, 2.28], SHOULDER = [-0.46, -3.01, 16.37], LU = 25.18, LF = 26.75;
/** CHIMERA's ranges of motion (pose.ts), degrees */
const RANGE = {
  arm: { raise: [0, 180], plane: [-60, 140], rotate: [-90, 90], elbow: [0, 150], turn: [-90, 90], wrist: [-70, 80], deviate: [-35, 20] },
  leg: { flex: [-30, 135], abduct: [-30, 60], rotate: [-45, 100], knee: [0, 150], ankle: [-50, 25], invert: [-20, 35], toes: [-40, 70] },
};
const inRange = (part, r) => { for (const k in r) if (k in part) part[k] = clamp(part[k], r[k][0], r[k][1]); return part; };
/** a distance kept below `most`, easing into it over the last `ease` cm */
const reachTo = (d, most, ease) => (d < most - ease ? d : most - ease + ease * Math.tanh((d - most + ease) / ease));
function pelvicRoll(flex) { return flex < -10 ? 0.5 * (flex + 10) : flex <= 55 ? 0 : flex <= 110 ? 0.4 * (flex - 55) : 22 + 0.9 * (flex - 110); }

function solveLeg(d, swivel, pitch, left) {
  // d: hip to ankle in the trunk's frame (a left leg's mirrored to a right's)
  const D = reachTo(Math.max(22, Math.hypot(d[0], d[1], d[2])), 85.1, 2.5);
  const dir = mul(norm(d), D);
  const knee = Math.max(0, Math.acos(clamp((D * D - LT * LT - LS * LS) / (2 * LT * LS), -1, 1)) / RAD - KNEE0);
  let v = add(THIGH, qrot(qz(-knee), SHIN));
  v = qrot(qy(-swivel), v);
  // out to the side: v turned about x until its z is d's; then forward about z
  const m = Math.hypot(v[1], v[2]), phi = Math.atan2(v[2], -v[1]);
  const abduct = (Math.asin(clamp(dir[2] / m, -1, 1)) - phi) / RAD;
  const w = qrot(qx(-abduct), v);
  let flex = (Math.atan2(dir[1], dir[0]) - Math.atan2(w[1], w[0])) / RAD;
  flex = ((flex + 180) % 360 + 360) % 360 - 180;
  return { flex, abduct, rotate: swivel, knee, pitch, left };
}
/** The whole body solved: hips and spine as given, feet to their ankles' places, hands to their wrists'. */
function solve(S, handsFor) {
  const Qb = qmul(qmul(qy(S.turn), qz(-S.tip)), qx(S.lean)), root = add(HIPS, [S.x, S.y, S.z]);
  let roll = 0, legs = null;
  for (let it = 0; it < 5; it++) {
    const Qh = qmul(Qb, qz(roll));
    legs = {};
    for (const s of ["R", "L"]) {
      const k = s === "R" ? 1 : -1, hip = add(root, qrot(Qh, [HIP[0], HIP[1], k * HIP[2]]));
      const d = qrot(qinv(Qb), sub([S[s + "x"], S[s + "y"], S[s + "z"]], hip));
      const l = legs[s] = solveLeg([d[0], d[1], k * d[2]], S[s + "s"], S[s + "p"], k < 0);
      l.hip = hip;
    }
    roll = (pelvicRoll(legs.R.flex) + pelvicRoll(legs.L.flex)) / 2;
  }
  const out = { body: { tip: S.tip, lean: S.lean, turn: S.turn, x: S.x, y: S.y, z: S.z }, spine: { flex: S.sf, bend: S.sb, twist: S.st }, neck: { flex: S.nf, bend: S.nb, twist: S.nt }, arms: {}, legs: {}, root: { x: S.rx, y: S.ry, z: S.rz, turn: S.rt }, props: [] };
  const knees = {};
  for (const s of ["R", "L"]) {
    const l = legs[s], mir = (q) => (l.left ? [-q[0], -q[1], q[2], q[3]] : q);
    const Wt = qmul(qmul(qmul(Qb, mir(qz(l.flex))), mir(qx(-l.abduct))), mir(qy(-l.rotate)));
    knees[s] = add(l.hip, qrot(Wt, THIGH));
    const Ws = qmul(Wt, mir(qz(-l.knee)));
    const up = qrot(qinv(Ws), [0, 1, 0]), uz = l.left ? -up[2] : up[2];
    const invert = Math.asin(clamp(uz, -1, 1)) / RAD, ankle = Math.atan2(-up[0], up[1]) / RAD - l.pitch;
    out.legs[s] = inRange({ flex: l.flex, abduct: l.abduct, rotate: l.rotate, knee: l.knee, ankle, invert, toes: 0.45 * Math.max(0, S[s + "t"]) }, RANGE.leg);
  }
  // the trunk up to the shoulders
  let W = qmul(Qb, qz(roll)), P = root;
  const frames = { hips: { q: W, p: P } };
  TRUNK.forEach(([name, off], j) => {
    P = add(P, qrot(W, off));
    let q = qmul(qmul(qy(SHARE.twist[j] * S.st), qz(-SHARE.flex[j] * S.sf)), qx(SHARE.bend[j] * S.sb));
    if (j < 2) q = qmul(qz((j ? -0.45 : -0.55) * roll), q);
    W = qmul(W, q);
    frames[name] = { q: W, p: P };
  });
  const hands = handsFor(S, frames, knees, out);
  for (const s of ["R", "L"]) out.arms[s] = solveArm(hands[s], W, P, s === "L");
  return out;
}
function solveArm(h, W, P, left) {
  const flip = (v) => (left ? [v[0], v[1], -v[2]] : v), inv = qinv(W);
  const w = flip(qrot(inv, sub(h.at, P))), pole = flip(h.pole);
  let raise = 30, plane = 45, r = 0, elbow = 60;
  for (let it = 0; it < 5; it++) {
    const sn = Math.sin(plane * RAD), up = smooth((raise - 30) / 150), level = Math.sin(Math.min(180, raise) * RAD);
    const shrug = (h.shrug ?? 0) + 10 * up, reach = 14 * (Math.max(0, sn) + Math.max(0, (plane - 90) / 90)) * level - 12 * up;
    const sh = add(CLAV, qrot(qmul(qy(reach), qx(-shrug)), SHOULDER));
    const d = sub(w, sh), D = reachTo(Math.max(8, Math.hypot(...d)), LU + LF - 0.4, 3), n = norm(d);
    const ca = clamp((LU * LU + D * D - LF * LF) / (2 * LU * D), -1, 1), p = norm(sub(pole, mul(n, dot(pole, n))));
    const u = add(mul(n, ca), mul(p, Math.sqrt(1 - ca * ca)));
    raise = Math.acos(clamp(-u[1], -1, 1)) / RAD;
    plane = Math.atan2(u[0], u[2]) / RAD;
    const ax = [-Math.cos(plane * RAD), 0, Math.sin(plane * RAD)], s2 = Math.sin(raise * RAD / 2);
    const globe = [ax[0] * s2, 0, ax[2] * s2, Math.cos(raise * RAD / 2)];
    const f = qrot(qinv(globe), norm(sub(mul(n, D), mul(u, LU))));
    elbow = Math.acos(clamp(-f[1], -1, 1)) / RAD;
    r = Math.atan2(f[2], f[0]) / RAD;
  }
  const cs = Math.cos(plane * RAD), turnOut = 40 * smooth((raise - 90) / 90) * cs * cs;
  return { shrug: h.shrug ?? 0, reach: 0, ...inRange({ raise, plane, rotate: r - turnOut, elbow, turn: h.turn ?? 0, wrist: h.wrist ?? 0, deviate: h.deviate ?? 0 }, RANGE.arm) };
}

// ------------------------------------------------------------------ stances: flat sets of numbers, mixed before solving
// x y z: the hips moved (cm); tip lean turn: the whole body; s*/n*: spine and neck flex, bend, twist; R*/L*: an ankle's
// place, its knee's swivel out, its foot's pitch (toes down) and its toes; r*: the figure's root on the stage;
// hand: 0 on the hips, 1 on the knees; fist: the right fist up
const ANK = [1.52, -75.19, 10.85];
const stance = (o = {}) => ({
  x: 0, y: -2, z: 0, tip: 0, lean: 0, turn: 0, sf: 0, sb: 0, st: 0, nf: 0, nb: 0, nt: 0,
  Rx: ANK[0], Ry: ANK[1], Rz: ANK[2], Rs: 8, Rp: 0, Rt: 0, Lx: ANK[0], Ly: ANK[1], Lz: -ANK[2], Ls: 8, Lp: 0, Lt: 0,
  rx: 0, ry: 0, rz: 0, rt: 0, fist: 0, hand: 0, offR: 0, offL: 0, ...o,
});
function blend(list) {
  const out = stance(), total = list.reduce((s, [w]) => s + w, 0) || 1;
  for (const k in out) { out[k] = 0; for (const [w, s] of list) out[k] += (w / total) * s[k]; }
  return out;
}
const windowOf = (c, t, e = 0.2) => ramp(c.t0 - e, c.t0 + e, t) * (1 - ramp(c.t1 - e, c.t1 + e, t));
/** where a walker's body and each foot are along their steps (cm), and how high each foot is */
function walk(score, t, dist) {
  const w = { body: 0, R: 0, L: 0, hR: 0, hL: 0 };
  for (const c of score.walks) {
    const u = clamp((t - c.t0) / (c.t1 - c.t0), 0, 1), a = ramp(0, 0.55, u), b = ramp(0.45, 1, u);
    w.body += c.d * dist * smooth(u); w.R += c.d * dist * a; w.L += c.d * dist * b;
    w.hR += 5 * Math.sin(Math.PI * a) ** 2; w.hL += 5 * Math.sin(Math.PI * b) ** 2;
  }
  return w;
}
/** breathing and a slow shift of weight: what everyone does */
function breathe(s, score, t, k = 1) {
  const a = 2 * Math.PI * (t * 0.23 + score.seed), b = 2 * Math.PI * (t * 0.071 + 3 * score.seed);
  s.sf += 0.9 * k * Math.sin(a); s.y += 0.25 * k * Math.sin(a); s.nf += 1.2 * k * Math.sin(a + 0.6);
  s.sb += 1.1 * k * Math.sin(b); s.nt += 5 * k * Math.sin(b + 1.3); s.z += 0.7 * k * Math.sin(b);
  return s;
}
/** bracing: the note's pressure bends the knees and tips the pelvis, its onset jolts the seat */
function brace(s, d, j, k = 1) {
  s.y -= k * (3.2 * d.p + 1.2 * j); s.x -= k * 3 * d.p; s.tip += k * 6 * d.p; s.sf += k * 5 * d.p - k * 2.5 * j; s.nf -= k * (8 * d.p + 3 * j);
  return s;
}

// --- the band: no instruments, seats to the audience -------------------------------
const BACK = 180;                                            // a rocker's root turn: facing upstage
const sideOf = (score) => (score.seed < 0.5 ? 1 : -1);
/** hands on the hips (S.hand 0) or the knees (1), the right fist in the air (S.fist) */
function rockHands(S, frames, knees) {
  const Q = frames.upperchest.q;
  const one = (s) => {
    const k = s === "R" ? 1 : -1, h = clamp(S.hand, 0, 1), f = s === "R" ? clamp(S.fist, 0, 1) : 0;
    const hip = add(frames.hips.p, qrot(frames.hips.q, [5, 13, 20.5 * k])), knee = add(knees[s], [-7, 15, 2 * k]);
    const up = add(frames.upperchest.p, qrot(Q, [20, 52, 30 * k])), out = qrot(Q, [26, 0, 12 * k]);
    return {
      at: add(mix3(mix3(hip, knee, h), up, f), mul(out, 4 * f * (1 - f))), pole: qrot(Q, mix3([-0.45, -0.1, 0.9 * k], [-0.1, -0.6, 0.8 * k], f)),
      turn: lerp(lerp(40, 15, h), 0, f), wrist: lerp(lerp(-35, -50, h), 10, f),
    };
  };
  return { R: one("R"), L: one("L") };
}
function leadStance(t, d, score, g) {
  const b = beatAt(score, t), j = jolt(score.onsets, t), here = presence(score, t), e = g * here, z = sideOf(score);
  const tap = 0.5 - 0.5 * wave(b);                            // 0 on the beat, 1 between
  const sway = Math.sin(Math.PI * b / 2);
  // at rest: hands on hips, weight on one leg, a look over the shoulder; playing: the seat out and pumping on the beat
  const rest = breathe(stance({ y: -3, z: 4 * z, lean: 3 * z, sb: -6 * z, Rz: 15, Lz: -16, Rx: -3, Lx: 4, Rs: 14, Ls: 16, sf: 2, st: 14 * z, nt: 46 * z, nf: 2, rt: BACK }), score, t);
  const play = stance({
    y: -13 - 4 * e * (1 - tap), x: -8 - 4 * e * (1 - tap), z: 5 * e * sway, lean: 3 * e * sway, sb: -6 * e * sway, st: 12 * z + 5 * e * sway,
    tip: 20 + 8 * e * (1 - tap), sf: 6 - 8 * e * (1 - tap), nf: -8 + 12 * e * wave(b), nt: 44 * z, nb: 3 * e * sway,
    Rx: 0, Rz: 20, Rs: 22, Lx: 3, Lz: -20, Ls: 22, [z > 0 ? "Lp" : "Rp"]: 12 * e * tap, rt: BACK,
  });
  const list = [];
  let left = 1;
  for (const c of score.cues) {
    if (t < c.t0 - 0.25 || t > c.t1 + 0.25 || !g) continue;
    const w = windowOf(c, t), u = clamp((t - c.t0) / (c.t1 - c.t0), 0, 1), lb = 4 * u, dir = c.bar % 2 ? 1 : -1;
    left -= w;
    list.push([w, c.kind === "cross" ? crossMove(u, score.cross) : leadMove(c.kind, u, lb, dir)]);
  }
  list.push([Math.max(0, left) * here, play], [Math.max(0, left) * (1 - here), rest]);
  return brace(blend(list), d, j, 0.6 + 0.4 * g);
}
/** Where the duckwalk across the stage is at u (0..1 over its cue): out along the path in a hop a beat for the first
 *  half, round on the spot, and back. `cross` is { to, bow } in the figure's own root frame (band.js): the far end, and
 *  how far the middle bows out towards the audience. Returns the root offset [x, z], the heading (the root's turn,
 *  degrees) and the hop phase. */
export function crossAt(u, cross) {
  const beats = 16 * clamp(u, 0, 1), half = 8, out = beats < half, b = out ? beats : beats - half;
  const hopped = (Math.floor(Math.min(half - 1e-4, b)) + smooth(fract(Math.min(half - 1e-4, b)))) / half;
  const s = out ? hopped : 1 - hopped, [tx, tz] = cross.to, [bx, bz] = cross.bow;
  const x = tx * s + 4 * bx * s * (1 - s), z = tz * s + 4 * bz * s * (1 - s);
  const dx = tx + 4 * bx * (1 - 2 * s), dz = tz + 4 * bz * (1 - 2 * s);
  // face the way it goes (the rig faces +x at turn 0); round through the audience side at the far end, over a beat
  const ahead = Math.atan2(-dz, dx) * 180 / Math.PI, spin = smooth(clamp(beats - (half - 0.5), 0, 1));
  return { x, z, turn: ahead + 180 * spin, hop: Math.sin(Math.PI * fract(b)) ** 2 * (b >= half ? 0 : 1), b };
}
function crossMove(u, cross) {
  const c = crossAt(u, cross), S = leadMove("duck", 0.5, c.b % 4, 1);
  Object.assign(S, { rx: c.x, rz: c.z, rt: c.turn, y: -27 + 6 * c.hop });
  return S;
}
function leadMove(kind, u, lb, dir) {
  const tap = 0.5 - 0.5 * wave(lb), sway = Math.sin(Math.PI * lb / 2);
  if (kind === "duck") {
    // Chuck Berry's duckwalk as Angus Young does it: hopping along on one bent leg, the other kicked out ahead, the head
    // nodding, a fist up; two hops out across the stage, a turn (seat to the audience), two hops back
    const step = (Math.floor(Math.min(3.9999, lb)) + smooth(fract(Math.min(3.9999, lb)))) / 4, hop = lb >= 4 ? 0 : Math.sin(Math.PI * fract(lb)) ** 2;
    const S = stance({
      y: -27 + 6 * hop, x: -7, tip: 21, sf: 22, nf: -14 + 15 * wave(lb), st: -6 * sway, fist: 1,
      rz: 44 * dir * (1 - Math.abs(2 * step - 1)), rt: BACK + 62 * dir * Math.cos(Math.PI * step), lean: 2 * sway,
    });
    const [h, f] = dir > 0 ? ["R", "L"] : ["L", "R"], k = h === "R" ? 1 : -1;
    Object.assign(S, { [h + "x"]: -4, [h + "y"]: ANK[1] + 6.5 * hop, [h + "z"]: k * 7, [h + "s"]: 14, [h + "p"]: 20 * hop });
    Object.assign(S, { [f + "x"]: 32 + 15 * tap, [f + "y"]: ANK[1] + 11 + 18 * tap, [f + "z"]: -k * 13, [f + "s"]: 10, [f + "p"]: -8 + 14 * tap });
    return S;
  }
  if (kind === "droop") {
    // the seat so heavy that it sags through the bar, and is hauled up on the next downbeat
    const sag = u < 0.8 ? ramp(0, 0.8, u) : 1 - ramp(0.8, 1, u);
    return stance({
      y: -10 - 22 * sag, x: -8 - 12 * sag, z: 3 * sway, lean: 4 * sway, sb: -5 * sway, tip: 18 + 22 * sag, sf: 8 + 18 * sag, nf: -6 - 24 * sag + 8 * wave(lb), nt: 10 * dir, hand: ramp(0.35, 1, sag),
      Rx: 0, Rz: 20, Rs: 24, Lx: 2, Lz: -20, Ls: 24, rt: BACK,
    });
  }
  if (kind === "knee") {
    // down on one knee, seat to the audience, the fist up
    const down = Math.sin(Math.PI * clamp(u, 0, 1)) ** 0.8;
    return stance({ y: -2 - 43 * down, x: -2, tip: 4 * down, sf: -4 * down, nf: -14 * down + 10 * wave(lb), nt: 34 * down, st: 12 * down, fist: down, Rx: lerp(-4, -35, down), Ry: ANK[1] + 10 * down, Rz: 14, Rs: 6, Rp: 68 * down, Rt: 70 * down, Lx: lerp(8, 36, down), Lz: -15, Ls: 12, rt: BACK });
  }
  // the swagger: the seat thrown from side to side, one heel up at a time
  return stance({
    y: -12 - 3 * (1 - tap), x: -7, z: 10 * sway, lean: 5 * sway, tip: 18, sb: -13 * sway, st: 12 * Math.sin(Math.PI * lb / 2 + 0.7), sf: 2, nf: -8 + 10 * wave(lb), nb: -7 * sway, nt: 34 * Math.sin(Math.PI * lb / 4),
    Rx: -2, Rz: 20, Rs: 22, Lx: 2, Lz: -20, Ls: 20, Rp: 26 * Math.max(0, -sway) ** 2, Ry: ANK[1] + 8 * Math.max(0, -sway) ** 2, Lp: 26 * Math.max(0, sway) ** 2, Ly: ANK[1] + 8 * Math.max(0, sway) ** 2, rt: BACK,
  });
}
function bandStance(kind, t, d, score, g) {
  const b = beatAt(score, t), j = jolt(score.onsets, t), here = presence(score, t), e = g * here, bass = kind === "bass";
  const tap = 0.5 - 0.5 * wave(b), sway = Math.sin(Math.PI * b / (bass ? 4 : 2) + (bass ? 0.6 : 0)), two = wave(b / 2 - 0.5);
  const w = walk(score, t, g ? 38 : 0), rt = BACK + (bass ? 24 : -24);
  const s = breathe(stance(bass
    ? { y: -13 - 3 * e * (1 - tap), x: -9, Rx: 0, Rz: 21, Lx: 2, Lz: -21, Rs: 24, Ls: 24, tip: 22 + 4 * e * two, sf: 8, z: 7 * e * sway, lean: 4 * e * sway, sb: -7 * e * sway, nf: -8 + 8 * e * two, nt: -30, st: -8, rt }
    : { y: -12 - 4 * e * (1 - tap), x: -8 - 3 * e * (1 - tap), Rx: 0, Rz: 18, Lx: 4, Lz: -18, Rs: 20, Ls: 20, tip: 20 + 7 * e * (1 - tap), sf: 8 - 6 * e * (1 - tap), z: 2 * e * sway, st: 8 + 4 * e * sway, nf: -8 + 9 * e * wave(b), nt: 32 + 6 * e * sway, rt }), score, t, 0.7);
  // a stamping foot: the bass's right heel, the rhythm's left toes
  if (bass) { s.Rp = 14 * e * tap; s.Ry += 3 * e * tap; } else s.Lp = -14 * e * tap;
  // stepping up to the microphones: backwards, seat first. The stride is along the stage; the feet are in the turned body's frame
  const c = Math.cos(rt * RAD), n = Math.sin(rt * RAD), fr = w.R - w.body, fl = w.L - w.body;
  s.rx = w.body; s.Rx += c * fr; s.Rz += n * fr; s.Lx += c * fl; s.Lz += n * fl; s.Ry += w.hR; s.Ly += w.hL; s.y -= 0.35 * (w.hR + w.hL);
  return brace(s, d, j, 0.75);
}

// --- drums: played with the seat ---------------------------------------------------
const SEAT = { y: -43.5, x: -2, sf: 6, Rx: 40, Lx: 40, Rz: 23, Lz: -23, Rs: 6, Ls: 6 };
const stool = (out) => out.props.push({ kind: "stool", p: [-4, -43.5, 0], q: [0, 0, 0, 1] });
/** -1..1: the side the seat has snapped to, changing over on every hit and there when it lands */
export function snap(onsets, t) {
  const n = onsets.length;
  if (!n) return 0;
  const k = lastAt(onsets, t), gap = (i) => (i < 0 || i + 1 >= n ? 9 : onsets[i + 1] - onsets[i]);
  const at = (i) => (i < 0 || i >= n ? 0 : (i % 2 ? -1 : 1) * Math.min(1, gap(i - 1) / 0.3, gap(i) / 0.3));
  if (k + 1 >= n) return at(k) * (1 - ramp(0.5, 1, t - onsets[k]));
  return lerp(at(k), at(k + 1), smooth(1 - (onsets[k + 1] - t) / Math.min(0.16, gap(k))));
}
function drumStance(role, t, d, score, g) {
  const b = beatAt(score, t), j = jolt(score.onsets, t), here = presence(score, t), k = g ? 1 : 0.35;
  const s = breathe(stance({ y: -22, x: -17, tip: 34, sf: 26, nf: -34 + 5 * g * here * wave(b), Rx: 2, Lx: 2, Rz: 23, Lz: -23, Rs: 28, Ls: 28, hand: 1, rt: BACK }), score, t, 0.7);
  const down = here * k * (1 - lift(score.onsets, t));
  if (role === "kick") { s.y += 5 * here * k - 12 * down; s.x -= 4 * down; s.sf += 4 * down; }          // the whole seat dropped on the bass drum's beat
  else if (role === "snare") { const z = k * snap(score.onsets, t); s.z = 7.5 * z; s.lean = 6 * z; s.sb = -9 * z; s.y -= 2 * j * here * k; }   // thrown from side to side
  else { s.tip += 8 * down; s.sf -= 8 * down; s.x -= 2 * down; s.y -= 2 * down; }                          // a small quick shake
  s.tip += 4 * d.p; s.nf -= 3 * d.p;
  return s;
}

// --- singers and valve players ----------------------------------------------------
function singerStance(t, d, score, g) {
  const b = beatAt(score, t), here = presence(score, t), j = jolt(score.onsets, t), slow = clamp(d.slow, 0, 1.2);
  const up = breathe(stance({ y: -2, Rz: 14, Lz: -14, Rs: 12, Ls: 12, sf: 2, nf: 4 + 5 * g * here * wave(b), rt: BACK }), score, t);
  // braced: hands on the knees, seat back, looking up, back to the audience; deeper with the pressure
  const w = clamp(0.8 * here + 0.3 * slow, 0, 1), k = d.p;
  const set = stance({ y: -23 - 5 * k - 2 * j, x: -18 - 3 * k, tip: 38 + 6 * k, sf: 32 - 5 * j, nf: -42 - 6 * k + 4 * g * wave(b), Rx: 3, Lx: 3, Rz: 19, Lz: -19, Rs: 24, Ls: 24, hand: 1, z: 1.5 * g * Math.sin(Math.PI * b / 2), rt: BACK });
  const s = blend([[1 - smooth(w), up], [smooth(w), set]]);
  // a loud note kicks a leg up behind
  const kick = g * ramp(0.62, 0.95, slow), side = score.seed < 0.5 ? "R" : "L", z = side === "R" ? 1 : -1;
  s[side + "x"] = lerp(s[side + "x"], -46, kick); s[side + "y"] = lerp(s[side + "y"], -44, kick); s[side + "z"] = lerp(s[side + "z"], 24 * z, kick); s[side + "p"] += 40 * kick; s[side + "s"] = lerp(s[side + "s"], 34, kick);
  s["off" + side] = kick;
  s.z -= 8 * z * kick; s.lean -= 5 * z * kick; s.sb += 4 * z * kick;
  return s;
}
function singerHands(S, frames, knees, out) {
  const one = (s) => {
    const u = clamp(S.hand, 0, 1) * (1 - clamp(S["off" + s], 0, 1)), k = s === "R" ? 1 : -1, hang = add(add(frames.upperchest.p, qrot(frames.upperchest.q, [4, 8, 20 * k])), [7, -46, 5 * k]);
    return { at: mix3(hang, add(knees[s], [-7, 15, 2 * k]), u), pole: qrot(frames.upperchest.q, [-0.35, 0.05, 0.9 * k]), turn: lerp(10, 15, u), wrist: lerp(5, -50, u) };
  };
  return { R: one("R"), L: one("L") };
}

// --- seated orchestra -------------------------------------------------------------
function seatedStance(t, d, score, g) {
  const b = beatAt(score, t), here = presence(score, t), j = jolt(score.onsets, t), z = score.seed < 0.5 ? 1 : -1;
  const s = breathe(stance({ ...SEAT, sf: 0, Rz: 15, Lz: -15, Rs: 10, Ls: 10 }), score, t);
  const sway = Math.sin(Math.PI * b / 4 + 6 * score.seed) * g * here;
  // the polite lean: weight onto one side and the other cheek off the chair, further the harder it blows
  const up = clamp(0.3 * here * d.slow + 0.75 * d.p * d.slow, 0, 1.1);
  s.lean = 11 * z * up + 1.2 * sway; s.z = 4 * z * up; s.y += 3.2 * up + 1.4 * j * d.l; s.sb = -9 * z * up + 4 * sway; s.st = 5 * sway; s.nb = -5 * z * up; s.nf = 3 + 4 * g * here * wave(b / 2) - 4 * d.p; s.tip = 5 * d.p; s.nt += 7 * sway;
  s[(z > 0 ? "L" : "R") + "p"] = 14 * up; s[(z > 0 ? "L" : "R") + "y"] += 4 * up;
  return s;
}
function seatedHands(S, frames, knees, out) {
  stool(out);
  const one = (s) => ({ at: add(knees[s], [-15, 8, s === "R" ? 1 : -1]), pole: s === "R" ? [-0.5, 0, 0.85] : [-0.5, 0, -0.85], turn: 55, wrist: -20 });
  return { R: one("R"), L: one("L") };
}

// Hands meet the instruments at the top of the seated stance.
function orchestraHands(role, t, d, score) {
  const activity = clamp(d.slow * 0.9, 0, 1);
  const beat = beatAt(score, t);
  return (S, frames, knees, out) => {
    const hands = seatedHands(S, frames, knees, out);
    for (const side of ["R", "L"]) {
      const k = side === "R" ? 1 : -1;
      let at, amount = activity;
      if (role === "strings") {
        const low = score.id === "vc" || score.id === "cb";
        const stroke = (score.reduced ? 0.4 : 1) * activity * wave(beat / 2 + score.seed);
        at = side === "L" ? [low ? 35 : 32, low ? 2 : 10, -17 + 4 * d.f]
          : [low ? 36 : 29, (low ? -21 : 1) + 3 * stroke, 5 + 18 * stroke];
        amount = 0.78 + 0.22 * activity;
      } else if (role === "winds") {
        const flute = score.id === "fl" || score.id === "picc";
        at = [flute ? 16 : 23, (flute ? 20 : 15) - 7 * d.f, flute ? 14 + 11 * k : 6 * k];
        amount = 0.58 + 0.42 * Math.max(activity, presence(score, t) * 0.64);
      } else if (role === "keys") {
        at = [43, 4 + 3 * activity * wave(beat + k * 0.25), k * (11 + 8 * d.f)];
        amount = 0.62 + 0.38 * activity;
      } else {
        const onsets = side === "R" ? score.right : score.left;
        const windup = lift(onsets, t);
        at = [44 - 8 * windup, -5 + (score.reduced ? 13 : 24) * windup, k * 12];
        amount = presence(score, t);
      }
      hands[side].at = mix3(hands[side].at, at, amount);
      hands[side].pole = [0.35, -0.55, 0.8 * k];
      hands[side].turn = 25;
      hands[side].wrist = -12;
    }
    return hands;
  };
}

function choristerStance(t, d, score, g) {
  const b = beatAt(score, t), sway = g * Math.sin(Math.PI * b / 4 + score.seed * 6);
  return breathe(stance({
    y: -1.5, Rz: 13, Lz: -13, Rs: 10, Ls: 10,
    sf: 1 - 5 * d.slow, nf: 1 - 9 * d.l, sb: 1.8 * d.slow * sway,
  }), score, t);
}

// --- the bath -----------------------------------------------------------------------
/** sitting in the tub (tub.js), side on, knees up and arms along the rims; each note lifts the seat and a toe */
function bathStance(t, d, score, g) {
  const b = beatAt(score, t), here = presence(score, t), k = g ? 1 : 0.35, down = here * k * (1 - lift(score.onsets, t)), e = g * here, j = jolt(score.onsets, t);
  const s = breathe(stance({
    y: FLOOR + 15.5, x: -22, tip: -20, sf: 22, nf: 6 + 7 * e * wave(b), nt: -24, Rx: 54, Lx: 46, Ry: FLOOR + 22, Ly: FLOOR + 22, Rz: 13, Lz: -13, Rs: 8, Ls: 8, Rp: 24, Lp: 24, rt: 90,
  }), score, t, 0.7);
  s.y += 3.5 * (here * k - down) + 1.2 * j * Math.min(1, d.l + 0.2); s.tip += 3 * down + 3 * d.p; s.st = 5 * e * Math.sin(Math.PI * b / 2);
  s.Lp += -14 * e * (0.5 - 0.5 * wave(b));
  return s;
}
function bathHands(S, frames) {
  const one = (k) => ({ at: [-12, FLOOR + 70, 38 * k], pole: qrot(frames.upperchest.q, [-0.6, -0.2, 0.8 * k]), turn: 60, wrist: -15 });
  return { R: one(1), L: one(-1) };
}

// ------------------------------------------------------------------ the one entry
/** The pose of a player of `role` at `t` seconds. `state`: the Fig. 2 state now (createSampler's adds `drive`), or null.
 *  `score`: performerScore()'s. Gives B's partial Pose ({body, spine, neck, arms, legs}), `root` (cm and degrees: where
 *  the figure stands and faces on its spot) and `props` (what it sits on, under the same root). `score.reduced`
 *  (prefers-reduced-motion) drops the travel, hops, set-ups and beat movement and keeps the playing. */
export function performerPose(role, t, state, score) {
  const d = driveOf(state), g = score.reduced ? 0 : 1;
  if (role === "lead") return solve(roamed(leadStance(t, d, score, g), t, score), rockHands);
  if (role === "rhythm" || role === "bass") return solve(bandStance(role, t, d, score, g), rockHands);
  if (role === "kick" || role === "snare" || role === "hat") return solve(drumStance(role, t, d, score, g), rockHands);
  if (role === "singer") return solve(singerStance(t, d, score, g), singerHands);
  if (role === "bath") return solve(bathStance(t, d, score, g), bathHands);
  if (role === "chorister") return solve(choristerStance(t, d, score, g), singerHands);
  if (role === "strings" || role === "winds" || role === "keys" || role === "orchestral-percussion") {
    return solve(seatedStance(t, d, score, g), orchestraHands(role, t, d, score));
  }
  if (role === "seated") return solve(seatedStance(t, d, score, g), seatedHands);
  return solve(breathe(stance({ Rz: 12, Lz: -12 }), score, t), singerHands);
}

// --- moving about the stage (roam.js plans where and when) --------------------------
/** A stance carried about the stage by score.roam = { plan, rot, k }: the plan's place, as the figure's root offset
 *  (rot: its group's turn, k: its scale, both from band.js); turned to face the way it goes; and walking, or
 *  duckwalking, a step a beat, as it goes. Under reduced motion it still goes where the plan says, without the gait. */
export function roamed(S, t, score) {
  const R = score.roam;
  if (!R) return S;
  const r = roamAt(R.plan, t), dx = r.x - R.plan.home[0], dz = r.z - R.plan.home[1], c = Math.cos(R.rot), n = Math.sin(R.rot);
  const ox = (dx * c - dz * n) / R.k, oz = (dx * n + dz * c) / R.k;
  if (!r.w) { S.rx += ox; S.rz += oz; return S; }
  const gw = r.still || score.reduced ? 0 : clamp((r.w - 0.6) / 0.4, 0, 1);
  const B = gw ? blend([[1 - gw, S], [gw, gaitStance(r.gait, r.phase)]]) : S;
  // the turn: from the stance's own to the way it goes, the short way round
  const want = (r.heading - R.rot) * 180 / Math.PI, d = ((((want - S.rt) % 360) + 540) % 360) - 180;
  B.rt = S.rt + d * r.w; B.rx = S.rx + ox; B.rz = S.rz + oz; B.ry = S.ry;
  return B;
}
/** a step a beat, the body facing +x: walking (the free foot swung through, the planted one sliding back under the
 *  moving body) or the duckwalk (hopping on one bent leg, the other kicked out ahead) */
function gaitStance(gait, b) {
  if (gait === "duck") { const S = leadMove("duck", 0.5, ((b % 4) + 4) % 4, 1); S.y = -27 + 6 * Math.sin(Math.PI * fract(b)) ** 2; return S; }
  const k = Math.floor(b), u = fract(b), right = ((k % 2) + 2) % 2 === 0, half = 28, up = Math.sin(Math.PI * u);
  const [sw, pl] = right ? ["R", "L"] : ["L", "R"], side = right ? 1 : -1;
  return stance({
    y: -3 - 2.5 * up, x: -1, tip: 5, lean: 2 * side * up, sf: 4, st: 6 * side * (2 * u - 1), nf: -2,
    [sw + "x"]: ANK[0] - half + 2 * half * smooth(u), [sw + "y"]: ANK[1] + 9 * up, [sw + "p"]: 10 * up,
    [pl + "x"]: ANK[0] + half - 2 * half * u, fist: 0,
  });
}
// ------------------------------------------------------------------ the stool
const ell = (r, n = 36, y = 0) => Array.from({ length: n + 1 }, (_, i) => [r * Math.cos(2 * Math.PI * i / n), y, r * Math.sin(2 * Math.PI * i / n)]);
const STOOL = [ell(15), ell(15, 36, -4), ...[0, 1, 2, 3].map((i) => { const a = Math.PI * (0.25 + i / 2); return [[11 * Math.cos(a), -4, 11 * Math.sin(a)], [17 * Math.cos(a), FLOOR + 43.5, 17 * Math.sin(a)]]; }), ell(14.2, 36, -24)];
/** A line drawing of the stool a seated player sits on, under the figure's root. `update(pose)` follows performerPose's `props`. */
export function createProps(THREE, opts = {}) {
  const group = new THREE.Group(), accent = new THREE.Color(opts.accent ?? "#5fd0ff").lerp(new THREE.Color("#ffffff"), 0.45);
  const mat = new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0.4 * (opts.opacity ?? 0.85), depthWrite: false });
  const pts = []; for (const l of STOOL) for (let i = 0; i + 1 < l.length; i++) pts.push(...l[i], ...l[i + 1]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  const lines = new THREE.LineSegments(geo, mat);
  lines.renderOrder = 4; lines.visible = false; group.add(lines);
  return {
    group,
    update(p) {
      const pr = p?.props?.[0];
      lines.visible = !!pr;
      if (pr) { lines.position.set(...pr.p); lines.quaternion.set(...pr.q); }
    },
    setAccent(c) { accent.set(c).lerp(new THREE.Color("#ffffff"), 0.45); mat.color.copy(accent); },
    dispose() { geo.dispose(); mat.dispose(); group.removeFromParent(); },
  };
}

// the solver and its small maths, for singer.js
export { gaitStance, solve, stance, blend, breathe, clamp, lerp, smooth, ramp, wave, lastAt, qrot, add, mix3, ANK };
