// Fig. 2 · Midsagittal section — ported from the FartBench reference ("The Flatulator", reference/index.html)
// so that many independent copies can run on one page. Each Fig2 owns its canvas and particles, and is drawn
// from a plain state object instead of the reference's global playback:
//   { aperture mm, pressure kPa, flow L/s, f0 Hz, level 0..1, progress 0..1 (gas pocket position),
//     tone 0..1 (sphincter tension), surface 0..4, sbd bool, playing bool }   (or null when idle)
// Geometry is authored on a 960×540 plate and scaled to the canvas.
//
// Options: { lite, title, subtitle, accent, overlays: { "Sound pressure", Airflow, Measurements, Grid }, bath }
//   lite  — small texture cards: bigger type, only the strongest structures/overlays, never shadowBlur/filter.
//   bath  — the "bubbly" variant: a bathtub with a water line part way up the cheeks; gas leaves as bubbles
//           that rise and burst at the surface. (surface 4 in the state also draws the tub.)
//
// Layers (static, cached): lumbar L4–L5 + discs, sacrum with foramina, coccyx, pelvic bone (beyond plane),
// bladder + pubic symphysis, skin + subcutaneous fat, gluteus maximus with fibre direction, ischioanal fat,
// levator ani plate + puborectalis, anococcygeal ligament, perineal body, pudendal nerve, rectal wall in layers
// (mucosa, submucosa, circular + longitudinal muscularis), transverse folds, seat, labels.
// Live (per frame): anal canal (tracks aperture), anal columns + dentate line, internal sphincter, external
// sphincter (deep / superficial / subcutaneous), pressure heat on airway cross-sections (pressure-drop gradient
// + rate-limited oscillation), streaks at u = Q/A, outlet turbulence, lip afterglow, squeak standing pattern,
// plume or bubbles, readouts (Δp, u, Re, f0).
//
// Physics readouts are estimates: outlet slit area A ≈ aperture × 8 mm, u = Q/A, Dh = 2ab/(a+b),
// Re = u·Dh/ν (ν = 1.5e-5 m²/s), Δp(valve) = ½ρ(u/Cd)² with ρ = 1.2 kg/m³, Cd = 0.6.
//
// Rendering: every static layer is pre-rendered once into an offscreen canvas (anatomy shared between plates
// of the same size/accent/surface; the title is per plate). draw() blits it and adds only the moving parts.
(function () {
  "use strict";
  const PW = 960, PH = 540, SEAT_Y = 522, WATER_Y = 432, TUB_X = 60;
  const MONO = "ui-monospace, Menlo, monospace";
  // Seated posture, anterior to the right. Landmarks follow a Netter/Gray's-style midsagittal pelvis: lumbar
  // lordosis to the L5/S1 angle, the sacral promontory jutting forward, a forward-concave sacrum whose tip is
  // back and down, the coccyx continuing the curve down and forward with its tip at the anorectal-junction
  // level, the rectum lying in the sacral hollow, the ~90° anorectal angle at the puborectalis sling, and a
  // 4 cm anal canal running down and back to the verge between the cheeks.
  // Tract centreline: sigmoid (top) → rectum in the sacral hollow → ampulla → anorectal junction (ARJ) → canal.
  // The flexure is a true arc (radius 42) so the walls never fold over: anorectal angle ≈ 105° (seated rest).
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
    const L = cum[cum.length - 1], La = cum[ARJ_I * 40];
    // the rectum takes s ∈ [0, .74] and the canal s ∈ [.74, 1], each uniform in arc length
    const pts = [];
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
  const SPLIT = Math.round(S_ARJ * TN); // static rectum | live anal canal
  const at = (s) => TRACT[Math.max(0, Math.min(TN, Math.round(s * TN)))];
  // lumen radius: sigmoid ~22, widening to the ampulla just above the ARJ, then the canal tapers to the aperture
  const rRect = (x) => 22 + 8 * Math.sin(Math.PI * x) + 21 * Math.exp(-(((x - 0.85) / 0.1) ** 2));
  const R_ARJ = rRect(1);
  const radius = (s, rA) => s < S_ARJ ? rRect(s / S_ARJ) : s < 0.86 ? R_ARJ + (rA - R_ARJ) * (s - S_ARJ) / 0.12 : rA;
  const SEAT = ["OPEN AIR", "OAK PEW", "CHESTERFIELD", "MESH CHAIR", "BATHWATER"];
  const SEAT_COL = ["#7fa9bd", "#c99a6b", "#c08a72", "#e8e2d0", "#9fd3f0"];
  const IDLE = { aperture: 0, pressure: 0, flow: 0, f0: 0, level: 0, progress: 0, tone: 0.5, surface: 0, sbd: false, playing: false };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const rng = (seed) => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  // ---- the midline skin (in plane, heavy) ----
  // back: over the lumbar spinous processes (lordotic hollow), thin cover over the sacrum and coccyx, then the
  // natal cleft down and forward to the anal verge
  const POST = [[306, 0], [300, 60, 298, 130, 302, 180], [306, 230, 316, 292, 326, 330], [334, 370, 372, 440, 424, 506]];
  // perineum forward from the verge, rounding up in front of the pubic symphysis (schematic, no external detail)
  const PERI = [[446, 508], [490, 514, 540, 514, 572, 506], [604, 498, 624, 470, 626, 430]];
  // lower anterior abdominal wall, down to the front of the symphysis
  const ANT = [[650, 0], [640, 90, 628, 190, 624, 260], [620, 320, 632, 380, 626, 430]];
  const bez = (p, segs, move = true) => { if (move) p.moveTo(segs[0][0], segs[0][1]); for (let i = 1; i < segs.length; i++) p.bezierCurveTo(...segs[i]); return p; };
  const bezRev = (p, segs) => { for (let i = segs.length - 1; i >= 1; i--) { const s = segs[i], prev = segs[i - 1], e = prev.length === 2 ? prev : prev.slice(4); p.bezierCurveTo(s[2], s[3], s[0], s[1], e[0], e[1]); } return p; };
  const BODY = (() => { const p = bez(new Path2D(), POST); p.lineTo(446, 508); bez(p, PERI, false); bezRev(p, ANT); p.lineTo(306, 0); p.closePath(); return p; })();
  // posterior skin x for each y (bubbles hug the cleft; the bath water line ends here)
  const POST_X = (() => {
    const xs = new Float32Array(PH + 1).fill(NaN), pts = [];
    for (let i = 1; i < POST.length; i++) {
      const a = POST[i - 1].length === 2 ? POST[i - 1] : POST[i - 1].slice(4), c = POST[i];
      for (let k = 0; k <= 60; k++) { const t = k / 60, u = 1 - t; pts.push([u * u * u * a[0] + 3 * u * u * t * c[0] + 3 * u * t * t * c[2] + t * t * t * c[4], u * u * u * a[1] + 3 * u * u * t * c[1] + 3 * u * t * t * c[3] + t * t * t * c[5]]); }
    }
    for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; for (let y = Math.ceil(y0); y <= y1; y++) xs[y] = x0 + (x1 - x0) * ((y - y0) / ((y1 - y0) || 1)); }
    for (let y = 507; y <= PH; y++) xs[y] = 424 + (y - 506) * 0.4;
    return xs;
  })();
  const postX = (y) => POST_X[clamp(Math.round(y), 0, PH)];

  // buttock (gluteal mass, lateral to the plane → dashed): large, projecting well behind and below the coccyx,
  // flattened where it bears on the seat; and the thigh running forward on the seat
  function cheekPaths(surf, bath) {
    const air = surf === 0 && !bath, B = air ? 512 : SEAT_Y - 1, sink = surf === 2 ? 6 : surf === 3 ? 4 : 0, y0 = 262, x0 = POST_X[y0];
    const outline = (p) => {
      p.moveTo(x0, y0); p.bezierCurveTo(250, 288, 190, 350, 186, 425);
      if (air) { p.bezierCurveTo(184, 486, 232, 514, 300, 514); p.bezierCurveTo(360, 514, 400, 510, 424, 506); }
      else { p.bezierCurveTo(184, 480 + sink * 0.5, 212, B, 266 - sink * 3, B); p.lineTo(470, B); }
    };
    const line = new Path2D(); outline(line);
    const fill = new Path2D(); outline(fill); if (!air) { fill.lineTo(424, B); fill.lineTo(424, 506); }
    for (let y = 506; y >= y0; y -= 4) fill.lineTo(POST_X[y], y);
    fill.closePath();
    const thighTop = (p) => { p.moveTo(604, 404); p.bezierCurveTo(700, 398, 820, 402, PW, 408); };
    const under = new Path2D(); thighTop(under); if (air) { under.moveTo(470, 512); under.bezierCurveTo(700, 514, 820, 514, PW, 514); } else { under.moveTo(470, B); under.lineTo(PW, B); }
    const thigh = new Path2D(); thighTop(thigh); thigh.lineTo(PW, B); thigh.lineTo(470, B); thigh.closePath();
    return { line, fill, under, thigh };
  }

  // ---- extra anatomy geometry (plate units) ----
  const sampleBez = (segs, n = 24) => {
    const pts = [];
    for (let i = 1; i < segs.length; i++) {
      const a = segs[i - 1].length === 2 ? segs[i - 1] : segs[i - 1].slice(4), c = segs[i];
      for (let k = i === 1 ? 0 : 1; k <= n; k++) { const t = k / n, u = 1 - t; pts.push([u * u * u * a[0] + 3 * u * u * t * c[0] + 3 * u * t * t * c[2] + t * t * t * c[4], u * u * u * a[1] + 3 * u * u * t * c[1] + 3 * u * t * t * c[3] + t * t * t * c[5]]); }
    }
    return pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; return { x: p[0], y: p[1], nx: -dy / L, ny: dx / L }; });
  };
  // skin polylines with the inward sign of their normals (for the subcutaneous fat band)
  const SKIN = [[sampleBez(POST), -1], [sampleBez(PERI), -1], [sampleBez(ANT), 1]];
  // sacrum: anterior (pelvic) surface from the promontory, concave forward, to the apex; dorsal surface behind
  const SA = sampleBez([[455, 205], [420, 230, 380, 290, 372, 320], [368, 335, 364, 345, 360, 352]], 12);
  const SD = sampleBez([[362, 186], [340, 240, 334, 300, 348, 352], [349, 353, 351, 355, 353, 356]], 12);
  const sacAt = (f) => { const i = Math.round(clamp(f, 0, 1) * (SA.length - 1)); return [SA[i], SD[i]]; };
  const COCCYX = [[357, 367, 7], [365, 383, 6], [373, 397, 5]];
  const COC_TIP = [378, 405];
  // lumbar bodies as quads [post-sup, ant-sup, ant-inf, post-inf]: lordosis (apex forward at L3) down to L5/S1
  const LUMBAR = [
    { n: "L2", q: [[418, -26], [464, -28], [463, 18], [416, 18]] },
    { n: "L3", q: [[414, 30], [462, 29], [460, 74], [410, 72]] },
    { n: "L4", q: [[408, 84], [458, 86], [456, 130], [405, 126]] },
    { n: "L5", q: [[403, 138], [452, 144], [453, 194], [405, 182]] },
  ];
  const S1_TOP = [[410, 192], [455, 205]];
  const PELVIS = (() => { const p = new Path2D(); p.moveTo(350, 236); p.bezierCurveTo(340, 180, 370, 110, 440, 100); p.bezierCurveTo(520, 92, 600, 130, 628, 196); p.bezierCurveTo(632, 214, 624, 226, 618, 234); p.bezierCurveTo(600, 260, 588, 290, 585, 315); p.bezierCurveTo(588, 340, 596, 352, 578, 362); p.lineTo(552, 430); p.bezierCurveTo(520, 460, 500, 480, 488, 492); p.bezierCurveTo(470, 506, 446, 502, 440, 484); p.bezierCurveTo(436, 460, 440, 430, 432, 410); p.bezierCurveTo(420, 400, 412, 392, 408, 380); p.bezierCurveTo(400, 330, 395, 280, 372, 262); p.bezierCurveTo(362, 254, 354, 246, 350, 236); p.closePath(); return p; })();
  const ACETAB = [548, 340, 30], OBTUR = [512, 432, 25, 18, -0.7], SYMPH = [565, 396, 9, 36, 0.35];
  const BLADDER = (() => { const p = new Path2D(); p.moveTo(512, 300); p.bezierCurveTo(516, 282, 552, 280, 566, 290); p.bezierCurveTo(580, 302, 578, 336, 566, 348); p.bezierCurveTo(552, 358, 522, 356, 512, 344); p.bezierCurveTo(504, 332, 506, 312, 512, 300); p.closePath(); return p; })();
  const LEV = [[380, 409], [398, 414], [418, 414], [436, 410]];
  const ANCO = [[378, 410], [390, 442], [408, 472]];
  const PERINEAL = [500, 480];
  const ISCHIOANAL = (() => { const p = new Path2D(); p.moveTo(380, 414); for (const [x, y] of LEV) p.lineTo(x, y + 5); p.lineTo(426, 448); p.lineTo(414, 488); for (let y = 488; y >= 414; y -= 4) p.lineTo(POST_X[y] + 1, y); p.closePath(); return p; })();
  const PUDENDAL = (() => { const p = new Path2D(); p.moveTo(404, 300); p.bezierCurveTo(416, 340, 396, 380, 410, 420); p.bezierCurveTo(424, 452, 470, 482, 520, 494); p.moveTo(412, 432); p.bezierCurveTo(410, 452, 412, 466, 418, 478); return p; })();
  // heat ramp for the pressure cross-sections (cool → amber → white-hot), bucketed
  const HEAT = ["rgba(70,110,190,.55)", "rgba(120,110,170,.65)", "rgba(210,120,80,.75)", "rgba(255,160,60,.85)", "rgba(255,205,110,.95)", "rgba(255,245,215,1)"];
  const BASE = new Map(); // shared anatomy layers
  // skin-toned fill for the buttock and thigh (plate palette, not realistic skin); same stops static and live
  function softGrad(g, thigh) {
    const gr = thigh ? g.createLinearGradient(0, 400, 0, 522) : g.createRadialGradient(300, 380, 20, 290, 400, 250);
    gr.addColorStop(0, thigh ? "#34292b" : "#3b2d2e"); if (!thigh) gr.addColorStop(0.62, "#1f181b"); gr.addColorStop(1, "#1d171a"); return gr;
  }
  // the buttock's rim colour as one solid (gradient edge + fat rim + accent tint [+ bathwater]), for the live band
  function rimColour(accent, water) {
    const n = parseInt((accent.replace("#", "") + "000000").slice(0, 6), 16) || 0, mix = (c, o, a) => c.map((v, i) => v + (o[i] - v) * a);
    let c = mix(mix([31, 24, 27], [240, 205, 140], 0.10), [n >> 16 & 255, n >> 8 & 255, n & 255], 0.06);
    if (water) c = mix(c, [60, 150, 210], 0.17);
    return `rgb(${c.map(Math.round).join(",")})`;
  }
  // the buttock's back + lower contour that ripples when playing (ends pinned: top joint and seat contact)
  const CONTOUR = new Map();
  function cheekContour(surf, bath, lite) {
    const k = `${surf}|${bath ? 1 : 0}|${lite ? 1 : 0}`; let c = CONTOUR.get(k); if (c) return c;
    const air = surf === 0 && !bath, B = air ? 512 : SEAT_Y - 1, sink = surf === 2 ? 6 : surf === 3 ? 4 : 0, x0 = POST_X[262];
    const segs = air ? [[x0, 262], [250, 288, 190, 350, 186, 425], [184, 486, 232, 514, 300, 514], [360, 514, 400, 510, 424, 506]]
                     : [[x0, 262], [250, 288, 190, 350, 186, 425], [184, 480 + sink * 0.5, 212, B, 266 - sink * 3, B], [320, B, 380, B, 424, B]];
    const pts = sampleBez(segs, lite ? 14 : 24);
    // s: arc length from the aperture end (0) back to the top joint (1), so waves can start at the aperture.
    // bot: the seat-contact underside (compressed); w: the back is pinned at the top joint only.
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    const Ltot = cum[cum.length - 1] || 1, yB = pts[pts.length - 1].y;
    pts.forEach((p, i) => { p.f = i / (pts.length - 1); p.s = 1 - cum[i] / Ltot; p.bot = air ? clamp((p.y - 490) / 14, 0, 1) : clamp((p.y - (yB - 20)) / 14, 0, 1); p.w = clamp((1 - p.s) / 0.12, 0, 1); });
    c = { pts, len: Ltot }; CONTOUR.set(k, c); return c;
  }
  const RHO = 1.2, NU = 1.5e-5, CD = 0.6, SLIT_MM = 8, UPMM = 1.24; // UPMM: plate units per mm (aperture scale)
  // physical estimates from the state (see header)
  function physics(st) {
    const ap = Math.max(0.5, st.aperture), A = Math.max(4, ap * SLIT_MM), Q = Math.max(0, st.flow);
    const u = Q * 1000 / A, Dh = 2 * ap * SLIT_MM / (ap + SLIT_MM) / 1000, Re = u * Dh / NU, dp = 0.5 * RHO * (u / CD) * (u / CD) / 1000;
    return { A, u, Re, dp };
  }
  const fmtRe = (re) => re >= 1000 ? `${(re / 1000).toFixed(re >= 1e4 ? 0 : 1)}×10³` : re.toFixed(0);

  // polyline helpers along the tract (subpaths are appended to the current path)
  function tractLine(g, i0, i1, rA, off, side) {
    for (let i = i0; i <= i1; i++) { const a = TRACT[i], r = radius(a.s, rA) + off; i === i0 ? g.moveTo(a.x + side * a.nx * r, a.y + side * a.ny * r) : g.lineTo(a.x + side * a.nx * r, a.y + side * a.ny * r); }
  }
  function tractBand(g, i0, i1, rA, o0, o1, side) {
    tractLine(g, i0, i1, rA, o0, side);
    for (let i = i1; i >= i0; i--) { const a = TRACT[i], r = radius(a.s, rA) + o1; g.lineTo(a.x + side * a.nx * r, a.y + side * a.ny * r); }
    g.closePath();
  }
  // a lens-shaped muscle section hugging the canal wall between s0..s1 (both sides appended)
  function lens(g, s0, s1, rA, gap, th) {
    const i0 = Math.round(s0 * TN), i1 = Math.round(s1 * TN), n = Math.max(1, i1 - i0);
    for (const side of [1, -1]) {
      tractLine(g, i0, i1, rA, gap, side);
      for (let i = i1; i >= i0; i--) { const a = TRACT[i], t = (i - i0) / n, r = radius(a.s, rA) + gap + th * Math.pow(Math.sin(Math.PI * t), 0.7) + 0.4; g.lineTo(a.x + side * a.nx * r, a.y + side * a.ny * r); }
      g.closePath();
    }
  }
  const polyPath = (g, pts) => pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
  // live readout slots: [x, y, align, colour]; order = pressure, aperture, tone, flow
  const valSlots = (lite) => lite
    ? [[730, 179, "left", "#ffa64d"], [730, 464, "left", "#ff6fb5"]]
    : [[730, 181, "left", "#ffa64d"], [730, 466, "left", "#ff6fb5"], [730, 401, "left", "#ff6fb5"], [184, 493, "right", "#9be35a"]];

  class Fig2 {
    constructor(canvas, opts = {}) {
      this.c = canvas; this.g = canvas.getContext("2d");
      this.lite = !!opts.lite; this.bath = this.bathPlate = !!opts.bath;
      // the seat is sticky per plate: idle frames and any later state.surface never change it
      this.surface = Number.isFinite(opts.surface) ? clamp(opts.surface | 0, 0, 4) : null;
      this.title = opts.title || ""; this.subtitle = opts.subtitle || "";
      this.accent = opts.accent || "#5fd0ff";
      this.ovl = Object.assign({ "Sound pressure": true, Airflow: true, Measurements: true, Grid: false }, opts.overlays || {});
      this.fixedFrame = !!window.ORCH_RENDER?.fixedFrame;
      this.random = this.fixedFrame ? rng(7) : () => Math.random();
      this.flowDots = this.makeFlowDots();
      this.plume = []; this.bubbles = []; this.ripples = []; this.splash = []; this.drops = []; this.ghost = [];
      this.maxPlume = this.lite ? 10 : 22; this.maxBubbles = this.lite ? 10 : 30; this.maxRipples = this.lite ? 5 : 10; this.maxDrops = this.lite ? 10 : 28;
      this.rise = 0; this.chop = 0; this.rip = 0; this.ripB = 0; this.ripF0 = 100; this.ripG = null;
      this.spawnAcc = 0; this.last = 0; this.cache = new Map(); this.u = 1;
    }

    // ---------- static layers ----------
    layer(key, surf, bath) {
      const c = this.c, ck = `${c.width}x${c.height}|${key}`;
      let cv = this.cache.get(ck);
      if (cv) return cv;
      if (this.cache.size > 6) this.cache.clear();
      const bk = `${ck}|${this.lite ? 1 : 0}|${this.accent}|${this.ovl.Grid ? 1 : 0}${this.ovl.Measurements ? 1 : 0}`;
      let base = BASE.get(bk);
      if (!base) {
        if (BASE.size > 48) BASE.clear();
        base = document.createElement("canvas"); base.width = c.width; base.height = c.height;
        this.paintStatic(base.getContext("2d"), surf, bath);
        BASE.set(bk, base);
      }
      cv = document.createElement("canvas"); cv.width = c.width; cv.height = c.height;
      const g = cv.getContext("2d"); g.drawImage(base, 0, 0); this.paintTitle(g);
      this.cache.set(ck, cv);
      return cv;
    }
    paintTitle(g) {
      const lite = this.lite, A = this.accent;
      g.setTransform(g.canvas.width / PW, 0, 0, g.canvas.height / PH, 0, 0); g.textAlign = "left"; g.textBaseline = "alphabetic";
      if (lite) { g.fillStyle = "rgba(7,11,14,.72)"; g.fillRect(8, 8, Math.min(PW - 16, 28 + Math.max(measure(g, `600 34px ${MONO}`, this.title), measure(g, `22px ${MONO}`, this.subtitle))), this.subtitle ? 84 : 52); }
      g.fillStyle = A; g.font = `600 ${lite ? 34 : 13}px ${MONO}`;
      g.fillText(this.title || "MIDSAGITTAL SECTION · POSTERIOR TRACT (SCHEMATIC)", 20, lite ? 46 : 26);
      if (this.subtitle) { g.fillStyle = "#8fb6c8"; g.font = `${lite ? 22 : 11}px ${MONO}`; g.fillText(this.subtitle, 20, lite ? 78 : 43); }
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
    paintStatic(g, surf, bath) {
      const lite = this.lite, sx = g.canvas.width / PW, sy = g.canvas.height / PH, u = Math.max(1, 0.8 / Math.min(sx, sy));
      const A = this.accent, R = rng(7);
      g.setTransform(sx, 0, 0, sy, 0, 0); g.lineCap = "round"; g.lineJoin = "round";
      const bg = g.createRadialGradient(480, 260, 60, 480, 270, 620); bg.addColorStop(0, "#0d151a"); bg.addColorStop(1, "#070b0e");
      g.fillStyle = bg; g.fillRect(0, 0, PW, PH);
      if (this.ovl.Grid) { g.strokeStyle = "rgba(127,214,255,.07)"; g.lineWidth = u; g.beginPath(); for (let x = 0; x < PW; x += 32) { g.moveTo(x, 0); g.lineTo(x, PH); } for (let y = 0; y < PH; y += 32) { g.moveTo(0, y); g.lineTo(PW, y); } g.stroke(); }
      const cheek = cheekPaths(surf, bath);
      if (bath) this.paintTub(g, u); else this.paintSeat(g, surf, u, R);
      // thigh resting along the seat: solid, skin + subcutaneous fat like the body (drawn under the section)
      g.fillStyle = softGrad(g, true); g.fill(cheek.thigh); g.fillStyle = hexA(A, 0.06); g.fill(cheek.thigh);
      g.save(); g.clip(cheek.thigh); g.strokeStyle = "rgba(240,205,140,.10)"; g.lineWidth = 20; g.stroke(cheek.under);
      if (!lite) { g.strokeStyle = "rgba(230,140,150,.14)"; g.lineWidth = 0.6; g.beginPath(); for (let y = 418; y < 520; y += 9) { g.moveTo(560, y); g.bezierCurveTo(700, y - 3, 820, y + 2, PW, y); } g.stroke(); g.fillStyle = "rgba(240,205,140,.22)"; for (let k = 0; k < 220; k++) { const x = 600 + R() * 360; g.fillRect(x, 406 + R() * 9 + (x - 600) * 0.012, 1, 1); } }
      g.restore();
      if (!lite) { g.strokeStyle = hexA(A, 0.10); g.lineWidth = 7; g.stroke(cheek.under); }
      g.strokeStyle = A; g.lineWidth = 2.6 * u; g.stroke(cheek.under);
      // body section: opaque soft tissue
      const bodyG = g.createLinearGradient(0, 0, 0, PH); bodyG.addColorStop(0, "#111b21"); bodyG.addColorStop(1, "#0e171c");
      g.fillStyle = bodyG; g.fill(BODY);
      // skin + subcutaneous fat: an inner band along the skin (clip + wide stroke), stippled on the full plate
      g.save(); g.clip(BODY);
      g.strokeStyle = "rgba(240,205,140,.075)"; g.lineWidth = 22;
      for (const s of [POST, PERI, ANT]) { g.beginPath(); bez(g, s); g.stroke(); }
      if (!lite) {
        g.fillStyle = "rgba(240,205,140,.30)";
        for (const [pts, sg] of SKIN) for (let k = 0; k < pts.length * 4; k++) { const p = pts[(R() * pts.length) | 0], d = (1.5 + R() * 9) * sg; g.fillRect(p.x + p.nx * d, p.y + p.ny * d, 1.1, 1.1); }
        g.strokeStyle = "rgba(240,205,140,.22)"; g.lineWidth = 0.6; g.beginPath();
        for (const [pts, sg] of SKIN) pts.forEach((p, i) => { const x = p.x + p.nx * 11 * sg, y = p.y + p.ny * 11 * sg; i ? g.lineTo(x, y) : g.moveTo(x, y); });
        g.stroke();
        g.fillStyle = "rgba(160,200,220,.05)"; for (let i = 0; i < 700; i++) g.fillRect(320 + R() * 640, R() * 520, 1.2, 1.2);
      }
      g.restore();
      // pelvic bone beyond the plane (dashed), pubic symphysis and bladder (anterior)
      if (!lite) {
        g.setLineDash([5, 4]); g.strokeStyle = "rgba(169,191,202,.30)"; g.lineWidth = 0.9; g.stroke(PELVIS);
        g.beginPath(); g.arc(ACETAB[0], ACETAB[1], ACETAB[2], 0, Math.PI * 2); g.stroke();
        g.beginPath(); g.ellipse(...OBTUR, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
        g.fillStyle = "rgba(150,190,230,.06)"; g.fill(BLADDER); g.strokeStyle = "rgba(150,190,230,.55)"; g.lineWidth = 1.1; g.stroke(BLADDER);
        g.save(); g.clip(BLADDER); g.strokeStyle = "rgba(150,190,230,.16)"; g.lineWidth = 0.6; g.beginPath(); for (let k = 0; k < 5; k++) { g.moveTo(500, 292 + k * 14); g.bezierCurveTo(520, 286 + k * 14, 550, 298 + k * 14, 582, 290 + k * 14); } g.stroke(); g.restore();
      }
      { const [x, y, rx, ry, rot] = SYMPH; g.fillStyle = "rgba(190,210,220,.10)"; g.strokeStyle = "#a9bfca"; g.lineWidth = 1.2 * u; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); g.fill(); g.stroke();
        if (!lite) { g.strokeStyle = "rgba(169,191,202,.5)"; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x - ry * Math.sin(rot), y - ry * Math.cos(rot) * 0.95); g.lineTo(x + ry * Math.sin(rot), y + ry * Math.cos(rot) * 0.95); g.stroke(); } }
      // buttock (gluteal mass, lateral): a solid volume — skin-toned fill, subtle fibre direction, fat rim, solid outline
      g.fillStyle = softGrad(g, false); g.fill(cheek.fill); g.fillStyle = hexA(A, 0.06); g.fill(cheek.fill);
      g.save(); g.clip(cheek.fill);
      g.strokeStyle = "rgba(230,140,150,.16)"; g.lineWidth = (lite ? 1 : 0.7) * u; g.beginPath();
      for (let k = -30; k < 40; k += lite ? 3 : 1) { const x0 = 120 + k * 9, y0 = 200; g.moveTo(x0, y0); g.bezierCurveTo(x0 + 90, y0 + 50, x0 + 200, y0 + 150, x0 + 300, y0 + 330); }
      g.stroke();
      g.strokeStyle = "rgba(240,205,140,.10)"; g.lineWidth = 20; g.stroke(cheek.line);
      if (!lite) { g.fillStyle = "rgba(240,205,140,.18)"; for (let k = 0; k < 300; k++) { const a = R() * Math.PI * 2, rr = Math.sqrt(R()); g.fillRect(280 + Math.cos(a) * 100 * rr, 410 + Math.sin(a) * 110 * rr, 1, 1); } }
      g.restore();
      if (!lite) { g.strokeStyle = hexA(A, 0.10); g.lineWidth = 7; g.stroke(cheek.line); }
      g.strokeStyle = A; g.lineWidth = 2.6 * u; g.stroke(cheek.line);
      // bathwater over the submerged cheek, never inside the section plane
      if (bath) {
        g.save(); const wr = new Path2D(); const wTop = lite ? WATER_Y - 1 : WATER_Y + 5; wr.moveTo(TUB_X, wTop); wr.lineTo(PW, wTop); wr.lineTo(PW, 525); wr.lineTo(150, 525); wr.bezierCurveTo(78, 525, TUB_X, 505, TUB_X, 450); wr.closePath();
        g.clip(wr); const w = new Path2D(wr); w.addPath(BODY); g.fillStyle = "rgba(60,150,210,.17)"; g.fill(w, "evenodd");
        g.strokeStyle = "rgba(127,200,255,.07)"; g.lineWidth = u; g.beginPath(); for (let y = WATER_Y + 22; y < 525; y += 18) { g.moveTo(TUB_X, y); g.lineTo(PW, y); } g.stroke();
        g.restore();
      }
      // ischioanal fossa fat
      g.fillStyle = "rgba(240,205,140,.06)"; g.fill(ISCHIOANAL);
      if (!lite) { g.save(); g.clip(ISCHIOANAL); g.fillStyle = "rgba(240,205,140,.34)"; for (let k = 0; k < 300; k++) g.fillRect(350 + R() * 90, 405 + R() * 90, 1.2, 1.2); g.strokeStyle = "rgba(240,205,140,.16)"; g.lineWidth = 0.5; g.beginPath(); for (let k = 0; k < 10; k++) { const x = 370 + R() * 50, y = 420 + R() * 60, r = 4 + R() * 5; g.moveTo(x + r, y); g.arc(x, y, r, 0, Math.PI * 2); } g.stroke(); g.restore(); }
      this.paintSpine(g, u, R);
      // anococcygeal ligament (fibrous band), levator ani plate, puborectalis
      if (!lite) { g.strokeStyle = "rgba(200,215,225,.45)"; g.lineWidth = 0.7; for (const o of [-2, 0, 2]) { g.beginPath(); polyPath(g, ANCO.map(([x, y]) => [x + o, y])); g.stroke(); } }
      { const lev = new Path2D(); LEV.forEach(([x, y], i) => { const w = 5.5 - i * 0.6; i ? lev.lineTo(x + w, y - w * 0.4) : lev.moveTo(x + w, y - w * 0.4); }); for (let i = LEV.length - 1; i >= 0; i--) { const [x, y] = LEV[i], w = 5.5 - i * 0.6; lev.lineTo(x - w, y + w * 0.4); } lev.closePath();
        g.fillStyle = "rgba(255,111,181,.16)"; g.fill(lev); g.strokeStyle = "rgba(255,111,181,.65)"; g.lineWidth = 1 * u; g.stroke(lev);
        if (!lite) { g.strokeStyle = "rgba(255,180,215,.35)"; g.lineWidth = 0.5; g.beginPath(); polyPath(g, LEV.map(([x, y]) => [x + 1.5, y])); polyPath(g, LEV.map(([x, y]) => [x - 1.5, y])); g.stroke(); } }
      { const a = at(0.77), r = radius(0.77, 10) + 22, cx = a.x + a.nx * r, cy = a.y + a.ny * r;
        g.fillStyle = "rgba(255,111,181,.2)"; g.strokeStyle = "rgba(255,111,181,.75)"; g.lineWidth = 1.1 * u;
        g.beginPath(); g.ellipse(cx, cy, 14, 9.5, Math.atan2(a.ny, a.nx), 0, Math.PI * 2); g.fill(); g.stroke();
        if (!lite) { g.strokeStyle = "rgba(255,180,215,.35)"; g.lineWidth = 0.6; g.beginPath(); for (let k = -2; k <= 2; k++) { g.moveTo(cx - 8 * a.ny + k * 3.6 * a.nx, cy + 8 * a.nx + k * 3.6 * a.ny); g.lineTo(cx + 8 * a.ny + k * 3.6 * a.nx, cy - 8 * a.nx + k * 3.6 * a.ny); } g.stroke(); }
        this.pr = [cx, cy]; }
      // perineal body
      if (!lite) { g.fillStyle = "rgba(200,180,230,.14)"; g.strokeStyle = "rgba(200,180,230,.7)"; g.lineWidth = 0.9; g.beginPath(); g.ellipse(PERINEAL[0], PERINEAL[1], 13, 8, -0.35, 0, Math.PI * 2); g.fill(); g.stroke(); g.beginPath(); for (let k = -1; k <= 1; k++) { g.moveTo(PERINEAL[0] - 9, PERINEAL[1] + k * 3 + 3); g.lineTo(PERINEAL[0] + 9, PERINEAL[1] + k * 3 - 3); } g.stroke(); }
      // pudendal nerve (dotted, beyond the plane) with its inferior rectal branch
      if (!lite) { g.setLineDash([1.2, 3]); g.strokeStyle = "rgba(245,225,122,.8)"; g.lineWidth = 1.2; g.stroke(PUDENDAL); g.setLineDash([]); }
      // rectum in layers + transverse folds + a dim measurement grid
      this.paintRectum(g, u, 0, SPLIT + 1, 24, false);
      // silhouette — heavy line; a wide faint under-stroke stands in for glow (no blur)
      for (const [w, a] of lite ? [[2.6, 1]] : [[7, 0.10], [2.6, 1]]) {
        g.strokeStyle = a < 1 ? hexA(A, a) : A; g.lineWidth = w * u;
        for (const s of [POST, PERI, ANT]) { g.beginPath(); bez(g, s); g.stroke(); }
      }
      this.paintLabels(g, surf, bath, u);
      { const cap = this.bathPlate ? "BATHTUB" : SEAT[surf], fs = lite ? 34 : 11, w = measure(g, `700 ${fs}px ${MONO}`, cap), y = lite ? 512 : 514;
        g.fillStyle = "rgba(7,11,14,.78)"; g.fillRect(PW - 24 - w - (lite ? 10 : 5), y - fs - (lite ? 2 : 1), w + (lite ? 20 : 10), fs + (lite ? 8 : 5));
        g.fillStyle = SEAT_COL[bath ? 4 : surf]; g.font = `700 ${fs}px ${MONO}`; g.textAlign = "right"; g.fillText(cap, PW - 24, y); g.textAlign = "left"; }
      g.strokeStyle = hexA(A, lite ? 0.35 : 0.22); g.lineWidth = u; g.strokeRect(5, 5, PW - 10, PH - 10);
      g.beginPath(); for (const [x, y, dx, dy] of [[5, 5, 1, 1], [PW - 5, 5, -1, 1], [5, PH - 5, 1, -1], [PW - 5, PH - 5, -1, -1]]) { g.moveTo(x + dx * 18, y); g.lineTo(x, y); g.lineTo(x, y + dy * 18); } g.lineWidth = 2.4 * u; g.strokeStyle = A; g.stroke();
      if (!lite) { g.fillStyle = "#58798a"; g.font = `10px ${MONO}`; g.textAlign = "left"; g.fillText("FIG. 2", 20, PH - 14); }
    }
    paintSpine(g, u, R) {
      const lite = this.lite, bone = "#a9bfca", boneF = "rgba(190,210,220,.10)";
      // lumbar bodies (L2 partly) with endplates, discs (annulus + nucleus), posterior elements and canal
      const quad = (q) => { const p = new Path2D(); p.moveTo(q[0][0] + 3, q[0][1]); p.lineTo(q[1][0] - 3, q[1][1]); p.quadraticCurveTo(q[1][0], q[1][1], q[1][0] + 0.5, q[1][1] + 3); p.quadraticCurveTo((q[1][0] + q[2][0]) / 2 - 3, (q[1][1] + q[2][1]) / 2, q[2][0] + 0.5, q[2][1] - 3); p.quadraticCurveTo(q[2][0], q[2][1], q[2][0] - 3, q[2][1]); p.lineTo(q[3][0] + 3, q[3][1]); p.quadraticCurveTo(q[3][0], q[3][1], q[3][0], q[3][1] - 3); p.lineTo(q[0][0], q[0][1] + 3); p.quadraticCurveTo(q[0][0], q[0][1], q[0][0] + 3, q[0][1]); p.closePath(); return p; };
      for (let i = 0; i < LUMBAR.length; i++) {
        const { n, q } = LUMBAR[i], body = quad(q), bx = (q[0][0] + q[3][0]) / 2, top = q[0][1], bot = q[3][1], my = (top + bot) / 2;
        g.fillStyle = boneF; g.fill(body);
        if (!lite) { g.save(); g.clip(body); g.fillStyle = "rgba(200,220,230,.22)"; for (let k = 0; k < 70; k++) g.fillRect(q[0][0] + R() * 52, top + R() * (bot - top + 8), 1.2, 1.2); g.restore(); }
        g.strokeStyle = bone; g.lineWidth = 1.4 * u; g.stroke(body);
        // pedicle → lamina → spinous process, pointing back and slightly down
        const tipX = bx - 80, tipY = my + 8, post = new Path2D();
        post.moveTo(bx - 14, top + 9); post.lineTo(bx - 34, top + 10); post.quadraticCurveTo(tipX + 26, tipY - 9, tipX + 4, tipY - 5); post.quadraticCurveTo(tipX - 3, tipY - 1, tipX + 2, tipY + 4); post.quadraticCurveTo(tipX + 26, tipY + 4, bx - 34, bot - 8); post.lineTo(bx - 14, bot - 8); post.closePath();
        g.fillStyle = boneF; g.fill(post); g.lineWidth = 1.1 * u; g.stroke(post);
        if (!lite) { g.strokeStyle = "rgba(169,191,202,.45)"; g.lineWidth = 0.6; g.beginPath(); g.moveTo(q[0][0] + 3, q[0][1] + 2.5); g.lineTo(q[1][0] - 3, q[1][1] + 2.5); g.moveTo(q[3][0] + 3, q[3][1] - 2.5); g.lineTo(q[2][0] - 3, q[2][1] - 2.5); g.stroke(); if (n !== "L2") { g.fillStyle = "#6f8f9e"; g.font = `9px ${MONO}`; g.textAlign = "center"; g.fillText(n, (q[0][0] + q[1][0]) / 2 + 2, my + 3); g.textAlign = "left"; } }
        // disc below: wedge between this body's inferior endplate and the next superior endplate (or S1)
        const nx = i + 1 < LUMBAR.length ? LUMBAR[i + 1].q : [S1_TOP[0], S1_TOP[1]], lo = [nx[0], nx[1]];
        const disc = new Path2D(); disc.moveTo(q[3][0] + 2, q[3][1] + 1); disc.lineTo(q[2][0] - 1, q[2][1] + 1); disc.quadraticCurveTo(q[2][0] + 4, (q[2][1] + lo[1][1]) / 2, lo[1][0] - 1, lo[1][1] - 1); disc.lineTo(lo[0][0] + 2, lo[0][1] - 1); disc.quadraticCurveTo(q[3][0] - 3, (q[3][1] + lo[0][1]) / 2, q[3][0] + 2, q[3][1] + 1); disc.closePath();
        g.fillStyle = "rgba(140,190,220,.13)"; g.fill(disc); g.strokeStyle = "rgba(140,190,220,.7)"; g.lineWidth = 0.9 * u; g.stroke(disc);
        if (!lite) { const cx = (q[3][0] + q[2][0] + lo[0][0] + lo[1][0]) / 4 - 3, cy = (q[3][1] + q[2][1] + lo[0][1] + lo[1][1]) / 4, ang = Math.atan2(q[2][1] - q[3][1], q[2][0] - q[3][0]); g.fillStyle = "rgba(170,215,240,.35)"; g.beginPath(); g.ellipse(cx, cy, 9, 3, ang, 0, Math.PI * 2); g.fill(); }
      }
      // cauda equina in the spinal canal, continuing into the sacral canal
      if (!lite) { g.strokeStyle = "rgba(245,225,122,.35)"; g.lineWidth = 0.6; g.beginPath(); for (const o of [-1.5, 1.5]) { g.moveTo(406 + o, -5); g.bezierCurveTo(398 + o, 60, 392 + o, 140, 392 + o, 190); g.bezierCurveTo(380 + o, 240, 362 + o, 300, 358 + o, 340); } g.stroke(); }
      // sacrum: S1 body + fused segments, concave forward, promontory jutting forward
      const p = new Path2D(); p.moveTo(SD[0].x, SD[0].y); p.lineTo(384, 186); p.lineTo(S1_TOP[0][0], S1_TOP[0][1]); p.lineTo(S1_TOP[1][0], S1_TOP[1][1]);
      for (const q of SA) p.lineTo(q.x, q.y);
      for (let i = SD.length - 1; i >= 0; i--) p.lineTo(SD[i].x, SD[i].y);
      p.closePath();
      g.fillStyle = "rgba(190,210,220,.10)"; g.fill(p);
      if (!lite) { g.save(); g.clip(p); g.fillStyle = "rgba(200,220,230,.22)"; for (let i = 0; i < 240; i++) g.fillRect(340 + R() * 120, 186 + R() * 170, 1.3, 1.3); g.restore(); }
      g.strokeStyle = bone; g.lineWidth = 1.5 * u; g.stroke(p);
      g.lineWidth = (lite ? 1 : 0.8) * u; g.strokeStyle = "rgba(169,191,202,.55)"; g.beginPath();
      for (const f of [0.2, 0.4, 0.6, 0.8]) { const [a, d] = sacAt(f); g.moveTo(a.x, a.y); g.lineTo(a.x + (d.x - a.x) * 0.62, a.y + (d.y - a.y) * 0.62); }
      g.stroke();
      if (!lite) {
        // sacral canal (dashed) and anterior foramina (beyond the plane)
        g.setLineDash([3, 3]); g.beginPath(); SA.forEach((a, i) => { const d = SD[i], x = a.x + (d.x - a.x) * 0.68, y = a.y + (d.y - a.y) * 0.68; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); g.setLineDash([]);
        g.fillStyle = "#0b1216"; g.strokeStyle = "rgba(169,191,202,.8)"; g.lineWidth = 0.8;
        for (const f of [0.1, 0.3, 0.5, 0.7]) { const [a, d] = sacAt(f), x = a.x + (d.x - a.x) * 0.3, y = a.y + (d.y - a.y) * 0.3; g.beginPath(); g.ellipse(x, y, 3.2 - f * 1.5, 5 - f * 2, Math.atan2(d.y - a.y, d.x - a.x), 0, Math.PI * 2); g.fill(); g.stroke(); }
      }
      for (const [x, y, r] of COCCYX) { g.beginPath(); g.ellipse(x, y, r * 1.15, r * 0.75, 1.05, 0, Math.PI * 2); g.fillStyle = "rgba(190,210,220,.12)"; g.fill(); g.lineWidth = 1.2 * u; g.strokeStyle = bone; g.stroke(); }
    }
    // tract wall between indices i0..i1. Static rectum: mucosa | submucosa | circular | longitudinal muscle.
    // Live canal (live = true): the same layers, simplified, at the current aperture radius.
    paintRectum(g, u, i0, i1, rA, live) {
      const lite = this.lite, W = 10;
      g.beginPath(); tractBand(g, i0, i1, rA, 0, 0, 1); // (empty) — lumen tint below
      g.beginPath(); tractLine(g, i0, i1, rA, 0, 1); for (let i = i1; i >= i0; i--) { const a = TRACT[i], r = radius(a.s, rA); g.lineTo(a.x - a.nx * r, a.y - a.ny * r); } g.closePath();
      g.fillStyle = "rgba(255,166,77,.05)"; g.fill();
      if (lite) {
        g.beginPath(); tractBand(g, i0, i1, rA, 0, W, 1); tractBand(g, i0, i1, rA, 0, W, -1); g.fillStyle = "rgba(255,150,70,.12)"; g.fill();
      } else {
        g.beginPath(); tractBand(g, i0, i1, rA, 0, 3.5, 1); tractBand(g, i0, i1, rA, 0, 3.5, -1); g.fillStyle = "rgba(255,210,170,.10)"; g.fill();
        g.beginPath(); tractBand(g, i0, i1, rA, 3.5, 7, 1); tractBand(g, i0, i1, rA, 3.5, 7, -1); g.fillStyle = "rgba(255,150,70,.16)"; g.fill();
        g.beginPath(); tractBand(g, i0, i1, rA, 7, W, 1); tractBand(g, i0, i1, rA, 7, W, -1); g.fillStyle = "rgba(255,150,70,.08)"; g.fill();
      }
      // circular-fibre hatching (transverse ticks in the circular layer)
      const step = lite ? (live ? 6 : 4) : 2;
      g.strokeStyle = "rgba(255,166,77,.38)"; g.lineWidth = (lite ? 0.8 : 0.6) * u; g.beginPath();
      for (const side of [1, -1]) for (let i = i0 + 1; i <= i1; i += step) { const a = TRACT[i], r = radius(a.s, rA); const r0 = lite ? r + 2 : r + 3.8, r1 = lite ? r + W - 1 : r + 6.8; g.moveTo(a.x + side * a.nx * r0, a.y + side * a.ny * r0); g.lineTo(a.x + side * a.nx * r1 + a.ny * 1.5, a.y + side * a.ny * r1 - a.nx * 1.5); }
      g.stroke();
      if (!lite) {
        g.strokeStyle = "rgba(255,166,77,.35)"; g.lineWidth = 0.5; g.setLineDash([1.5, 2.5]); g.beginPath(); tractLine(g, i0, i1, rA, 1.7, 1); tractLine(g, i0, i1, rA, 1.7, -1); g.stroke(); g.setLineDash([]);
        g.strokeStyle = "rgba(255,166,77,.30)"; g.beginPath(); tractLine(g, i0, i1, rA, 8.5, 1); tractLine(g, i0, i1, rA, 8.5, -1); g.stroke();
      }
      g.strokeStyle = "rgba(255,166,77,.55)"; g.lineWidth = u; g.beginPath(); tractLine(g, i0, i1, rA, W, 1); tractLine(g, i0, i1, rA, W, -1); g.stroke();
      g.strokeStyle = "#ffa64d"; g.lineWidth = 2 * u; g.beginPath(); tractLine(g, i0, i1, rA, 0, 1); tractLine(g, i0, i1, rA, 0, -1); g.stroke();
      if (live) return;
      for (const [s, side, d] of [[0.24, -1, 0.3], [0.42, 1, 0.34], [0.6, -1, 0.28]]) {
        const a = at(s), b0 = at(s - 0.025), b1 = at(s + 0.025), r = radius(s, 24), r0 = radius(b0.s, 24), r1 = radius(b1.s, 24);
        const tx = a.x + side * a.nx * r * (1 - d), ty = a.y + side * a.ny * r * (1 - d), mx = a.x + side * a.nx * r * (1 - d * 0.4), my = a.y + side * a.ny * r * (1 - d * 0.4);
        g.beginPath(); g.moveTo(b0.x + side * b0.nx * r0, b0.y + side * b0.ny * r0);
        g.quadraticCurveTo(mx - a.ny * 5, my + a.nx * 5, tx, ty); g.quadraticCurveTo(mx + a.ny * 2, my - a.nx * 2, b1.x + side * b1.nx * r1, b1.y + side * b1.ny * r1);
        g.fillStyle = "rgba(255,150,70,.16)"; g.fill(); g.strokeStyle = "#ffa64d"; g.lineWidth = 1.3 * u; g.stroke();
      }
      if (!lite) { g.strokeStyle = "rgba(127,169,189,.10)"; g.lineWidth = 0.6; g.beginPath(); for (let i = i0 + 3; i < i1; i += 6) { const a = TRACT[i], r = radius(a.s, rA) - 1; g.moveTo(a.x + a.nx * r, a.y + a.ny * r); g.lineTo(a.x - a.nx * r, a.y - a.ny * r); } g.stroke(); }
    }
    paintSeat(g, surf, u, R) {
      const lite = this.lite, col = SEAT_COL[surf];
      g.lineWidth = u;
      if (surf === 0) { // datum line with ground hatching
        g.strokeStyle = "rgba(127,214,255,.35)"; g.setLineDash([2 * u, 6 * u]); g.beginPath(); g.moveTo(80, 530); g.lineTo(940, 530); g.stroke(); g.setLineDash([]);
        g.strokeStyle = "rgba(127,214,255,.16)"; g.beginPath(); for (let x = 90; x < 940; x += 24) { g.moveTo(x, 532); g.lineTo(x - 7, 539); } g.stroke();
        return;
      }
      if (surf === 1) { // oak pew: plank in section with grain, and the backrest
        const plank = new Path2D(); plank.moveTo(70, SEAT_Y); plank.lineTo(PW, SEAT_Y); plank.lineTo(PW, PH); plank.lineTo(70, PH); plank.closePath();
        const back = new Path2D(); back.moveTo(128, 300); back.quadraticCurveTo(128, 292, 136, 292); back.lineTo(150, 292); back.quadraticCurveTo(158, 292, 156, 300); back.lineTo(150, SEAT_Y); back.lineTo(132, SEAT_Y); back.closePath();
        for (const p of [plank, back]) { g.fillStyle = "rgba(201,154,107,.20)"; g.fill(p); }
        g.save(); g.clip(plank); g.strokeStyle = "rgba(201,154,107,.45)"; g.lineWidth = 0.8 * u; g.beginPath();
        for (let k = 0; k < (lite ? 2 : 4); k++) { const y = SEAT_Y + 4 + k * 4; g.moveTo(70, y); for (let x = 70; x <= PW; x += 40) g.quadraticCurveTo(x + 20, y + (R() - 0.5) * 3, x + 40, y); }
        g.stroke(); if (!lite) { g.beginPath(); g.ellipse(700, 531, 10, 3, 0, 0, Math.PI * 2); g.stroke(); } g.restore();
        if (!lite) { g.save(); g.clip(back); g.strokeStyle = "rgba(201,154,107,.4)"; g.lineWidth = 0.7; g.beginPath(); for (const x of [138, 144]) { g.moveTo(x, 296); g.bezierCurveTo(x + 3, 380, x - 3, 450, x, SEAT_Y); } g.stroke(); g.restore(); }
        g.strokeStyle = col; g.lineWidth = 2.6 * u; g.beginPath(); g.moveTo(70, SEAT_Y); g.lineTo(PW, SEAT_Y); g.stroke(); g.lineWidth = 1.6 * u; g.stroke(back);
        return;
      }
      if (surf === 2) { // Chesterfield: cushion sinks under the body; buttoned and piped, with a rolled back
        const top = (p) => { p.moveTo(0, 500); p.bezierCurveTo(140, 500, 190, SEAT_Y + 1, 300, SEAT_Y + 1); p.lineTo(PW, SEAT_Y + 1); };
        const cush = new Path2D(); top(cush); cush.lineTo(PW, PH); cush.lineTo(0, PH); cush.closePath();
        const back = new Path2D(); back.moveTo(60, 500); back.lineTo(64, 330); back.bezierCurveTo(64, 300, 120, 300, 120, 330); back.bezierCurveTo(118, 400, 140, 470, 168, 506); back.closePath();
        for (const p of [cush, back]) { g.fillStyle = "rgba(168,112,90,.22)"; g.fill(p); }
        g.strokeStyle = "rgba(168,112,90,.55)"; g.lineWidth = 0.8 * u; g.beginPath();
        for (const [x, y] of [[60, 524], [150, 532], [700, 533], [860, 533], [88, 360], [104, 430]]) { g.moveTo(x - 14, y - 6); g.lineTo(x, y); g.lineTo(x + 14, y - 6); g.moveTo(x - 14, y + 6); g.lineTo(x, y); g.lineTo(x + 14, y + 6); }
        g.stroke(); g.fillStyle = col; for (const [x, y] of [[60, 524], [150, 532], [700, 533], [860, 533], [88, 360], [104, 430]]) { g.beginPath(); g.arc(x, y, 2.4 * Math.max(1, u * 0.6), 0, Math.PI * 2); g.fill(); }
        g.strokeStyle = col; g.lineWidth = 2.6 * u; g.beginPath(); top(g); g.stroke(); g.lineWidth = 1.6 * u; g.stroke(back);
        if (!lite) { g.save(); g.translate(0, 5); g.setLineDash([3, 3]); g.lineWidth = 0.7; g.strokeStyle = "rgba(220,170,140,.5)"; g.beginPath(); top(g); g.stroke(); g.restore(); }
        return;
      }
      // mesh office chair: sagging mesh between frame tubes, cross-hatched; lumbar backrest
      const sag = (p) => { p.moveTo(118, 512); p.bezierCurveTo(200, 514, 250, SEAT_Y + 1, 320, SEAT_Y + 1); p.lineTo(860, SEAT_Y + 1); p.bezierCurveTo(880, SEAT_Y + 1, 895, 518, 904, 512); };
      const band = new Path2D(); sag(band); band.lineTo(904, 520); band.bezierCurveTo(895, 526, 880, SEAT_Y + 9, 860, SEAT_Y + 9); band.lineTo(320, SEAT_Y + 9); band.bezierCurveTo(250, SEAT_Y + 9, 200, 522, 118, 520); band.closePath();
      const backP = (p) => { p.moveTo(150, 500); p.bezierCurveTo(176, 450, 186, 400, 168, 300); };
      g.save(); g.clip(band); g.strokeStyle = "rgba(232,226,208,.32)"; g.lineWidth = 0.7 * u; g.beginPath(); for (let x = 100; x < PW; x += lite ? 12 : 7) { g.moveTo(x, 505); g.lineTo(x + 30, 540); g.moveTo(x + 30, 505); g.lineTo(x, 540); } g.stroke(); g.restore();
      g.strokeStyle = col; g.lineWidth = 2 * u; g.beginPath(); sag(g); g.stroke();
      g.lineWidth = 1.4 * u; g.beginPath(); backP(g); g.stroke(); g.save(); g.translate(-10, 0); g.strokeStyle = "rgba(232,226,208,.4)"; g.lineWidth = u; g.beginPath(); backP(g); g.stroke(); g.restore();
      if (!lite) { g.strokeStyle = "rgba(232,226,208,.25)"; g.lineWidth = 0.6; g.beginPath(); for (let k = 0; k < 9; k++) { const y = 312 + k * 22; g.moveTo(166 - 10 - (y - 300) * 0.02, y); g.lineTo(170 + (k % 3), y + 3); } g.stroke(); }
      g.fillStyle = "#0a0f13"; for (const [x, y] of [[118, 516], [904, 516]]) { g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill(); g.lineWidth = 1.6 * u; g.strokeStyle = col; g.stroke(); }
    }
    paintTub(g, u) {
      const lite = this.lite, inner = new Path2D();
      inner.moveTo(PW, 525); inner.lineTo(150, 525); inner.bezierCurveTo(78, 525, TUB_X, 505, TUB_X, 450); inner.lineTo(TUB_X, 300);
      const shell = new Path2D(inner); shell.arc(TUB_X - 8, 300, 8, 0, Math.PI, true); shell.lineTo(TUB_X - 16, 460); shell.bezierCurveTo(TUB_X - 16, 520, 80, PH, 150, PH); shell.lineTo(PW, PH); shell.closePath();
      g.fillStyle = "rgba(220,238,246,.10)"; g.fill(shell);
      if (!lite) { g.save(); g.clip(shell); g.strokeStyle = "rgba(220,238,246,.14)"; g.lineWidth = 0.6; g.beginPath(); for (let k = -200; k < PW; k += 8) { g.moveTo(k, PH); g.lineTo(k + 60, PH - 60); } g.stroke(); g.restore(); }
      g.strokeStyle = "#cfe3ea"; g.lineWidth = 2.2 * u; g.stroke(inner);
      g.lineWidth = 1.2 * u; g.strokeStyle = "rgba(207,227,234,.6)"; g.stroke(shell);
    }
    paintLabels(g, surf, bath, u) {
      const lite = this.lite, ov = this.ovl.Measurements;
      const lead = (x1, y1, x2, y2, col, cap, more) => { // anchor dot(s) → elbow → shelf; caption above the shelf
        const dir = x2 > x1 ? 1 : -1;
        g.strokeStyle = col; g.fillStyle = col; g.lineWidth = (lite ? 1.4 : 0.8) * u;
        g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.lineTo(x2 + dir * 26, y2); for (const [mx, my] of more || []) { g.moveTo(mx, my); g.lineTo(x2, y2); } g.stroke();
        g.beginPath(); for (const [ax, ay] of [[x1, y1], ...(more || [])]) { g.moveTo(ax + (lite ? 5 : 2.4), ay); g.arc(ax, ay, lite ? 5 : 2.4, 0, Math.PI * 2); } g.fill();
        if (cap && !lite) { g.textAlign = dir > 0 ? "left" : "right"; g.font = `9px ${MONO}`; g.fillStyle = "#7fa3b4"; g.fillText(cap, x2 + dir * 30, y2 - 5); g.textAlign = "left"; }
      };
      const amp = at(0.45), end = TRACT[TN], wall = (s, side, extra) => { const a = at(s), r = radius(s, 8) + extra; return [a.x + side * a.nx * r, a.y + side * a.ny * r]; };
      if (ov) {
        lead(amp.x, amp.y, 700, 170, "#ffa64d", "INTRARECTAL PRESSURE");
        lead(end.x, end.y, 700, 455, "#ff6fb5", "APERTURE");
        if (!lite) {
          lead(...wall(0.87, -1, 6), 700, 390, "#ff6fb5", "INT. SPHINCTER (IAS) · TONE");
          lead(end.x - 10, end.y + 10, 214, 482, "#9be35a", "FLOW");
          // physics block (values drawn live)
          g.fillStyle = "rgba(7,11,14,.6)"; g.fillRect(14, 52, 252, 80); g.strokeStyle = hexA(this.accent, 0.3); g.lineWidth = 0.8; g.strokeRect(14, 52, 252, 80);
          g.font = `9px ${MONO}`; g.fillStyle = "#7fa3b4";
          [["Δp VALVE  ½ρ(u/Cd)²", 68], ["u OUTLET  Q / A", 83], ["Re  u·Dh / ν", 98], ["f0  VALVE FLUTTER", 113]].forEach(([t, y]) => g.fillText(t, 22, y));
          g.fillStyle = "#58798a"; g.font = `7.5px ${MONO}`; g.fillText("A ≈ aperture × 8 mm slit · ρ 1.2 · ν 1.5e-5 · Cd 0.6", 22, 126);
        } else {
          g.textAlign = "right"; g.font = `17px ${MONO}`; g.fillStyle = "#6f97a9";
          g.fillText("u", 760, 232); g.fillText("Re", 760, 262); g.fillText("Δp", 760, 292); g.textAlign = "left";
        }
        g.textAlign = "right"; g.fillStyle = "#8a7a4a"; g.font = `${lite ? 17 : 9}px ${MONO}`; if (!lite) g.fillText("f0", PW - 20, 50); g.textAlign = "left";
      }
      if (lite) return;
      const grey = "rgba(143,182,200,.85)", rose = "rgba(255,140,190,.85)", fat = "rgba(240,205,140,.8)";
      // left column
      const [sa, sd] = sacAt(0.35), [fa, fd] = sacAt(0.5), L4 = LUMBAR[2].q;
      lead((L4[0][0] + L4[3][0]) / 2 - 60, (L4[0][1] + L4[3][1]) / 2 + 2, 214, 152, grey, "L4–L5 · LUMBAR LORDOSIS");
      lead((sa.x + sd.x) / 2, (sa.y + sd.y) / 2, 214, 182, grey, "SACRUM · S1–S5 (CONCAVE FWD)");
      lead(fa.x + (fd.x - fa.x) * 0.3, fa.y + (fd.y - fa.y) * 0.3, 214, 212, grey, "SACRAL FORAMINA");
      lead(410, 330, 214, 242, "rgba(245,225,122,.85)", "PUDENDAL N.");
      lead(COCCYX[1][0], COCCYX[1][1], 214, 272, grey, "COCCYX");
      lead(388, 434, 214, 302, grey, "ANOCOCCYGEAL LIG.");
      lead(LEV[1][0], LEV[1][1], 214, 332, rose, "LEVATOR ANI (PLATE)");
      lead(this.pr[0], this.pr[1], 214, 362, rose, "PUBORECTALIS SLING");
      lead(396, 470, 214, 392, fat, "ISCHIOANAL FAT");
      lead(250, 380, 214, 422, "rgba(230,140,150,.85)", bath ? "GLUTEUS MAX. · SUBMERGED" : "GLUTEUS MAX. · BEYOND PLANE");
      lead(POST_X[236] + 6, 236, 214, 452, fat, "SKIN · SUBCUT. FAT");
      // right column
      const rec = at(0.12), r0 = radius(0.12, 24), valve = at(0.24), rv = radius(0.24, 24) * 0.6, arj = at(S_ARJ);
      lead(rec.x - rec.nx * (r0 + 5), rec.y - rec.ny * (r0 + 5), 700, 52, grey, "RECTUM · MUCOSA / SUBMUC. / MUSC.");
      lead(valve.x - valve.nx * rv, valve.y - valve.ny * rv, 700, 96, grey, "TRANSVERSE RECTAL FOLD");
      lead(600, 150, 700, 132, "rgba(169,191,202,.7)", "ILIUM · ISCHIUM (BEYOND PLANE)");
      lead(S1_TOP[1][0], S1_TOP[1][1], 700, 214, grey, "SACRAL PROMONTORY · L5/S1");
      lead(arj.x, arj.y, 700, 250, "rgba(255,190,140,.85)", "ANORECTAL ANGLE ≈ 90–110°");
      lead(...wall(0.8, -1, -2), 700, 290, "rgba(255,190,140,.85)", "ANAL COLUMNS");
      lead(...wall(0.895, -1, 1), 700, 330, "rgba(255,190,140,.85)", "DENTATE (PECTINATE) LINE");
      lead(SYMPH[0] + 6, SYMPH[1] - 12, 700, 360, grey, "PUBIC SYMPHYSIS");
      lead(...wall(0.9, -1, 23), 700, 425, rose, "EXT. SPHINCTER · DEEP / SUPERF. / SUBCUT.", [wall(0.8, -1, 20), wall(0.97, -1, 9)]);
      lead(PERINEAL[0] + 6, PERINEAL[1] - 2, 700, 492, "rgba(200,180,230,.85)", "PERINEAL BODY");
      g.font = `9px ${MONO}`; g.fillStyle = "rgba(150,190,230,.75)"; g.textAlign = "center"; g.fillText("BLADDER", 540, 322);
      g.fillStyle = "#58798a"; g.textAlign = "right"; g.fillText("◂ POSTERIOR    ANTERIOR ▸", PW - 20, 22); g.fillText("SEATED", PW - 20, 34);
      g.textAlign = "left";
      // anorectal angle marker
      { const a0 = Math.atan2(at(0.66).y - arj.y, at(0.66).x - arj.x), a1 = Math.atan2(at(0.84).y - arj.y, at(0.84).x - arj.x); g.strokeStyle = "rgba(255,190,140,.6)"; g.lineWidth = 0.8; g.setLineDash([2, 2]); g.beginPath(); g.arc(arj.x, arj.y, 16, Math.min(a0, a1), Math.max(a0, a1)); g.stroke(); g.setLineDash([]); }
      g.strokeStyle = "#6f97a9"; g.lineWidth = 1; g.beginPath(); g.moveTo(PW - 45, 106); g.lineTo(PW - 20, 106); g.moveTo(PW - 45, 102); g.lineTo(PW - 45, 110); g.moveTo(PW - 20, 102); g.lineTo(PW - 20, 110); g.stroke();
      g.fillStyle = "#6f97a9"; g.textAlign = "right"; g.fillText("20 mm", PW - 50, 109); g.textAlign = "left";
      if (bath) { g.fillStyle = "#9fd3f0"; g.fillText("WATER LINE", 262, WATER_Y - 9); }
    }

    // ---------- per frame ----------
    makeFlowDots() {
      return Array.from({ length: this.lite ? 16 : 40 }, () => ({ s: this.random(), o: this.random() * 2 - 1 }));
    }

    draw(now, state) {
      const st = state ? Object.assign({}, IDLE, state) : IDLE, g = this.g, c = this.c, lite = this.lite;
      if (this.surface === null && state) this.surface = clamp(state.surface | 0, 0, 4);
      const surf = this.surface === null ? 0 : this.surface, bath = this.bath || surf === 4;
      if (this.fixedFrame) {
        this.random = rng(Math.floor(now * 0.06) + 7);
        this.flowDots = this.makeFlowDots();
        for (const particles of [this.plume, this.bubbles, this.ripples, this.splash, this.drops, this.ghost]) particles.length = 0;
        this.rise = this.chop = this.rip = this.ripB = this.spawnAcc = 0;
        this.ripF0 = 100;
        this.last = now - 50;
        this.idleKey = undefined;
      }
      const dt = this.last ? clamp((now - this.last) / 1000, 0, 0.1) : 0.05; this.last = now;
      const bg = this.layer(bath ? "bath" : "s" + surf, surf, bath), u = this.u = Math.max(1, 0.8 / Math.min(c.width / PW, c.height / PH));
      // a non-bath idle plate is fully static: once drawn, later idle frames are free
      // contour ripple envelope: fast attack, ~200 ms smooth release after the note
      const ripOn = state && state.playing && (state.level || 0) > 0.005 ? 1 : 0;
      this.rip += (ripOn - this.rip) * (1 - Math.exp(-dt / (ripOn > this.rip ? 0.04 : 0.06))); if (this.rip < 0.004) this.rip = 0;
      // the seat-contact underside ripples too, but it is compressed: small, and it settles almost at once
      this.ripB += (ripOn - this.ripB) * (1 - Math.exp(-dt / (ripOn > this.ripB ? 0.02 : 0.012))); if (this.ripB < 0.004) this.ripB = 0;
      if (ripOn && state.f0 > 0) this.ripF0 = state.f0;
      const idleKey = !state && !bath && !this.plume.length && !this.rip && !this.ripB ? `${c.width}x${c.height}|${surf}|${this.accent}` : null;
      if (idleKey && idleKey === this.idleKey) return;
      this.idleKey = idleKey;
      g.setTransform(1, 0, 0, 1, 0, 0); g.shadowBlur = 0; g.globalAlpha = 1;
      g.drawImage(bg, 0, 0);
      g.setTransform(c.width / PW, 0, 0, c.height / PH, 0, 0); g.lineCap = "round"; g.lineJoin = "round";
      const playing = !!st.playing, level = clamp(st.level, 0, 1), f0 = st.f0 > 0 ? st.f0 : 0, t = now / 1000;
      // tension: high tone pinches the canal (the "squeak" regime) and fattens the sphincters
      const sq = smooth(0.68, 0.95, st.tone), rA = (1.5 + Math.min(40, st.aperture) * 0.62) * (1 - 0.62 * sq) + 0.4 * sq;
      const tw = f0 > 0 && playing ? t * Math.min(1.6, 0.35 + f0 / 300) : t * 0.5; // rate-limited phase
      if (this.rip > 0 || this.ripB > 0) this.drawRipple(g, surf, bath, u, tw, st);
      const ph = physics(st), end = TRACT[TN], iD = Math.round(0.86 * TN), tx = end.ny, ty = -end.nx;
      // live anal canal (tracks aperture), joined to the skin at the verge
      this.paintRectum(g, u, SPLIT - 2, TN, rA, true);
      g.strokeStyle = this.accent; g.lineWidth = 2.6 * u; g.beginPath();
      g.moveTo(end.x + end.nx * rA, end.y + end.ny * rA); g.quadraticCurveTo(end.x + end.nx * (rA + 6) + 2, end.y + end.ny * (rA + 6) + 8, 424, 506);
      g.moveTo(end.x - end.nx * rA, end.y - end.ny * rA); g.quadraticCurveTo(end.x - end.nx * (rA + 6) + 2, end.y - end.ny * (rA + 6) + 8, 446, 508); g.stroke();
      if (!lite) { // anal columns (longitudinal mucosal folds) and the dentate line
        g.strokeStyle = "rgba(255,190,140,.6)"; g.lineWidth = 0.8; g.beginPath();
        for (const side of [1, -1]) for (const s0 of [0.765, 0.8, 0.835]) tractLine(g, Math.round(s0 * TN), Math.round((s0 + 0.045) * TN), rA, -1.4, side);
        g.stroke();
        const dl = Math.round(0.895 * TN); g.strokeStyle = "rgba(255,210,170,.85)"; g.lineWidth = 0.8; g.beginPath();
        for (const side of [1, -1]) for (let k = 0; k <= 4; k++) { const a = TRACT[dl + (k % 2 ? 1 : -1)], r = radius(a.s, rA) - 0.5 + k * 1.1; k ? g.lineTo(a.x + side * a.nx * r, a.y + side * a.ny * r) : g.moveTo(a.x + side * a.nx * r, a.y + side * a.ny * r); }
        g.stroke();
        if (rA > 3) { const a = TRACT[dl], r = radius(a.s, rA) - 1; g.setLineDash([2, 3]); g.strokeStyle = "rgba(255,210,170,.4)"; g.beginPath(); g.moveTo(a.x + a.nx * r, a.y + a.ny * r); g.lineTo(a.x - a.nx * r, a.y - a.ny * r); g.stroke(); g.setLineDash([]); }
      }
      // sphincters: IAS (thickened circular muscle) + EAS deep / superficial / subcutaneous (striated)
      const tone = clamp(st.tone, 0, 1), K = (0.7 + 0.55 * tone) * (1 + 0.35 * sq), hot = sq > 0.5 ? "#ff4fa0" : "#ff6fb5";
      g.lineWidth = 1.3 * u; g.strokeStyle = hot;
      g.beginPath(); lens(g, 0.79, 0.935, rA, 3, 7 * K); g.fillStyle = `rgba(255,140,190,${0.18 + 0.32 * tone})`; g.fill(); g.stroke();
      const EAS = [[0.765, 0.86, 11, 9], [0.85, 0.95, 10.5, 11], [0.93, 1, 2.5, 8]];
      g.beginPath(); for (const [s0, s1, gp, th] of EAS) lens(g, s0, s1, rA, gp, th * K);
      g.fillStyle = `rgba(255,80,150,${0.26 + 0.36 * tone})`; g.fill(); g.stroke();
      if (!lite) {
        g.strokeStyle = "rgba(255,230,240,.45)"; g.lineWidth = 0.6; g.beginPath();
        for (const [s0, s1, gp, th] of EAS) { const i0 = Math.round(s0 * TN), n = Math.round(s1 * TN) - i0; for (const side of [1, -1]) for (let k = 1; k < 5; k++) { const f = k / 5, a = TRACT[i0 + Math.round(f * n)], r = radius(a.s, rA) + gp, h = th * K * Math.pow(Math.sin(Math.PI * f), 0.7); if (h < 2) continue; g.moveTo(a.x + side * a.nx * (r + 1), a.y + side * a.ny * (r + 1)); g.lineTo(a.x + side * a.nx * (r + h - 0.8), a.y + side * a.ny * (r + h - 0.8)); } }
        g.stroke();
      }
      // pressure heat on airway cross-sections: pressure-drop gradient toward the outlet + rate-limited oscillation
      if (this.ovl["Sound pressure"] && (playing || st.pressure > 0)) {
        const base = Math.pow(clamp(st.pressure / 5, 0, 1), 0.7), osc = (playing ? level * 0.45 : 0) * Math.cos(2 * Math.PI * tw), modes = 1 + Math.min(4, f0 / 200);
        const B = this.hb || (this.hb = [[], [], [], [], [], []]); for (const b of B) b.length = 0;
        for (let i = 2; i < TN; i += lite ? 7 : 3) {
          const s = TRACT[i].s, fall = s < 0.74 ? 1 - 0.06 * s / 0.74 : 0.94 * Math.pow(1 - (s - 0.74) / 0.26, 1.4);
          const v = base * fall + osc * Math.sin(Math.PI * s * modes);
          if (v > 0.06) B[Math.min(5, (v * 6) | 0)].push(i);
        }
        g.lineWidth = (lite ? 1.2 : 1.2) * u;
        for (let k = 0; k < 6; k++) {
          if (!B[k].length) continue;
          g.strokeStyle = HEAT[k]; g.beginPath();
          for (const i of B[k]) { const a = TRACT[i], r = radius(a.s, rA) - 1.5; if (r < 1) continue; g.moveTo(a.x + a.nx * r, a.y + a.ny * r); g.lineTo(a.x - a.nx * r, a.y - a.ny * r); }
          g.stroke();
        }
      }
      // afterglow: where the lips were 45 / 90 / 135 ms ago
      const G = this.ghost;
      if (!G.length || now - G[G.length - 1].t >= 30) G.push({ t: now, r: rA });
      while (G.length && now - G[0].t > 170) G.shift();
      if (!lite && playing) {
        g.lineWidth = 1.1;
        [135, 90, 45].forEach((age, i) => {
          let best = null, bd = 25; for (const e of G) { const d = Math.abs(now - e.t - age); if (d < bd) { bd = d; best = e; } }
          if (!best || Math.abs(best.r - rA) < 0.5) return;
          g.strokeStyle = `rgba(255,130,200,${0.14 + 0.08 * i})`; g.beginPath(); tractLine(g, iD, TN, best.r, 0, 1); tractLine(g, iD, TN, best.r, 0, -1); g.stroke();
        });
      }
      // valve flutter at f0, shown as a rate-limited shimmer: an envelope band + lips at a slow phase
      const flut = playing && f0 > 0 ? (1.2 + 4 * level) * (1 - 0.5 * sq) : 0;
      if (flut > 0.2) {
        const phs = Math.sin(t * 2 * Math.PI * Math.min(f0 / 40, 7)), a = TRACT[TN - 3];
        g.fillStyle = "rgba(255,111,181,.18)"; g.beginPath();
        for (const side of [1, -1]) { const r0 = rA - flut, r1 = rA + flut; g.moveTo(a.x + side * a.nx * r0, a.y + side * a.ny * r0); g.lineTo(end.x + side * end.nx * r0, end.y + side * end.ny * r0); g.lineTo(end.x + side * end.nx * r1, end.y + side * end.ny * r1); g.lineTo(a.x + side * a.nx * r1, a.y + side * a.ny * r1); g.closePath(); }
        g.fill();
        g.strokeStyle = "rgba(255,220,235,.8)"; g.lineWidth = 1.2 * u; g.beginPath();
        for (const side of [1, -1]) { const r = Math.max(0.6, rA + phs * flut * 0.8); g.moveTo(a.x + side * a.nx * r, a.y + side * a.ny * r); g.lineTo(end.x + side * end.nx * r, end.y + side * end.ny * r); }
        g.stroke();
        const n = lite ? 3 : Math.round(clamp(f0 / 90, 3, 9)), w = rA * 0.6 + 3;
        g.strokeStyle = `rgba(255,170,210,${0.4 + 0.25 * phs})`; g.lineWidth = 0.9 * u; g.beginPath();
        for (let k = 0; k < n; k++) { const d = 6 + k * 34 / n, x = end.x + tx * d, y = end.y + ty * d, ww = w * (1 + k * 0.12); g.moveTo(x + end.nx * ww, y + end.ny * ww); g.lineTo(x - end.nx * ww, y - end.ny * ww); }
        g.stroke();
      }
      // squeak regime: the tight valve vibrating as a fine standing pattern (nodes + loops), rate-limited
      if (playing && sq > 0.35) {
        if (lite) {
          const a = sq * (0.55 + 0.3 * Math.sin(t * 2 * Math.PI * 5));
          g.strokeStyle = `rgba(255,79,160,${a})`; g.lineWidth = 1.4 * u; g.beginPath();
          for (let k = 0; k < 3; k++) { const x = end.x - 20 - k * 13, y = end.y + 16 + k * 9; g.moveTo(x, y); g.lineTo(x - 5, y + 4); g.lineTo(x, y + 8); g.lineTo(x - 5, y + 12); }
          g.stroke();
        } else {
          const loops = 3 + Math.round(Math.min(4, f0 / 250)), amp = (1 + 2.5 * level) * sq, cw = Math.cos(t * 2 * Math.PI * Math.min(f0 / 80, 5)), i0 = Math.round(0.8 * TN), n = TN - i0;
          g.strokeStyle = "rgba(255,240,250,.85)"; g.lineWidth = 0.7; g.beginPath();
          for (const side of [1, -1]) for (const sgn of [1, -1]) for (let i = i0; i <= TN; i++) { const a = TRACT[i], f = (i - i0) / n, r = radius(a.s, rA) + 0.5 + sgn * amp * Math.abs(Math.sin(Math.PI * loops * f)) * (0.35 + 0.65 * Math.abs(cw)); i === i0 ? g.moveTo(a.x + side * a.nx * r, a.y + side * a.ny * r) : g.lineTo(a.x + side * a.nx * r, a.y + side * a.ny * r); }
          g.stroke();
          g.fillStyle = "#ffe0f0"; for (const side of [1, -1]) for (let k = 0; k <= loops; k++) { const a = TRACT[i0 + Math.round(k / loops * n)], r = radius(a.s, rA) + 0.5; g.fillRect(a.x + side * a.nx * r - 1, a.y + side * a.ny * r - 1, 2, 2); }
          g.fillStyle = `rgba(255,79,160,${0.7 + 0.3 * sq})`; g.font = `600 10px ${MONO}`; g.fillText("SQUEAK REGIME · STANDING MODE", 236, 462);
        }
      }
      // gas pocket in transit
      const gasRGB = st.sbd ? "216,255,58" : "155,227,90";
      if (playing) {
        const sg = 0.12 + 0.76 * clamp(st.progress, 0, 1), p = at(sg), rr = radius(sg, rA) * 0.85 * (1 - 0.6 * clamp(st.progress, 0, 1)) + 4, rot = Math.atan2(p.ny, p.nx) + Math.PI / 2;
        if (!lite) { g.fillStyle = `rgba(${gasRGB},.10)`; g.beginPath(); g.ellipse(p.x, p.y, rr + 7, rr * 1.35 + 9, rot, 0, Math.PI * 2); g.fill(); }
        g.fillStyle = `rgba(${gasRGB},.30)`; g.strokeStyle = `rgba(${gasRGB},.9)`; g.lineWidth = 1.2 * u;
        g.beginPath(); g.ellipse(p.x, p.y, rr, rr * 1.35, rot, 0, Math.PI * 2); g.fill(); g.stroke();
      }
      // airflow streaks at the local particle velocity u = Q/A (continuity: fastest in the narrow canal)
      if (this.ovl.Airflow && playing && st.flow > 0.001) {
        const from = 0.12 + 0.76 * clamp(st.progress, 0, 1), Q = st.flow, A0 = Math.PI * (24 / UPMM) * (24 / UPMM);
        g.strokeStyle = "rgba(232,244,255,.85)"; g.lineWidth = (lite ? 1.5 : 1.1) * u; g.beginPath();
        for (const d of this.flowDots) {
          const r = radius(d.s, rA), As = d.s < 0.74 ? Math.PI * (r / UPMM) * (r / UPMM) : d.s < 0.86 ? A0 + (ph.A - A0) * (d.s - 0.74) / 0.12 : ph.A;
          const vis = 25 + 70 * Math.log1p(Q * 1000 / As / 0.3); // perceptual speed, plate units/s
          d.s += vis * dt / 560;
          if (d.s > 1 || d.s < from) { d.s = from + this.random() * Math.max(0.02, 1 - from) * (d.s > 1 ? 0.2 : 1); d.o = this.random() * 2 - 1; }
          const len = clamp(vis * 0.06, 3, 34) / 560, a = at(d.s), b = at(d.s - len), ra = radius(a.s, rA) * 0.8, rb = radius(b.s, rA) * 0.8;
          g.moveTo(b.x + b.nx * rb * d.o, b.y + b.ny * rb * d.o); g.lineTo(a.x + a.nx * ra * d.o, a.y + a.ny * ra * d.o);
        }
        g.stroke();
      }
      // turbulence at the outlet jet: Reynolds number above transition, or the wet/sbd regime
      const turb = playing ? clamp((ph.Re - 2300) / 9000, 0, 1) * clamp(0.3 + level, 0, 1) + (st.sbd ? 0.45 : 0) : 0;
      if (turb > 0.02) {
        const n = Math.round(Math.min(1, turb) * (lite ? 10 : 28)), sz = lite ? 5 : 1.8;
        g.fillStyle = st.sbd ? "rgba(216,255,58,.85)" : "rgba(235,245,255,.8)"; g.beginPath();
        for (let k = 0; k < n; k++) { const d = 4 + Math.pow(this.random(), 0.7) * 70, lat = (this.random() * 2 - 1) * (rA * 0.6 + d * 0.45); g.rect(end.x + tx * d + end.nx * lat, end.y + ty * d + end.ny * lat, sz, sz); }
        g.fill();
      }
      // exhaust: plume puffs in air/on seats, bubbles in the bath
      const rate = playing ? (bath ? Math.min(lite ? 24 : 42, st.flow * 9 + level * 28) * (st.sbd ? 1.5 : 1) : Math.min(14, st.flow * 4 + level * 10)) : 0;
      this.spawnAcc = Math.min(4, this.spawnAcc + rate * dt);
      if (bath) this.drawBath(g, now, dt, st, level, u, gasRGB); else this.drawPlume(g, dt, surf, st, gasRGB);
      // sound radiation from the verge (slow, rate-limited)
      if (this.ovl["Sound pressure"] && level > 0.002) {
        g.lineWidth = 1.4 * u; const L = Math.min(1, level * 4) * 0.6;
        const nArc = lite ? (bath ? 2 : 3) : 5;
        for (let k = 0; k < nArc; k++) { const p = (tw * 0.25 + k / nArc) % 1; g.strokeStyle = bath ? `rgba(150,210,255,${(1 - p) * L})` : `rgba(255,170,90,${(1 - p) * L})`; g.beginPath(); g.arc(end.x, end.y + 6, 10 + p * 140, Math.PI * 0.08, Math.PI * 0.92); g.stroke(); }
      }
      // live readouts
      if (this.ovl.Measurements) {
        const fs = lite ? 25 : 12, v = valSlots(lite), txt = [`${st.pressure.toFixed(2)} kPa`, `${st.aperture.toFixed(1)} mm`, `${(st.tone * 100).toFixed(0)}%${sq > 0.45 ? " · TIGHT" : ""}`, `${st.flow.toFixed(2)} L/s`];
        g.font = `${lite ? "600 " : ""}${fs}px ${MONO}`;
        for (let i = 0; i < v.length; i++) { g.fillStyle = v[i][3]; g.textAlign = v[i][2]; g.fillText(txt[i], v[i][0], v[i][1]); }
        const live = playing && st.flow > 0.001, dash = "—";
        const vals = [live ? `${ph.dp.toFixed(2)} kPa` : dash, live ? `${ph.u.toFixed(1)} m/s` : dash, live ? `${fmtRe(ph.Re)} ${ph.Re > 2300 ? "TURB" : "LAM"}` : dash];
        g.textAlign = "right";
        if (lite) { g.font = `600 22px ${MONO}`; g.fillStyle = "#cfe6f2"; g.fillText(vals[1], PW - 20, 232); g.fillText(vals[2], PW - 20, 262); g.fillStyle = "#ff9fcb"; g.fillText(vals[0], PW - 20, 292); }
        else { g.font = `11px ${MONO}`; g.fillStyle = "#ff9fcb"; g.fillText(vals[0], 242, 68); g.fillStyle = "#cfe6f2"; g.fillText(vals[1], 242, 83); g.fillText(vals[2], 242, 98); g.fillStyle = "#ffd36b"; g.fillText(f0 > 0 ? `${f0.toFixed(0)} Hz` : dash, 242, 113); }
        g.fillStyle = "#ffd36b"; g.font = `600 ${lite ? 28 : 16}px ${MONO}`;
        g.fillText(f0 > 0 ? `${f0.toFixed(0)} Hz` : dash, PW - 20, lite ? 124 : 72);
        g.textAlign = "left";
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
    drawPlume(g, dt, surf, st, gasRGB) {
      const P = this.plume;
      while (this.spawnAcc >= 1) {
        this.spawnAcc -= 1; if (P.length >= this.maxPlume) continue;
        const dir = this.random() < 0.5 ? -1 : 1;
        P.push({ x: 436, y: 512, vx: dir * (30 + this.random() * 70) * (surf === 0 ? 0.6 : 1), vy: surf === 0 ? 20 + this.random() * 30 : surf === 3 ? 18 + this.random() * 20 : -this.random() * 14, life: 1 });
      }
      if (!P.length) return;
      g.lineWidth = 0.9 * (this.u || 1);
      for (let i = P.length - 1; i >= 0; i--) {
        const q = P[i]; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= Math.pow(0.6, dt); q.life -= dt * 0.75;
        if (q.life <= 0) { P.splice(i, 1); continue; }
        const r = 4 + (1 - q.life) * 16;
        g.globalAlpha = q.life * 0.4; g.fillStyle = `rgb(${gasRGB})`; g.beginPath(); g.arc(q.x, q.y, r, 0, Math.PI * 2); g.fill();
        if (!this.lite) { g.globalAlpha = q.life * 0.6; g.strokeStyle = `rgb(${gasRGB})`; g.stroke(); }
      }
      g.globalAlpha = 1;
    }
    // travelling wave along the buttock's back/lower contour: only a thin band + the outline are redrawn
    drawRipple(g, surf, bath, u, tw, st) {
      // Ripple follows the note: the wave count along the contour rises with pitch (shorter wavelength) and the
      // amplitude falls with pitch, as a soft-tissue surface driven at f0 would. Back contour: pinned at both ends.
      // Underside (seat contact): compressed, so a third of the amplitude and its own near-instant envelope.
      const CT = cheekContour(surf, bath, this.lite), P = CT.pts, f = clamp(this.ripF0 || 100, 30, 2000), ins = 2.8 * u;
      // wavelength along the contour (plate units) shortens with pitch: ~110 at 55 Hz, ~27 at 220 Hz
      const lambda = clamp(6000 / f, this.lite ? 34 : 18, 150), nCyc = CT.len / lambda, pAmp = clamp(Math.pow(80 / f, 0.75), 0.15, 1.4);
      // the wave loses energy as it travels (soft tissue is lossy; higher notes damp faster): ~5% left at the top at 55 Hz
      const kDamp = clamp(3 + 1.2 * Math.log2(f / 55), 2.5, 7);
      const amp = (2.5 + 7 * clamp(st.level, 0, 1) + 2.5 * clamp(st.pressure / 5, 0, 1)) * pAmp * (this.lite ? 2.6 : 1);
      const ampC = Math.min(amp, 0.36 * lambda, this.lite ? 36 : 22); // extreme notes can't fold the outline over itself
      if (!this.ripC || this.ripC.a !== this.accent) this.ripC = { a: this.accent, dry: rimColour(this.accent, false), wet: rimColour(this.accent, true) };
      const wTop = this.lite ? WATER_Y - 1 : WATER_Y + 5, xs = this.rx || (this.rx = new Float32Array(P.length * 2));
      for (let i = 0; i < P.length; i++) {
        // the shockwave leaves the aperture (s = 0) and runs out along the underside and up the back, fading with distance
        const p = P[i], bot = p.bot, ph = 2 * Math.PI * (nCyc * p.s - tw), wave = 0.5 + 0.5 * Math.sin(ph), fall = Math.exp(-kDamp * p.s);
        const pin = smooth(0, 0.05, p.s); // both ends stay attached: the top joint (p.w) and the leg/body at the aperture (pin)
        const dd = ampC * fall * wave * pin * (this.rip * p.w * (1 - bot) + this.ripB * 0.55 * bot);
        xs[i * 2] = p.x + p.nx * dd; xs[i * 2 + 1] = p.y + p.ny * dd;
      }
      // the band between the displaced contour and an inset copy of the rest contour, split at the water line
      let k = P.length; if (bath) { k = 0; while (k < P.length && P[k].y <= wTop) k++; }
      const seg = (i0, i1, col) => { if (i1 - i0 < 1) return; g.beginPath(); for (let i = i0; i <= i1; i++) i === i0 ? g.moveTo(xs[i * 2], xs[i * 2 + 1]) : g.lineTo(xs[i * 2], xs[i * 2 + 1]); for (let i = i1; i >= i0; i--) { const p = P[i]; g.lineTo(p.x - p.nx * ins, p.y - p.ny * ins); } g.closePath(); g.fillStyle = col; g.fill(); };
      seg(0, Math.min(k, P.length - 1), this.ripC.dry); if (bath) seg(Math.max(0, k - 1), P.length - 1, this.ripC.wet);
      g.strokeStyle = this.accent; g.lineWidth = 2.6 * u; g.beginPath();
      for (let i = 0; i < P.length; i++) i ? g.lineTo(xs[i * 2], xs[i * 2 + 1]) : g.moveTo(xs[0], xs[1]);
      g.stroke();
    }
    drawBath(g, now, dt, st, level, u, gasRGB) {
      const B = this.bubbles, Rp = this.ripples, S = this.splash, D = this.drops, lite = this.lite, y0 = 512, t = now / 1000, playing = !!st.playing, flow = Math.max(0, st.flow);
      // spawn: more and larger bubbles with flow and level; strong notes push a big slug/column of gas
      while (this.spawnAcc >= 1) {
        this.spawnAcc -= 1; if (B.length >= this.maxBubbles) continue;
        const r = clamp((2.5 + level * 11 * (0.4 + this.random()) + flow * 2.2) * (st.sbd ? 0.5 : 1), 2, 18);
        B.push({ y: y0, r, off: this.random() * 40, ph: this.random() * 6.28, v: 20, slug: false });
      }
      if (playing && level * flow > 0.8 && !B.some(b => b.slug) && this.random() < dt * 2.2 && B.length < this.maxBubbles)
        B.push({ y: y0 + 6, r: clamp(11 + level * 7 + flow * 1.5, 11, 20), off: 4, ph: 0, v: 40, slug: true });
      // rise: fast, accelerating to a size-dependent terminal speed, wobbling side to side
      let vol = 0;
      for (const b of B) {
        b.v = Math.min((b.slug ? 190 : 100) + b.r * 9, b.v + 480 * dt); b.y -= b.v * dt; b.ph += dt * (8 + b.r * 0.2);
        const f = clamp((y0 - b.y) / (y0 - WATER_Y), 0, 1);
        b.x = postX(b.y) - b.r * (b.slug ? 0.8 : 1) - 3 - b.off * f + Math.sin(b.ph) * (1.5 + b.r * 0.22);
        vol += b.r * b.r * b.r * (b.slug ? 1.6 : 1);
      }
      // coalescence: overlapping bubbles merge (volume-conserving)
      for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
        const a = B[i], b = B[j], lim = (a.r + b.r) * 0.72;
        if (Math.abs(a.y - b.y) < lim && Math.abs(a.x - b.x) < lim) {
          const big = a.r >= b.r ? a : b, small = big === a ? b : a;
          big.r = Math.min(24, Math.cbrt(big.r ** 3 + small.r ** 3)); big.slug = big.slug || small.slug || big.r > 17; big.v = Math.max(big.v, small.v);
          B.splice(B.indexOf(small), 1); j--; if (small === a) { i--; break; }
        }
      }
      // gas volume lifts the water line a little; chop decays after bursts
      this.rise += (Math.min(7, vol / 3200) - this.rise) * Math.min(1, dt * 5);
      this.chop *= Math.exp(-dt * 1.6);
      const base = WATER_Y - this.rise;
      for (let i = B.length - 1; i >= 0; i--) {
        const b = B[i]; if (b.y - b.r * 0.45 > base) continue;
        B.splice(i, 1);
        if (Rp.length >= this.maxRipples) Rp.shift(); Rp.push({ x: b.x, t: now, a: 1.5 + b.r * 0.5 });
        if (S.length < (lite ? 4 : 10)) S.push({ x: b.x, t: now, r: b.r });
        this.chop = Math.min(4.5, this.chop + b.r * 0.09);
        const n = Math.min(lite ? 3 : 7, 1 + Math.round(b.r / 4));
        for (let k = 0; k < n && D.length < this.maxDrops; k++) D.push({ x: b.x + (this.random() - 0.5) * b.r, y: base - 2, vx: (this.random() - 0.5) * (60 + b.r * 7), vy: -(70 + this.random() * 60) * (0.6 + b.r / 14), r: 0.9 + this.random() * (lite ? 1.6 : 1.3) });
      }
      // bubbles (one fill + one stroke): slugs are tall wobbling columns
      if (B.length) {
        g.fillStyle = `rgba(${gasRGB},.18)`; g.strokeStyle = "rgba(205,236,255,.88)"; g.lineWidth = 1.1 * u; g.beginPath();
        for (const b of B) { const k = 1 + 0.1 * Math.sin(b.ph * 1.3), rx = b.r * k, ry = b.r / k; g.moveTo(b.x + rx, b.y); g.ellipse(b.x, b.y, rx, ry, 0, 0, Math.PI * 2);
          if (b.slug) for (let j = 1; j <= 2; j++) { const rr = b.r * (1 - 0.25 * j), x = b.x + Math.sin(b.ph + j * 1.7) * 3, y = b.y + b.r * 0.95 * j; g.moveTo(x + rr, y); g.ellipse(x, y, rr * k, rr / k, 0, 0, Math.PI * 2); } }
        g.fill(); g.stroke();
        if (!lite) { g.strokeStyle = "rgba(255,255,255,.7)"; g.lineWidth = 0.9; g.beginPath(); for (const b of B) { if (b.r < 3.5) continue; const rr = b.r * 0.55; g.moveTo(b.x + rr * Math.cos(Math.PI * 1.1), b.y + rr * Math.sin(Math.PI * 1.1)); g.arc(b.x, b.y, rr, Math.PI * 1.1, Math.PI * 1.45); } g.stroke(); }
      }
      // water line: calm swell + agitation + chop + ripple rings + domes over rising gas and fresh bursts
      const xEnd = postX(WATER_Y) - 0.5, stp = lite ? 20 : 8;
      for (let i = Rp.length - 1; i >= 0; i--) if (now - Rp[i].t > 2600) Rp.splice(i, 1);
      for (const r of Rp) { r.ea = r.a * Math.exp(-(now - r.t) / 1000 * 1.6); r.w = 12 + r.a * 3; }
      const near = []; for (const b of B) { const d = b.y - base; if (d < 70) near.push(b); }
      const ys = this.wy || (this.wy = []); let n = 0;
      const agit = playing ? level * 2 + flow * 0.6 : 0;
      for (let x = TUB_X; ; x += stp) {
        const xx = Math.min(x, xEnd);
        let y = base + 0.7 * Math.sin(xx / 37 + t * 0.9) + 0.4 * Math.sin(xx / 15 - t * 1.4) + agit * Math.sin(xx / 21 + t * 4);
        if (this.chop > 0.05) y += this.chop * (0.6 * Math.sin(xx / 7 + t * 13) + 0.4 * Math.sin(xx / 4.3 - t * 17));
        for (const r of Rp) { const age = (now - r.t) / 1000, d = Math.abs(xx - r.x), front = 14 + 120 * age; if (d < front) y += r.ea * Math.sin(0.15 * (front - d)) * (1 - d / front) * 2; if (age < 0.6 && d < r.w * 2.5) y -= r.a * 2.4 * Math.exp(-age * 6) * Math.exp(-(d * d) / (r.w * r.w)); }
        for (const b of near) { const d = xx - b.x, w = b.r * 2 + 8; if (d > 2.5 * w || d < -2.5 * w) continue; const prox = 1 - Math.max(0, b.y - base) / 70; y -= b.r * (b.slug ? 0.9 : 0.5) * prox * Math.exp(-(d * d) / (w * w)) * (0.6 + 0.4 * flow / 3); }
        ys[n++] = xx; ys[n++] = y; if (xx >= xEnd) break;
      }
      if (!lite) { // (lite: the static water starts at the line, so no strip fill is needed at card size)
        g.fillStyle = "rgba(60,150,210,.17)"; g.beginPath(); g.moveTo(ys[0], WATER_Y + 5);
        for (let i = 0; i < n; i += 2) g.lineTo(ys[i], ys[i + 1]);
        g.lineTo(xEnd, WATER_Y + 5); g.closePath(); g.fill();
      }
      g.strokeStyle = "#9fd3f0"; g.lineWidth = 1.8 * u; g.beginPath();
      for (let i = 0; i < n; i += 2) i ? g.lineTo(ys[i], ys[i + 1]) : g.moveTo(ys[i], ys[i + 1]);
      g.stroke();
      if (!lite) { g.strokeStyle = "rgba(159,211,240,.3)"; g.lineWidth = 0.8; g.beginPath(); for (let i = 0; i < n; i += 2) i ? g.lineTo(ys[i], ys[i + 1] + 4) : g.moveTo(ys[i], ys[i + 1] + 4); g.stroke(); }
      // bursts: torn film crowns, then ballistic droplets
      if (S.length) { g.strokeStyle = "rgba(205,236,255,.9)"; g.lineWidth = 1.1 * u; g.beginPath(); }
      for (let i = S.length - 1; i >= 0; i--) {
        const s = S[i], age = (now - s.t) / 1000; if (age > 0.4) { S.splice(i, 1); continue; }
        const k = age / 0.4, r = s.r * (0.7 + 1.2 * k), y = base - 1 - s.r * 0.5 * Math.sin(Math.PI * k);
        g.moveTo(s.x - r, y); g.arc(s.x, y, r, Math.PI, Math.PI * 1.32); g.moveTo(s.x + r * Math.cos(Math.PI * 1.68), y + r * Math.sin(Math.PI * 1.68)); g.arc(s.x, y, r, Math.PI * 1.68, Math.PI * 2);
      }
      if (S.length) g.stroke();
      if (D.length) {
        g.fillStyle = "rgba(205,236,255,.9)"; g.beginPath();
        for (let i = D.length - 1; i >= 0; i--) { const d = D[i]; d.vy += 520 * dt; d.x += d.vx * dt; d.y += d.vy * dt; if (d.vy > 0 && d.y > base) { D.splice(i, 1); continue; } g.moveTo(d.x + d.r, d.y); g.arc(d.x, d.y, d.r, 0, Math.PI * 2); }
        g.fill();
      }
    }
  }
  function hexA(hex, a) {
    const h = hex.replace("#", ""), f = h.length === 3 ? h.split("").map(c => c + c).join("") : h.slice(0, 6), n = parseInt(f, 16);
    return Number.isFinite(n) ? `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})` : hex;
  }
  function measure(g, font, txt) { const f = g.font; g.font = font; const w = g.measureText(txt || "").width; g.font = f; return w; }
  window.Fig2 = Fig2;
})();
