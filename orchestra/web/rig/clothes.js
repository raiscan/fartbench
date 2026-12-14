/**
 * The band's clothes on the body rig, drawn as the body is: glowing quad lines over a dark fill.
 *
 * Cloth is the body's own quads again, puffed out along the normal: a static geometry per cut
 * (shared by every figure wearing it, whatever its colours) whose vertex shader reads the posed
 * places and normals the figure's RigView has already uploaded. So it follows every pose, and
 * costs the CPU nothing. Where a garment ends is worked out per fragment: each vertex carries up
 * to four signed distances (cm at rest; inside where all are positive), so hems are clean lines
 * across the quads. The window over the valve (view.thin) is the first of the cuts: no cloth there,
 * and a hem round it.
 *
 * Hats, shoes and the satchel are one more geometry, carried by the bones (the shoes bend at the
 * toes). A hat is modelled on a head two units across and fitted to the head's box, so the blank
 * head and CHIMERA's wear the same one.
 *
 * Use, after wearValve (the window is read from view.thin once, here):
 *   const clothes = dress(THREE, rig, view, outfitOf("thunderstruck", id));   // null outfit: null
 *   each frame, after rig.pose and rig.skin: clothes.update()
 * A pure function of the pose: no history, no chance.
 */
import { ANGEL_OUTFITS } from "./angel.js";
import { vertexNormals } from "./body.js";
import { ROW } from "./view.js";

/** the skin is open (no cloth) where it's more translucent than this: the window over the valve */
export const WINDOW = 0.5;
/** at most so many materials in an outfit, and bones that carry something */
const MATS = 12;
const SLOTS = ["head", "foot.R", "toes.R", "foot.L", "toes.L", "upperchest"];
/** the cm a vertex's window share is worth, for the hem's width (the skin's translucency fades over some 12 cm) */
const WINDOW_CM = 12;

// ------------------------------------------------------------------ the wardrobe
/** Each cloth: its fill, its lines, its hems; pat: 0 plain, 1 denim, 2 diagonal stripes, 3 hoops, 4 tweed, 5 rings (a cap's); alt: the pattern's other colour; wire: how much of the quads' lines shows */
const CLOTH = {
  navy: { fill: "#172a63", line: "#5f86e8", hem: "#e8c15a", wire: 0.35 },
  maroon: { fill: "#5a1230", line: "#e0577f", hem: "#f0c7a0", wire: 0.35 },
  green: { fill: "#124a30", line: "#4fc98b", hem: "#e6d36a", wire: 0.35 },
  capNavy: { fill: "#172a63", line: "#86a5f2", hem: "#e8c15a", wire: 0.8, pat: 5, alt: "#e8c15a" },
  capMaroon: { fill: "#5a1230", line: "#f0809f", hem: "#f0c7a0", wire: 0.8, pat: 5, alt: "#f0c7a0" },
  capGreen: { fill: "#124a30", line: "#6fe0a6", hem: "#e6d36a", wire: 0.8, pat: 5, alt: "#e6d36a" },
  shirt: { fill: "#737f8c", line: "#e6eef4", hem: "#ffffff", wire: 0.35 },
  tieGold: { fill: "#8a1f2c", line: "#f2c14e", hem: "#f2c14e", wire: 0, pat: 2, alt: "#d9a83a" },
  tieBlue: { fill: "#20356f", line: "#cfe0ff", hem: "#cfe0ff", wire: 0, pat: 2, alt: "#b8c7de" },
  tieRed: { fill: "#8c1c22", line: "#ffd9a0", hem: "#ffd9a0", wire: 0, pat: 2, alt: "#2c2430" },
  sock: { fill: "#5f6670", line: "#d7dde2", hem: "#ffffff", wire: 0.3 },
  sockTop: { fill: "#a98a35", line: "#f0d27a", hem: "#ffffff", wire: 0.2 },
  denim: { fill: "#27497a", line: "#7fb2e6", hem: "#e0b070", wire: 0.22, pat: 1, alt: "#4f7db5" },
  denimPale: { fill: "#47688c", line: "#b4d2ec", hem: "#e0b070", wire: 0.22, pat: 1, alt: "#7c9fc2" },
  denimBlack: { fill: "#1b1e26", line: "#8390a5", hem: "#b08a58", wire: 0.22, pat: 1, alt: "#3b4252" },
  black: { fill: "#15161b", line: "#8d93a3", hem: "#c9ced9", wire: 0.35 },
  white: { fill: "#8b9299", line: "#f4f7f9", hem: "#ffffff", wire: 0.35 },
  grey: { fill: "#3d4148", line: "#aab2bd", hem: "#dde2e8", wire: 0.35 },
  red: { fill: "#6e1717", line: "#ef6a5a", hem: "#ffd0c0", wire: 0.35 },
  tweed: { fill: "#3a3a3e", line: "#c4bfb2", hem: "#efe9d8", wire: 0.6, pat: 4, alt: "#6d6a63" },
  tweedBrown: { fill: "#4a3a26", line: "#cdb188", hem: "#e8d7b4", wire: 0.5, pat: 4, alt: "#6d583b" },
  leather: { fill: "#2a1a10", line: "#b98556", hem: "#e2b27c", wire: 0.15 },
  hide: { fill: "#5a3a20", line: "#e6b27a", hem: "#f2cf9c", wire: 0.5 },
  bathing: { fill: "#7a2230", line: "#f2d6c0", hem: "#f6e8d8", wire: 0.12, pat: 3, alt: "#a9a7a0" },
  vinyl: { fill: "#6f8f2a", line: "#d8f27a", hem: "#f2ffc0", wire: 0.9 },
  band: { fill: "#8f949a", line: "#f6f8fa", hem: "#ffffff", wire: 0.15 },
  bandanaRed: { fill: "#7a1a22", line: "#ff8f86", hem: "#ffe0d8", wire: 0.6, pat: 4, alt: "#b8676a" },
  bandanaBlue: { fill: "#1b3a78", line: "#93b8ff", hem: "#e0ebff", wire: 0.6, pat: 4, alt: "#5f86c9" },
  flushGold: { fill: "#de9442", line: "#ffdd8b", hem: "#fff4b1", wire: 0.3 },
  flushTeal: { fill: "#177c84", line: "#74f1e4", hem: "#f3ffbd", wire: 0.3 },
  flushPink: { fill: "#a92368", line: "#fe86c7", hem: "#ffd2ec", wire: 0.3 },
  sole: { fill: "#8d9296", line: "#f0f3f5", hem: "#ffffff", wire: 0.5 },
};

const jeans = (m = "denim", o = {}) => [["trousers", m, o], ["belt", "leather"]];
const trainers = (m = "white") => ({ upper: m, sole: "sole" });
/** a school uniform: blazer, shirt, tie, shorts, long socks, trainers, cap */
const uniform = (colour, cap, tie, o = {}) => ({
  cloth: [
    ["shirt", "shirt", { sleeve: 51, neck: "crew" }], ["collar", "shirt"], ["tie", tie],
    ["blazer", colour], ["lapels", colour], ["pocket", colour],
    ["shorts", colour], ["belt", colour],
    ["socks", "sock", { top: -42, left: o.slack ? -57 : -42 }], ["sockTop", "sockTop", { top: -42, left: o.slack ? -57 : -42 }],
    ...(o.satchel ? [["strap", "leather"]] : []),
  ],
  hat: { kind: "school", mat: cap }, shoes: trainers(o.shoes ?? "black"), satchel: o.satchel ? "hide" : null,
});
const drummer = (top, o = {}) => ({ cloth: [["shirt", top, { sleeve: 0.5, neck: "crew" }], ["shorts", o.shorts ?? "black"], ["belt", o.shorts ?? "black"], ["socks", "sock", { top: -66 }], ["wristbands", "band"]], shoes: trainers(o.shoes ?? "white") });
const backing = { cloth: [["shirt", "black", { sleeve: 0.5, neck: "crew" }], ["waistcoat", "denimPale", { open: 5 }], ["pockets", "denimPale"], ...jeans("denimBlack")], shoes: trainers("black") };
const gang = (top, hat, o = {}) => ({ cloth: [["shirt", top, { sleeve: o.sleeve ?? 15, neck: "crew" }], ...(o.vest ? [["waistcoat", o.vest, { open: 5 }], ["pockets", o.vest]] : []), ...jeans(o.jeans ?? "denim"), ...(o.bands ? [["wristbands", o.bands]] : [])], hat, shoes: trainers(o.shoes ?? "white") });

const dancewear = (top, pants) => ({
  cloth: [["shirt", top, { sleeve: 12, neck: "crew" }], ["parachute", pants], ["belt", "black"], ["wristbands", pants]],
  shoes: trainers("white"),
});

const workwear = (top) => ({
  cloth: [["shirt", top, { sleeve: 19, neck: "crew" }], ...jeans("denimBlack")],
  shoes: trainers("white"),
});

/** What each player and guest wears, by song and id */
export const OUTFITS = {
  "one-winged-angel": ANGEL_OUTFITS,
  "cant-flush-this": {
    "flush-lead": dancewear("black", "flushGold"),
    "flush-calls": dancewear("flushTeal", "flushPink"),
    "flush-dancer-left": dancewear("flushPink", "flushTeal"),
    "flush-dancer-right": dancewear("flushPink", "flushTeal"),
    "flush-bridge": { cloth: [["shirt", "white", { sleeve: 50, neck: "scoop" }], ...jeans("white")], shoes: trainers("white") },
    bd: workwear("flushTeal"), snare: workwear("flushPink"), cym: workwear("flushTeal"),
    pno: workwear("flushPink"), rap: workwear("flushGold"), alto: workwear("white"), sop: workwear("flushTeal"),
    cb: { cloth: [["shirt", "bathing", { sleeve: 0.5, neck: "scoop" }], ["shorts", "bathing"]], hat: { kind: "shower", mat: "flushPink" } },
  },
  thunderstruck: {
    // the lead guitarist's school uniform, on the four valves that play the part
    riff: uniform("maroon", "capMaroon", "tieGold", { satchel: true, slack: true }),
    riff2: uniform("navy", "capNavy", "tieBlue"),
    riff3: uniform("green", "capGreen", "tieRed"),
    // by the solo the blazer is off and the shirt hangs open
    solo: {
      cloth: [["shirt", "shirt", { sleeve: 51, neck: "crew", open: 5 }], ["collar", "shirt", { open: 4 }], ["tie", "tieGold", { loose: true }], ["shorts", "maroon"], ["belt", "leather"], ["socks", "sock", { top: -42, left: -62 }], ["sockTop", "sockTop", { top: -42, left: -62 }]],
      hat: { kind: "school", mat: "capMaroon" }, shoes: trainers("black"),
    },
    rhythm: { cloth: [["shirt", "white", { sleeve: -2, neck: "scoop" }], ...jeans("denim")], shoes: trainers("white") },
    cb: { cloth: [["shirt", "grey", { sleeve: 14, neck: "crew" }], ...jeans("denimPale")], shoes: trainers("white") },
    bd: drummer("black"),
    snare: drummer("grey", { shorts: "red" }),
    // in the bath: a bathing suit and a shower cap
    cym: { cloth: [["shirt", "bathing", { sleeve: 0.5, neck: "scoop" }], ["shorts", "bathing", { hem: -16, snug: true }]], hat: { kind: "shower", mat: "vinyl" } },
    alto: backing, ten: backing, rasp: backing, sop: backing,
    // the singer: a flat cap, no sleeves, jeans
    "thunder-lead": { cloth: [["shirt", "black", { sleeve: 0, neck: "vee" }], ...jeans("denim"), ["wristbands", "black"]], hat: { kind: "flat", mat: "tweed" }, shoes: trainers("white") },
    "thunder-body": { cloth: [["shirt", "grey", { sleeve: 0, neck: "crew" }], ["waistcoat", "black", { open: 1.2 }], ...jeans("denim")], hat: { kind: "flat", mat: "tweed" }, shoes: trainers("white") },
    "thunder-scream": { cloth: [["shirt", "black", { sleeve: 0, neck: "crew", open: 4 }], ...jeans("denimPale"), ["wristbands", "band"]], hat: { kind: "flat", mat: "tweedBrown" }, shoes: trainers("white") },
    // a fan got up as the guitarist, as the audience of the video were
    "thunder-aside": { cloth: [["shirt", "white", { sleeve: 17, neck: "crew" }], ["tie", "tieRed"], ...jeans("denimPale")], hat: { kind: "school", mat: "capNavy" }, shoes: trainers("red") },
    "thunder-gang": gang("black", { kind: "ball", mat: "black", turn: 180 }, { vest: "denim" }),
    "thunder-gang2": gang("black", { kind: "bandana", mat: "bandanaRed" }, { jeans: "denimPale", bands: "leather" }),
    "thunder-gang3": gang("black", { kind: "flat", mat: "grey" }, { vest: "denimBlack", jeans: "denim" }),
    "thunder-gang4": gang("black", { kind: "ball", mat: "red" }, { sleeve: 0, jeans: "denimBlack", bands: "band" }),
    "thunder-gang5": gang("black", { kind: "bandana", mat: "bandanaBlue" }, { vest: "denimPale", sleeve: 0 }),
  },
};
/** what `id` wears in `song`, or null */
export function outfitOf(song, id) {
  const of = Object.hasOwn(OUTFITS, song) ? OUTFITS[song] : null;
  return of && Object.hasOwn(of, id) ? of[id] : null;
}

// ------------------------------------------------------------------ the cuts
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
const FAR = 9;                                               // "well inside", cm

/**
 * Each kind of garment: a body vertex's signed distances (up to four; inside where all are
 * positive) and how far the cloth stands off it there. `v`: x, y, z at rest, az = |z|, s = cm
 * along the arm from the shoulder (the trunk: −20), arm = how much of it is the arm's, inner = how
 * much it faces the other leg, side = 1 the right, −1 the left.
 */
const front = (v, f) => (v.x > 1 ? f : FAR + FAR * (1 - v.x));
/** a sleeve's end so far down the arm (cm); up to 4, none: an armhole, upright at the shoulder */
const sleeve = (v, l) => (l > 4 ? l - v.s : 17.2 + l + 0.12 * (v.y - 50) + 1.2 * Math.max(0, 45 - v.y) * smooth((20 - v.az) / 2) - v.az);
const body = (v) => (0.45 - v.arm) * 20;
/** outside a neck opening of radius r about the neck's root (below `low` in front, higher behind: inside) */
const round = (v, r, low = 57) => Math.max(Math.hypot(v.x - 1.5, v.az) - r, low + 8 * smooth((3 - v.x) / 4) - v.y);
const NECK = {
  crew: (v) => round(v, 8.6),
  // off the neck behind, a deep curve in front
  scoop: (v) => Math.max(v.az - 8.2, (v.x > 2 ? 50 + 0.12 * v.az : 57.5) - v.y),
  vee: (v) => Math.min(round(v, 8.6), front(v, 0.9 * v.az - 0.42 * (v.y - 45))),
};
const GARMENT = {
  shirt: (v, o) => ({
    d: [v.y - 25, NECK[o.neck ?? "crew"](v), sleeve(v, o.sleeve), o.open ? front(v, v.az - o.open - 0.04 * (v.y - 27)) : FAR],
    puff: 0.55 + 0.35 * smooth((34 - v.y) / 10) * (1 - v.arm) + (o.sleeve > 5 && o.sleeve < 30 ? 1.1 * v.arm * smooth((v.s - 4) / 12) : 0),
  }),
  collar: (v, o) => ({ d: [v.y - 56.5 - 5.5 * smooth((3 - v.x) / 4), 66.4 - v.y - 0.32 * v.x, v.x > 4 ? v.az - (o.open ?? 0.4) - 0.3 * (63 - v.y) : FAR, 10.2 - Math.hypot(v.x - 1.5, v.az)], puff: 1.3 }),
  tie: (v, o) => {
    const w = o.loose ? 1.5 : 1.35;
    const half = w + 0.055 * (60 - v.y);
    return { d: [half - v.az, v.x > 2 ? FAR : -FAR, v.y - (o.loose ? 35 : 31), (o.loose ? 55 : 60.2) - v.y], puff: 2.3 };
  },
  // cut off at the window: a tailless blazer, open in front
  blazer: (v) => ({ d: [v.y - 24.5, round(v, 9.4, 55), 48.5 - v.s, front(v, v.az - 3.4 - 0.16 * Math.abs(v.y - 34))], puff: 1.5 + 0.9 * smooth((36 - v.y) / 12) * (1 - v.arm) + 0.3 * v.arm }),
  lapels: (v) => {
    const e = v.az - 3.4 - 0.16 * Math.abs(v.y - 34);
    return { d: [v.y - 35, round(v, 9.4, 55), v.x > 3 ? e : -FAR, 1.1 + 0.2 * (v.y - 35) - e], puff: 2.15 };
  },
  pocket: (v) => ({ d: [v.y - 45, 46.6 - v.y, v.x > 4 && v.z < 0 ? v.az - 8.2 : -FAR, 13.5 - v.az], puff: 2.1 }),
  pockets: (v) => ({ d: [v.y - 45, 47.2 - v.y, v.x > 4 ? v.az - 6.5 : -FAR, 12.5 - v.az], puff: 1.8 }),
  waistcoat: (v, o) => ({ d: [v.y - 26, round(v, 9, 56), sleeve(v, 0.5), front(v, Math.min(v.az - o.open, 0.9 * v.az - 0.36 * (v.y - 44)))], puff: 1.25 }),
  strap: (v) => {
    // from the left shoulder to the right hip, all the way round
    const e = (v.y - 44) * 0.72 + v.z * 0.69;
    return { d: [1.5 - e, 1.5 + e, v.y - 27, body(v) + 9], puff: 2.9 };
  },
  trousers: (v, o) => ({ d: [v.y - (o.hem ?? -76), 28.5 - v.y, body(v), FAR], puff: (0.7 + 0.8 * smooth((-50 - v.y) / 22)) * (1 - 0.5 * v.inner) }),
  // Full at the thighs and knees, gathered at the ankle. Keep the inside of each leg clear of its neighbour.
  parachute: (v) => ({
    d: [v.y + 77, 28.5 - v.y, body(v), FAR],
    puff: 0.85 + 11 * smooth((v.y + 76) / 24) * smooth((27 - v.y) / 36) * (1 - 0.83 * v.inner),
  }),
  shorts: (v, o) => ({ d: [v.y - (o.hem ?? -23), 28.5 - v.y, body(v), FAR], puff: (0.8 + (o.snug ? 0 : 1.9) * smooth((2 - v.y) / 24)) * (1 - 0.55 * v.inner) }),
  belt: (v) => ({ d: [v.y - 25, 30 - v.y, body(v), FAR], puff: 1.6 }),
  socks: (v, o) => ({ d: [v.y + 78, (v.side > 0 ? o.top : (o.left ?? o.top)) - v.y, FAR, FAR], puff: 0.55 }),
  sockTop: (v, o) => {
    const top = v.side > 0 ? o.top : (o.left ?? o.top);
    return { d: [v.y - top + 5, top - v.y, FAR, FAR], puff: 1.05 };
  },
  wristbands: (v) => ({ d: [v.s - 42.5, 49 - v.s, (v.arm - 0.5) * 20, FAR], puff: 0.9 }),
};

/** the rest body read once per mesh: where each vertex is along the arm, and whose it is */
const READ = new WeakMap();
function readBody(rig) {
  let r = READ.get(rig.quads);
  if (r) return r;
  const nb = rig.bodyVertices, P = rig.rest, N = vertexNormals(rig, P), v = [];
  const own = rig.bones.map((b) => /arm|hand|elbow|finger|thumb|shoulderHelper/.test(b.name));
  const H = (name) => rig.H[rig.bone(name)].toArray();
  const sh = H("upperarm.R"), el = H("forearm.R"), wr = H("hand.R");
  const seg = (a, b, p) => {
    const d = b.map((x, i) => x - a[i]), l = Math.hypot(...d), t = p.reduce((s, x, i) => s + (x - a[i]) * d[i], 0) / l;
    const c = clamp(t, 0, l);
    return { t, l, off: Math.hypot(...p.map((x, i) => x - a[i] - (d[i] / l) * c)) };
  };
  for (let i = 0; i < nb; i++) {
    const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2], az = Math.abs(z), side = z < 0 ? -1 : 1;
    let arm = 0;
    for (let j = 0; j < rig.INF; j++) if (own[rig.skinIndex[rig.INF * i + j]]) arm += rig.skinWeight[rig.INF * i + j];
    const u = seg(sh, el, [x, y, az]), f = seg(el, wr, [x, y, az]);
    const s = arm < 0.03 && (y < 46 || az < 10) ? -20 : f.off < u.off && f.t > 0 ? u.l + f.t : Math.min(u.t, u.l);
    v.push({ x, y, z, az, side, s, arm, inner: y < 8 ? clamp(-N[3 * i + 2] * side, 0, 1) : 0 });
  }
  READ.set(rig.quads, (r = { v }));
  return r;
}

/** An outfit's cloth on this body as plain arrays, a corner at a time: `thin` the skin's translucency (the window), `mats` the cloths' order */
export function cutCloth(rig, thin, outfit, mats = matsOf(outfit)) {
  const { v } = readBody(rig), nb = rig.bodyVertices, Q = rig.quads;
  const win = new Float32Array(nb);
  for (let i = 0; i < nb; i++) win[i] = (WINDOW - thin[i]) * WINDOW_CM;
  const out = { vid: [], q: [], d: [], win: [], puff: [], mat: [], rest: [], regions: [] };
  for (const [kind, mat, o = {}] of outfit.cloth) {
    const of = v.map((p) => GARMENT[kind](p, o)), m = mats.indexOf(mat), before = out.vid.length;
    for (let f = 0; f < rig.bodyQuads; f++) {
      const c = [Q[4 * f], Q[4 * f + 1], Q[4 * f + 2], Q[4 * f + 3]];
      // some of the quad may be inside only if no one distance is negative at all its corners
      if (c.every((i) => win[i] <= 0)) continue;
      let gone = false;
      for (let k = 0; k < 4 && !gone; k++) gone = c.every((i) => of[i].d[k] <= 0);
      if (gone) continue;
      c.forEach((i, j) => {
        out.vid.push(i);
        out.q.push(j === 1 || j === 2 ? 1 : 0, j > 1 ? 1 : 0);
        out.d.push(...of[i].d.map((x) => clamp(x, -30, 30)));
        out.win.push(win[i]);
        out.puff.push(of[i].puff);
        out.mat.push(m);
        out.rest.push(v[i].x, v[i].y, v[i].z);
      });
    }
    out.regions.push({ kind, mat, quads: (out.vid.length - before) / 4 });
  }
  return out;
}

/** the cloths an outfit uses, in order */
export function matsOf(outfit) {
  const l = [...outfit.cloth.map((g) => g[1]), outfit.hat?.mat, outfit.shoes?.upper, outfit.shoes?.sole, outfit.satchel].filter(Boolean);
  return [...new Set(l)];
}

// ------------------------------------------------------------------ what the bones carry
/** a grid of quads over (u, v) in 0..1 into `to`: at(u, v) → [x, y, z], its normals turned away from `mid`; edge(u, v): cm from a bound edge */
function grid(to, nu, nv, at, { mat, slot = 0, slotB, blend, edge, mid = [0, 0, 0], scale = 1 }) {
  const e = 1e-3;
  const corner = (u, v, qx, qy) => {
    const p = at(u, v), a = at(u + e, v), b = at(u - e, v), c = at(u, Math.min(1, v + e)), d = at(u, Math.max(0, v - e));
    const s = a.map((x, i) => x - b[i]), t = c.map((x, i) => x - d[i]);
    let n = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]];
    let l = Math.hypot(...n);
    if (l < 1e-9) { n = p.map((x, i) => x - mid[i]); l = Math.hypot(...n) || 1; }
    if (n.reduce((k, x, i) => k + x * (p[i] - mid[i]), 0) < 0) l = -l;
    to.pos.push(...p);
    to.nor.push(...n.map((x) => x / l));
    to.q.push(qx, qy);
    to.mat.push(mat);
    to.rest.push(...p.map((x) => x * scale));
    to.edge.push(edge ? edge(u, v) : 99);
    const w = blend ? blend(p) : 0;
    to.slot.push(slot, slotB ?? slot, w);
  };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i / nu, b = (i + 1) / nu, c = j / nv, d = (j + 1) / nv;
    corner(a, c, 0, 0); corner(b, c, 1, 0); corner(b, d, 1, 1); corner(a, d, 0, 1);
  }
}
/** through the values at 0, 1/n .. 1, smoothly (Catmull–Rom) */
const through = (list) => (x) => {
  const n = list.length - 1, i = Math.min(n - 1, Math.floor(clamp(x, 0, 1) * n)), u = clamp(x, 0, 1) * n - i, g = (k) => list[clamp(k, 0, n)];
  const a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2);
  return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
};

/**
 * A hat, on a head spanning −1..1 (x: back to front, y: chin to crown, z: left to right). Rows
 * from the rim up: `r` how wide against the head, `y` how high; `fwd` each row's reach beyond that
 * in front, `tip` each row's drop in front; `peak`: how far a peak stands out (0: none), its droop and width.
 */
function hat(to, kind, mat, turn = 0) {
  const K = {
    flat: { r: [1.04, 1.12, 1.27, 1.3, 1.04, 0.58, 0], y: [0.36, 0.38, 0.54, 0.76, 1.0, 1.12, 1.15], fwd: [0, 0.1, 0.36, 0.36, 0.22, 0.06, 0], tip: [0.04, 0.1, 0.27, 0.34, 0.2, 0.05, 0], peak: 0.72, droop: 0.2, wide: 0.95, cols: 24, button: 0.07 },
    school: { r: [1.05, 1.09, 1.09, 0.98, 0.72, 0.38, 0], y: [0.44, 0.6, 0.78, 0.97, 1.12, 1.21, 1.23], fwd: [0, 0, 0, 0, 0, 0, 0], tip: [0, 0, 0, 0, 0, 0, 0], peak: 0.46, droop: 0.2, wide: 0.85, cols: 24, button: 0.09 },
    ball: { r: [1.05, 1.1, 1.1, 1.0, 0.74, 0.4, 0], y: [0.4, 0.62, 0.86, 1.06, 1.21, 1.29, 1.31], fwd: [0, 0.02, 0.05, 0.04, 0, 0, 0], tip: [0, 0, 0, 0, 0, 0, 0], peak: 0.8, droop: 0.16, wide: 0.78, cols: 24, button: 0.06 },
    bandana: { r: [1.05, 1.07, 1.06, 0.97, 0.72, 0.4, 0], y: [0.28, 0.46, 0.7, 0.93, 1.08, 1.14, 1.16], fwd: [0, 0, 0, 0, 0, 0, 0], tip: [-0.08, -0.06, 0, 0, 0, 0, 0], peak: 0, cols: 24, knot: true },
    shower: { r: [1.2, 1.05, 1.3, 1.42, 1.22, 0.7, 0], y: [0.18, 0.28, 0.5, 0.9, 1.3, 1.5, 1.54], fwd: [0, 0, 0, 0, 0, 0, 0], tip: [-0.2, -0.16, -0.08, 0, 0, 0, 0], peak: 0, cols: 40, frill: true },
  }[kind];
  const [R, Y, F, T] = [K.r, K.y, K.fwd, K.tip].map(through);
  const ca = Math.cos((turn * Math.PI) / 180), sa = Math.sin((turn * Math.PI) / 180);
  const spin = ([x, y, z]) => [x * ca + z * sa, y, z * ca - x * sa];
  const round = (th) => { const e = 2 / 2.3, c = Math.cos(th), s = Math.sin(th); return [Math.sign(c) * Math.abs(c) ** e, Math.sign(s) * Math.abs(s) ** e]; };
  const at = (u, v) => {
    const th = 2 * Math.PI * u, [c, s] = round(th), f = Math.max(0, c) ** 1.5;
    let r = R(v), y = Y(v) - T(v) * f;
    if (K.frill) { const w = Math.cos(20 * th) * (1 - smooth(v * 5)); r += 0.05 * w + 0.03 * Math.cos(10 * th) * smooth(v * 3) * (1 - smooth((v - 0.5) * 3)); y -= 0.03 * w; }
    return spin([r * c + F(v) * f, y, r * s]);
  };
  const o = { mat, slot: 0, mid: [0, 0.4, 0], scale: 10 };
  grid(to, K.cols, 8, at, { ...o, edge: (u, v) => 12 * v });
  if (K.peak) {
    const half = K.wide;                                     // radians either side of the front
    const peak = (u, v) => {
      const th = (2 * u - 1) * half, [c, s] = round(th), k = Math.cos((th / half) * (Math.PI / 2)) ** 0.6 || 0;
      return spin([(R(0) + 0.02) * c + K.peak * k * v, Y(0) + 0.03 - T(0) * c - K.droop * v * v * k - 0.16 * (s * s) * v, (R(0) + 0.02) * s * (1 - 0.06 * v)]);
    };
    grid(to, 10, 3, peak, { ...o, mid: spin([1.2, -3, 0]), edge: (u, v) => 10 * K.peak * (1 - v) });
  }
  if (K.button) grid(to, 8, 2, (u, v) => { const a = 2 * Math.PI * u, r = K.button * 1.4 * Math.sin(v * Math.PI / 2); return spin([r * Math.cos(a), Y(1) + K.button * Math.cos(v * Math.PI / 2), r * Math.sin(a)]); }, o);
  if (K.knot) {
    for (const k of [-1, 1]) grid(to, 2, 4, (u, v) => spin([-1.05 - 0.25 * v, 0.34 - 0.65 * v, k * (0.04 + 0.22 * v) + (u - 0.5) * (0.12 + 0.22 * v)]), { ...o, mid: [0, 0, 0] });
    grid(to, 8, 4, (u, v) => { const a = 2 * Math.PI * u, b = Math.PI * v; return spin([-1.12 + 0.12 * Math.sin(b) * Math.cos(a), 0.36 + 0.11 * Math.cos(b), 0.16 * Math.sin(b) * Math.sin(a)]); }, { ...o, mid: spin([-1.12, 0.36, 0]) });
  }
}

/** low trainers round the body's own feet: a loft along each foot over its rest outline, a sole under it */
function shoes(to, rig, upper, sole) {
  const P = rig.rest, nb = rig.bodyVertices;
  for (const [side, k] of [["R", 1], ["L", -1]]) {
    const X0 = -5.6, X1 = 21.6, n = 14, lo = [], hi = [], top = [];
    for (let i = 0; i <= n; i++) {
      const x = X0 + ((X1 - X0) * i) / n;
      let a = 99, b = -99, t = -99;
      for (let p = 0; p < nb; p++) {
        const px = P[3 * p], py = P[3 * p + 1], pz = k * P[3 * p + 2];
        if (py > -71.5 || pz < 0 || Math.abs(px - x) > 2.4) continue;
        a = Math.min(a, pz); b = Math.max(b, pz); t = Math.max(t, py);
      }
      lo.push(a); hi.push(b); top.push(Math.min(t, -72.5));
    }
    // the toe's and heel's ends have no skin near them: their neighbours'
    for (const l of [lo, hi, top]) for (let i = 1; i <= n; i++) if (Math.abs(l[i]) === 99) l[i] = l[i - 1];
    const L = through(lo), Hi = through(hi), Tp = through(top), G = -82.3, SOLE = 1.9;
    const slot = SLOTS.indexOf(`foot.${side}`), slotB = SLOTS.indexOf(`toes.${side}`);
    const blend = (p) => smooth((p[0] - 10.5) / 7);
    // how full the section is along the foot: rounded off at the toe and heel
    const full = (u) => Math.sqrt(Math.max(0, 1 - Math.max(0, (u - 0.8) / 0.2) ** 2.6) * Math.max(0, 1 - Math.max(0, (0.12 - u) / 0.12) ** 2));
    const sec = (u, grow) => {
      const m = (L(u) + Hi(u)) / 2, h = ((Hi(u) - L(u)) / 2 + 0.7 + grow) * full(u);
      return { m, h, t: Tp(u) };
    };
    const x = (u) => X0 - 0.5 + (X1 - X0 + 1.2) * u;
    const mid = (u) => [x(u), -78, k * sec(u, 0).m];
    const over = (u, v) => {
      const { m, h, t } = sec(clamp(u, 0, 1), 0), a = Math.PI * v, c = Math.cos(a), s = Math.sin(a), y0 = G + SOLE;
      return [x(u), y0 + Math.max(0.6, t + 0.9 - y0) * Math.abs(s) ** 0.75 * (0.45 + 0.55 * full(clamp(u, 0, 1))), k * (m + h * Math.sign(c) * Math.abs(c) ** 0.7)];
    };
    grid(to, 16, 8, over, { mat: upper, slot, slotB, blend, mid: mid(0.5) });
    // the sole's wall, from the toe round: out along one side and back along the other
    const wall = (u, v) => {
      const w = u < 0.5 ? 2 * u : 2 - 2 * u, sgn = u < 0.5 ? 1 : -1, { m, h } = sec(clamp(w, 0, 1), 0.35);
      return [x(w) , G + (SOLE + 0.25) * v, k * (m + sgn * h)];
    };
    grid(to, 32, 1, wall, { mat: sole, slot, slotB, blend, mid: mid(0.5) });
    grid(to, 14, 2, (u, v) => { const { m, h } = sec(clamp(u, 0, 1), 0.35); return [x(u), G, k * (m + h * (2 * v - 1))]; }, { mat: sole, slot, slotB, blend, mid: mid(0.5) });
  }
}

/** a school satchel, high on the back, under the strap */
function satchel(to, mat) {
  const slot = SLOTS.indexOf("upperchest"), c = [-14.2, 43, 0], h = [2.6, 8, 10.5];
  const box = (u, v) => {
    const th = 2 * Math.PI * u, ph = Math.PI * (v - 0.5), e = 0.35, p = (t) => Math.sign(t) * Math.abs(t) ** e;
    return [c[0] + h[0] * p(Math.sin(ph)), c[1] + h[1] * p(Math.sin(th)) * p(Math.cos(ph)), c[2] + h[2] * p(Math.cos(th)) * p(Math.cos(ph))];
  };
  grid(to, 24, 8, box, { mat, slot, mid: c });
  // the flap, and two straps down it
  grid(to, 6, 3, (u, v) => [c[0] - h[0] - 0.4, c[1] + h[1] - 10 * v, (2 * u - 1) * h[2] * (1 - 0.06 * v)], { mat, slot, mid: c });
  for (const z of [-5, 5]) grid(to, 1, 4, (u, v) => [c[0] - h[0] - 0.8, c[1] + h[1] - 13.5 * v, z + 1.6 * (u - 0.5)], { mat, slot, mid: c });
}

/** an outfit's hat, shoes and satchel as plain arrays (null: none) */
export function makeCarried(rig, outfit, mats = matsOf(outfit)) {
  const to = { pos: [], nor: [], q: [], mat: [], rest: [], slot: [], edge: [] };
  if (outfit.hat) hat(to, outfit.hat.kind, mats.indexOf(outfit.hat.mat), outfit.hat.turn);
  if (outfit.shoes) shoes(to, rig, mats.indexOf(outfit.shoes.upper), mats.indexOf(outfit.shoes.sole));
  if (outfit.satchel) satchel(to, mats.indexOf(outfit.satchel));
  return to.mat.length ? to : null;
}

/** the blank head's box, from the mesh: from the chin up, in head-bone space */
export function blankHeadBox(rig) {
  const h = rig.H[rig.bone("head")], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = rig.bodyVertices; i < rig.n; i++) {
    if (rig.rest[3 * i + 1] < 72) continue;
    for (let c = 0; c < 3; c++) {
      lo[c] = Math.min(lo[c], rig.rest[3 * i + c]);
      hi[c] = Math.max(hi[c], rig.rest[3 * i + c]);
    }
  }
  if (lo[0] > hi[0]) return { center: [-1.1, 5.6, 0], size: [20.2, 23, 16.1] };   // no blank head on this rig
  lo[1] = 70.6;
  return { center: lo.map((a, c) => (a + hi[c]) / 2 - h.getComponent(c)), size: lo.map((a, c) => hi[c] - a) };
}

// ------------------------------------------------------------------ drawing
const VARYINGS = /* glsl */ `
varying vec2 vQ;
varying vec3 vN;
varying vec3 vV;
varying vec3 vRest;
varying vec4 vD;
varying float vWin;
varying float vMat;`;
const CLOTH_VERT = /* glsl */ `
attribute vec2 q;
attribute float vid;
attribute vec4 d;
attribute vec3 cut;
attribute vec3 rest;
uniform highp sampler2D uVerts;
uniform float uRows;
${VARYINGS}
void main() {
  int i = int(vid + 0.5), col = i % ${ROW}, row = i / ${ROW};
  vec4 p = texelFetch(uVerts, ivec2(col, row), 0);
  vec4 n = texelFetch(uVerts, ivec2(col, row + int(uRows)), 0);
  vec4 mv = modelViewMatrix * vec4(p.xyz + n.xyz * cut.y, 1.0);
  vN = normalMatrix * n.xyz;
  vV = -mv.xyz;
  vQ = q;
  vRest = rest;
  vD = d;
  vWin = cut.x;
  vMat = cut.z;
  gl_Position = projectionMatrix * mv;
}`;
const CARRIED_VERT = /* glsl */ `
attribute vec2 q;
attribute vec3 nor;
attribute vec3 slot;
attribute vec3 rest;
attribute float mat;
attribute float edge;
uniform mat4 uSlots[${SLOTS.length}];
uniform vec3 uHeadHalf;
${VARYINGS}
void main() {
  int a = int(slot.x + 0.5), b = int(slot.y + 0.5);
  mat4 m = uSlots[a] * (1.0 - slot.z) + uSlots[b] * slot.z;
  vec4 mv = modelViewMatrix * (m * vec4(position, 1.0));
  vec3 n = a == 0 ? nor / (uHeadHalf * uHeadHalf) : nor;
  vN = normalMatrix * (mat3(m) * n);
  vV = -mv.xyz;
  vQ = q;
  vRest = rest;
  vD = vec4(edge, 99.0, 99.0, 99.0);
  vWin = 99.0;
  vMat = mat;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */ `
uniform vec3 uFill[${MATS}];
uniform vec3 uLine[${MATS}];
uniform vec3 uHem[${MATS}];
uniform vec3 uAlt[${MATS}];
uniform vec2 uKind[${MATS}];
uniform float uGain;
uniform float uBright;
uniform float uSolid;
${VARYINGS}
// the share of a pixel under a line each unit of x, half of it lit; its mean where too fine to draw
float bars(float x) {
  float w = fwidth(x), f = abs(fract(x) - 0.5) * 2.0;
  return mix(smoothstep(0.5 - w, 0.5 + w, f), 0.5, smoothstep(0.35, 0.8, w));
}
void main() {
  float in4 = min(min(vD.x, vD.y), min(vD.z, vD.w)), e = min(in4, vWin);
  if (e < 0.0) discard;
  int k = int(vMat + 0.5);
  vec3 fill = uFill[k], alt = uAlt[k];
  int pat = int(uKind[k].x + 0.5);
  float tone = 1.0;
  if (pat == 1) fill = mix(fill, alt, 0.4 * bars(0.9 * (vRest.y + vRest.z + 0.6 * vRest.x)));
  else if (pat == 2) fill = mix(fill, alt, bars(0.32 * (vRest.y + vRest.z)));
  else if (pat == 3) fill = mix(fill, alt, bars(0.22 * vRest.y));
  else if (pat == 4) fill = mix(fill, alt, bars(0.35 * vRest.y + 0.35 * vRest.x) * bars(0.35 * vRest.z + 0.18 * vRest.y));
  else if (pat == 5) fill = mix(fill, alt, 0.85 * smoothstep(0.86, 0.94, sin(1.5 * vRest.y)));
  vec3 n = normalize(vN), v = normalize(vV);
  float facing = abs(dot(n, v)), rim = pow(1.0 - facing, 2.5);
  vec2 fw = max(fwidth(vQ), vec2(1e-6));
  vec2 dq = min(vQ, 1.0 - vQ) / fw;
  float wire = 1.0 - smoothstep(0.35, 1.15, min(dq.x, dq.y));
  float mean = 1.0 - (1.0 - min(1.0, 1.5 * fw.x)) * (1.0 - min(1.0, 1.5 * fw.y));
  wire = mix(wire, 0.16 * min(mean, 0.7), smoothstep(0.2, 0.55, max(fw.x, fw.y)));
  // the hem: a line a few millimetres wide, at least a pixel
  float w4 = fwidth(in4), ww = fwidth(vWin);
  float hem = 1.0 - smoothstep(0.75, 1.25, min(in4 / max(0.4, w4), vWin / max(0.5, ww)));
  vec3 col = fill * (0.45 + 0.55 * facing) * (gl_FrontFacing || vWin > 98.0 ? 1.0 : 0.35);
  col += uLine[k] * (wire * uKind[k].y * 0.6 + 0.4 * rim);
  col = mix(col, uHem[k] * 0.75, 0.8 * hem);
  col = max(col * uGain * uBright, 0.0);
  col = mix(col * 12.92, 1.055 * pow(col, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
  gl_FragColor = vec4(col, uSolid);
}`;

/** the cut geometries, shared: by three, then the rig's quads, then the cut's key */
const SHARED = new WeakMap();
function shared(THREE, rig, key, make) {
  let byQuads = SHARED.get(THREE.BufferGeometry);
  if (!byQuads) SHARED.set(THREE.BufferGeometry, (byQuads = new WeakMap()));
  let byKey = byQuads.get(rig.quads);
  if (!byKey) byQuads.set(rig.quads, (byKey = new Map()));
  let g = byKey.get(key);
  if (!g) byKey.set(key, (g = { geo: make(), users: 0, drop: () => byKey.delete(key) }));
  g.users++;
  return g;
}
function release(g) {
  if (--g.users) return;
  g.geo.dispose();
  g.drop();
}
function geometryOf(THREE, corners, attributes) {
  const geo = new THREE.BufferGeometry(), nq = corners / 4, index = new Uint32Array(6 * nq);
  for (let f = 0; f < nq; f++) index.set([4 * f, 4 * f + 1, 4 * f + 2, 4 * f, 4 * f + 2, 4 * f + 3], 6 * f);
  for (const [name, list, size] of attributes) geo.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  return geo;
}
/** the window as a key: the same for figures whose skin is open alike */
function windowKey(thin, n) {
  let h = 2166136261;
  for (let i = 0; i < n; i++) h = Math.imul(h ^ Math.round(255 * thin[i]), 16777619);
  return h >>> 0;
}

/**
 * Dress `rig`, drawn by `view`, in `outfit` (null: nothing, returns null). Call after wearValve.
 * opts: head "blank" (the default) or "chimera", and headBox {center, size}: the head's box from
 * the chin up in head-bone space (body cm), which the hat is fitted to; needed for "chimera",
 * measured for "blank". hat: false for none.
 */
export function dress(THREE, rig, view, outfit, opts = {}) {
  if (!outfit) return null;
  const mats = matsOf(outfit), list = mats.map((m) => CLOTH[m]);
  if (mats.length > MATS) throw new Error(`an outfit of ${mats.length} cloths`);
  if (opts.hat === false) outfit = { ...outfit, hat: null };
  const box = opts.headBox ?? blankHeadBox(rig);
  // the hat's unit head onto this one
  const half = new THREE.Vector3().fromArray(box.size).multiplyScalar(0.5), centre = new THREE.Vector3().fromArray(box.center);
  const linear = (c) => { const k = new THREE.Color().setStyle(c ?? "#000000", THREE.SRGBColorSpace); return new THREE.Vector3(k.r, k.g, k.b); };
  const pad = (f) => Array.from({ length: MATS }, (_, i) => f(list[i] ?? list[0]));
  const uniforms = {
    uVerts: view.uniforms.uVerts, uRows: view.uniforms.uRows, uGain: view.uniforms.uGain,
    uFill: { value: pad((c) => linear(c.fill)) }, uLine: { value: pad((c) => linear(c.line)) }, uHem: { value: pad((c) => linear(c.hem)) }, uAlt: { value: pad((c) => linear(c.alt)) },
    uKind: { value: pad((c) => new THREE.Vector2(c.pat ?? 0, c.wire ?? 0.4)) },
    uBright: { value: 1 }, uSolid: { value: 0.97 },
    uSlots: { value: SLOTS.map(() => new THREE.Matrix4()) }, uHeadHalf: { value: half },
  };
  const group = new THREE.Group();
  group.name = "clothes";
  const outer = outfit.outer?.(THREE, rig, box);
  if (outer) group.add(outer.mesh);
  const parts = [];
  const add = (g, vertexShader) => {
    const material = new THREE.ShaderMaterial({ vertexShader, fragmentShader: FRAG, uniforms, transparent: true, toneMapped: false, side: THREE.DoubleSide });
    // over the solid skin, and before the translucent skin and what's inside it, which it hides
    const mesh = new THREE.Mesh(g.geo, material);
    mesh.renderOrder = -2.5;
    mesh.frustumCulled = false;
    mesh.raycast = () => {};
    group.add(mesh);
    parts.push({ g, material });
  };
  const cut = JSON.stringify(outfit.cloth.map(([kind, m, o]) => [kind, mats.indexOf(m), o ?? {}]));
  add(shared(THREE, rig, `cloth ${windowKey(view.thin, rig.bodyVertices)} ${cut}`, () => {
    const c = cutCloth(rig, view.thin, outfit, mats), three = [];
    for (let i = 0; i < c.vid.length; i++) three.push(c.win[i], c.puff[i], c.mat[i]);
    const geo = geometryOf(THREE, c.vid.length, [["vid", c.vid, 1], ["q", c.q, 2], ["d", c.d, 4], ["cut", three, 3], ["rest", c.rest, 3]]);
    return geo;
  }), CLOTH_VERT);
  const carriedKey = `carried ${JSON.stringify([outfit.hat && [outfit.hat.kind, mats.indexOf(outfit.hat.mat), outfit.hat.turn], outfit.shoes && [mats.indexOf(outfit.shoes.upper), mats.indexOf(outfit.shoes.sole)], outfit.satchel && mats.indexOf(outfit.satchel)])}`;
  if (outfit.hat || outfit.shoes || outfit.satchel) add(shared(THREE, rig, carriedKey, () => {
    const c = makeCarried(rig, outfit, mats);
    return geometryOf(THREE, c.mat.length, [["position", c.pos, 3], ["nor", c.nor, 3], ["q", c.q, 2], ["slot", c.slot, 3], ["rest", c.rest, 3], ["mat", c.mat, 1], ["edge", c.edge, 1]]);
  }), CARRIED_VERT);
  view.group.add(group);

  const bones = SLOTS.map((n) => rig.bone(n)), ONE = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3();
  const self = {
    /** in view.group */
    group,
    /** the hat's fit: another head's box (head-bone space) */
    setHeadBox(b) {
      centre.fromArray(b.center);
      half.fromArray(b.size).multiplyScalar(0.5);
    },
    /** after rig.pose and rig.skin: the hat, shoes and satchel to their bones (the cloth is the skin's) */
    update(voice, expression, t) {
      outer?.update(voice, expression, t);
      group.visible = view.front.visible && view.uniforms.uGain.value > 0;
      bones.forEach((b, k) => {
        const m = uniforms.uSlots.value[k];
        at.copy(k === 0 ? centre : rig.H[b]);
        // a head's box is from its bone's place; the rest are at the body's rest
        at.applyQuaternion(rig.S[b]);
        if (k === 0) m.compose(at.add(rig.P[b]), rig.S[b], half);
        else m.compose(at.negate().add(rig.P[b]), rig.S[b], ONE);
      });
    },
    /** gain: the cloth's light (1); alpha: how solid (0.97); */
    setLook(look = {}) {
      if (look.gain !== undefined) uniforms.uBright.value = look.gain;
      if (look.alpha !== undefined) uniforms.uSolid.value = look.alpha;
    },
    dispose() {
      outer?.dispose();
      if (self.disposed) return;
      self.disposed = true;
      group.removeFromParent();
      for (const { g, material } of parts) {
        material.dispose();
        release(g);
      }
    },
  };
  self.update();
  return self;
}
