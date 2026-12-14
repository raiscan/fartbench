import { ANK, add, beatAt, blend, clamp, lastAt, lerp, mix3, qrot, ramp, solve, stance } from "../rig/performer.js";
import { blockAt, cast, playAt, span } from "./play.js";

const { sin, cos, PI } = Math;
const acting = {
  lead: [
    [0, "listen"],
    [4.3, "tell"],
    [5.6, "point"],
    [8.33, "shock"],
    [10.6, "listen"],
    [19.17, "tell"],
    [24.64, "point"],
    [27.5, "shock"],
    [30.4, "count"],
    [32.8, "listen"],
    [35.29, "point"],
    [38.3, "tell"],
    [41.41, "listen"],
    [43.95, "letter"],
    [46.76, "point"],
    [49.39, "pray"],
    [51.52, "dance"],
    [55.34, "tell"],
    [58, "dance"],
    [60.76, "point"],
    [63.66, "stomp"],
    [65.65, "tell"],
    [68.15, "dance"],
    [73.7, "groove"],
    [80.22, "call"],
    [83.35, "groove"],
    [96.93, "point"],
    [100.11, "tell"],
    [102.4, "shock"],
    [105.37, "point"],
    [110.75, "listen"],
    [113.69, "tell"],
    [116.53, "listen"],
    [119.34, "pray"],
    [127.69, "plead"],
    [133.32, "dance"],
    [136.41, "tell"],
    [139.2, "dance"],
    [141.99, "plead"],
    [144.86, "stomp"],
    [149.52, "dance"],
    [155.61, "pray"],
    [162.16, "tell"],
    [163.44, "shock"],
    [169.81, "stomp"],
    [174.22, "dance"],
    [179.84, "cheer"],
    [182.69, "dance"],
    [184.7, "point"],
    [188.3, "stomp"],
    [190.23, "tell"],
    [193.78, "dance"],
    [196.1, "give"],
    [199.7, "cheer"],
    [201.2, "listen"],
  ],
  santa: [
    [0, "hang"],
    [8.52, "land"],
    [9.29, "listen"],
    [10.05, "count"],
    [12.1, "think"],
    [15.19, "shock"],
    [18.31, "groove"],
    [21.72, "sack"],
    [24.76, "dismiss"],
    [27.31, "grab"],
    [32.55, "give"],
    [35.2, "groove"],
    [38.11, "give"],
    [41.21, "scale"],
    [44.12, "sack"],
    [48.65, "groove"],
    [55.21, "think"],
    [57.93, "dance"],
    [63.7, "sack"],
    [68, "groove"],
    [80.36, "sack"],
    [83.4, "dance"],
    [97.06, "grab"],
    [99.58, "give"],
    [102.27, "grab"],
    [107.54, "shock"],
    [108.8, "hang"],
    [110.19, "land"],
    [110.88, "cower"],
    [113.81, "give"],
    [115.78, "cower"],
    [119.12, "pray"],
    [133.37, "groove"],
    [138.77, "cower"],
    [142.25, "sack"],
    [149.42, "groove"],
    [155.18, "listen"],
    [158.71, "queue"],
    [162.28, "listen"],
    [164.96, "cower"],
    [169.27, "surrender"],
    [171.3, "give"],
    [173.73, "shock"],
    [177.2, "groove"],
    [184.82, "listen"],
    [188.18, "dance"],
    [193.98, "groove"],
    [197.35, "give"],
    [200.62, "listen"],
    [203.19, "phone"],
    [209.56, "stare"],
  ],
  grandma: [
    [0, "knit"],
    [106.18, "ears"],
    [106.95, "charge"],
    [108.35, "tug"],
    [110.62, "scold"],
    [113.73, "listen"],
    [115.41, "dismiss"],
    [116.58, "ears"],
    [119.12, "pray"],
    [133.45, "stomp"],
    [136.31, "scold"],
    [139.34, "dance"],
    [144.66, "stomp"],
    [149.49, "dance"],
    [155.5, "listen"],
    [162.75, "scold"],
    [165.8, "charge"],
    [169.69, "point"],
    [172.26, "cheer"],
    [177.8, "dance"],
    [179.6, "cheer"],
    [182.56, "dance"],
    [188.25, "stomp"],
    [193.75, "cheer"],
    [196.43, "tell"],
    [201.07, "listen"],
    [204.57, "knit"],
  ],
  carol: [
    [0, "carol"],
    [5.97, "listen"],
    [8.44, "box"],
    [10.1, "shock"],
    [12.12, "carol"],
    [19.19, "groove"],
    [41.1, "carol"],
    [51.68, "dance"],
    [73.68, "box"],
    [80.25, "call"],
    [83.23, "box"],
    [88.7, "dance"],
    [91.4, "box"],
    [94.28, "dance"],
    [97.1, "groove"],
    [105.61, "shock"],
    [110.98, "listen"],
    [119.34, "pray"],
    [133.33, "dance"],
    [155.53, "carol"],
    [162.07, "listen"],
    [165.77, "shock"],
    [169.78, "box"],
    [174.28, "cheer"],
    [177.11, "dance"],
    [200.95, "box"],
    [204.3, "listen"],
  ],
};
for (const cues of Object.values(acting)) cues.times = cues.map((c) => c[0]);

function gesture(mode, show, voice, part) {
  const { beat, high, clock, reduced, voice: attack } = show;
  const scale = reduced ? 0 : 1;
  const b = beat * PI,
    bounce = (1 - cos(2 * b)) * 0.5 * scale,
    swing = sin(b * 0.5 + part * 0.58) * scale;
  const lift = sin(b) * scale,
    open = 4 * voice + 3 * attack,
    wave = sin(7 * clock);
  const rest = [13, -29, 23],
    hip = [8, -19, -21];
  // Hand targets are relative to the upper chest. In the body frame X
  // points forwards and the right hand is on positive Z.
  function pose(r = rest, l = [13, -29, -23], body = {}, brow = 0.16, look = 0, lid = 0) {
    return {
      s: stance({ y: -3 - bounce * 1.7, Rz: 13, Lz: -13, nt: 4 * swing, nf: -4 * voice, ...body }),
      r,
      l,
      brow,
      look,
      lid,
    };
  }
  switch (mode) {
    case "listen":
      return pose(rest, hip, { nt: 10 * swing, nb: 6 }, 0.34, 0);
    case "knit":
      return pose(
        [28, -15 + 3 * wave, 7],
        [28, -15 - 3 * wave, -7],
        { y: -35, tip: 4, nf: 19, Rx: 37, Lx: 36 },
        0.15,
        -0.32,
        0.16,
      );
    case "hang":
      return pose(
        [13, 49, 25],
        [12, 49, -25],
        { y: -6, tip: 8, Rx: 20 * wave, Lx: -20 * wave, Ry: ANK[1] + 16 + 15 * wave, Ly: ANK[1] + 16 - 15 * wave },
        0.92,
        0.38,
      );
    case "land":
      return pose([32, -7, 33], [31, -7, -34], { y: -24, tip: 24, Rz: 24, Lz: -24, nf: -16 }, 0.82);
    case "shock":
      return pose([21, 16, 22], [24, 21, -21], { tip: -9, y: -8, sf: 6, nb: -9 }, 0.94, 0.23);
    case "tell":
      return pose(
        [36, 1 + open + 10 * swing, 24],
        [25, -6 + open - 13 * swing, -33],
        { st: 11 * swing, lean: 5 * lift, tip: 3 },
        0.5 * voice,
      );
    case "think":
      return pose([11, 29, 14], hip, { nb: 14, nt: 10 * swing, nf: 5 }, 0.72, 0.28);
    case "count":
      return pose([35, 5 + open + 6 * lift, 14], [18, -4, -17], { tip: 5 * lift, nt: -12 }, 0.66);
    case "call":
      return pose([18, 23, 12], [33, 22 * lift, -41], { st: -12, nb: -7, lean: 6 * swing }, 0.64, 0.1);
    case "point":
      return pose([37, 9 + open, 29], [9, -16, -23], { st: 9, tip: 6, nt: 13 }, 0.64, 0.08);
    case "sack":
      return pose([17, 9 + open, 32], [8, -2, -26], { st: 17, lean: 9 * swing }, 0.47);
    case "dismiss":
      return pose([25, 12 + 7 * wave, 22 + 15 * wave], hip, { nt: -24, lid: 0.37 }, -0.27);
    case "grab":
      return pose([46 + 4 * wave, -5 + 8 * wave, 14], [17, -14, -21], { y: -9, tip: 13, sf: 9, nt: -14 }, 0.51, -0.19);
    case "give":
      return pose([39, 2 + open, 12], [19, -8, -23], { tip: 6, nf: 5, st: 2 }, 0.54, -0.1);
    case "letter":
      return pose([34, 5, 11], [31, 5, -8], { nf: 13 }, 0.53, -0.33);
    case "scale":
      return pose(
        [23, 11 + open + 14 * lift, 44],
        [26, 16 + open - 13 * lift, -43],
        { sf: -6, st: 12 * swing, nf: -5 },
        0.61,
        0.19,
      );
    case "plead":
      return pose([34, 1 + open, 17], [34, 1 + open, -17], { sf: 7, tip: 7, nf: -7 }, 0.88, 0.1);
    case "pray":
      return pose([26, 4, 3], [26, 4, -3], { sf: 2, nf: -13 * voice + 6 }, 0.32, 0.15, 0.23);
    case "queue":
      return pose([33, 1, 17], [12, -18, -17], { sf: -3, nb: -8 }, -0.38, 0, 0.31);
    case "phone":
    case "stare":
      return pose(
        [37, 6, 19],
        [17, -26, -22],
        { nt: mode === "phone" ? 17 : 0, nf: mode === "phone" ? 21 : -6 },
        0.83,
        mode === "phone" ? -0.28 : 0.09,
      );
    case "ears":
      return pose([7, 23, 17], [24, 5, -37], { y: -6, nb: 11, tip: 8 }, -0.62);
    case "charge":
    case "tug":
    case "scold":
      return pose(
        [39 + 4 * wave, 13 + open, 11],
        mode === "tug" ? [39, 16, -11] : hip,
        { y: -9, Rz: 19, Lz: -19, Rx: 13, Lx: -11, tip: 10, st: -13, nf: -5, nt: 11 },
        -0.88,
        0.08,
      );
    case "cower":
    case "surrender":
      return pose([27, 30, 22], [27, 32, -23], { y: mode === "cower" ? -14 : -34, tip: -6, sf: 6, nb: 9 }, 0.93, 0.22);
    case "carol":
      return pose(
        [26, -5 + open, 13],
        [26, -5 + open, -13],
        { nf: 5 - 9 * voice, st: 8 * swing, lean: 4 * swing },
        0.36,
        0,
      );
    case "box":
      return pose(
        [16, 17, 9],
        [12, 17, -10],
        { sf: 7 * attack, tip: 5 + 3 * bounce, y: -5 - 6 * bounce, st: 14 * swing, nf: 6 * lift },
        -0.36,
        0.04,
      );
    case "yodel":
      return pose(
        [16, 24 + 19 * high + 7 * lift, 43 - 13 * high],
        [11, 23, -15],
        {
          st: 13 * swing,
          nf: -7 - 10 * high,
          lean: 10 * swing,
          nb: 7 * lift,
          y: -5 - 7 * bounce,
          Rx: 9 * lift,
          Lx: -9 * lift,
          Ry: ANK[1] + 14 * Math.max(0, lift),
          Ly: ANK[1] + 14 * Math.max(0, -lift),
        },
        0.75,
        0.24,
      );
    case "cheer":
      return pose(
        [18, 44 + 9 * lift, 27],
        [18, 44 - 9 * lift, -26],
        { y: -4 - 7 * bounce, lean: 9 * swing, nt: 13 * swing, nf: -11 },
        0.87,
        0.26,
      );
    case "stomp":
      return pose(
        [19, 15 + 23 * lift, 28],
        [19, 15 - 23 * lift, -28],
        {
          y: -7 - 8 * bounce,
          st: 21 * swing,
          Rz: 19,
          Lz: -19,
          Ry: ANK[1] + 19 * Math.max(0, lift),
          Ly: ANK[1] + 19 * Math.max(0, -lift),
        },
        0.44,
      );
    case "dance":
    case "groove": {
      const h = mode === "dance" ? 18 : 3,
        k = mode === "dance" ? 1 : 0.54;
      return pose(
        [23, h + 17 * swing + open, 34 + 11 * lift],
        [23, h - 17 * swing + open, -34 + 11 * lift],
        {
          lean: 9 * swing,
          st: 18 * swing,
          nt: -14 * swing,
          nb: 6 * swing,
          z: 6 * swing,
          y: -6 - 8 * bounce * k,
          Ry: ANK[1] + 12 * k * Math.max(0, lift),
          Ly: ANK[1] + 12 * k * Math.max(0, -lift),
          Rz: 16,
          Lz: -16,
        },
        0.3 + voice * 0.39,
        0.09,
      );
    }
    default:
      throw Error(mode);
  }
}

function between(a, b, u) {
  return {
    s: blend([
      [1 - u, a.s],
      [u, b.s],
    ]),
    r: mix3(a.r, b.r, u),
    l: mix3(a.l, b.l, u),
    brow: lerp(a.brow, b.brow, u),
    look: lerp(a.look, b.look, u),
    lid: lerp(a.lid, b.lid, u),
  };
}

export function yodelPose(id, t, score, state, { k, reduced }) {
  const home = cast[id],
    b = blockAt(id, t),
    show = playAt(score, t, reduced);
  const part = Number(id.at(-1)) || 0,
    role = part ? "carol" : id.slice(6),
    cues = acting[role];
  const voice = clamp((state?.level ?? 0) * 2.4, 0, 1);
  const i = lastAt(cues.times, t + 0.12),
    [at, mode] = cues[i];
  let p = gesture(mode, show, voice, part);
  if (i > 0 && t < at + 0.2) p = between(gesture(cues[i - 1][1], show, voice, part), p, ramp(at - 0.12, at + 0.2, t));
  if (role === "lead" && show.yodel > 0) p = between(p, gesture("yodel", show, voice, part), show.yodel);
  const { s, r, l, brow, look, lid } = p;

  const rot = home.face - PI / 2,
    dx = b.x - home.x,
    dz = b.z - home.z;
  s.rx = (dx * cos(rot) - dz * sin(rot)) / k;
  s.rz = (dx * sin(rot) + dz * cos(rot)) / k;
  s.ry = (b.y - home.y) / k;
  s.rt = b.face - (home.face * 180) / PI;
  // Each path contains an integer number of steps. Displace the feet in
  // the direction of travel, including the sideways steps and retreats.
  const walk = reduced ? 0 : b.moving,
    step = (cos(b.phase) * b.stride * 0.48) / k;
  for (const side of ["R", "L"]) {
    const sign = side === "R" ? 1 : -1;
    const up = Math.max(0, sign * sin(b.phase));
    s[side + "x"] = lerp(s[side + "x"], ANK[0] - sign * step * cos(b.bearing), walk);
    s[side + "z"] = lerp(s[side + "z"], sign * (12 + step * sin(b.bearing)), walk);
    s[side + "y"] = lerp(s[side + "y"], ANK[1] + 10 * up, walk);
    s[side + "p"] = walk * 12 * up;
  }
  s.y -= 2.8 * walk * Math.abs(sin(b.phase));
  if (!reduced && (mode === "cheer" || mode === "dance" || (show.yodel && role === "lead")))
    s.ry += 6 * show.accent * (1 - walk);
  const pose = solve(s, (_, { upperchest: { p: up, q } }) => ({
    R: { at: add(up, qrot(q, r)), pole: qrot(q, [-0.46, -0.58, 0.73]), turn: 24 },
    L: { at: add(up, qrot(q, l)), pole: qrot(q, [-0.46, -0.58, -0.73]), turn: -24 },
  }));
  pose.face = { lid, brow, look };
  return pose;
}

export const poseOf = () => yodelPose;
// The soldiers on the mantel march on the traced percussion. On the break
// they turn in sequence to show the working valve. Gas follows this pose too.
const ranks = { snare: 0, bd: 1, cym: 2, sop: 3, alto: 4, ten: 5, yodel: 6, reese: 7, sub: 8 };
export function memberPose(id, t, state, score) {
  const j = ranks[id],
    march = j < 3,
    b = beatAt(score, t) * PI,
    g = score.reduced ? 0 : 1;
  const hit = score.onsets[lastAt(score.onsets, t)] ?? -10;
  const push = g * Math.exp(-13 * (t - hit)),
    power = state?.drive?.l ?? 0;
  const rock = sin(b * 0.5 + 0.45 * j) * g,
    step = sin(b) * g;
  const turn = score.reduced
    ? 0
    : Math.max(span(t, 77.98 + j * 0.14, 79.67 + j * 0.14, 0.61), span(t, 91.26 + j * 0.14, 93.43 + j * 0.14, 0.71));
  const s = stance({
    y: -4 - 8 * push - 3 * power,
    tip: power * 6 + turn * 32,
    rt: (j % 2 ? 1 : -1) * turn * 180,
    st: rock * 12,
    nf: -6 * power - 18 * turn,
    nb: 5 * rock,
    lean: 5 * rock,
    Rz: 16,
    Lz: -16,
    Rx: 7 * step,
    Lx: -7 * step,
    Ry: ANK[1] + (march ? 22 : 8) * Math.max(0, step),
    Ly: ANK[1] + (march ? 22 : 8) * Math.max(0, -step),
  });
  return solve(s, (_, { upperchest: { p, q } }) => {
    const hand = (side) => ({
      at: add(
        p,
        qrot(
          q,
          march
            ? [29 + 6 * step * side, 17 * step * side + 14 * push - 8, 23 * side]
            : [24, 4 + 13 * rock * side + 27 * power, side * (23 + 9 * push)],
        ),
      ),
      pole: qrot(q, [-0.5, -0.59, 0.7 * side]),
      turn: 32,
    });
    return { R: hand(1), L: hand(-1) };
  });
}
