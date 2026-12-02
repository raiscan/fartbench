/**
 * The body rig: the mesh in body.rig.bin (MakeHuman's CC0 low-poly body on MPFB2's Rigify human
 * skeleton and weights: 33 bones and 10 helpers), posed by joint angles (pose.js) and skinned on
 * the CPU, with a blank mannequin head grown from the neck's rim.
 *
 * Ported from CHIMERA's src/rig/rig.ts (https://github.com/jamesondh/chimera-vocal-synth, commit 1061b98, MIT,
 * Copyright (c) 2026 Jameson Hodge; notice in orchestra/tools/chimera-heads/CHIMERA-LICENSE), as
 * plain JS on three r160. body.rig.bin is CHIMERA's file, byte for byte (CC0: MakeHuman's base
 * mesh, targets and proxies; MPFB2's Rigify rig and weights). Ours: figures share one loaded file
 * (`load` again, or `clone`), the skinning works from packed weights, and the blank head.
 *
 * Posing. Every bone has its rest place (the mesh's, an A pose) and a "neutral" turn that takes
 * it from rest to anatomical zero (arms hanging, legs straight under the hips). A pose's angles
 * are turns about each joint relative to its parent, in that neutral frame; they're chained down
 * the skeleton. A bone's skinning transform takes a rest point to its posed place:
 *   x' = S (x − head) + P,   S its turn from rest, P where its head now is.
 * Twist about a limb's length is shared out along it (the twist bones), the shoulder girdle rises
 * as the arm does (scapulohumeral rhythm), and the spine's and neck's bending is shared down
 * their joints, each as much as its real joints take. Helper bones, as Rigify's: the shoulder's
 * cap and the hip's skin turn half way with the limb about its joint, and the elbow's and knee's
 * swell a little as they bend, so they keep their volume (`x' = s S (x − head) + P`, s ≥ 1).
 *
 * Skinning (`skin`): optimised centres of rotation (CoR, Le & Hodgins 2016: each vertex turns by
 * the blend of its bones' turns about a centre computed from where its weights are like its
 * neighbours'), the default; or plain linear blending ("lbs": cheaper, loses volume at bends).
 *
 * Frames and units: body cm, x forward, y up, z out of the body's right side; the skeleton's rest
 * (bind) pose is the mesh's (an A pose). The feet's soles are at y ≈ −81.7 at anatomical zero.
 */
import * as THREE from "https://cdnjs.cloudflare.com/ajax/libs/three.js/0.160.0/three.module.min.js";

/** How the rig shares motion between its bones. */
export const SETTINGS = Object.freeze({
  /** of the upper arm's turn about its length, how much its first half (by the shoulder) takes */
  upperArmTwist: 0.25,
  /** likewise the thigh's first half */
  thighTwist: 0.25,
  /** how much the shoulder girdle rises and comes forward as the arm rises (1: as a body does) */
  rhythm: 1,
  /** how far the shoulder's cap turns with the arm, about the shoulder joint (Rigify's: half) */
  deltoid: 0.5,
  /** how far the hip's skin turns with the thigh, about the hip joint (Rigify's: half) */
  hip: 0.5,
  /** how much the elbow and knee swell as they bend, at 90° (Rigify's: 0.1) */
  swell: 0.1,
  /** how much the pelvis rolls back as the thighs come up (the lumbopelvic rhythm; 1: as a body does) */
  pelvis: 1,
});

const smooth = (x) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};
/** how far the pelvis rolls back (degrees; negative: forward) for a thigh raised so far from the trunk */
function pelvicRoll(flex) {
  if (flex < -10) return 0.5 * (flex + 10);
  if (flex <= 55) return 0;
  if (flex <= 110) return 0.4 * (flex - 55);
  return 22 + 0.9 * (flex - 110);
}

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const DOWN = new THREE.Vector3(0, -1, 0);
const RAD = Math.PI / 180;
// a pose makes about a hundred turns: they come from a ring of quaternions, so posing a band
// every frame leaves nothing to collect (no turn is used after the joint it's made for)
const RING = Array.from({ length: 64 }, () => new THREE.Quaternion());
let ring = 0;
const rot = (axis, deg) => RING[(ring = (ring + 1) & 63)].setFromAxisAngle(axis, deg * RAD);
/** a right-side local turn mirrored for the left (mirroring across z: x and y components flip) */
const mirror = (q, left) => (left ? q.set(-q.x, -q.y, q.z, q.w) : q);

/** how the spine's and neck's bending is shared among their joints, lowest first */
const SPINE = ["spine1", "spine2", "chest", "upperchest"];
const SPINE_SHARE = { flex: [0.32, 0.28, 0.22, 0.18], bend: [0.25, 0.25, 0.25, 0.25], twist: [0.1, 0.2, 0.3, 0.4] };
const NECK = ["neck", "head"];
const NECK_SHARE = { flex: [0.6, 0.4], bend: [0.65, 0.35], twist: [0.45, 0.55] };

const jointTurn = (share, j, a) => rot(Y, share.twist[j] * a.twist).multiply(rot(Z, -share.flex[j] * a.flex)).multiply(rot(X, share.bend[j] * a.bend));

/** Local turns at the base of the neck and at the head, lowest first. */
export function neckTurns(a) {
  return [jointTurn(NECK_SHARE, 0, a).clone(), jointTurn(NECK_SHARE, 1, a).clone()];
}

/** the files loaded, each with the rig other figures are cloned from */
const LOADED = new Map();

export class Rig {
  /**
   * @param {ArrayBuffer | Rig} from the file, or a rig to share the mesh, skeleton and weights of
   * @param {{head?: "blank" | "none"}} opts "none": the neck left open at its rim, as in the file
   */
  constructor(from, opts = {}) {
    this.settings = { ...SETTINGS };
    /** how far the pelvis rolled back for the last pose (degrees) */
    this.roll = 0;
    if (from instanceof Rig) {
      // the bind data is the other's own arrays (nothing writes to them); the pose is this one's
      for (const k of ["header", "n", "nq", "INF", "rest", "quads", "skinIndex", "skinWeight", "tone", "bodyVertices", "bodyQuads", "bones", "B", "idx", "near", "quadsOf", "rim", "open", "H", "N"]) this[k] = from[k];
      /** what is worked out once from the bind data (the centres of rotation, the packed weights) */
      this.shared = from.shared;
      this.joints();
      return;
    }
    const dv = new DataView(from);
    const len = dv.getUint32(0, true);
    const header = (this.header = JSON.parse(new TextDecoder().decode(new Uint8Array(from, 4, len))));
    const n = (this.n = header.vertices), nq = (this.nq = header.quads), INF = (this.INF = header.influences);
    let o = 4 + len;
    /** rest positions (cm), n × 3 */
    this.rest = new Float32Array(from.slice(o, o + 12 * n));
    o += 12 * n;
    this.skinIndex = new Uint8Array(from.slice(o, o + INF * n));
    o += INF * n;
    const w16 = new Uint16Array(from.slice(o, o + 2 * INF * n));
    o += 2 * INF * n;
    this.skinWeight = Float32Array.from(w16, (w) => w / 65535);
    this.quads = Uint32Array.from(new Uint16Array(from.slice(o, o + 8 * nq)));
    this.bones = header.bones;
    this.B = this.bones.length;
    this.idx = Object.fromEntries(this.bones.map((b, i) => [b.name, i]));
    this.rim = header.rim;
    /** each vertex's lines' brightness (1: the body's) */
    this.tone = new Float32Array(n).fill(1);
    /** how many of the vertices and quads are the body's own (the rest were attached: a head's skin) */
    this.bodyVertices = n;
    this.bodyQuads = nq;
    this.shared = {};
    this.topology();
    /** rest joint places */
    this.H = this.bones.map((b) => new THREE.Vector3().fromArray(b.head));
    /** rest → neutral turn per bone */
    this.N = this.neutralTurns();
    this.joints();
    if ((opts.head ?? "blank") === "blank") attachBlankHead(this);
  }

  /** this figure's own posed state */
  joints() {
    const q = () => this.bones.map(() => new THREE.Quaternion());
    /** posed: each bone's turn from rest, where its head is, and the transform's shift (x' = S x + t) */
    this.S = q();
    this.P = this.H.map((h) => h.clone());
    this.t = this.bones.map(() => new THREE.Vector3());
    /** each bone's world turn from neutral */
    this.W = q();
    /** each bone's swelling (helpers; 1: none) */
    this.sc = this.bones.map(() => 1);
    this.L = q();
    this.m = this.bones.map(() => new THREE.Matrix4());
    // the bones' turns flat, for the skinning: the turn (4) and swelling, and the matrix's 12
    this.bq = new Float64Array(5 * this.B);
    this.bm = new Float64Array(12 * this.B);
  }

  /** each vertex's neighbours and quads, and which are on an open edge */
  topology() {
    const { n, nq } = this;
    const near = Array.from({ length: n }, () => new Set());
    this.quadsOf = Array.from({ length: n }, () => []);
    const edges = new Map();
    for (let f = 0; f < nq; f++) {
      for (let j = 0; j < 4; j++) {
        const a = this.quads[4 * f + j], b = this.quads[4 * f + ((j + 1) % 4)];
        near[a].add(b);
        near[b].add(a);
        this.quadsOf[a].push(f);
        const k = Math.min(a, b) * 1048576 + Math.max(a, b);
        edges.set(k, (edges.get(k) ?? 0) + 1);
      }
    }
    this.near = near.map((s) => [...s]);
    /** vertices on an open edge (the neck's rim) */
    this.open = new Uint8Array(n);
    for (const [k, c] of edges) {
      if (c !== 1) continue;
      this.open[Math.floor(k / 1048576)] = 1;
      this.open[k % 1048576] = 1;
    }
  }

  /**
   * Add vertices and quads to the mesh (a head's skin, grown from the neck's rim): `points` at
   * rest (cm, flat xyz), `quads` indexing the whole mesh (the new points numbered on from the
   * existing vertices), each point's bones and weights ([bone, weight][]), and its lines'
   * brightness. The quads are turned to face the way the body's do where they meet it. Only this
   * rig's: those that share its file keep theirs.
   */
  attach(points, quads, skin, tone) {
    const m = points.length / 3, n0 = this.n, INF = this.INF;
    const rest = new Float32Array(3 * (n0 + m));
    rest.set(this.rest);
    rest.set(points, 3 * n0);
    const SI = new Uint8Array(INF * (n0 + m)), SW = new Float32Array(INF * (n0 + m));
    SI.set(this.skinIndex);
    SW.set(this.skinWeight);
    skin.forEach((list, p) => {
      const top = [...list].sort((a, b) => b[1] - a[1]).slice(0, INF), sum = top.reduce((s, [, w]) => s + w, 0) || 1;
      top.forEach(([b, w], j) => {
        SI[INF * (n0 + p) + j] = b;
        SW[INF * (n0 + p) + j] = w / sum;
      });
    });
    // which way round: an edge the body and the new quads share runs opposite ways in each
    const dir = new Set();
    for (let f = 0; f < this.nq; f++) for (let j = 0; j < 4; j++) dir.add(this.quads[4 * f + j] * 1048576 + this.quads[4 * f + ((j + 1) % 4)]);
    let same = 0, opposite = 0;
    for (let f = 0; f < quads.length; f += 4) {
      for (let j = 0; j < 4; j++) {
        const a = quads[f + j], b = quads[f + ((j + 1) % 4)];
        if (dir.has(a * 1048576 + b)) same++;
        if (dir.has(b * 1048576 + a)) opposite++;
      }
    }
    const Q = Uint32Array.from(quads);
    if (same > opposite) for (let f = 0; f < Q.length; f += 4) [Q[f + 1], Q[f + 3]] = [Q[f + 3], Q[f + 1]];
    const all = new Uint32Array(this.quads.length + Q.length);
    all.set(this.quads);
    all.set(Q, this.quads.length);
    const T = new Float32Array(n0 + m).fill(1);
    T.set(this.tone);
    if (tone) T.set(tone, n0);
    Object.assign(this, { rest, skinIndex: SI, skinWeight: SW, quads: all, tone: T, n: n0 + m, nq: all.length / 4 });
    this.topology();
    this.weightsChanged();
  }

  /**
   * A rig from the file at `url`. The file is fetched and worked out once: each call gives a
   * figure of its own, sharing the mesh, the weights and the centres of rotation.
   */
  static async load(url, opts = {}) {
    const key = `${opts.head ?? "blank"} ${url}`;
    if (!LOADED.has(key)) {
      const made = fetch(url).then(async (r) => {
        if (!r.ok) throw new Error(`${url}: ${r.status}`);
        return new Rig(await r.arrayBuffer(), opts);
      });
      LOADED.set(key, made);
      made.catch(() => LOADED.delete(key));
    }
    return (await LOADED.get(key)).clone();
  }

  /** another figure with this one's mesh, skeleton and weights (shared) and a pose of its own */
  clone() {
    return new Rig(this);
  }

  bone(name) {
    const i = this.idx[name];
    if (i === undefined) throw new Error(`no bone ${name}`);
    return i;
  }

  // ------------------------------------------------------------------ neutral
  /**
   * The turn that takes each bone from the mesh's rest (an A pose: arms out and down at about
   * 40°, elbows a little bent, legs a little apart) to anatomical zero: each arm straight down,
   * the hand on along the forearm, each leg's hip-to-ankle line straight down seen from the
   * front. The forearm keeps its rest turn about its length (no twist at zero).
   */
  neutralTurns() {
    const N = this.bones.map(() => new THREE.Quaternion());
    const h = (name) => this.H[this.bone(name)];
    const pt = (name) => new THREE.Vector3().fromArray(this.header.points[name]);
    for (const side of ["R", "L"]) {
      const b = (name) => this.bone(`${name}.${side}`);
      const sh = h(`upperarm.${side}`), el = h(`forearm.${side}`), wr = h(`hand.${side}`);
      const qa = new THREE.Quaternion().setFromUnitVectors(el.clone().sub(sh).normalize(), DOWN);
      N[b("upperarm")].copy(qa);
      N[b("upperarm2")].copy(qa);
      const f = wr.clone().sub(el).normalize().applyQuaternion(qa);
      const qf = new THREE.Quaternion().setFromUnitVectors(f, DOWN).multiply(qa);
      N[b("forearm")].copy(qf);
      N[b("forearm2")].copy(qf);
      const hand = pt(`finger3-1.${side}`).sub(wr).normalize().applyQuaternion(qf);
      N[b("hand")].copy(new THREE.Quaternion().setFromUnitVectors(hand, DOWN).multiply(qf));
      const hip = h(`thigh.${side}`), ankle = h(`foot.${side}`);
      const v = ankle.clone().sub(hip);
      v.x = 0;
      const ql = new THREE.Quaternion().setFromUnitVectors(v.normalize(), DOWN);
      for (const name of ["thigh", "thigh2", "shin", "shin2"]) N[b(name)].copy(ql);
    }
    return N;
  }

  // ------------------------------------------------------------------ pose
  /** Pose the skeleton: every bone's S, P and t from the pose's angles. */
  pose(p) {
    const L = this.L;
    for (const q of L) q.identity();
    const S = this.settings, set = (name, q) => L[this.bone(name)].copy(q);
    // The whole body; and the pelvis rolled back as the thighs come up (the lumbopelvic rhythm:
    // past about 55° of hip flexion the pelvis takes a share of each further degree, and past the
    // hip's own limit nearly all of it; it tips forward a little as a thigh goes back). The lower
    // back bends forward as much, so the chest stays where the spine's sliders put it, and the
    // thighs are measured from the trunk, so they stay where theirs do.
    this.roll = (S.pelvis * (pelvicRoll(p.legs.R.flex) + pelvicRoll(p.legs.L.flex))) / 2;
    set("hips", rot(Y, p.body.turn).multiply(rot(Z, -p.body.tip)).multiply(rot(X, p.body.lean)).multiply(rot(Z, this.roll)));
    for (let j = 0; j < 4; j++) set(SPINE[j], jointTurn(SPINE_SHARE, j, p.spine));
    for (let j = 0; j < 2; j++) set(NECK[j], jointTurn(NECK_SHARE, j, p.neck));
    L[this.bone("spine1")].premultiply(rot(Z, -0.55 * this.roll));
    L[this.bone("spine2")].premultiply(rot(Z, -0.45 * this.roll));
    for (const side of ["R", "L"]) {
      this.arm(p.arms[side], side, set, S);
      this.leg(p.legs[side], side, set, S, this.roll);
    }
    // chained: each bone's world turn from neutral
    for (let i = 0; i < this.B; i++) {
      const par = this.bones[i].parent;
      if (par < 0) this.W[i].copy(L[i]);
      else this.W[i].copy(this.W[par]).multiply(L[i]);
    }
    this.poseWorld(this.W, ROOT.set(p.body.x, p.body.y, p.body.z).add(this.H[0]));
  }

  /**
   * Pose the skeleton from each bone's world turn from neutral (`W`, as `this.W`: helpers' are
   * ignored) and where the root's joint goes (cm): every bone's S, P and t. `pose` comes here
   * after working the turns out from angles.
   */
  poseWorld(W, root) {
    for (let i = 0; i < this.B; i++) {
      this.sc[i] = 1;
      if (W !== this.W) this.W[i].copy(W[i]);
      const par = this.bones[i].parent;
      if (par < 0) this.P[i].copy(root);
      else this.P[i].copy(this.H[i]).sub(this.H[par]).applyQuaternion(this.S[par]).add(this.P[par]);
      this.S[i].copy(this.W[i]).multiply(this.N[i]);
    }
    // helpers: each turns part of the way from one neighbour's turn to the other's, about the
    // joint between them; the elbow's and knee's swell as they bend
    const S = this.settings;
    // the bend (degrees) at a hinge between two bones that hang down at anatomical zero, in the
    // hinge's plane: the elbow's forward, the knee's back (negative: straightened past straight)
    const bend = (a, c, forward) => {
      const v = BEND.copy(DOWN).applyQuaternion(this.W[this.bone(c)]).applyQuaternion(TURN.copy(this.W[this.bone(a)]).invert());
      return Math.atan2(forward * v.x, -v.y) / RAD;
    };
    for (const side of ["R", "L"]) {
      const b = (n) => `${n}.${side}`;
      this.helper(b("shoulderHelper"), b("clavicle"), b("upperarm"), S.deltoid);
      this.helper(b("elbowHelper"), b("upperarm2"), b("forearm"), 0.5, 1 + (S.swell * bend(b("upperarm2"), b("forearm"), 1)) / 90);
      this.helper(b("kneeHelper"), b("thigh2"), b("shin"), 0.5, 1 + (S.swell * bend(b("thigh2"), b("shin"), -1)) / 90);
      this.helper(b("hipHelper"), "hips", b("thigh"), S.hip);
      this.helper(b("hipFront"), "hips", b("thigh"), S.hip);
    }
    for (let i = 0; i < this.B; i++) this.t[i].copy(this.H[i]).applyQuaternion(this.S[i]).multiplyScalar(-this.sc[i]).add(this.P[i]);
  }

  /** bone `name` (its head at the joint `to` hangs from) turns `share` of the way from `from`'s turn to `to`'s, and swells by `swell` */
  helper(name, from, to, share, swell = 1) {
    const i = this.bone(name), a = this.bone(from), c = this.bone(to);
    this.S[i].slerpQuaternions(this.S[a], this.S[c], share);
    this.P[i].copy(this.P[c]);
    this.sc[i] = swell;
  }

  arm(a, side, set, S) {
    // The shoulder girdle: what the pose asks, and what the arm's rise brings on its own (the
    // scapulohumeral rhythm, as measured in living shoulders: Ludewig 2009). Past the first 30°
    // the collarbone's outer end rises, but only some 10° by the time the arm is straight up (a
    // shrug reads as wrong); it comes forward as the arm reaches forward or across, and goes back
    // as the arm goes overhead. The arm also turns outward as it rises out to the side past 90°,
    // as an arm must to get there.
    const left = side === "L", b = (n) => `${n}.${side}`;
    const sn = Math.sin(a.plane * RAD), cs = Math.cos(a.plane * RAD);
    const up = smooth((a.raise - 30) / 150), level = Math.sin((Math.min(180, a.raise) * Math.PI) / 180);
    const across = Math.max(0, sn) + Math.max(0, (a.plane - 90) / 90);
    const shrug = a.shrug + S.rhythm * 10 * up;
    const reach = a.reach + S.rhythm * (14 * across * level - 12 * up);
    const turnOut = S.rhythm * 40 * smooth((a.raise - 90) / 90) * cs * cs;
    const clav = rot(Y, reach).multiply(rot(X, -shrug));
    // the arm's direction and turn in the chest's frame: raised `raise` about the horizontal axis
    // square to its plane (the "globe": plane of elevation, elevation, axial rotation)
    const globe = rot(AXIS.set(-Math.cos(a.plane * RAD), 0, Math.sin(a.plane * RAD)), a.raise);
    const gh = TURN.copy(clav).invert().multiply(globe);
    const k = S.upperArmTwist;
    set(b("clavicle"), mirror(clav, left));
    const rotate = a.rotate + turnOut;
    set(b("upperarm"), mirror(gh.multiply(rot(DOWN, k * rotate)), left));
    set(b("upperarm2"), mirror(rot(DOWN, (1 - k) * rotate), left));
    // the elbow a hinge; the forearm's turn shared out along it: a quarter, three quarters, all
    set(b("forearm"), mirror(rot(Z, a.elbow).multiply(rot(Y, 0.25 * a.turn)), left));
    set(b("forearm2"), mirror(rot(Y, 0.5 * a.turn), left));
    set(b("hand"), mirror(rot(Y, 0.25 * a.turn).multiply(rot(Z, a.deviate)).multiply(rot(X, a.wrist)), left));
  }

  leg(l, side, set, S, roll) {
    const left = side === "L", b = (n) => `${n}.${side}`, k = S.thighTwist;
    set(b("thigh"), mirror(rot(Z, l.flex - roll).multiply(rot(X, -l.abduct)).multiply(rot(DOWN, k * l.rotate)), left));
    set(b("thigh2"), mirror(rot(DOWN, (1 - k) * l.rotate), left));
    set(b("shin"), mirror(rot(Z, -l.knee), left));
    set(b("foot"), mirror(rot(Z, l.ankle).multiply(rot(X, l.invert)), left));
    set(b("toes"), mirror(rot(Z, l.toes), left));
  }

  // ------------------------------------------------------------------ skinning
  /** Each vertex's centre of rotation (Le & Hodgins 2016), from the weights (worked out once for all that share them). */
  cor() {
    return (this.shared.cor ??= centresOfRotation(this));
  }

  /** forget what was worked out from the rest mesh and weights (after either changes) */
  weightsChanged() {
    this.shared = {};
  }

  /**
   * The weights packed for skinning: the vertices one bone moves (both methods move them alike,
   * rigidly), and the others with the bones that do anything to each, the strongest first.
   */
  packed() {
    if (this.shared.packed) return this.shared.packed;
    const { n, INF, skinIndex: SI, skinWeight: SW } = this;
    const one = [], oneBone = [], many = [], at = [0], bone = [], weight = [];
    for (let i = 0; i < n; i++) {
      let piv = 0, count = 0;
      for (let j = 0; j < INF; j++) {
        if (SW[INF * i + j] > SW[INF * i + piv]) piv = j;
        if (SW[INF * i + j]) count++;
      }
      if (count === 1 && SW[INF * i + piv] === 1) {
        one.push(i);
        oneBone.push(SI[INF * i + piv]);
        continue;
      }
      many.push(i);
      bone.push(SI[INF * i + piv]);
      weight.push(SW[INF * i + piv]);
      for (let j = 0; j < INF; j++) if (j !== piv && SW[INF * i + j]) {
        bone.push(SI[INF * i + j]);
        weight.push(SW[INF * i + j]);
      }
      at.push(bone.length);
    }
    return (this.shared.packed = { one: Uint32Array.from(one), oneBone: Uint8Array.from(oneBone), many: Uint32Array.from(many), at: Uint32Array.from(at), bone: Uint8Array.from(bone), weight: Float64Array.from(weight) });
  }

  /** the posed mesh into `out` (n × 3), after `pose`; mode "cor" (the default) or "lbs" */
  skin(out, mode = "cor") {
    const { rest, S, t, sc, m, bq, bm, B } = this;
    const { one, oneBone, many, at, bone, weight } = this.packed();
    for (let b = 0; b < B; b++) {
      const e = m[b].compose(t[b], S[b], SCALE.setScalar(sc[b])).elements, q = 5 * b, o = 12 * b;
      bq[q] = S[b].x; bq[q + 1] = S[b].y; bq[q + 2] = S[b].z; bq[q + 3] = S[b].w; bq[q + 4] = sc[b];
      for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) bm[o + 3 * c + r] = e[4 * c + r];
    }
    for (let k = 0; k < one.length; k++) {
      const i = 3 * one[k], o = 12 * oneBone[k], x = rest[i], y = rest[i + 1], z = rest[i + 2];
      out[i] = bm[o] * x + bm[o + 3] * y + bm[o + 6] * z + bm[o + 9];
      out[i + 1] = bm[o + 1] * x + bm[o + 4] * y + bm[o + 7] * z + bm[o + 10];
      out[i + 2] = bm[o + 2] * x + bm[o + 5] * y + bm[o + 8] * z + bm[o + 11];
    }
    const lbs = mode === "lbs", C = lbs ? rest : this.cor();
    for (let k = 0; k < many.length; k++) {
      const i = 3 * many[k], from = at[k], to = at[k + 1];
      const px = C[i], py = C[i + 1], pz = C[i + 2], p = 5 * bone[from];
      const p0 = bq[p], p1 = bq[p + 1], p2 = bq[p + 2], p3 = bq[p + 3];
      let qx = 0, qy = 0, qz = 0, qw = 0, cx = 0, cy = 0, cz = 0, ss = 0;
      for (let j = from; j < to; j++) {
        const w = weight[j], o = 12 * bone[j];
        cx += w * (bm[o] * px + bm[o + 3] * py + bm[o + 6] * pz + bm[o + 9]);
        cy += w * (bm[o + 1] * px + bm[o + 4] * py + bm[o + 7] * pz + bm[o + 10]);
        cz += w * (bm[o + 2] * px + bm[o + 5] * py + bm[o + 8] * pz + bm[o + 11]);
        if (lbs) continue;
        const q = 5 * bone[j], x = bq[q], y = bq[q + 1], z = bq[q + 2], v = bq[q + 3];
        const sg = x * p0 + y * p1 + z * p2 + v * p3 < 0 ? -w : w;
        qx += sg * x; qy += sg * y; qz += sg * z; qw += sg * v;
        ss += w * bq[q + 4];
      }
      if (!lbs) {
        const l = 1 / (Math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw) || 1);
        qx *= l; qy *= l; qz *= l; qw *= l;
        const vx = rest[i] - px, vy = rest[i + 1] - py, vz = rest[i + 2] - pz;
        const tx = 2 * (qy * vz - qz * vy), ty = 2 * (qz * vx - qx * vz), tz = 2 * (qx * vy - qy * vx);
        cx += ss * (vx + qw * tx + qy * tz - qz * ty);
        cy += ss * (vy + qw * ty + qz * tx - qx * tz);
        cz += ss * (vz + qw * tz + qx * ty - qy * tx);
      }
      out[i] = cx;
      out[i + 1] = cy;
      out[i + 2] = cz;
    }
  }
}

const ROOT = new THREE.Vector3(), BEND = new THREE.Vector3(), AXIS = new THREE.Vector3(), SCALE = new THREE.Vector3();
const TURN = new THREE.Quaternion();

/** area-weighted vertex normals of the mesh at P */
export function vertexNormals(rig, P, out = new Float32Array(3 * rig.n)) {
  out.fill(0);
  const Q = rig.quads, nq = rig.nq, n = 3 * rig.n;
  for (let f = 0; f < 4 * nq; f += 4) {
    const a = 3 * Q[f], b = 3 * Q[f + 1], c = 3 * Q[f + 2], d = 3 * Q[f + 3];
    // the diagonals' cross product: twice the quad's area along its normal
    const ux = P[c] - P[a], uy = P[c + 1] - P[a + 1], uz = P[c + 2] - P[a + 2];
    const vx = P[d] - P[b], vy = P[d + 1] - P[b + 1], vz = P[d + 2] - P[b + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    out[a] += nx; out[a + 1] += ny; out[a + 2] += nz;
    out[b] += nx; out[b + 1] += ny; out[b + 2] += nz;
    out[c] += nx; out[c + 1] += ny; out[c + 2] += nz;
    out[d] += nx; out[d + 1] += ny; out[d + 2] += nz;
  }
  for (let i = 0; i < n; i += 3) {
    const x = out[i], y = out[i + 1], z = out[i + 2], l = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
    out[i] = x * l;
    out[i + 1] = y * l;
    out[i + 2] = z * l;
  }
  return out;
}

/**
 * Optimised centres of rotation (Le & Hodgins, "Real-time Skeletal Skinning with Optimized
 * Centers of Rotation", SIGGRAPH 2016): a vertex's centre is the area-weighted mean of the
 * mesh's triangles' centroids, each weighted by how alike its skin weights are to the vertex's:
 *   s(wp, wt) = Σ_{j≠k} wpj wpk wtj wtk exp(−(wpj wtk − wpk wtj)² / σ²).
 * Only bone pairs both present matter, so each vertex visits just the triangles that share a
 * pair of its bones. A vertex no triangle is like (one bone) keeps itself: it moves rigidly.
 */
export function centresOfRotation(rig, sigma = 0.1) {
  const { n, nq, INF, B, rest: P, skinIndex: SI, skinWeight: SW, quads: Q } = rig;
  const s2 = sigma * sigma;
  // triangles (each quad as two), their areas, centroids and dense weights
  const T = 2 * nq;
  const area = new Float32Array(T), cen = new Float32Array(3 * T), TW = new Float32Array(T * B);
  const dense = (v, into, at, f) => {
    for (let j = 0; j < INF; j++) into[at + SI[INF * v + j]] += f * SW[INF * v + j];
  };
  for (let f = 0; f < nq; f++) {
    const tris = [[Q[4 * f], Q[4 * f + 1], Q[4 * f + 2]], [Q[4 * f], Q[4 * f + 2], Q[4 * f + 3]]];
    tris.forEach((tri, h) => {
      const t = 2 * f + h, [a, b, c] = tri;
      const ux = P[3 * b] - P[3 * a], uy = P[3 * b + 1] - P[3 * a + 1], uz = P[3 * b + 2] - P[3 * a + 2];
      const vx = P[3 * c] - P[3 * a], vy = P[3 * c + 1] - P[3 * a + 1], vz = P[3 * c + 2] - P[3 * a + 2];
      area[t] = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
      for (let k = 0; k < 3; k++) cen[3 * t + k] = (P[3 * a + k] + P[3 * b + k] + P[3 * c + k]) / 3;
      for (const v of tri) dense(v, TW, t * B, 1 / 3);
    });
  }
  // for each pair of bones, the triangles that have both
  const pairs = new Map();
  for (let t = 0; t < T; t++) {
    const bs = [];
    for (let b = 0; b < B; b++) if (TW[t * B + b] > 1e-6) bs.push(b);
    for (let x = 0; x < bs.length; x++) for (let y = x + 1; y < bs.length; y++) {
      const k = bs[x] * B + bs[y];
      let l = pairs.get(k);
      if (!l) pairs.set(k, (l = []));
      l.push(t);
    }
  }
  const C = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    const bs = [], ws = [];
    for (let j = 0; j < INF; j++) if (SW[INF * i + j] > 1e-6) {
      bs.push(SI[INF * i + j]);
      ws.push(SW[INF * i + j]);
    }
    let sx = 0, sy = 0, sz = 0, sw = 0;
    for (let x = 0; x < bs.length; x++) for (let y = x + 1; y < bs.length; y++) {
      const j = Math.min(bs[x], bs[y]), k = Math.max(bs[x], bs[y]);
      const wj = bs[x] === j ? ws[x] : ws[y], wk = bs[x] === j ? ws[y] : ws[x];
      const list = pairs.get(j * B + k);
      if (!list) continue;
      for (const t of list) {
        const tj = TW[t * B + j], tk = TW[t * B + k], dd = wj * tk - wk * tj;
        const s = 2 * wj * wk * tj * tk * Math.exp(-(dd * dd) / s2) * area[t];
        sx += s * cen[3 * t];
        sy += s * cen[3 * t + 1];
        sz += s * cen[3 * t + 2];
        sw += s;
      }
    }
    if (sw > 1e-12) C.set([sx / sw, sy / sw, sz / sw], 3 * i);
    else C.set([P[3 * i], P[3 * i + 1], P[3 * i + 2]], 3 * i);
  }
  return C;
}

// ------------------------------------------------------------------ the blank head
/**
 * The head's cross-sections (body cm): height, front, back, half width. A mannequin's: a chin, a
 * brow's fullness and the back of the skull, and no features.
 */
const HEAD = [
  [67.14, 8.06, -2.04, 7.0],
  [69.0, 8.2, -2.4, 5.85],
  [70.6, 9.0, -2.6, 5.45],
  [72.2, 11.6, -2.7, 5.55],
  [74.2, 13.0, -3.2, 6.2],
  [77.0, 13.5, -4.3, 7.05],
  [80.5, 13.7, -5.7, 7.75],
  [84.0, 13.7, -6.5, 8.05],
  [87.5, 13.0, -6.4, 7.8],
  [90.0, 11.4, -5.2, 6.9],
  [92.0, 8.8, -2.9, 5.2],
];
/** how far under the rim the neck takes a share of the head's turn, and where it has it all (body cm, as CHIMERA's) */
const TURN_DOWN = 10, TURN_UP = 8;
/** the rows up the head, the crown's height, and the head's lines' brightness */
const HEAD_ROWS = 13, CROWN = 93.6, HEAD_TONE = 0.8;

/** the sections at height y, eased between (monotone cubic) */
function headAt(y) {
  const n = HEAD.length;
  let i = 0;
  while (i < n - 2 && y > HEAD[i + 1][0]) i++;
  const h = HEAD[i + 1][0] - HEAD[i][0], u = Math.max(0, Math.min(1, (y - HEAD[i][0]) / h));
  return [1, 2, 3].map((c) => {
    const slope = (k) => (HEAD[k + 1][c] - HEAD[k][c]) / (HEAD[k + 1][0] - HEAD[k][0]);
    const tan = (k) => {
      if (k === 0) return slope(0);
      if (k === n - 1) return slope(n - 2);
      const a = slope(k - 1), b = slope(k);
      return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    };
    const p = HEAD[i][c], q = HEAD[i + 1][c], d = q - p;
    const t0 = h * tan(i), t1 = h * tan(i + 1);
    return p + u * (t0 + u * (3 * d - 2 * t0 - t1 + u * (t0 + t1 - 2 * d)));
  });
}

/** Close the neck with a blank head: a grid grown up from the rim's vertices, a patch of quads over its crown. */
export function attachBlankHead(rig) {
  const N = rig.rim.length, M = N / 4, K = (M - 1) * (M - 1), R = HEAD_ROWS;
  const rc = rig.header.rimShape.centre, top = rc[1];
  // the body's neck takes its share of the head's turn, the same all round (CHIMERA's: the file's
  // weights, more at the back than the front, skew the lines as the head turns)
  const neck = rig.bone("neck"), head = rig.bone("head"), INF = rig.INF;
  const share = (y) => smooth((y - top + TURN_DOWN) / (TURN_UP + TURN_DOWN));
  const others = (v) => {
    const list = [];
    let sum = 0;
    for (let j = 0; j < INF; j++) {
      const b = rig.skinIndex[INF * v + j], w = rig.skinWeight[INF * v + j];
      if (!w || b === neck || b === head) continue;
      list.push([b, w]);
      sum += w;
    }
    if (!sum) return [[rig.bone("upperchest"), 1]];
    return list.map(([b, w]) => [b, w / sum]);
  };
  const mixed = (list, tau) => [...list.map(([b, w]) => [b, (1 - tau) * w]), [head, tau]];
  const rimBones = rig.rim.map(others);
  rig.skinIndex = rig.skinIndex.slice();
  rig.skinWeight = rig.skinWeight.slice();
  for (let i = 0; i < rig.bodyVertices; i++) {
    const y = rig.rest[3 * i + 1];
    if (y < top - 12) continue;
    const list = mixed(others(i), share(y)).sort((a, b) => b[1] - a[1]).slice(0, INF), sum = list.reduce((s, [, w]) => s + w, 0);
    for (let j = 0; j < INF; j++) {
      rig.skinIndex[INF * i + j] = list[j]?.[0] ?? 0;
      rig.skinWeight[INF * i + j] = (list[j]?.[1] ?? 0) / sum;
    }
  }

  // each column starts at its rim vertex and eases to an even place round the head
  const rim = rig.rim.map((v) => [rig.rest[3 * v], rig.rest[3 * v + 2]]);
  const ang = rim.map(([x, z]) => Math.atan2(z / 7, (x - rc[0]) / 5.05));
  const front = ang.reduce((b, a, i) => (Math.abs(a) < Math.abs(ang[b]) ? i : b), 0);
  const sign = Math.sign(Math.sin(ang[(front + 1) % N] - ang[front]));
  const wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
  const even = ang.map((_, i) => wrap((sign * 2 * Math.PI * (i - front)) / N));
  const y0 = top, y1 = HEAD[HEAD.length - 1][0];
  const points = new Float32Array(3 * (N * R + K)), skin = [], tone = new Float32Array(N * R + K);
  const at = (th, [f, b, w]) => {
    // a superellipse a little squarer than an ellipse, as a head's section is
    const c = Math.cos(th), s = Math.sin(th), e = 2 / 2.25;
    return [(f + b) / 2 + ((f - b) / 2) * Math.sign(c) * Math.abs(c) ** e, w * Math.sign(s) * Math.abs(s) ** e];
  };
  for (let r = 0; r < R; r++) {
    // the rows closer together at the crown, where the surface turns over
    const u = (r + 1) / R, y = y0 + (y1 - y0) * (u + 0.06 * Math.sin(Math.PI * u)), sec = headAt(y);
    const spread = smooth((y - y0) / 9), join = smooth((y - y0) / 3);
    for (let i = 0; i < N; i++) {
      const p = N * r + i, [x, z] = at(ang[i] + wrap(even[i] - ang[i]) * spread, sec);
      // the rim's own outline gives way to the section's
      points.set([rim[i][0] + (x - rim[i][0]) * join, y, rim[i][1] + (z - rim[i][1]) * join], 3 * p);
      skin.push(mixed(rimBones[i], share(y)));
      tone[p] = 1 - (1 - HEAD_TONE) * join;
    }
  }

  // the crown: M × M quads inside the last ring, up over the top
  const ring = N * (R - 1), j0 = front - ((M / 2) | 0);
  const col = (j) => ring + ((((j0 + j) % N) + N) % N);
  const cap = (i, j) => (j === 0 ? col(i) : i === M ? col(M + j) : j === M ? col(3 * M - i) : i === 0 ? col(4 * M - j) : N * R + (i - 1) * (M - 1) + (j - 1));
  const P = (g, c) => points[3 * g + c];
  for (let i = 1; i < M; i++) {
    for (let j = 1; j < M; j++) {
      const u = i / M, v = j / M, g = cap(i, j);
      for (const c of [0, 2]) {
        points[3 * g + c] = (1 - v) * P(cap(i, 0), c) + v * P(cap(i, M), c) + (1 - u) * P(cap(0, j), c) + u * P(cap(M, j), c)
          - ((1 - u) * (1 - v) * P(cap(0, 0), c) + u * (1 - v) * P(cap(M, 0), c) + u * v * P(cap(M, M), c) + (1 - u) * v * P(cap(0, M), c));
      }
      tone[g] = HEAD_TONE;
    }
  }
  for (let g = N * R; g < N * R + K; g++) skin.push([[head, 1]]);
  // how high each point of the crown is, from how far in it is
  {
    const [f, b, w] = headAt(y1), cx = (f + b) / 2;
    for (let g = N * R; g < N * R + K; g++) {
      const d = Math.min(1, Math.hypot((P(g, 0) - cx) / ((f - b) / 2), P(g, 2) / w));
      points[3 * g + 1] = y1 + (CROWN - y1) * (1 - d * d);
    }
  }

  const quads = [], gi = (g) => (g < 0 ? rig.rim[g + N] : rig.n + g);
  for (let r = -1; r < R - 1; r++) for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    quads.push(gi(N * r + i), gi(N * r + j), gi(N * (r + 1) + j), gi(N * (r + 1) + i));
  }
  for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) {
    quads.push(...[cap(i, j), cap(i + 1, j), cap(i + 1, j + 1), cap(i, j + 1)].map(gi));
  }
  rig.attach(points, quads, skin, tone);
}
