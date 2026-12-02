// The fart valve in 3D: the midsagittal plate of fig2.js grown into a pelvis you can turn, drawn as glowing lines.
//
// Looks and method follow CHIMERA's 3D head (src/ui/render/anatomy3d.ts and beams3d.ts,
// https://github.com/jamesondh/chimera-vocal-synth, commit 1061b98, MIT License, Copyright (c) 2026 Jameson Hodge;
// full notice in ../../tools/chimera-heads/CHIMERA-LICENSE): a midline section given anatomical widths, the airway
// as elliptical rings, fat lines blended by maximum so joints and dense meshes do not bleach, palette colours passed
// straight to the screen, lines dimmed with depth. What differs: CHIMERA builds its lines on the CPU every frame;
// here they are baked once into one instanced buffer, shared by every valve of the same kind, and a vertex shader
// moves them. The tract's radius is linear in the aperture, so a point is  P + R·(w·opening + k·muscle)  and a
// frame costs a few uniforms. There is no accumulated motion: every phase is a function of t, and where a rate
// should follow f0 two fixed-rate oscillations are cross-faded (a phase t·rate(f0) would jump on every glide).
//
// Frame: cm, x forward, y up, z to the body's right, origin midway between the hip joints.
// Plate → frame: the plate's acetabulum (548, 340) is the origin, 18.9 plate units per cm (that makes the plate's
// L5, true conjugate and hip-to-crest height the size of an adult's), y flipped.
//
// Midline (from the plate, unchanged): TRACT and radius(s, aperture), sphincter spans and thicknesses, sacrum,
// coccyx, lumbar bodies, levator plate, skin. Laterally assumed (ordinary adult pelvis; the plate has no z):
//   hip joints ±8.7 cm; iliac crests ±14 (28 across), ASIS ±12.2, PSIS ±4.3; ischial spines ±4.9 and tuberosities
//   ±6.1; sacral base ±5.6 tapering to ±0.9; lumbar bodies ±2.4; the sigmoid comes from the body's left (−z) and
//   reaches the midline a third of the way down; rectum round; the outlet a lateral slit whose area is the plate's
//   A = aperture × 8 mm. The symphysis and bladder are 2.3 cm further forward than on the plate (the plate, a
//   schematic, draws them too close behind the hip joint for the pubic rami to reach). The buttocks project
//   16.8 cm behind the joints (the plate's 19 is comic).
// Schematic and clinical like the plate: no external detail.

const K = 18.9, PX = 548, PY = 340;                    // plate units per cm, plate point at the origin
const fx = (x) => (x - PX) / K, fy = (y) => (PY - y) / K;
const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, u) => a + (b - a) * u;
const rng = (seed) => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// ---------- the plate's geometry (copied from fig2.js; keep in step with it) ----------
const CL = [[596, 0], [578, 70], [540, 140], [494, 205], [458, 262], [434, 316], [437, 349], [460, 368], [471, 382], [475, 400], [471, 418], [452, 459], [433, 500]];
const ARJ_I = 10, S_ARJ = 0.74, TN = 140;
const TRACT = (() => {
  const dense = [];
  for (let i = 0; i < CL.length - 1; i++) {
    const p0 = CL[Math.max(0, i - 1)], p1 = CL[i], p2 = CL[i + 1], p3 = CL[Math.min(CL.length - 1, i + 2)];
    for (let k = 0; k < 40; k++) { const t = k / 40, t2 = t * t, t3 = t2 * t; dense.push([0, 1].map(d => 0.5 * (2 * p1[d] + (-p0[d] + p2[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * t3))); }
  }
  dense.push(CL[CL.length - 1]);
  const cum = [0]; for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const L = cum[cum.length - 1], La = cum[ARJ_I * 40], pts = [];
  for (let i = 0, j = 0; i <= TN; i++) {
    const s = i / TN, arc = s <= S_ARJ ? s / S_ARJ * La : La + (s - S_ARJ) / (1 - S_ARJ) * (L - La);
    while (j < cum.length - 2 && cum[j + 1] < arc) j++;
    const f = (arc - cum[j]) / ((cum[j + 1] - cum[j]) || 1);
    pts.push([dense[j][0] + (dense[j + 1][0] - dense[j][0]) * f, dense[j][1] + (dense[j + 1][1] - dense[j][1]) * f]);
  }
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], Ln = Math.hypot(dx, dy) || 1;
    return { x: p[0], y: p[1], nx: -dy / Ln, ny: dx / Ln, s: i / (pts.length - 1) };
  });
})();
const rRect = (x) => 22 + 8 * Math.sin(PI * x) + 21 * Math.exp(-(((x - 0.85) / 0.1) ** 2));
const R_ARJ = rRect(1);
const POST = [[306, 0], [300, 60, 298, 130, 302, 180], [306, 230, 316, 292, 326, 330], [334, 370, 372, 440, 424, 506]];
const PERI = [[446, 508], [490, 514, 540, 514, 572, 506], [604, 498, 624, 470, 626, 430]];
const ANT = [[650, 0], [640, 90, 628, 190, 624, 260], [620, 320, 632, 380, 626, 430]];
const SA_B = [[455, 205], [420, 230, 380, 290, 372, 320], [368, 335, 364, 345, 360, 352]], SD_B = [[362, 186], [340, 240, 334, 300, 348, 352], [349, 353, 351, 355, 353, 356]];
const COCCYX = [[357, 367, 7], [365, 383, 6], [373, 397, 5]], COC_TIP = [378, 405];
const LUMBAR = [[[414, 30], [462, 29], [460, 74], [410, 72]], [[408, 84], [458, 86], [456, 130], [405, 126]], [[403, 138], [452, 144], [453, 194], [405, 182]]];
const S1_TOP = [[410, 192], [455, 205]];
const PERINEAL = [500, 480], WATER_Y = 432;
const EAS = [[0.765, 0.86, 11, 9], [0.85, 0.95, 10.5, 11], [0.93, 1, 2.5, 8]];
const SLIT_MM = 8, NU = 1.5e-5;
const bezPts = (segs, n) => { // plate bezier → frame points at z = 0
  const out = [];
  for (let i = 1; i < segs.length; i++) {
    const a = segs[i - 1].length === 2 ? segs[i - 1] : segs[i - 1].slice(4), c = segs[i];
    for (let k = i === 1 ? 0 : 1; k <= n; k++) { const t = k / n, u = 1 - t; out.push([fx(u * u * u * a[0] + 3 * u * u * t * c[0] + 3 * u * t * t * c[2] + t * t * t * c[4]), fy(u * u * u * a[1] + 3 * u * u * t * c[1] + 3 * u * t * t * c[3] + t * t * t * c[5]), 0]); }
  }
  return out;
};

// ---------- the tract as a 3D centreline ----------
const zLat = (s) => -6 * (1 - smooth(0, 0.36, s)) + 0.5 * Math.sin(TAU * (s - 0.2) / 0.36) * smooth(0.2, 0.3, s) * (1 - smooth(0.52, 0.62, s));
const FR = TRACT.map((p) => ({ x: fx(p.x), y: fy(p.y), z: zLat(p.s), s: p.s, nx: p.nx, ny: -p.ny }));
FR.forEach((f, i) => { // lateral axis of the cross-section: tangent × in-plane normal
  const a = FR[Math.max(0, i - 1)], b = FR[Math.min(TN, i + 1)];
  let tx = b.x - a.x, ty = b.y - a.y, tz = b.z - a.z, L = Math.hypot(tx, ty, tz); tx /= L; ty /= L; tz /= L;
  let bx = ty * 0 - tz * f.ny, by = tz * f.nx - tx * 0, bz = tx * f.ny - ty * f.nx; L = Math.hypot(bx, by, bz);
  const sg = bz < 0 ? -1 : 1; f.bx = sg * bx / L; f.by = sg * by / L; f.bz = sg * bz / L;
});
const END = FR[TN], OUT = [END.x, END.y, END.z], DIR = (() => { const x = -END.ny, y = END.nx; return y < 0 ? [x, y, 0] : [-x, -y, 0]; })();
const fr = (s) => { // interpolated frame at s
  const u = clamp(s, 0, 1) * TN, i = Math.min(TN - 1, u | 0), f = u - i, a = FR[i], b = FR[i + 1], o = { s };
  for (const k of ["x", "y", "z", "nx", "ny", "bx", "by", "bz"]) o[k] = lerp(a[k], b[k], f);
  return o;
};
// radius as base + w·opening (cm): the plate's radius(s, rA)
const rBase = (s) => (s < S_ARJ ? rRect(s / S_ARJ) : s < 0.86 ? R_ARJ * (1 - (s - S_ARJ) / 0.12) : 0) / K;
const rOpen = (s) => s < S_ARJ ? 0 : s < 0.86 ? (s - S_ARJ) / 0.12 : 1;

// ---------- buttocks: two lobes about their rear poles ----------
const LOBE = { x: -8, y: -1.4, z: 7.5, rx: 8.8, up: 7.4, dn: 7.5, lat: 8.6, med: 7.25 };
const SEATED_Y = -9.1; // the seat flattens the buttocks here, a little below the verge
function lobePoint(phi, psi, side, seated) { // phi 0 = rear pole, psi 0 = lateral, π/2 = up
  const c = Math.cos(psi), s = Math.sin(psi), q = 2.35, m = Math.pow(Math.abs(c) ** q + Math.abs(s) ** q, -1 / q); // rounded-square outline
  const sp = Math.sin(phi), ry = s > 0 ? LOBE.up : LOBE.dn + (seated ? 1.3 : 0), rz = c > 0 ? LOBE.lat : LOBE.med;
  let x = LOBE.x - LOBE.rx * Math.cos(phi), y = LOBE.y + ry * sp * s * m, z = LOBE.z + rz * sp * c * m;
  x += 1.6 * smooth(0, 1, y / LOBE.up) * Math.cos(phi); // shallower above
  if (seated) { y = Math.max(y, SEATED_Y); }
  return [x, y, side * z];
}
function lobeNormal(p, side) {
  const dx = (p[0] - LOBE.x) / (LOBE.rx * LOBE.rx), dy = (p[1] - LOBE.y) / (p[1] > LOBE.y ? LOBE.up * LOBE.up : LOBE.dn * LOBE.dn), zz = p[2] * side - LOBE.z, dz = zz / (zz > 0 ? LOBE.lat * LOBE.lat : LOBE.med * LOBE.med);
  const L = Math.hypot(dx, dy, dz) || 1; return [dx / L, dy / L, side * dz / L];
}

// ---------- baking ----------
const KIND = { bone: 0, shell: 1, ring: 2, wall: 3, muscle: 4, lips: 5, streak: 6, pocket: 7, jet: 8, puff: 9, arc: 10, spark: 11, soft: 12, water: 13, env: 14 };
const FL = 24; // floats per instance
const COL = { bone: "#a9bfca", disc: "#8cbedc", amber: "#ffa64d", pale: "#ffd2aa", pink: "#ff6fb5", levator: "#e85f9f", bladder: "#96bee6", nerve: "#f5e17a", lig: "#c8d7e1", perineal: "#c8b4e6", white: "#e8f4ff", lip: "#ffdceb", sound: "#ffaa5a", water: "#9fd3f0", gas: "#9be35a" };
const SEAT_COL = [null, "#c99a6b", "#c08a72", "#e8e2d0", "#9fd3f0"];
const rgb = (hex) => { let h = String(hex).replace("#", ""); if (h.length === 3) h = h.split("").map(c => c + c).join(""); const n = parseInt(h.slice(0, 6), 16) || 0; return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

function bake(lite, bath, surface) {
  let buf = new Float32Array(FL * 4096), n = 0;
  // one segment; R (xyz, opening weight), kw muscle weight, s tract position. colour null = the valve's accent
  const seg = (p, q, o) => {
    if ((n + 1) * FL > buf.length) { const b = new Float32Array(buf.length * 2); b.set(buf); buf = b; }
    const j = n++ * FL, c = o.color ? rgb(o.color) : [-1, 0, 0], al = o.alpha ?? 1, r0 = p.R || Z4, r1 = q.R || Z4;
    buf[j] = p[0]; buf[j + 1] = p[1]; buf[j + 2] = p[2]; buf[j + 3] = p.s || 0;
    buf[j + 4] = q[0]; buf[j + 5] = q[1]; buf[j + 6] = q[2]; buf[j + 7] = q.s || 0;
    buf.set(r0, j + 8); buf.set(r1, j + 12);
    buf[j + 16] = p.k || 0; buf[j + 17] = q.k || 0; buf[j + 18] = o.kind; buf[j + 19] = o.h ?? 0;
    buf[j + 20] = c[0] < 0 ? -al : c[0] * al; buf[j + 21] = c[1] * al; buf[j + 22] = c[2] * al; buf[j + 23] = o.w ?? 1;
  };
  const line = (pts, o) => { for (let i = 0; i + 1 < pts.length; i++) seg(pts[i], pts[i + 1], o); if (o.close) seg(pts[pts.length - 1], pts[0], o); };
  const sp = (pts, m = 6, close = false) => { // Catmull–Rom
    const N = pts.length, out = [], g = (i) => close ? pts[(i + N) % N] : pts[clamp(i, 0, N - 1)];
    for (let i = 0; i < (close ? N : N - 1); i++) { const a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2);
      for (let k = 0; k < m; k++) { const t = k / m, t2 = t * t, t3 = t2 * t; out.push([0, 1, 2].map(e => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t2 + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t3))); } }
    if (!close) out.push(pts[N - 1]);
    return out;
  };
  const M = lite ? 3 : 6;
  const both = (pts, o, m = M) => { for (const sd of [1, -1]) line(sp(pts.map(p => [p[0], p[1], sd * p[2]]), m, o.close), o); };
  const ellipse = (c, u, v, m, o) => line(Array.from({ length: m }, (_, i) => { const a = i / m * TAU, cs = Math.cos(a), sn = Math.sin(a); return [c[0] + u[0] * cs + v[0] * sn, c[1] + u[1] * cs + v[1] * sn, c[2] + u[2] * cs + v[2] * sn]; }), { ...o, close: true });
  const bone = (al = 0.8, w = 1.1) => ({ color: COL.bone, kind: KIND.bone, alpha: al, w });

  // --- pelvic bones ---
  const CREST = [[-10.3, 5.4, 4.3], [-10.3, 8.6, 6.6], [-8.6, 11.3, 9.6], [-5.4, 12.6, 12.4], [-1.2, 11.9, 13.9], [2.4, 10.0, 13.5], [4.4, 7.6, 12.2]];
  const LOWER = [[-9.8, 3.2, 4.2], [-7.6, 4.1, 5.1], [-5.2, 2.9, 5.9], [-2.6, 2.2, 7.1], [-0.2, 2.3, 8.5], [1.6, 2.6, 9.4], [2.7, 3.2, 10.0]];
  both(CREST, bone(0.95, 1.5), M + 1);
  both([[4.4, 7.6, 12.2], [3.9, 5.6, 11.2], [2.8, 3.3, 10.0], [2.0, 1.7, 8.2], [2.5, 0.2, 6.4]], bone(0.85, 1.2));
  both([[-10.3, 5.4, 4.3], [-10.4, 3.6, 4.0], [-9.1, 2.6, 4.9], [-7.6, 2.0, 5.9], [-6.6, 0.0, 6.2], [-7.2, -2.2, 4.9], [-6.2, -3.7, 5.8], [-6.1, -6.0, 6.5], [-4.7, -8.5, 6.2], [-3.0, -8.2, 5.4]], bone(0.85, 1.2));
  both([[-3.0, -8.2, 5.4], [-0.8, -6.9, 3.7], [1.3, -5.5, 1.9], [2.4, -4.7, 0.5]], bone(0.85, 1.2));
  both([[2.5, 0.2, 6.4], [3.3, -0.3, 4.4], [3.95, -0.95, 2.4], [3.9, -1.5, 0.5]], bone(0.85, 1.2));
  both([[1.7, -2.5, 3.5], [0.5, -2.3, 5.2], [-1.6, -3.6, 6.0], [-2.6, -6.0, 5.7], [-1.3, -6.6, 4.3], [0.9, -5.1, 2.7]], { ...bone(0.6, 1), close: true });
  both([[-6.6, 4.4, 5.2], [-4.4, 2.4, 6.1], [-1.5, 0.7, 6.3], [1.4, -0.4, 5.2], [3.2, -1.3, 2.6], [3.9, -1.9, 0.5]], bone(0.75, 1.1)); // pelvic brim
  both([[-1.4, -2.3, 8.0], [-3.2, -4.8, 7.5], [-4.7, -8.5, 6.2]], bone(0.4, 0.9));
  both([[-6.6, 0.0, 6.2], [-4.2, -1.2, 7.6], [-2.4, -1.0, 8.6]], bone(0.35, 0.9));
  { const cr = sp(CREST, 4), lo = sp(LOWER, 4), N = cr.length, wing = (i, v) => { const a = cr[i], b = lo[i], d = 4 * v * (1 - v); return [lerp(a[0], b[0], v), lerp(a[1], b[1], v), lerp(a[2], b[2], v) - 0.9 * d * Math.sin(PI * i / (N - 1))]; };
    for (const sd of [1, -1]) {
      const m3 = (p) => [p[0], p[1], sd * p[2]];
      for (const v of lite ? [0.33, 0.66] : [0.2, 0.4, 0.6, 0.8]) line(cr.map((_, i) => m3(wing(i, v))), bone(0.28, 0.85));
      for (let i = lite ? 4 : 2; i < N - 1; i += lite ? 4 : 2) line([0, 0.25, 0.5, 0.75, 1].map(v => m3(wing(i, v))), bone(0.22, 0.85));
    } }
  for (const sd of [1, -1]) { // acetabular rim, femoral head
    const u = [0.82, -0.18, -0.35].map((v, i) => v * 2.75 * (i === 2 ? sd : 1)), v = [0.2, 0.9, 0.42].map((v, i) => v * 2.75 * (i === 2 ? sd : 1));
    ellipse([0.2, -0.1, sd * 9.2], u, v, lite ? 14 : 26, bone(0.85, 1.2));
    const c = [0, 0, sd * 8.7], r = 2.3;
    ellipse(c, [r, 0, 0], [0, r, 0], lite ? 12 : 22, bone(0.3, 0.85)); ellipse(c, [r, 0, 0], [0, 0, r], lite ? 12 : 22, bone(0.22, 0.85)); ellipse(c, [0, r, 0], [0, 0, r], lite ? 12 : 22, bone(0.22, 0.85));
  }
  for (const z of [-0.42, 0.42]) ellipse([3.15, -3.1, z], [0.62 * Math.cos(0.43), -0.62 * Math.sin(0.43), 0], [1.75 * Math.sin(0.43), 1.75 * Math.cos(0.43), 0], lite ? 12 : 20, bone(0.75, 1.1));

  // --- sacrum, coccyx, lumbar spine ---
  const SA = bezPts(SA_B, 10), SD = bezPts(SD_B, 10), SN = SA.length - 1, sac = (f) => { const u = clamp(f, 0, 1) * SN, i = Math.min(SN - 1, u | 0), g = u - i; return [SA, SD].map(S => [0, 1].map(d => lerp(S[i][d], S[i + 1][d], g))); };
  const sw = (f) => f < 0.3 ? lerp(5.6, 4.7, f / 0.3) : f < 0.6 ? lerp(4.7, 3.0, (f - 0.3) / 0.3) : lerp(3.0, 0.9, (f - 0.6) / 0.4);
  line(SA, bone(0.9, 1.35)); line(SD, bone(0.55, 1));
  const F01 = Array.from({ length: 13 }, (_, i) => i / 12);
  for (const sd of [1, -1]) {
    line(F01.map(f => { const [a, d] = sac(f); return [lerp(a[0], d[0], 0.45), lerp(a[1], d[1], 0.45) - 0.5 * (1 - f), sd * sw(f)]; }), bone(0.85, 1.2));
    if (!lite) line(F01.slice(1).map(f => { const [a, d] = sac(f); return [lerp(a[0], d[0], 0.95), d[1], sd * sw(f) * 0.36]; }), bone(0.3, 0.85));
    for (const f of [0.12, 0.32, 0.52, 0.7]) { const [a, d] = sac(f), z = sd * sw(f) * 0.5; ellipse([lerp(a[0], d[0], 0.16), lerp(a[1], d[1], 0.16), z], [0.05, 0.34 - f * 0.16, 0], [0, 0, 0.42 - f * 0.25], lite ? 6 : 12, bone(0.7, 0.95)); }
  }
  for (const f of lite ? [0.02, 0.4, 0.8] : [0.02, 0.2, 0.4, 0.6, 0.8, 1]) { const [a, d] = sac(f), w = sw(f), m = lite ? 6 : 12;
    line(Array.from({ length: m + 1 }, (_, i) => { const z = i / m * 2 - 1, q = 0.45 * z * z; return [lerp(a[0], d[0], q), lerp(a[1], d[1], q) - 0.5 * (1 - f) * z * z, z * w]; }), bone(f < 0.1 ? 0.85 : 0.5, f < 0.1 ? 1.2 : 0.9));
    if (!lite) line(Array.from({ length: m + 1 }, (_, i) => { const z = i / m * 2 - 1, q = 1 - 0.55 * z * z; return [lerp(a[0], d[0], q), lerp(a[1], d[1], q), z * w]; }), bone(0.22, 0.85)); }
  COCCYX.forEach(([x, y, r], i) => { const c = [fx(x), fy(y), 0], R = r / K, u = [R * 1.15 * 0.5, -R * 1.15 * 0.86, 0], v = [R * 0.75 * 0.86, R * 0.75 * 0.5, 0]; ellipse(c, u, v, lite ? 8 : 14, bone(0.85, 1.1)); ellipse(c, v, [0, 0, 0.85 - i * 0.2], lite ? 8 : 14, bone(0.6, 0.95)); });
  const loop = (q0, q1, hz, k, m) => { // a vertebral outline between a posterior and an anterior plate point
    const cx = (fx(q0[0]) + fx(q1[0])) / 2, cy = (fy(q0[1]) + fy(q1[1])) / 2, ux = (fx(q1[0]) - fx(q0[0])) / 2 * k, uy = (fy(q1[1]) - fy(q0[1])) / 2 * k;
    return Array.from({ length: m }, (_, i) => { const a = i / m * TAU, c = Math.cos(a), s = Math.sin(a), e = 0.75, cc = Math.sign(c) * Math.abs(c) ** e * (c < 0 ? 1 - 0.18 * (1 - s * s) : 1), ss = Math.sign(s) * Math.abs(s) ** e; return [cx + ux * cc, cy + uy * cc, hz * k * ss]; });
  };
  const VM = lite ? 12 : 22;
  LUMBAR.forEach((q, i) => {
    const top = loop(q[0], q[1], 2.45, 1, VM), bot = loop(q[3], q[2], 2.45, 1, VM), mid = loop([(q[0][0] + q[3][0]) / 2, (q[0][1] + q[3][1]) / 2], [(q[1][0] + q[2][0]) / 2, (q[1][1] + q[2][1]) / 2], 2.45, 0.87, VM);
    const al = i === 0 ? 0.5 : 0.8; // fades out at the top, where the body takes over
    line(top, { ...bone(al, 1.15), close: true }); line(bot, { ...bone(al, 1.15), close: true }); if (!lite) line(mid, { ...bone(al * 0.35, 0.85), close: true });
    for (let k = 0; k < VM; k += lite ? 3 : 2) line([top[k], mid[k], bot[k]], bone(al * 0.42, 0.85));
    const bx = fx((q[0][0] + q[3][0]) / 2), my = fy((q[0][1] + q[3][1]) / 2), tip = [bx - 80 / K, my - 8 / K, 0], t0 = my + 13 / K, b0 = my - 14 / K;
    for (const z of lite ? [0] : [-0.28, 0.28]) line(sp([[bx - 34 / K, t0, z], [bx - 56 / K, my + 0.2, z], [tip[0], tip[1] + 0.3, z], [tip[0], tip[1] - 0.3, z], [bx - 56 / K, my - 0.8, z], [bx - 34 / K, b0, z]], lite ? 2 : 4), bone(al * 0.75, 1));
    for (const sd of [1, -1]) { line(sp([[bx, t0 - 0.15, sd * 1.5], [bx - 22 / K, t0 - 0.1, sd * 1.4], [bx - 34 / K, t0, sd * 0.3]], lite ? 2 : 4), bone(al * 0.5, 0.95)); line(sp([[bx - 0.4, my + 0.3, sd * 1.6], [bx - 0.9, my + 0.4, sd * 3], [bx - 1.0, my + 0.2, sd * 4.4], [bx - 1.0, my - 0.15, sd * 4.3], [bx - 0.8, my - 0.2, sd * 2.8], [bx - 0.3, my - 0.4, sd * 1.6]], lite ? 2 : 4), bone(al * 0.6, 0.95)); }
    const lo = i + 1 < LUMBAR.length ? LUMBAR[i + 1] : S1_TOP, h = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    line(loop(h(q[3], lo[0]), h(q[2], lo[1]), 2.5, 1.04, VM), { color: COL.disc, kind: KIND.bone, alpha: al * 0.6, w: 1, close: true });
  });
  line(loop(S1_TOP[0], S1_TOP[1], 2.5, 1, VM), { ...bone(0.75, 1.1), close: true });

  // --- tract: rings (pressure heat) and walls (silhouette-lit) ---
  const tp = (f, th, off, kw = 0) => { // a point on the tract wall: th 0 = +n (posterior), off plate units outside the lumen
    const c = Math.cos(th), s = Math.sin(th), w = rOpen(f.s), hau = f.s < 0.4 ? 1 + 0.07 * Math.cos(f.s * 150) * (1 - smooth(0.25, 0.4, f.s)) : 1, b = rBase(f.s) * hau + off / K;
    const d = [f.nx * c + f.bx * s, f.ny * c + f.by * s, f.bz * s], p = [f.x + d[0] * b, f.y + d[1] * b, f.z + d[2] * b];
    p.R = [d[0], d[1], d[2], w]; p.s = f.s; p.k = kw; return p;
  };
  const RM = lite ? 14 : 28, NR = lite ? 34 : 62;
  for (let i = 0; i <= NR; i++) { const u = i / NR, s = u < 0.66 ? u / 0.66 * 0.74 : 0.74 + (u - 0.66) / 0.34 * 0.255, f = fr(s); // denser in the canal
    line(Array.from({ length: RM }, (_, k) => tp(f, k / RM * TAU, 0)), { color: COL.amber, kind: KIND.ring, alpha: 0.6 * smooth(-0.02, 0.1, s), w: 1, close: true }); }
  const NS = lite ? 44 : 90, walls = (m, off, o, s0 = 0, s1 = 1) => { for (let k = 0; k < m; k++) line(Array.from({ length: NS + 1 }, (_, i) => tp(fr(lerp(s0, s1, i / NS)), (k + (off ? 0.5 : 0)) / m * TAU, off)), o); };
  walls(lite ? 8 : 14, 0, { color: COL.amber, kind: KIND.wall, alpha: 1, w: 1.8 });
  walls(lite ? 6 : 12, 10, { color: COL.amber, kind: KIND.wall, alpha: 0.5, w: 1 }, 0, 0.8);
  for (const [s, side, d] of [[0.24, -1, 0.3], [0.42, 1, 0.34], [0.6, -1, 0.28]]) { // transverse folds: crescents into the lumen
    const m = lite ? 10 : 18, th0 = side > 0 ? 0 : PI, edge = [], f = fr(s);
    for (let i = 0; i <= m; i++) { const a = (i / m - 0.5) * PI * 1.15, dp = d * Math.cos(a / 1.15) ** 1.2; const p = tp(f, th0 + a, 0), r = rBase(s); for (let e = 0; e < 3; e++) p[e] -= p.R[e] * r * dp * 1.3; edge.push(p); }
    line(edge, { color: COL.amber, kind: KIND.soft, alpha: 0.75, w: 1.2 });
    for (let i = 1; i < m; i += lite ? 3 : 2) { const a = (i / m - 0.5) * PI * 1.15; line([tp(fr(s - 0.015), th0 + a, 0), edge[i], tp(fr(s + 0.015), th0 + a, 0)], { color: COL.amber, kind: KIND.soft, alpha: 0.4, w: 0.9 }); }
  }
  if (!lite) { // anal columns and the dentate line
    for (let k = 0; k < 10; k++) line([0.77, 0.8, 0.83, 0.86, 0.89].map(s => tp(fr(s), k / 10 * TAU, -1.2)), { color: COL.pale, kind: KIND.soft, alpha: 0.55, w: 0.9 });
    line(Array.from({ length: 40 }, (_, k) => tp(fr(0.895 + (k % 2 ? 0.006 : -0.006)), k / 40 * TAU, -0.4)), { color: COL.pale, kind: KIND.soft, alpha: 0.85, w: 1, close: true });
  }

  // --- sphincters (lens-shaped in section, all round the canal), sling, levator bowl, ligaments ---
  const lens = (s0, s1, gap, th, al) => {
    const rows = lite ? [0.1, 0.5, 0.9] : [0.06, 0.28, 0.5, 0.72, 0.94], m = lite ? 14 : 28, bulge = (u) => th * Math.pow(Math.max(0, Math.sin(PI * u)), 0.7) / K, o = { color: COL.pink, kind: KIND.muscle };
    for (const u of rows) line(Array.from({ length: m }, (_, k) => tp(fr(lerp(s0, s1, u)), k / m * TAU, gap, bulge(u))), { ...o, alpha: al * (u === 0.5 ? 1 : 0.7), w: 1.15, close: true });
    const N = lite ? 5 : 8, mm = lite ? 8 : 14;
    for (let k = 0; k < mm; k++) { const th0 = k / mm * TAU; line(Array.from({ length: N + 1 }, (_, i) => tp(fr(lerp(s0, s1, i / N)), th0, gap, bulge(i / N))), { ...o, alpha: al * 0.8, w: 1.1 }); }
  };
  lens(0.79, 0.935, 3, 7, 0.55);
  for (const [s0, s1, g, t] of EAS) lens(s0, s1, g, t, 0.9);
  const pr = fr(0.77), prR = (R_ARJ * 0.75 + 10 * 0.25 + 22) / K, SL = [pr.x + pr.nx * prR, pr.y + pr.ny * prR]; // the plate's puborectalis section
  for (let k = 0; k < (lite ? 3 : 6); k++) { const u = (k / ((lite ? 3 : 6) - 1) - 0.5), dy = u * 0.95, side = [], o = { color: COL.pink, kind: KIND.muscle, alpha: 0.95 - Math.abs(u) * 0.5, w: 1.35 };
    for (const sd of [1, -1]) side.push([[3.0, -3.4 + dy, sd * 0.9], [0.6, -3.75 + dy, sd * 2.0], [-2.2, -4.0 + dy, sd * 2.5], [pr.x - 0.2, pr.y + 0.15 + dy, sd * 2.55], [SL[0] + 0.9, SL[1] + dy + 0.15, sd * 1.75], [SL[0] + 0.1, SL[1] + dy + 0.25, sd * 0.8]]);
    const pts = sp([...side[0], [SL[0], SL[1] + dy + 0.25, 0], ...side[1].reverse()], lite ? 3 : 5);
    for (const p of pts) p.R = [-0.75, -0.35, 0, 0.35 * smooth(-1, -5, p[0])]; // gives a little as the canal opens
    line(pts, o); }
  { const arch = sp([[2.7, -2.9, 1.5], [1.2, -2.4, 3.6], [-1.6, -2.0, 5.2], [-4.6, -2.0, 5.5], [-7.2, -2.2, 4.8]], 5), tipC = [fx(COC_TIP[0]), fy(COC_TIP[1])], N = lite ? 9 : 17, o = { color: COL.levator, kind: KIND.soft };
    const hiat = (u) => u < 0.62 ? [lerp(0.8, -5.4, u / 0.62), -4.5 - 0.25 * Math.sin(PI * u / 0.62), 2.1 - 0.1 * u] : [lerp(-5.9, tipC[0], (u - 0.62) / 0.38), lerp(-4.0, tipC[1], (u - 0.62) / 0.38), lerp(1.5, 0.12, ((u - 0.62) / 0.38) ** 0.6)];
    for (const sd of [1, -1]) {
      line(arch.map(p => [p[0], p[1], sd * p[2]]), { ...o, alpha: 0.75, w: 1.1 });
      const rows = [];
      for (let i = 0; i < N; i++) { const u = i / (N - 1), a = arch[Math.round(u * (arch.length - 1))], b = hiat(u), m = [lerp(a[0], b[0], 0.5), Math.min(a[1], b[1]) * 0.5 + (a[1] + b[1]) * 0.25 - 0.35, lerp(a[2], b[2], 0.5)]; const pts = sp([a, m, b], lite ? 3 : 5).map(p => [p[0], p[1], sd * p[2]]); rows.push(pts); line(pts, { ...o, alpha: 0.5, w: 1 }); }
      for (const v of lite ? [0.5] : [0.33, 0.66, 1]) line(rows.map(r => r[Math.round(v * (r.length - 1))]), { ...o, alpha: v === 1 ? 0.7 : 0.35, w: 0.95 });
    }
    // anococcygeal ligament and the slips of the superficial sphincter to coccyx and perineal body
    const be = fr(0.9), ad = (R, d) => [be.x + be.nx * R, be.y + be.ny * R, d];
    for (const z of lite ? [0] : [-0.25, 0, 0.25]) line(sp([[tipC[0], tipC[1], z], [fx(390), fy(442), z], [fx(408), fy(472), z]], 4), { color: COL.lig, kind: KIND.soft, alpha: 0.55, w: 1 });
    for (const sd of [1, -1]) line(sp([[fx(408), fy(466), 0], ad(0.9, sd * 0.85), [be.x, be.y, sd * 1.35], ad(-0.9, sd * 1.0), [fx(PERINEAL[0]) - 0.5, fy(PERINEAL[1]), 0]], 5), { color: COL.pink, kind: KIND.muscle, alpha: 0.55, w: 1.1 });
  }
  if (!lite) {
    const pb = [fx(PERINEAL[0]), fy(PERINEAL[1]), 0], o = { color: COL.perineal, kind: KIND.soft, alpha: 0.6, w: 1 };
    ellipse(pb, [0.65, 0.22, 0], [-0.14, 0.4, 0], 16, o); ellipse(pb, [0.65, 0.22, 0], [0, 0, 0.6], 16, o);
    const bl = [1.4, 1.0, 0], b = { color: COL.bladder, kind: KIND.soft, alpha: 0.3, w: 0.95 };
    ellipse(bl, [1.85, 0, 0], [0, 1.85, 0], 26, { ...b, alpha: 0.5 }); for (const q of [-0.6, 0, 0.6]) { const r = Math.sqrt(1 - q * q); ellipse([bl[0], bl[1] + q * 1.85, 0], [1.85 * r, 0, 0], [0, 0, 2.5 * r], 24, b); ellipse([bl[0] + q * 1.85, bl[1], 0], [0, 1.85 * r, 0], [0, 0, 2.5 * r], 24, b); }
    for (const sd of [1, -1]) for (const P of [[[404, 300, 3.2], [400, 345, 4.6], [404, 385, 5.2], [410, 420, 4.9], [440, 465, 3.4], [480, 485, 2.0], [520, 494, 1.2]], [[412, 432, 4.6], [411, 455, 3], [418, 478, 1.3]]]) { const pts = sp(P.map(([x, y, z]) => [fx(x), fy(y), sd * z]), 10); for (let i = 0; i + 1 < pts.length; i += 2) seg(pts[i], pts[i + 1], { color: COL.nerve, kind: KIND.soft, alpha: 0.7, w: 1.3 }); }
  }

  // --- live: lips and flutter envelope, pocket, streaks, jet, puffs/bubbles, radiation, sparks, water ---
  const LM = lite ? 18 : 36, LIPS = { color: COL.lip, kind: KIND.lips, close: true };
  for (const [s, al, w] of lite ? [[1, 1, 1.9]] : [[0.975, 0.5, 1.2], [1, 1, 1.9]]) line(Array.from({ length: LM }, (_, k) => tp(fr(s), k / LM * TAU, 0)), { ...LIPS, alpha: al, w });
  for (const h of [-1, 1]) line(Array.from({ length: LM }, (_, k) => tp(fr(1), k / LM * TAU, 0)), { color: COL.pink, kind: KIND.env, alpha: 0.7, w: 1.1, h, close: true });
  if (!lite) for (const h of [-1, 1]) for (let k = 0; k < 12; k++) line(Array.from({ length: 15 }, (_, i) => tp(fr(lerp(0.8, 1, i / 14)), k / 12 * TAU, 0.5)), { color: COL.lip, kind: KIND.env, alpha: 0.75, w: 0.95, h: h * 2 });
  // the verge: the canal's end flaring into the skin
  for (const q of lite ? [1] : [0.5, 1]) line(Array.from({ length: LM }, (_, k) => { const p = tp(fr(1), k / LM * TAU, 11 * q); for (let e = 0; e < 3; e++) p[e] += DIR[e] * 0.36 * q * q; return p; }), { kind: KIND.wall, alpha: 0.95, w: 1.5, close: true });
  const R = rng(11), UNIT = (m, f) => Array.from({ length: m }, (_, i) => f(i / m * TAU));
  for (const f of [(a) => [Math.cos(a), Math.sin(a), 0], (a) => [Math.cos(a), 0, Math.sin(a)], (a) => [0, Math.cos(a), Math.sin(a)]]) line(UNIT(lite ? 12 : 22, f), { color: COL.gas, kind: KIND.pocket, alpha: 0.9, w: 1.3, close: true });
  for (let i = 0; i < (lite ? 24 : 64); i++) { const p = [R(), Math.sqrt(R()) * 0.85, R() * TAU], q = p.slice(); p.s = 0; q.s = 1; seg(p, q, { color: COL.white, kind: KIND.streak, alpha: 0.9, w: lite ? 1.4 : 1.2, h: i % 2 }); }
  for (let i = 0; i < (lite ? 16 : 44); i++) { const h = [R(), Math.sqrt(R()), R() * TAU], m = lite ? 2 : 4; for (let k = 0; k < m; k++) { const p = h.slice(), q = h.slice(); p.s = k / m; q.s = (k + 1) / m; seg(p, q, { color: COL.gas, kind: KIND.jet, alpha: 0.9, w: 1.2, h: i % 2 }); } }
  for (let i = 0; i < (lite ? 9 : 20); i++) { const h = [R(), R(), R()], m = lite ? 10 : 18; for (let k = 0; k < m; k++) { const p = h.slice(), q = h.slice(), a = k / m * TAU, b = (k + 1) / m * TAU; p.R = [Math.cos(a), Math.sin(a), 0, 0]; q.R = [Math.cos(b), Math.sin(b), 0, 0]; seg(p, q, { color: bath ? COL.water : COL.gas, kind: KIND.puff, alpha: 0.85, w: 1.15, h: R() }); } }
  for (let k = 0; k < (lite ? 3 : 5); k++) for (const pl of [0, 1]) { const m = lite ? 10 : 20; for (let i = 0; i < m; i++) { const a = [pl, k / (lite ? 3 : 5), 0], b = a.slice(); a.s = i / m; b.s = (i + 1) / m; seg(a, b, { color: bath ? COL.water : COL.sound, kind: KIND.arc, alpha: 1, w: 1.3 }); } }
  for (let i = 0; i < (lite ? 8 : 26); i++) { const p = [R(), R(), R()], q = p.slice(); p.s = 0; q.s = 1; seg(p, q, { color: "#ebf5ff", kind: KIND.spark, alpha: 0.9, w: 1.7, h: i / 26 }); }
  if (bath) for (let k = 0; k < 4; k++) { const m = lite ? 16 : 30; for (let i = 0; i < m; i++) { const a = [k / 4, 0, 0], b = a.slice(); a.s = i / m; b.s = (i + 1) / m; seg(a, b, { color: COL.water, kind: KIND.water, alpha: 1, w: 1.2 }); } }

  // --- the skin: midline profile and the gluteal masses as contour shells ---
  const skin = (al, w) => ({ kind: KIND.shell, alpha: al, w });
  for (const P of [POST, PERI, ANT]) line(bezPts(P, lite ? 8 : 18), skin(0.55, 1.4));
  const seated = surface > 0 || bath;
  for (const sd of [1, -1]) {
    const pt = (phi, psi) => { const p = lobePoint(phi, psi, sd, seated), nn = lobeNormal(p, sd); p.R = [nn[0], nn[1], nn[2], 0]; return p; };
    const NPH = lite ? 6 : 11, m = lite ? 24 : 44;
    for (let i = 1; i <= NPH; i++) { const phi = i / NPH * 1.62; line(Array.from({ length: m }, (_, k) => pt(phi, k / m * TAU)), { ...skin(0.95 - 0.6 * smooth(1.15, 1.6, phi), 1.15), close: true }); }
    const NM = lite ? 10 : 18, mm = lite ? 8 : 16;
    for (let k = 0; k < NM; k++) { const ph = (i) => 0.14 + (i / (mm - 1)) * 1.48; for (let i = 0; i + 1 < mm; i++) seg(pt(ph(i), k / NM * TAU), pt(ph(i + 1), k / NM * TAU), skin(0.65 * (1 - 0.75 * smooth(1.0, 1.6, ph(i))), 0.95)); }
    if (!lite) for (let k = 0; k < 9; k++) { const u = k / 8 * 2 - 1, pts = []; for (let i = 0; i <= 14; i++) { const v = i / 14 * 2 - 1, a = -v * 0.72 + u * 0.55, b = v * 0.72 + u * 0.55, r = Math.hypot(a, b), p = pt(Math.min(1.5, r * 1.35), Math.atan2(a, b)); p.k = 0; pts.push(p); } line(pts, { color: "#b8606f", kind: KIND.shell, alpha: 0.6, w: 0.9 }); } // gluteus maximus fibres
    if (surface > 0 && surface < 4) for (const r of lite ? [1] : [0.45, 0.72, 1]) ellipse([LOBE.x - 1, SEATED_Y - 0.25, sd * LOBE.z], [5.2 * r, 0, 0], [0, 0, 5.4 * r], lite ? 16 : 28, { color: SEAT_COL[surface], kind: KIND.shell, alpha: 0.7, w: 1.1 });
  }
  if (!lite) for (const y of [14.5, 9.5, 5]) { // faint hip and waist sections
    const back = bezPts(POST, 18).reduce((a, p) => Math.abs(p[1] - y) < Math.abs(a[1] - y) ? p : a)[0], front = bezPts(ANT, 18).reduce((a, p) => Math.abs(p[1] - y) < Math.abs(a[1] - y) ? p : a)[0], cx = (back + front) / 2, w = y > 12 ? 14 : y > 8 ? 15.2 : 16.4;
    line(Array.from({ length: 56 }, (_, i) => { const a = i / 56 * TAU, c = Math.cos(a), s = Math.sin(a), e = 0.8, p = [cx + (front - back) / 2 * Math.sign(c) * Math.abs(c) ** e, y, w * Math.sign(s) * Math.abs(s) ** e]; p.R = [c * 0.7, 0, s * 0.7, 0]; return p; }), { ...skin(0.5, 0.95), close: true });
  }
  return { data: buf.slice(0, n * FL), n };
}
const Z4 = [0, 0, 0, 0];

// ---------- shader ----------
const NCL = 41;
const VERT = /* glsl */`
attribute vec4 a0, a1, r0, r1, ak, ac;
uniform vec2 uRes; uniform vec3 uAccent, uGas, uUp, uOut, uDir, uEye; uniform vec4 uCL[${NCL}]; uniform float uCZ[${NCL}];
uniform float uT, uRa, uRb, uK, uTone, uSq, uFlut, uOsc, uSqA, uLoops, uPlay, uLevel, uProg, uPress, uModes, uBase, uHOsc, uFlow, uVis, uTurb, uScale, uBath, uWater, uGain, uSolo, uSeat;
uniform float uRip, uLam, uDamp, uTw; uniform vec4 uLook; uniform vec3 uHeat[6]; uniform float uWidth;
varying vec3 vCol; varying float vSide; varying float vHalf;
#include <common>
#include <fog_pars_vertex>
float hash1(float p) { return fract(sin(p * 127.1) * 43758.5453); }
vec4 cl(float s) { float u = clamp(s, 0., 1.) * ${NCL - 1}.; int i = int(min(u, ${NCL - 2}.)); return mix(uCL[i], uCL[i + 1], u - float(i)); }
float clz(float s) { float u = clamp(s, 0., 1.) * ${NCL - 1}.; int i = int(min(u, ${NCL - 2}.)); return mix(uCZ[i], uCZ[i + 1], u - float(i)); }
float rectR(float s) { float x = s / .74; return (22. + 8. * sin(PI * x) + 21. * exp(-pow((x - .85) / .1, 2.))) / ${K}; }
vec2 lumen(float s) { if (s < .74) return vec2(rectR(s)); float f = min(1., (s - .74) / .12); return mix(vec2(${(R_ARJ / K).toFixed(4)}), vec2(uRa, uRb), f); }
vec3 heat(float v) { float u = clamp(v, 0., 1.) * 5.; int i = int(min(u, 4.)); return mix(uHeat[i], uHeat[i + 1], u - float(i)); }
// the shock wave over soft tissue, running out from the outlet (valve.ripple in JS is the same, but no shorter than 6 cm, for the body's coarse mesh)
float wave(vec3 p) { float d = distance(p, uOut); return uRip * exp(-uDamp * d) * (.5 + .5 * sin(PI2 * (d / uLam - uTw))) * smoothstep(0., 1.6, d) * (1. - uSeat * .6 * (1. - smoothstep(-9., -7.5, p.y))); }
float bulge(float s) { float sg = .12 + .76 * uProg, d = (s - sg) / .075; return uPlay * .42 * (1. - .75 * uProg) * exp(-d * d) + uPress * .22 * smoothstep(.2, .6, s) * (1. - smoothstep(.7, .8, s)); }
vec3 place(vec4 P, vec4 R, float kw, float kind, float h, out float dim, out vec2 bill) {
  vec3 p = P.xyz; float s = P.w; dim = 1.; bill = vec2(0.);
  if (kind < .5) return p;
  if (kind < 1.5) return p + R.xyz * (dot(R.xyz, R.xyz) > .9 ? wave(p) : 0.);
  if (kind < 5.5 || kind > 11.5 && kind < 12.5 || kind > 13.5) {
    vec3 d = R.xyz; float w = R.w;
    p.xy += d.xy * (w * uRa + kw * uK); p.z += d.z * (w * uRb + kw * uK);
    float lip = smoothstep(.84, 1., s), cs = length(d.xy);
    if (kind > 13.5) {                                                 // flutter envelope (|h| 1), standing squeak pattern (|h| 2)
      if (abs(h) < 1.5) { p.xy += d.xy * uFlut * h; dim = step(.002, uFlut) * uPlay; }
      else { float f = (s - .8) / .2; p += d * .5 * h * uSqA * abs(sin(PI * uLoops * f)) * (.35 + .65 * abs(uOsc)); dim = smoothstep(.35, .6, uSq) * uPlay; }
    } else if (w > 0. && kind < 5.5) { p.xy += d.xy * lip * uFlut * uOsc * .8; p += d * .5 * lip * uSqA * uOsc; }
    if (kind < 3.5 || kind > 11.5) p += d * bulge(s) * step(.001, s) * (1. - smoothstep(.8, .86, s));
    return p;
  }
  if (kind < 6.5) {                                                    // streak at the local particle velocity
    float rate = mix(.45, 1.5, h), ph = fract(p.x + uT * rate), from = .12 + .76 * uProg, sh = from + (1. - from) * pow(ph, 1.4);
    vec2 l = lumen(sh); float As = l.x * l.y * PI, v = log(1. + uFlow * 1000. / (As * 100. * .3));
    float len = clamp((25. + 70. * v) * .06, 3., 34.) / 560. * 1.4, sa = max(from, sh - len * (1. - s)); vec4 c = cl(sa); l = lumen(sa) * .85;
    dim = step(.001, uFlow) * uPlay * smoothstep(0., .12, ph) * (h < .5 ? 1. - uVis * .75 : .25 + .75 * uVis);
    return vec3(c.xy + c.zw * cos(p.z) * p.y * l.x, clz(sa) + sin(p.z) * p.y * l.y);
  }
  if (kind < 7.5) {                                                    // gas pocket in transit
    float sg = .12 + .76 * uProg; vec4 c = cl(sg); vec2 l = lumen(sg); float rr = max(l.x, .1) * .85 * (1. - .6 * uProg) + .2; vec2 tg = vec2(-c.w, c.z);
    dim = uPlay; return vec3(c.xy + c.zw * p.x * rr + tg * p.y * rr * 1.35, clz(sg) + p.z * rr);
  }
  if (kind < 8.5) {                                                    // jet wisps out of the outlet
    float rate = mix(.5, 1.25, h), ph = fract(p.x + uT * rate), reach = mix(4., 13., uVis), a = p.z, back = (1. - s) * mix(.05, .22, uVis);
    float d = reach * pow(max(0., ph - back * ph), .75); vec3 sx = vec3(uDir.y, -uDir.x, 0.), lat = sx * cos(a) * uRa + vec3(0., 0., sin(a) * uRb);
    vec3 fan = sx * cos(a) + vec3(0., 0., sin(a)); float spread = d * (.1 + .3 * p.y) * (1. + .5 * uTurb) + .12 * d * sin(d * 1.1 - uT * 5. + p.x * 40.);
    dim = (1. - uBath) * uGain * smoothstep(0., .08, ph) * pow(1. - ph, .8) * (h < .5 ? 1. - uVis * .6 : .2 + .8 * uVis);
    return uOut + lat * p.y + uDir * d + fan * spread + uUp * ph * ph * 1.2;
  }
  if (kind < 9.5) {                                                    // puffs, or bubbles in the bath
    float rate = mix(.35, .6, p.y), ph = fract(p.x + uT * rate * mix(1., 1.3, uBath)), on = step(h, .25 + .75 * uGain); float r;
    vec3 q;
    if (uBath > .5) {
      r = (.16 + uLevel * .55 * p.z + uFlow * .08) * (.7 + .5 * ph) * (uSolo > .5 ? .6 : 1.); float rise = ph * ph * .35 + ph * .65, top = max(1., uWater);
      vec3 back = normalize(vec3(-1., 0., 0.) - uUp * dot(vec3(-1., 0., 0.), uUp) + 1e-4);
      q = uOut + uDir * (.5 + 1.2 * (1. - exp(-ph * 8.))) + back * (12.2 * smoothstep(0., .32, ph) + (p.z - .5) * 1.5) + uUp * top * smoothstep(.12, 1., rise) + vec3(0., 0., (p.y - .5) * 5. * ph + .35 * sin(uT * 8. + p.x * 40.));
      dim = uGain * on * smoothstep(0., .06, ph) * (1. - smoothstep(.95, 1., ph));
    } else {
      r = .2 + ph * (1.1 + p.z); q = uOut + uDir * (1. + (3. + 4. * p.y) * (1. - exp(-2.2 * ph))) + vec3((p.z - .6) * 3.4, 0., (fract(p.y * 7.3) - .5) * 5.) * ph + uUp * ph * ph * 2.;
      dim = uGain * on * smoothstep(0., .15, ph) * (1. - ph) * 1.1;
    }
    bill = R.xy * r * (1. + vec2(.12, -.12) * sin(uT * 7. + p.x * 30.)); return q;
  }
  if (kind < 10.5) {                                                   // sound radiating from the verge
    float ph = fract(uTw * .5 + p.y), a = (s * 2. - 1.) * 1.1, r = .7 + ph * 8.; vec3 sx = p.x < .5 ? vec3(uDir.y, -uDir.x, 0.) : vec3(0., 0., 1.);
    dim = (1. - ph) * min(1., uLevel * 4.) * .6 * step(.002, uLevel); return uOut + (uDir * cos(a) + sx * sin(a)) * r;
  }
  if (kind < 11.5) {                                                   // turbulence at the jet
    float k = floor(uT * 30.) + p.x * 91.; vec3 j = vec3(hash1(k), hash1(k + 3.7), hash1(k + 8.1)); float d = .2 + pow(j.x, .7) * 3.7; vec3 sx = vec3(uDir.y, -uDir.x, 0.);
    dim = step(h, uTurb) * step(.02, uTurb); vec3 q = uOut + uDir * d + (sx * (j.y - .5) + vec3(0., 0., j.z - .5)) * (uRa + d * .9);
    return q + (s - .5) * .16 * vec3(j.y - .5, j.z - .5, j.x - .5) * 2.;
  }
  { // water surface: rings where the bubbles burst
    float ph = fract(uT * .55 + p.x), a = s * PI2, r = .8 + ph * 5.5; vec3 back = normalize(vec3(-1., 0., 0.) - uUp * dot(vec3(-1., 0., 0.), uUp) + 1e-4), sd = cross(uUp, back);
    dim = (1. - ph) * (.25 + .75 * uGain); return uOut + back * 12.6 + uUp * (uWater + .25 * uGain * sin(r * 2. - uT * 6.)) + (back * cos(a) + sd * sin(a)) * r;
  }
}
void main() {
  float kind = ak.z, h = ak.w, end = position.x; float da, db; vec2 ba, bb;
  vec3 pa = place(a0, r0, ak.x, kind, h, da, ba), pb = place(a1, r1, ak.y, kind, h, db, bb);
  vec4 va = modelViewMatrix * vec4(pa, 1.), vb = modelViewMatrix * vec4(pb, 1.); va.xy += ba * uScale; vb.xy += bb * uScale;
  vec4 mvPosition = end < .5 ? va : vb; vec4 ca = projectionMatrix * va, cb = projectionMatrix * vb, c = end < .5 ? ca : cb;
  float dim = end < .5 ? da : db, s = end < .5 ? a0.w : a1.w; vec3 p = end < .5 ? pa : pb; vec4 R = end < .5 ? r0 : r1;
  vec3 col = ac.r < 0. ? uAccent * -ac.r : ac.rgb; float w = ac.w * uWidth, look;
  // facing: lines on a surface show its silhouette, and its far side is fainter
  vec3 toEye = normalize(uEye - p); float face = dot(R.xyz, R.xyz) > .2 ? dot(normalize(R.xyz), toEye) : 0., rim = 1. - abs(face);
  if (kind < .5) look = uLook.y;
  else if (kind < 1.5) { look = uLook.z; if (dot(R.xyz, R.xyz) > .2) { col *= (.2 + .8 * rim * rim * rim) * (face < -.05 ? .45 : 1.); float wv = uRip > 0. ? wave(p) : 0.; col *= 1. + 1.6 * wv; } }
  else {
    look = kind > 5.5 && kind < 11.5 || kind > 12.5 && kind < 13.5 ? uLook.w : uLook.x;
    if (kind < 2.5) {
      float fall = s < .74 ? 1. - .06 * s / .74 : .94 * pow(max(0., 1. - (s - .74) / .26), 1.4), v = uBase * fall + uHOsc * sin(PI * s * uModes);
      float on = smoothstep(.04, .14, v); col = mix(col * .62, heat(v + .06) * mix(.6, 1.15, clamp(v, 0., 1.)), on); col *= mix(.45 + .55 * rim, .8 + .2 * rim, on); col *= face < 0. ? .78 : 1.;
    } else if (kind < 3.5) { col *= .1 + .9 * pow(rim, 2.2); }
    else if (kind < 4.5) { col = mix(col, vec3(1., .31, .63), smoothstep(.4, .6, uSq)) * (1.05 + .25 * uTone + .25 * uSq); col *= dot(R.xyz, R.xyz) > .2 && R.w > .5 ? (.42 + .58 * rim * rim) * (face < 0. ? .6 : 1.) : .8; }
    else if (kind < 5.5) { col *= mix(.55, 1.15, uPlay); }
    else if (kind > 11.5 && kind < 12.5 || kind > 13.5) { }
    else if (ac.b < .4 && kind < 9.5) col = uGas * max(ac.r, max(ac.g, ac.b));
  }
  // depth cue, in cm about the middle of the pelvis
  float dz = (mvPosition.z - (modelViewMatrix * vec4(-3., 0., 0., 1.)).z) / uScale; col *= mix(.55, 1.25, smoothstep(-13., 9., dz)) * look * dim;
  vec2 d = (cb.xy / cb.w - ca.xy / ca.w) * uRes; float L = length(d); d = L > 1e-4 ? d / L : vec2(1., 0.); vec2 nrm = vec2(-d.y, d.x);
  float pxcm = projectionMatrix[1][1] * uRes.y * .5 * uScale / max(c.w, 1e-3); w *= clamp(.35 + pxcm / 34., .62, 1.5);
  float hw = w * .5 + .75 + HALO; vHalf = w * .5; vSide = position.y * hw; // a px of soft edge
  c.xy += (nrm * position.y * hw + d * (end < .5 ? -1. : 1.) * .35) * 2. / uRes * c.w;
  if (ca.w < .01 || cb.w < .01 || dim < .004) c = vec4(2., 2., 2., 1.);
  gl_Position = c; vCol = col;
  #include <fog_vertex>
}`;
const FRAG = /* glsl */`
varying vec3 vCol; varying float vSide; varying float vHalf;
#include <common>
#include <fog_pars_fragment>
void main() {
  float a = 1. - smoothstep(max(0., vHalf - .75), vHalf + .75, abs(vSide)); a *= min(1., .45 + vHalf);
  #ifdef GLOW
    float g = abs(vSide) / (vHalf + .75 + HALO); a = max(a, .26 * (1. - g) * (1. - g));
  #endif
  vec3 c = min(vCol, vec3(1.)) * a;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      c *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      c *= 1. - smoothstep(fogNear, fogFar, vFogDepth);
    #endif
  #endif
  if (max(c.r, max(c.g, c.b)) < .004) discard;
  gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)));
}`;

const HEAT = [[70, 110, 190], [120, 110, 170], [210, 120, 80], [255, 160, 60], [255, 205, 110], [255, 245, 215]];
const CACHE = new Map(); // geometry by kind, shared by all valves on the page
function sharedGeometry(THREE, lite, bath, surface) {
  const key = `${lite ? 1 : 0}${bath ? 1 : 0}${surface}`; let e = CACHE.get(key);
  if (!e) {
    const { data, n } = bake(lite, bath, surface), g = new THREE.InstancedBufferGeometry(), ib = new THREE.InstancedInterleavedBuffer(data, FL, 1);
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    ["a0", "a1", "r0", "r1", "ak", "ac"].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(ib, 4, i * 4)));
    g.instanceCount = n; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(-4, 0, 0), 34); g.boundingBox = new THREE.Box3(new THREE.Vector3(-38, -34, -34), new THREE.Vector3(30, 34, 34));
    e = { g, n, uses: 0, key }; CACHE.set(key, e);
  }
  e.uses++; return e;
}

const IDLE = { aperture: 0, pressure: 0, flow: 0, f0: 0, level: 0, progress: 0, tone: 0.5, surface: 0, sbd: false, playing: false };

/** opts: { accent, surface 0..4, bath, detail "lite"|"full", seed, depthTest (false), hidden } — see the header for the frame. */
export function createValve3D(THREE, opts = {}) {
  const lite = opts.detail === "lite", surface = clamp(opts.surface | 0, 0, 4), bath = !!opts.bath || surface === 4;
  const geo = sharedGeometry(THREE, lite, bath, bath ? 4 : surface), group = new THREE.Group(); group.name = "valve3d";
  const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]), num = (value) => ({ value });
  const cls = [], clz = []; for (let i = 0; i < NCL; i++) { const f = fr(i / (NCL - 1)); cls.push(new THREE.Vector4(f.x, f.y, f.nx, f.ny)); clz.push(f.z); }
  const seedT = ((opts.seed | 0) % 97) * 0.377; // offsets the gas phases between valves
  const U = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]);
  Object.assign(U, {
    uRes: num(new THREE.Vector2(1280, 720)), uAccent: num(v3(rgb(opts.accent || "#5fd0ff"))), uGas: num(v3(rgb(COL.gas))), uUp: num(new THREE.Vector3(0, 1, 0)), uOut: num(v3(OUT)), uDir: num(v3(DIR)), uEye: num(new THREE.Vector3(0, 0, 60)),
    uCL: num(cls), uCZ: num(clz), uHeat: num(HEAT.map(c => v3(c.map(x => x / 255)))), uLook: num(new THREE.Vector4(1, 1, 1, 1)), uWidth: num(opts.width ?? 1.2), uScale: num(1), uBath: num(bath ? 1 : 0), uWater: num(fy(WATER_Y) - OUT[1]),
  });
  const seat = surface > 0 || bath ? 1 : 0; U.uSeat = num(seat); // the underside is pressed against something
  for (const k of ["uT", "uRa", "uRb", "uK", "uTone", "uSq", "uFlut", "uOsc", "uSqA", "uLoops", "uPlay", "uLevel", "uProg", "uPress", "uModes", "uBase", "uHOsc", "uFlow", "uVis", "uTurb", "uGain", "uSolo", "uRip", "uLam", "uDamp", "uTw"]) U[k] = num(0);
  U.uLam.value = 4;
  const mat = new THREE.ShaderMaterial({ uniforms: U, defines: lite ? { HALO: '0.' } : { HALO: '3.5', GLOW: 1 }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: !!opts.depthTest, depthWrite: false, fog: true, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo.g, mat); mesh.renderOrder = opts.renderOrder ?? 2; group.add(mesh);
  const inv = new THREE.Matrix4(), eye = U.uEye.value, up = U.uUp.value;
  const GAS = rgb(COL.gas), SBD = rgb("#d8ff3a");
  let rip = 0, gain = 0, ripF0 = 100, ripAmp = 0, ripLam = 4, ripDamp = 0.1, ripTw = 0, disposed = false;

  const valve = {
    group, material: mat, scale: 1, fixed: !!opts.fixed, segments: geo.n,
    outlet: v3(OUT), outDir: v3(DIR),
    /** anatomical landmarks for fitting it to a body: hip joint half-spacing, width across the crests (cm) */
    hipHalf: 8.7, crestWidth: 28,
    update(camera, state, dt = 0, t = 0) {
      const st = state || IDLE, fin = (x, d) => Number.isFinite(x) ? x : d, playing = !!st.playing, level = clamp(fin(st.level, 0), 0, 1), f0 = st.f0 > 0 ? st.f0 : 0, ap = clamp(fin(st.aperture, 0), 0, 60), flow = Math.max(0, fin(st.flow, 0)), press = clamp(fin(st.pressure, 0) / 5, 0, 1), tone = clamp(fin(st.tone, 0.5), 0, 1);
      // the plate's opening law: high tone pinches the canal (the squeak regime) and fattens the sphincters
      const sq = smooth(0.68, 0.95, tone), rA = ((1.5 + Math.min(40, ap) * 0.62) * (1 - 0.62 * sq) + 0.4 * sq) / K, TWO = Math.PI * 2;
      const tc = (t + seedT) % 600; // (kept small for the shader's floats)
      // two fixed-rate oscillations cross-faded by pitch: slow for low notes, quick for high ones (rate-limited f0)
      const q = smooth(50, 280, f0), osc = Math.sin(TWO * 2.5 * t) * (1 - q) + Math.sin(TWO * 7 * t) * q;
      // live: quick attack, short release. fixed: straight from the state
      const on = playing && level > 0.005 ? 1 : 0, gT = playing ? clamp(flow / 2.2, 0, 1) * 0.7 + level * 0.5 : 0;
      if (valve.fixed) { rip = on; gain = Math.min(1, gT); } else { rip += (on - rip) * (1 - Math.exp(-dt / (on > rip ? 0.04 : 0.06))); if (rip < 0.004) rip = 0; gain += (Math.min(1, gT) - gain) * (1 - Math.exp(-dt / (gT > gain ? 0.06 : 0.5))); if (gain < 0.004) gain = 0; }
      if (valve.fixed) ripF0 = f0 || 100; else if (on && f0) ripF0 = f0;
      const f = clamp(ripF0, 30, 2000), pAmp = clamp(Math.pow(80 / f, 0.75), 0.15, 1.4), amp = (2.5 + 7 * level + 2.5 * press) * pAmp * 1.3 / K;
      ripLam = clamp(6000 / f, 26, 150) / K; ripDamp = clamp(3 + 1.2 * Math.log2(f / 55), 2.5, 7) / 30; ripAmp = rip * Math.min(amp, 0.36 * ripLam); ripTw = (t * 1.2) % 600;
      const A = Math.max(4, Math.max(0.5, ap) * SLIT_MM), u = flow * 1000 / A, Dh = 2 * Math.max(0.5, ap) * SLIT_MM / (Math.max(0.5, ap) + SLIT_MM) / 1000, Re = u * Dh / NU;
      const set = (k, v) => { U[k].value = v; };
      set("uT", tc); set("uRa", rA); set("uRb", lerp(0.3 + 0.2 * smooth(0, 6, ap), 0.16, sq)); set("uK", (0.7 + 0.55 * tone) * (1 + 0.35 * sq)); set("uTone", tone); set("uSq", sq);
      set("uFlut", playing && f0 > 0 ? Math.min((1.2 + 4 * level) * (1 - 0.5 * sq) / K, rA * 0.9) : 0); set("uOsc", osc); set("uSqA", playing ? (1 + 2.5 * level) * sq * 1.4 / K : 0); set("uLoops", 3 + Math.round(Math.min(4, f0 / 250)));
      set("uPlay", playing ? 1 : 0); set("uLevel", level); set("uProg", clamp(fin(st.progress, 0), 0, 1)); set("uPress", press); set("uModes", 1 + Math.min(4, f0 / 200));
      set("uBase", playing || press > 0 ? Math.pow(press, 0.7) : 0); set("uHOsc", playing ? level * 0.45 * Math.cos(TWO * 1.2 * t) : 0); set("uFlow", flow); set("uVis", smooth(0.5, 5, Math.log1p(u)));
      set("uTurb", playing ? Math.min(1, clamp((Re - 2300) / 9000, 0, 1) * clamp(0.3 + level, 0, 1) + (st.sbd ? 0.45 : 0)) : 0); set("uGain", gain); set("uSolo", st.sbd ? 1 : 0);
      set("uRip", ripAmp); set("uLam", ripLam); set("uDamp", ripDamp); set("uTw", ripTw);
      const gc = st.sbd ? SBD : GAS; U.uGas.value.set(gc[0], gc[1], gc[2]);
      group.updateWorldMatrix(true, false); const e = group.matrixWorld.elements; set("uScale", Math.hypot(e[0], e[1], e[2]) || 1);
      inv.copy(group.matrixWorld).invert();
      if (camera) eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inv);
      up.set(0, 1, 0).transformDirection(inv);
    },
    /** displacement (cm, valve frame) of the buttock surface near a point; out is a Vector3 or an array */
    ripple(x, y, z, out) {
      let k = 0, nx = 0, ny = 0, nz = 0;
      if (ripAmp > 0) {
        const dx = x - OUT[0], dy = y - OUT[1], dz = z - OUT[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d < 34) {
          const mask = smooth(3.5, -3, x) * smooth(11, 4, y) * smooth(-26, -12, y);
          if (mask > 0) {
            k = ripAmp * Math.exp(-ripDamp * d) * (0.5 + 0.5 * Math.sin(TAU * (d / Math.max(ripLam, 6) - ripTw))) * smooth(0, 1.6, d) * mask * (1 - seat * 0.6 * (1 - smooth(-9, -7.5, y)));
            const zz = (z < 0 ? -z : z) - LOBE.z, sg = z < 0 ? -1 : 1;
            nx = (x - LOBE.x) / (LOBE.rx * LOBE.rx); ny = (y - LOBE.y) / (y > LOBE.y ? LOBE.up * LOBE.up : LOBE.dn * LOBE.dn); nz = sg * smooth(0, 1.5, z * sg) * zz / (zz > 0 ? LOBE.lat * LOBE.lat : LOBE.med * LOBE.med);
            const L = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; k /= L;
          }
        }
      }
      if (out.isVector3) return out.set(nx * k, ny * k, nz * k);
      out[0] = nx * k; out[1] = ny * k; out[2] = nz * k; return out;
    },
    setLook(l = {}) { const w = U.uLook.value, g = (v, d) => Number.isFinite(v) ? clamp(v, 0, 2) : d; w.set(g(l.inner, w.x), g(l.bone, w.y), g(l.shell, w.z), g(l.gas, w.w)); },
    setAccent(hex) { const c = rgb(hex); U.uAccent.value.set(c[0], c[1], c[2]); },
    resize(wCss, hCss) { U.uRes.value.set(Math.max(1, wCss), Math.max(1, hCss)); },
    dispose() { if (disposed) return; disposed = true; group.removeFromParent(); mat.dispose(); if (--geo.uses <= 0) { geo.g.dispose(); CACHE.delete(geo.key); } },
  };
  return valve;
}
