/**
 * CHIMERA's guest singers as whole bodies: the body rig (body.js, view.js) wearing CHIMERA's own 3D head
 * (chimera-head.js: its wearHead, Anatomy3D and VoiceModel, MIT, Copyright (c) 2026 Jameson Hodge; notice in
 * orchestra/tools/chimera-heads/CHIMERA-LICENSE), singing from the articulator tracks of media/<song>/chimera-*.json.
 *
 *   const makeSinger = await loadSingers("media/chimera.wasm");
 *   const s = await makeSinger(THREE, { body: "male", accent: "#ff7a45", seed: 3, detail: "lite", hands: "fist" });
 *   scene.add(s.group);                                  // a body cm is a unit: scale the group
 *   const score = singerScore(meta, "thunder-lead");
 *   // each frame
 *   const p = singerPose("lead", t, score, guestState);  // a partial Pose, with `root` and `face`
 *   s.group.position…; s.update(camera, guestState, rest, p, t, dt);
 *
 * Every frame is a function of its inputs: the eyes blink and glance by t and the singer's seed, the voice's telemetry
 * (the afterglow, the air in the tract, the springs) is left out, and nothing is kept between frames, but for `lite`
 * heads, which are redrawn every second frame singing and every fourth at rest, unless `fixed`.
 */
import { Rig } from "./body.js";
import { pose as fullPose } from "./pose.js";
import { RigView } from "./view.js";
import { FLOOR, beatAt, performerScore, roamed, solve, stance, breathe, clamp, lerp, ramp, smooth, wave, lastAt, qrot, add, mix3 } from "./performer.js";

const BODY_URL = new URL("./body.rig.bin", import.meta.url).href;
let loading = null;

/** Load CHIMERA's engine and head (once) and make a singer-maker. `wasmUrl`: media/chimera.wasm. */
export function loadSingers(wasmUrl) {
  return (loading ??= load(wasmUrl).catch((e) => { loading = null; throw e; }));
}
async function load(wasmUrl) {
  const { loadHead } = await import("./chimera-head.js");
  const C = await loadHead(wasmUrl);
  const bodies = new Map();
  /** one fitted mesh per body: its figures share the mesh, the weights and the voice model */
  const bodyOf = (name, hands) => {
    const key = `${name} ${hands}`;
    if (!bodies.has(key)) {
      const model = new C.VoiceModel(C.BODIES[name], 48000);
      const made = Rig.load(BODY_URL, { head: "none" }).then((rig) => {
        if (hands === "fist") clench(rig);
        C.wearHead(rig, model).dispose();
        return { rig, model };
      });
      made.catch(() => bodies.delete(key));
      bodies.set(key, made);
    }
    return bodies.get(key);
  };
  return async function makeSinger(THREE, opts = {}) {
    const body = C.BODIES[opts.body] ? opts.body : "male", { rig: base, model } = await bodyOf(body, opts.hands === "open" ? "open" : "fist");
    return new Singer(THREE, C, base.clone(), model, { ...opts, body });
  };
}

/** the hands closed: the fingers (one mitten in this mesh) drawn back on to the knuckles, and the hand a little thicker */
function clench(rig) {
  const P = (rig.rest = rig.rest.slice());
  for (const s of ["R", "L"]) {
    const b = rig.bone(`hand.${s}`), w = rig.H[b], k = rig.header.points[`finger3-1.${s}`];
    const ax = [k[0] - w.x, k[1] - w.y, k[2] - w.z], len = Math.hypot(...ax);
    for (let i = 0; i < rig.n; i++) {
      let share = 0;
      for (let j = 0; j < rig.INF; j++) if (rig.skinIndex[rig.INF * i + j] === b) share += rig.skinWeight[rig.INF * i + j];
      if (share < 0.5) continue;
      const d = [P[3 * i] - w.x, P[3 * i + 1] - w.y, P[3 * i + 2] - w.z], u = (d[0] * ax[0] + d[1] * ax[1] + d[2] * ax[2]) / (len * len);
      const v = u < 0.8 ? u : 0.8 + 0.28 * Math.tanh((u - 0.8) / 0.5), e = [0, 1, 2].map((c) => d[c] - ax[c] * u), r = Math.hypot(...e) || 1;
      // the thumb in to the side, and the end rounded over
      const fat = ((1 + 0.25 * ramp(0.2, 0.7, u)) * (1 - 0.45 * ramp(0.85, 1.9, u)) * 3.6 * Math.tanh(r / 3.6)) / r;
      for (let c = 0; c < 3; c++) P[3 * i + c] = [w.x, w.y, w.z][c] + ax[c] * v + e[c] * fat;
    }
  }
  rig.weightsChanged();
}
const hash01 = (n, salt, seed) => { const x = Math.sin((n + 1) * 127.1 + seed * 0.73 + salt * 311.7) * 43758.5453; return x - Math.floor(x); };

class Singer {
  constructor(THREE, C, rig, model, { accent = "#4fb6f2", look = "vocal", detail = "full", seed = 0, hands, fixed = false, body }) {
    const lite = detail === "lite";
    this.rig = rig;
    this.body = body;
    this.fixed = fixed;
    this.lite = lite;
    this.calls = seed | 0;
    this.restArtic = C.REST_ARTIC;
    this.worn = C.wearHead(rig, model, { look: typeof look === "string" ? C.HEAD_LOOKS[look] : look, lite });
    this.view = new RigView(THREE, rig, { accent });
    /** the body's mesh and the head's lines (add clothes here too) */
    this.group = this.view.group;
    this.group.add(this.worn.mount);
    /** this voice's size against an adult man's: the group's scale, to stand them side by side */
    this.scale = this.worn.s / 0.88;
    this.setAccent(accent);
    this.eyes(seed * 7.3 + 1.7);
    this.headBox = headBoxOf(rig, this.worn);
    this.t = 0;
    this.expr = { lid: 0, brow: 0, look: 0 };
  }

  setAccent(hex) {
    this.view.setLook({ accent: hex });
    this.worn.head.beams.setTint("#" + this.view.accent.getHexString());
  }

  /** the head's light, all of it (1), and the body's with it */
  setGain(g) {
    this.view.setLook({ gain: g });
    this.worn.head.beams.setGain(g);
  }

  /** blinks and glances by the time and the singer's seed alone (as chimera-plate.js's fixEyes) */
  eyes(seed) {
    const { face, gaze } = this.worn.head, r = (n, salt) => hash01(n, salt, seed);
    face.update = () => {
      const t = this.t, n = Math.floor(t / 4), b = (t - n * 4 - r(n, 1) * 3.5) / 0.17, e = this.expr;
      face.lid = Math.max(e.lid, b > 0 && b < 1 ? Math.sin(Math.PI * b) ** 0.7 : 0);
      face.brow = e.brow;
      face.lookUp = e.look;
      face.puff = face.nod = face.tilt = 0;
    };
    const aim = (n, salt, span) => (r(n, 2) < 0.5 ? 0 : (r(n, salt) * 2 - 1) * span);
    gaze.update = () => {
      const t = this.t, n = Math.floor(t / 2.7), u = 1 - Math.exp(-(t - n * 2.7) * 28);
      for (const [k, salt, span] of [["pitch", 3, 0.3], ["yaw", 4, 0.6]]) gaze[k] = aim(n - 1, salt, span) + (aim(n, salt, span) - aim(n - 1, salt, span)) * u;
    };
  }

  /**
   * This frame: `state` the guest's ({ a: articulators, level, syl }) or null, `rest` the articulators when it has
   * none (the track's first frame, or null: the mouth closed), `p` a Pose or part of one (`face`: { lid, brow, look }).
   */
  update(camera, state, rest, p, t, dt = 0) {
    const { rig, view, worn } = this, full = fullPose(p);
    this.t = t;
    const a = state?.a ?? rest ?? this.restArtic, f = p?.face;
    // a mouth wide open lifts the brows
    this.expr.brow = clamp((f?.brow ?? 0) + 0.5 * smooth((a.jaw - 0.7) / 0.9), -1, 1);
    this.expr.lid = f?.lid ?? 0;
    this.expr.look = f?.look ?? 0;
    rig.pose(full);
    rig.skin(view.posed);
    const singing = !!state && (state.level > 0.01 || !!state.syl);
    worn.update(camera, a, null, dt, this.fixed || !this.lite || this.calls++ % (singing ? 2 : 4) === 0);
    worn.face(view.posed, view.posed);
    view.update();
  }

  /** (the lines' px widths follow the renderer by themselves) */
  resize(w, h) {
    this.worn.resize(w, h);
  }

  dispose() {
    this.group.remove(this.worn.mount);
    this.group.removeFromParent();
    this.view.dispose();
    this.worn.dispose();
  }
}

/**
 * The skull's box from the chin up, in the head bone's frame (body cm: a rest point less the bone's joint; posed it is
 * S·p + P), and the hairline round it (`hair`: 48 points from the back round by the front and back, flat xyz).
 */
function headBoxOf(rig, worn) {
  const b = rig.bone("head"), H = rig.H[b], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  const at = (i, c) => rig.rest[3 * i + c] - [H.x, H.y, H.z][c];
  const n1 = worn.first + worn.count;
  // the chin: the lowest point in front that the head alone carries
  let chin = 1e9;
  for (let i = worn.first; i < n1; i++) {
    let w = 0;
    for (let j = 0; j < rig.INF; j++) if (rig.skinIndex[rig.INF * i + j] === b) w += rig.skinWeight[rig.INF * i + j];
    if (w > 0.98 && at(i, 0) > 4) chin = Math.min(chin, at(i, 1));
  }
  for (let i = worn.first; i < n1; i++) {
    if (at(i, 1) < chin) continue;
    for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], at(i, c)); hi[c] = Math.max(hi[c], at(i, c)); }
  }
  const hair = worn.hairRing.map((v, i) => v - [H.x, H.y, H.z][i % 3]);
  return { center: lo.map((v, c) => (v + hi[c]) / 2), size: lo.map((v, c) => hi[c] - v), hair };
}

// ------------------------------------------------------------------ the score
/** What a singer's movement needs of score-meta.json: performerScore's, and the words they sing. Make it once. */
export function singerScore(meta, id, opts = {}) {
  const score = performerScore(meta, id, opts);
  const words = (meta.lyrics ?? []).filter((w) => w.voice === id || w.with?.includes(id)).map((w) => ({
    t0: w.t, t1: w.t + w.dur, long: ramp(0.5, 0.85, w.dur), starts: w.starts ?? [w.t], text: w.text,
    thunder: /thunder/i.test(w.text) ? 1 : 0, ah: /^\W*ah/i.test(w.text) ? 1 : 0,
  })).sort((a, b) => a.t0 - b.t0);
  // the shouts (each "Thunder", each "ah"), and whatever else a gang sings, word by word
  const hits = [];
  for (const w of words) for (const t of w.starts) if (!hits.length || t - hits[hits.length - 1].t > 0.12) hits.push({ t, hold: w.thunder ? 0.42 : 0.06, size: w.thunder || w.ah ? 1 : 0.65 });
  // (the ids differ by a digit: their seeds hardly do)
  const own = hash01(score.seed * 9973, 5, 1);
  return Object.assign(score, { own, words, starts: words.map((w) => w.t0), hits, hitAt: hits.map((h) => h.t) });
}

/** the voice now, from the words: singing (0..1), here (a line is on or close), long (a long note, how far thrown into it), late (its second half) */
function voiceAt(score, t) {
  const v = { on: 0, here: 0, long: 0, late: 0 }, W = score.words;
  for (let k = lastAt(score.starts, t + 3); k >= 0 && k >= lastAt(score.starts, t) - 12; k--) {
    const w = W[k];
    v.here = Math.max(v.here, ramp(w.t0 - 1.4, w.t0 - 0.3, t) * (1 - ramp(w.t1 + 1.2, w.t1 + 2.6, t)));
    v.on = Math.max(v.on, ramp(w.t0 - 0.16, w.t0 + 0.02, t) * (1 - ramp(w.t1 - 0.02, w.t1 + 0.28, t)));
    if (w.long) {
      const out = 1 - ramp(w.t1 - 0.05, w.t1 + 0.4, t);
      v.long = Math.max(v.long, w.long * ramp(w.t0 - 0.06, w.t0 + 0.3, t) * out);
      v.late = Math.max(v.late, w.long * ramp(w.t0 + 0.3, w.t0 + 0.75, t) * out);
    }
  }
  return v;
}
/** a gang's fist: 1 on each shout, thrown up over the 0.17 s before it */
function fistAt(score, t) {
  const H = score.hits, k = lastAt(score.hitAt, t);
  let f = 0;
  if (k >= 0) f = H[k].size * (1 - smooth((t - H[k].t - H[k].hold) / 0.3));
  if (k + 1 < H.length) f = Math.max(f, H[k + 1].size * (1 - smooth((H[k + 1].t - t) / 0.17)));
  return f;
}

// ------------------------------------------------------------------ the poses
export const SINGERS = ["lead", "body", "scream", "aside", "gang"];
const side = (score) => (score.own < 0.5 ? 1 : -1);

// where a hand goes, in the upper chest's frame (cm; z out to its own side), which way its elbow points, and its turn:
const HANG = { at: [9, -39, 24], pole: [-0.6, -0.1, 0.5], turn: 30, wrist: 8 };
const CHEST = { at: [27, 13, 17], pole: [-0.3, -1, 0.45], turn: -20, wrist: 15 };      // a fist clenched before the chest
const LOW = { at: [25, 17, 27], pole: [-0.2, -0.9, 0.35], turn: 0, wrist: 8 };            // a fist cocked by the shoulder
const UP = { at: [15, 60, 21], pole: [0.35, -0.5, 0.45], turn: 0, wrist: 0 };
const SPREAD = { at: [24, 16, 52], pole: [-0.5, -0.8, 0.1], turn: -50, wrist: -10 };
const CUP = { at: [23, 17, 13], pole: [0.05, -1, 0.4], turn: -50, wrist: 20 };           // by the mouth, to call out
const RIBS = { at: [14, -11, 25], pole: [-1, -0.35, 0.25], turn: -15, wrist: 12 };          // a fist held at the ribs
const HIP = { hips: [-1, 16, 24], at: [0, -30, 20], pole: [-0.9, -0.05, 0.7], turn: 45, wrist: -45 };
/** a hand at a mixture of places: [[weight, place]…], the first place taking what's left over */
function handAt(list, s, frames, shrug) {
  const k = s === "R" ? 1 : -1, Q = frames.upperchest.q, P = frames.upperchest.p;
  const place = (h) => ({
    at: h.hips ? add(frames.hips.p, qrot(frames.hips.q, [h.hips[0], h.hips[1], k * h.hips[2]])) : add(P, qrot(Q, [h.at[0], h.at[1], k * h.at[2]])),
    pole: qrot(Q, [h.pole[0], h.pole[1], k * h.pole[2]]), turn: h.turn, wrist: h.wrist,
  });
  let now = place(list[0][1]);
  for (const [w, h] of list.slice(1)) {
    if (w <= 0) continue;
    const b = place(h), u = Math.min(1, w);
    // round the front of the body, not through it
    const bow = qrot(Q, [10 * u * (1 - u), 0, k * 6 * u * (1 - u)]);
    now = { at: add(mix3(now.at, b.at, u), bow), pole: mix3(now.pole, b.pole, u), turn: lerp(now.turn, b.turn, u), wrist: lerp(now.wrist, b.wrist, u) };
  }
  now.shrug = shrug;
  return now;
}
/** a foot stamping on every `every`th beat: how far it's off the floor (0 as the beat lands, 1 wound up) */
const stamp = (b, every = 1, at = 0) => { const f = (b - at) / every - Math.floor((b - at) / every); return ramp(0.35, 0.72, f) * (1 - ramp(0.8, 1, f)); };

/**
 * The pose of a singer at `t`: `kind` one of SINGERS, `score` singerScore()'s, `state` the guest's now or null (only
 * its articulation and level are used, and a little). A partial Pose with `root` (cm and degrees, as performerPose's:
 * turn 0 faces the audience) and `face`. `score.reduced` keeps the singing and drops the stamping and the pumping.
 */
export function singerPose(kind, t, score, state) {
  const v = voiceAt(score, t), g = score.reduced ? 0 : 1, b = beatAt(score, t), z = side(score);
  const jaw = clamp(((state?.a?.jaw ?? 0.3) - 0.3) / 1.1, 0, 1) * v.on;
  const make = { lead, body, scream, aside, gang }[kind] ?? body;
  const { s, R, L, shrug = 0, face } = make({ v, g, b, z, jaw, t, score });
  const out = solve(roamed(s, t, score), (S, frames) => ({ R: handAt(R, "R", frames, shrug), L: handAt(L, "L", frames, shrug) }));
  out.face = { lid: 0, brow: 0, look: 0, ...face };
  // the jaw lifts the head back a little, as a singer's opens
  out.neck.flex = clamp(out.neck.flex - 5 * jaw, -60, 50);
  return out;
}
const beatNod = (b, v, g) => g * (0.4 + 0.6 * v.here) * wave(b);

/** the gravel-voiced front man: hunched into it, knees bent, a fist clenched, stamping; the head thrown back on long notes */
function lead({ v, g, b, z, jaw, t, score }) {
  const lift = g * v.here * stamp(b), back = v.long, sing = v.on;
  const s = breathe(stance({
    y: -5 - 9 * v.here - 3 * sing + 3 * back + 1.4 * lift, x: -2 - 5 * v.here + 3 * back, z: -3.5 * lift, tip: 6 * v.here + 5 * sing - 8 * back, lean: -2.5 * lift,
    sf: 6 + 15 * v.here + 8 * sing - 26 * back, st: 7 * v.here + 4 * g * Math.sin(Math.PI * b / 2), sb: 3 * g * v.here * Math.sin(Math.PI * b / 4),
    nf: 1 - 10 * v.here - 6 * sing - 28 * back + 5 * beatNod(b, v, g), nt: -8 * v.here, nb: 5 * sing,
    Rx: -3 - 4 * v.here, Rz: 17, Rs: 20, Ry: -75.19 + 10 * lift, Rp: -6 * lift, Lx: 7 + 6 * v.here, Lz: -17, Ls: 18,
  }), score, t, 0.8);
  return {
    s, shrug: 6 * v.here + 7 * sing, face: { lid: 0.8 * back, brow: -0.45 * sing + 0.6 * back, look: 0 },
    R: [[1, HANG], [v.here, CHEST], [back, LOW]],
    L: [[1, HANG], [0.55 * v.here, HIP], [0.75 * back, SPREAD]],
  };
}
/** the voice under the lead's: planted wide, the arms opening on the long notes */
function body({ v, g, b, z, jaw, t, score }) {
  const sway = g * Math.sin(Math.PI * b / 2), dip = g * v.here * (0.5 + 0.5 * wave(b));
  const s = breathe(stance({
    y: -6 - 3 * v.here - 2.5 * dip, x: -2, z: 3 * z * sway, lean: 2 * z * sway, sb: -4 * z * sway, sf: 3 + 4 * v.on - 9 * v.long, nf: -2 - 4 * v.on - 14 * v.long + 4 * beatNod(b, v, g), nt: 9 * z,
    Rx: 1, Rz: 20, Rs: 20, Lx: 1, Lz: -20, Ls: 20,
  }), score, t);
  return {
    s, shrug: 3 * v.on, face: { lid: 0.6 * v.long, brow: 0.2 * v.on, look: 0 },
    R: [[1, HIP], [0.8 * v.on, CHEST], [v.long, SPREAD]], L: [[1, HIP], [0.5 * v.on, RIBS], [v.long, SPREAD]],
  };
}
/** the screamed top line: shoulders up, doubled over to find the note, then thrown back off it */
function scream({ v, g, b, z, jaw, t, score }) {
  const over = v.on * (1 - v.late), back = v.late;
  const s = breathe(stance({
    y: -5 - 11 * over - 5 * back, x: -2 - 12 * over + 7 * back, tip: 26 * over - 10 * back, sf: 3 + 30 * over - 22 * back, nf: 2 - 26 * over - 32 * back + 4 * beatNod(b, v, g), nt: 8 * z * (1 - v.on),
    st: 6 * z * over, sb: 3 * g * z * Math.sin(Math.PI * b / 2) * (1 - v.on), Rx: -6, Rz: 16, Rs: 18, Lx: 9, Lz: -16, Ls: 16, Rp: 8 * back,
  }), score, t, 0.8);
  return {
    s, shrug: 8 * v.here + 22 * v.on, face: { lid: 0.92 * Math.max(0.7 * over, back), brow: 0.8 * v.on, look: 0 },
    R: [[1, HANG], [0.6 * v.here, RIBS], [over, CHEST], [back, LOW]], L: [[1, HANG], [0.6 * v.here, RIBS], [back, SPREAD]],
  };
}
/** off to one side: an easy stance turned half away, and round to the house to call out, a hand by the mouth */
function aside({ v, g, b, z, jaw, t, score }) {
  const turn = 28 * z * (1 - v.here), tap = g * 0.5 * (0.5 - 0.5 * wave(b));
  const s = breathe(stance({
    y: -3 - 2 * v.here - 2 * v.on, z: 4 * z * (1 - v.here), lean: 2 * z * (1 - v.here), sb: -5 * z * (1 - v.here), sf: 2 + 10 * v.on, tip: 5 * v.on, st: 8 * z * v.on,
    nf: -3 - 9 * v.on + 4 * beatNod(b, v, g), nt: -10 * z * v.here, nb: 6 * z * v.on, rt: turn,
    Rx: -2, Rz: 14, Rs: 16, Lx: 5, Lz: -14, Ls: 16, [z > 0 ? "Lp" : "Rp"]: -12 * tap,
  }), score, t);
  const call = [[1, HIP], [v.here * (0.35 + 0.65 * v.on), CUP]], other = [[1, HANG], [0.8 * v.on, SPREAD]];
  return { s, shrug: 4 * v.on, face: { lid: 0, brow: 0.5 * v.on, look: 0 }, R: z > 0 ? call : other, L: z > 0 ? other : call };
}
/** one of five on the terrace: the knees going on the beat, and the fist pumped up on each shout */
function gang({ v, g, b, z, jaw, t, score }) {
  const f = fistAt(score, t) * (score.reduced ? 0.6 : 1), bounce = g * (0.35 + 0.65 * v.here) * (0.5 + 0.5 * wave(b)), sway = g * Math.sin(Math.PI * b / 2);
  // whose arm, how hard and how high: each their own
  const n = score.own, right = gangArm(score) === "R", hard = 0.9 + 0.2 * ((n * 13) % 1);
  const s = breathe(stance({
    y: -4 - 2 * v.here - 5 * bounce + 3.5 * f, x: -1 + 2 * f, z: 3 * sway * (n < 0.5 ? 1 : -1), tip: 4 * v.here + 2 * f, lean: (right ? -1 : 1) * 4 * f, sf: 4 - 7 * f + 3 * v.here, sb: (right ? -1 : 1) * 4 * f * hard,
    st: (right ? 1 : -1) * 9 * f * hard, nf: -2 - 8 * f + 4 * beatNod(b, v, g), nt: 14 * (n - 0.5), Rx: 1 + 6 * (n - 0.5), Rz: 16, Rs: 16, Lx: 1 - 6 * (n - 0.5), Lz: -16, Ls: 16,
    Rp: 10 * f * (right ? 1 : 0), Lp: 10 * f * (right ? 0 : 1),
  }), score, t);
  const pump = [[1, HANG], [v.here, LOW], [f, UP]], rest = n < 0.45 ? [[1, HANG], [0.7 * v.here, CHEST]] : [[1, HANG], [0.9 * v.here, HIP]];
  return { s, shrug: 8 * f, face: { lid: 0, brow: -0.3 * v.here + 0.5 * f, look: 0 }, R: right ? pump : rest, L: right ? rest : pump };
}
/** which arm a gang member pumps */
export const gangArm = (score) => ((score.own * 7) % 1 < 0.7 ? "R" : "L");
