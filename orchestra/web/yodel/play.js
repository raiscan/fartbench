// The music box runs on the recording clock. Each move has a destination
// and an arrival time. Holding the last mark keeps feet still during dialogue.
import { beatAt, clamp, lastAt, lerp, ramp } from "../rig/performer.js";

const { PI, sin, cos } = Math;
export const seat = (x, y, z, face = 0, scale = 1) => ({ x, y, z, face, scale });
export const cast = {
  "yodel-lead": seat(-0.56, 0, 2.37, 0.12, 0.99),
  "yodel-santa": seat(0, 0, -1.91, 0, 1.08),
  "yodel-grandma": seat(-3.65, 0, 1.56, 0.6, 0.92),
  "yodel-choir1": seat(-3.81, 0.54, -1.23, 0.37, 0.94),
  "yodel-choir2": seat(-2.66, 0.54, -1.38, 0.26, 0.94),
  "yodel-choir3": seat(-1.5, 0.54, -1.25, 0.14, 0.94),
};

// [arrival, duration, x, z, facing in degrees, height]. The desk is on
// the right. The burglar has a clear escape route behind the soloist.
const moves = {
  "yodel-lead": [
    [4.48, 1.18, -1.08, 1.81, 24],
    [6.75, 1.36, -1.58, 1.1, 100],
    [9.52, 1.23, -2.17, 1.98, 45],
    [15.7, 1.55, -1.64, 1.86, 32],
    [19.23, 1.38, -0.68, 2.66, 5],
    [24.78, 1.34, -1.78, 2.12, -29],
    [27.73, 1.42, -0.8, 2.36, 30],
    [32.1, 1.28, 0.13, 2.47, 40],
    [36.4, 1.11, 1.09, 2.72, 24],
    [40.69, 1.69, -0.32, 2.83, 8],
    [44.33, 1.2, -1.34, 2.26, 7],
    [47.43, 1.65, 0.78, 2.56, 40],
    [51.44, 1.34, -0.08, 2.65, 0],
    [56.2, 1.47, -0.88, 2.2, 29],
    [58.21, 1.1, 0, 2.84, 0],
    [63.62, 1.47, -1.25, 2.42, 22],
    [68.18, 1.55, -0.12, 2.84, 0],
    [73.69, 1.51, -1.3, 2.17, 18],
    [79.99, 1.43, -0.65, 1.72, -20],
    [84.5, 1.68, 0.6, 2.57, -20],
    [88.63, 1.48, -0.22, 2.72, 3],
    [93.75, 1.65, -1.21, 2.38, 13],
    [97.09, 1.4, -0.41, 1.81, 28],
    [101.95, 1.5, 0.98, 2.48, 5],
    [105.3, 1.16, 1.79, 2.72, -34],
    [109.46, 1.2, 2.19, 1.86, -53],
    [118.8, 1.67, 1.65, 2.42, -22],
    [122.64, 1.94, 0.33, 2.78, -7],
    [127.74, 1.44, 1.85, 2.08, 39],
    [133.23, 1.74, 0.06, 2.91, 0],
    [139.21, 1.63, 0.82, 2.68, -7],
    [144.62, 1.38, -0.27, 2.76, 18],
    [149.46, 1.6, 0.11, 3.27, 0],
    [155.35, 2, -1.96, 2.06, 26],
    [162.21, 1.17, -2.22, 1.4, 37],
    [169.75, 1.36, -1.77, 0.52, 34],
    [174.23, 1.73, -1.44, 2.36, 9],
    [177.11, 1.65, -0.16, 3.02, 0],
    [180.03, 1.2, -0.99, 2.66, -14],
    [182.69, 1.27, 0.06, 2.84, 0],
    [185.27, 1.62, 0.92, 2.55, 19],
    [188.3, 1.28, 0.01, 2.84, 0],
    [193.9, 1.52, -0.81, 2.84, 16],
    [196.2, 1.23, 0.27, 3.29, 16],
    [200.7, 1.58, -1.36, 2.75, 22],
    [204.25, 1.89, -2.2, 1.12, 55],
  ],
  "yodel-santa": [
    [6.1, 1.3, 0, -3.03, 0, 1.33],
    [8.07, 1.73, 0, -2.94, 0, 0.74],
    [8.55, 0.38, 0, -1.51, 0],
    [10.03, 1.13, 0.27, -0.34, -14],
    [14.1, 1.52, 0.69, 1.09, -13],
    [18.56, 1.58, 1.6, 0.06, -48],
    [22.06, 1.42, 0.21, -0.57, -9],
    [24.55, 1.12, 0.12, 0.34, -65],
    [26.49, 1.21, 0.95, 0.88, -23],
    [28.55, 1.89, 2.57, 1.97, 64],
    [32.51, 1.11, 2.4, 2.27, -17],
    [35.06, 1.2, 2.07, 1.48, -25],
    [38.21, 1.15, 2.55, 2.38, 16],
    [41.29, 1.48, 1.25, 1.72, -14],
    [45.92, 1.75, 0.51, -0.12, 5],
    [49.48, 1.5, 1.76, 0.69, -32],
    [54.48, 1.38, 1.9, 1.62, -28],
    [58.03, 1.56, 1.23, 0.11, -17],
    [62.99, 1.56, 0.66, 1.53, -13],
    [67.84, 1.58, 1.99, 1.31, -31],
    [73.61, 1.93, 0.78, -0.59, -12],
    [78.18, 1.96, 1.79, 1.31, -29],
    [82.7, 1.08, 1.62, 0.56, -23],
    [87.74, 1.34, 0.35, -0.88, 0],
    [90.42, 1.5, 1.96, 0.25, -38],
    [94.23, 1.41, 2.35, 1.62, -9],
    [97.55, 1.72, 1.9, -0.44, 106],
    [100.26, 1.56, 1.48, 0.82, -6],
    [102.56, 1.37, 1.85, -0.35, 112],
    [105.31, 2.34, -1.72, 0.69, -65],
    [106.68, 1.13, -2.73, 1.36, -75],
    [108.1, 1.34, -0.94, 0.11, 108],
    [109.22, 1.06, 0.18, -2.68, 27, 0.6],
    [110.42, 0.86, 0.54, -0.31, -15],
    [113.58, 1.32, 0.92, 0.77, -42],
    [116.44, 0.9, 1.31, 0.04, -32],
    [119.41, 1.38, 0.26, -1.15, 12],
    [126.17, 1.63, -0.06, 0.12, 4],
    [133.33, 1.56, 1.62, 0.43, -23],
    [136.39, 1.14, 1.21, 1.12, -34],
    [140.58, 1.42, 0.51, -0.41, 4],
    [144.77, 1.51, 1.73, 1.27, -34],
    [148.41, 1.43, 0.5, 0.02, -31],
    [153.66, 1.48, 1.61, 0.91, -25],
    [158.73, 1.37, 1.18, 1.88, -8],
    [162.17, 1.42, 1.28, 1.11, -49],
    [166.29, 1.38, 1.61, 0.46, -54],
    [169.63, 1.35, 1.04, 1.29, -24],
    [173.68, 1.22, 1.53, 0.38, -23],
    [178.18, 1.65, 0.45, -0.64, 3],
    [182.31, 1.73, 1.93, 0.74, -32],
    [186.93, 1.53, 0.33, -0.3, 9],
    [191.93, 1.52, 1.66, 0.95, -29],
    [196.22, 1.24, 1.56, 2.03, -16],
    [198.15, 0.88, 1.39, 2.54, -35],
    [201.1, 1.44, 0.73, 1.92, 4],
    [204.29, 1.3, 0, 2.22, 0],
  ],
  "yodel-grandma": [
    [106.59, 0.53, -3.34, 2.03, 39],
    [108.02, 1.23, -2.21, 1.18, 61],
    [109.57, 1.52, -0.56, -0.46, 87],
    [110.95, 1.33, -0.89, 1.58, 23],
    [113.88, 1.25, -0.68, 0.91, 55],
    [116.67, 1.16, -0.04, 1.61, 26],
    [119.43, 1.73, -1.66, 1.39, 12],
    [126.58, 1.51, -1.71, 0.27, 25],
    [133.33, 1.44, -1.82, 1.4, 23],
    [137.76, 1.14, -0.84, 1.22, 39],
    [143.69, 1.43, -1.84, 0.97, 6],
    [147.22, 1.4, -0.86, 1.37, 41],
    [154.48, 1.4, -0.49, 0.69, 31],
    [158.47, 1.25, -0.39, 1.25, 26],
    [163.04, 1.26, -0.45, 2.19, 6],
    [165.82, 1.21, 0.04, 2.02, 42],
    [169.88, 1.05, -0.36, 1.33, 44],
    [174.31, 1.25, 0.21, 0.86, 6],
    [177.02, 1.61, -1.47, 1.37, 14],
    [179.67, 1.45, 0.44, 2.15, -11],
    [182.71, 1.55, -1.64, 1.41, 26],
    [187.74, 1.39, -1.71, 2.27, 4],
    [191.64, 1.48, -0.58, 1.13, 21],
    [195.71, 1.25, -1.63, 1.45, 14],
    [199.56, 1.3, -1.76, 1.02, 33],
    [203.74, 1.7, -3.34, 2.03, 39],
    [204.77, 0.76, -3.65, 1.56, 34],
  ],
};

function plan(seat, marks) {
  const stops = [[0, seat.x, seat.z, (seat.face * 180) / PI, seat.y]];
  for (const [at, duration, x, z, face, y = 0] of marks ?? []) {
    const [, ...from] = stops.at(-1);
    stops.push([at - duration, ...from], [at, x, z, face, y]);
  }
  return { stops, times: stops.map((s) => s[0]) };
}
const paths = Object.fromEntries(Object.entries(cast).map(([id, seat]) => [id, plan(seat, moves[id])]));

export function blockAt(id, t) {
  const { stops, times } = paths[id],
    k = Math.max(0, lastAt(times, t));
  const [a, x, z, face, y] = stops[k],
    [b, X, Z, F, Y] = stops[k + 1] ?? stops[k];
  const r = b === a ? 0 : ramp(a, b, t);
  const d = Math.hypot(X - x, Z - z);
  const moving = d > 0.12 ? sin(PI * r) ** 0.75 : 0;
  const direction = (Math.atan2(X - x, Z - z) * 180) / PI;
  const angle = lerp(face, F, r);
  // A backward step can pass through 180°. The sine keeps a turn
  // continuous when the direction crosses the angular wrap.
  const turn = 43 * sin(((direction - angle) * PI) / 180) * moving;
  const steps = Math.max(2, Math.round(d / 0.48));
  return {
    x: lerp(x, X, r),
    z: lerp(z, Z, r),
    y: lerp(y, Y, r),
    face: angle + turn,
    moving,
    phase: PI * steps * r,
    stride: d / steps,
    bearing: ((direction - angle - turn) * PI) / 180,
  };
}

export function transport(score, t) {
  const beat = beatAt(score, t),
    bars = score.downbeats;
  const i = clamp(Math.floor(beat / 4), 0, bars.length - 2);
  return { beat, bar: 1 + beat / 4, bpm: Math.round(240 / (bars[i + 1] - bars[i])) };
}

export function compilePlay(meta) {
  const onsets = (id) => meta.noteSpans[id].filter((_, i) => !(i % 2));
  const syllables = meta.lyrics.flatMap((w) => w.starts ?? [w.t]).sort((a, b) => a - b);
  const hooks = meta.lyrics.filter((w) => w.text.startsWith("Yo-de-"));
  const ram = meta.lyrics.flatMap((w) =>
    w.text.startsWith("RAM")
      ? [w.t]
      : (w.syllables?.flatMap((s, i) => (s.startsWith("RAM") || s.startsWith("ZOOM") ? [w.starts[i]] : [])) ?? []),
  );
  const phrases = [];
  for (const w of meta.lyrics) phrases[w.phrase] ??= w.t;
  return {
    duration: meta.duration,
    downbeats: meta.downbeats,
    phrases,
    ram,
    syllables,
    hooks,
    hits: onsets("bd"),
    snare: onsets("snare"),
    lead: onsets("yodel"),
    pitch: meta.pitches.yodel,
    changes: meta.sections.map((s) => s.start),
  };
}
export const span = (t, start, end, fade = 0.4) => ramp(start - fade, start, t) * (1 - ramp(end, end + fade, t));

export function playAt(score, t, reduced = false) {
  const beat = beatAt(score, t),
    p = score.phrases;
  const since = (times) => t - (times[lastAt(times, t)] ?? -100);
  const strike = (times, k = 12) => (reduced ? 0 : Math.exp(-k * since(times)));
  const note = lastAt(score.lead, t),
    pitch = score.pitch[Math.max(0, note)];
  const hook = score.hooks.find((w) => t >= w.t - 0.24 && t < w.t + w.dur + 0.18);
  const chorus = Math.max(span(t, p[17], p[25], 1), span(t, p[48], p[56], 1), span(t, p[64], p[72], 1));
  const drop = span(t, p[25], p[36], 0.55),
    finale = span(t, p[60], p[72], 0.9);
  const servers = Math.max(span(t, p[44], p[48] - 0.82, 1.4), span(t, p[57], p[58] - 0.7, 0.72));
  const flue = Math.max(span(t, 5.91, 9.31, 0.61), span(t, 108.52, 110.48, 0.47));
  const wrath = Math.max(span(t, 106.32, p[44] - 0.63), span(t, 163.14, 169.9));
  const flight = Math.max(span(t, 53.74, 95.34, 1.93), span(t, 135.35, 153.75, 1.86), span(t, 170.91, 199.19, 1.7));
  const fountain = span(t, 170.18, 176.5, 0.66);
  const quiet = Math.max(1 - ramp(5.4, 10, t), span(t, p[56], p[60] - 1), ramp(200.72, 203.55, t));
  return {
    t,
    beat,
    reduced,
    clock: reduced ? 0 : t,
    chorus,
    drop,
    finale,
    servers,
    flue,
    wrath,
    flight,
    fountain,
    quiet,
    kick: strike(score.hits),
    snare: strike(score.snare),
    voice: strike(score.syllables, 9),
    accent: strike(score.ram, 3.4),
    yodel: hook ? span(t, hook.t, hook.t + hook.dur, 0.18) : 0,
    high: clamp((pitch - 63) / 16, 0, 1),
    pitch,
    dark: ramp(211.38, 212.34, t),
    section: lastAt(score.changes, t),
  };
}

// The ram starts as the little figure in the clock. The first yodel releases
// it. In the two breaks it dives over the orchestra and turns on the spot.
export function ramAt(show) {
  const { t, clock, flight, drop, finale, high, yodel, accent, reduced } = show;
  const distance = drop * span(t, 82.8, 95.5, 1.1);
  const a = (clock - 52.4) * 0.71,
    x = sin(a) * 4.13,
    z = cos(a) * 2.05;
  const dive = distance * (0.5 + 0.5 * cos(a * 1.95));
  const climb = Math.max(span(t, 77.48, 80.48, 1.48), span(t, 91.44, 93.74, 0.88));
  const roll = reduced ? 0 : -0.2 * sin(a) - 0.29 * dive;
  const size = lerp(0.31, 1.34 + 0.13 * finale, flight);
  return {
    size,
    roll,
    x: x * flight,
    y: lerp(
      6.08,
      5.32 + 0.48 * sin(a * 1.94) + (reduced ? 0 : high * yodel * 0.22) + accent * 0.27 - 0.71 * dive + 3.2 * climb,
      flight,
    ),
    z: lerp(-4.44, -1.17 + 0.81 * z + 3.32 * dive, flight),
    yaw: flight * (reduced ? 0.28 : 1.14 * cos(a)),
    nod: reduced ? 0 : 0.13 * sin(3.1 * clock) - 0.17 * accent,
    phase: reduced ? 0.3 : (show.beat * PI) / 2,
  };
}
