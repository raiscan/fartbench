import { beatAt, lastAt, ramp, solve, stance } from "../rig/performer.js";
import { batch, disposeTree, group } from "./geometry.js";
import { handPoints } from "./gauntlets.js";

const gold = 0xeeb963,
  black = 0x19142b,
  chrome = 0x9687a1,
  red = 0xa2253a,
  blue = 0x175789;
const floor = -81,
  flat = [Math.PI / 2, 0, 0],
  turn = Math.PI * 2;

// A stick rebounds from its last note and starts descending before the next.
// Even the two pedals follow their own hits through the double-kick runs.
function strike(t, onsets, reduced) {
  const i = lastAt(onsets, t);
  const past = t - (onsets[i] ?? -10),
    next = (onsets[i + 1] ?? Infinity) - t;
  const up = ramp(0, 0.115, past) * (1 - ramp(0, 0.17, 0.17 - next));
  return {
    up: (reduced ? 0.18 : up) * (0.15 + 0.85 * (1 - ramp(0.18, 0.64, next))),
    hit: reduced ? 0 : Math.exp(-16 * past),
  };
}

export function drumPose(id, t, state, score) {
  const R = strike(t, score.right, score.reduced),
    L = strike(t, score.left, score.reduced);
  const bounce = score.reduced ? 0 : Math.cos(beatAt(score, t) * Math.PI) * Math.min(1, state.drive.slow);
  const kick = id === "bd";
  const s = stance({
    x: -3,
    y: -42,
    sf: 8 + 7 * bounce,
    nf: 6 + 13 * bounce,
    nt: 9 * (L.up - R.up),
    sb: 5 * (R.hit - L.hit),
    Rx: 39,
    Lx: 39,
    Rz: 21,
    Lz: -21,
    Rs: 9,
    Ls: 9,
    Ry: -75 + 5 * R.up,
    Ly: -75 + 5 * L.up,
    Rp: kick ? 24 * R.hit : 0,
    Lp: kick ? 24 * L.hit : 0,
  });
  const hand = (k, u) => ({
    at: [33 - 8 * u, (id === "cym" ? 10 : 0) + 24 * u, k * (16 + 9 * u)],
    pole: [-0.18, -0.25, 0.82 * k],
    turn: 10,
    wrist: -13 + 16 * u,
  });
  const q = solve(s, () => ({ R: hand(1, R.up), L: hand(-1, L.up) }));
  q.strokes = [R, L];
  return q;
}

function stool(b) {
  b.rod([-4, -48, 0], [-4, -44, 0], 15, 16, black, 20);
  b.rod([-4, floor, 0], [-4, -48, 0], 2.4, 1.8, chrome);
  b.rod([-4, floor, 0], [-4, floor + 1, 0], 14, 12, black, 16);
}

function tripod(b, x, y, z) {
  b.rod([x, floor, z], [x, y, z], 1.55, 1.02, chrome);
  for (let i = 0; i < 3; i++) {
    const a = (turn * i) / 3;
    b.rod([x, floor + 19, z], [x + 15 * Math.sin(a), floor, z + 15 * Math.cos(a)], 1.18, 0.88, chrome);
  }
}

function kick(b, lit, z) {
  const y = -55,
    front = 86;
  const at = (x) => [x, y, z];
  b.rod(at(50), at(front), 24, 24, red, 24);
  b.rod(at(front), at(front + 1), 23, 23, black, 24);
  for (const x of [50, front]) b.ring(at(x), 24, 1.6, gold, [0, Math.PI / 2, 0], 24);
  const p = (a, r, x = front + 1.5) => [x, y + r * Math.sin(a), z + r * Math.cos(a)];
  for (let j = 0; j < 12; j++) {
    const a = (j * turn) / 12;
    b.rod(p(a, 24, 52), p(a, 24, 84), 0.62, 0.62, chrome, 5);
    lit.rod(p(a, 10), p(a, j % 3 === 0 ? 20 : 15), 2.1, 0.1, 0xff782e, 5);
    b.rod(p(a, 9), p(a + (turn * 5) / 12, 9), 0.95, 0.95, gold, 5);
  }
  lit.ring(at(front + 1.5), 21, 0.7, 0xff632d, [0, Math.PI / 2, 0], 32);
}

function tom(b, x, y, z, r, colour) {
  b.rod([x, y - r, z], [x, y, z], r * 0.95, r, colour, 20);
  b.rod([x, y, z], [x, y + 0.4, z], r, r, 0xe2c395, 20);
  for (const h of [y, y - r]) b.ring([x, h, z], r, 0.94, gold, flat, 20);
  for (let i = 0; i < 8; i++) {
    const a = (turn * i) / 8,
      px = x + r * Math.sin(a),
      pz = z + r * Math.cos(a);
    b.rod([px, y - r, pz], [px, y, pz], 0.68, 0.68, chrome, 5);
  }
  tripod(b, x, y - r, z);
}

function cymbal(b, x, y, z, r) {
  tripod(b, x, y + 5, z);
  b.rod([x, y, z], [x, y + 2.6, z], r, r * 0.27, gold, 24);
  b.rod([x, y + 2.6, z], [x, y + 4.6, z], r * 0.27, 1.8, gold, 16);
  b.rod([x, y - 1, z], [x, y, z], r * 0.9, r, 0xab6727, 24);
  b.ring([x, y + 0.6, z], r * 0.86, 0.47, 0xfdd5a1, flat, 24);
}

// Body centimetres throughout. The drum skins, chrome and floor hardware
// share one static mesh per player. Only the sticks and kick lights animate.
export function percussion(T, id, rig) {
  const kit = new T.Group();
  const shell = batch(T, kit, "Kit", { metalness: 0.53, roughness: 0.37 });
  stool(shell);
  const sticks = [],
    sparks = [];
  for (const k of [1, -1]) {
    const z = k * 18;
    if (id === "bd") {
      const lit = batch(T, kit, "Kick pulse", { lit: false });
      kick(shell, lit, k * 26);
      sparks.push(lit.build());
      tom(shell, 59, -7, z, 15, red);
    } else if (id === "snare") {
      tom(shell, 59, -7, z, 16, red);
      if (k === 1) tom(shell, 26, -16, 51, 18, red);
      else cymbal(shell, 36, 18, -49, 19);
    } else {
      cymbal(shell, 58, 2, z, k === 1 ? 17 : 16);
      cymbal(shell, 37, k > 0 ? 17 : 24, k * 51, 21);
    }
    const pivot = group(T, kit, "Stick");
    const stickshell = batch(T, pivot, "Maple", { lit: false });
    stickshell.rod([-8, 0, 0], [23, 0, 0], 1.05, 0.71, 0xffe2b4);
    stickshell.oval([23, 0, 0], [1.81, 1.1, 1.1], 0xffc351);
    stickshell.build();
    const side = k > 0 ? "R" : "L",
      bone = rig.bone("hand." + side);
    const grip = new T.Vector3(...rig.header.points["finger3-1." + side]).sub(rig.H[bone]).multiplyScalar(0.73);
    sticks.push({ pivot, bone, grip, k });
  }
  shell.build();
  const along = new T.Vector3(1, 0, 0),
    dir = new T.Vector3();
  return {
    group: kit,
    update(q) {
      sticks.forEach(({ pivot, bone, grip, k }, i) => {
        const { up, hit } = q.strokes[i];
        pivot.position.copy(grip).applyQuaternion(rig.S[bone]).add(rig.P[bone]);
        dir.set(60 - 19 * up, (id === "cym" ? 4 : -6) + 65 * up, 18 * k).sub(pivot.position);
        pivot.quaternion.setFromUnitVectors(along, dir.normalize());
        sparks[i]?.material.color.setScalar(0.35 + hit);
      });
    },
    dispose() {
      disposeTree(kit);
    },
  };
}

// A pair of coiled bass horns in front, and two outsized whistling
// pipes above the gallery. +Y in the bell's frame is the jet axis.
export function brass(T, id, accent) {
  const base = new T.Group(),
    tall = id === "shriek" || id === "howl";
  const s = id === "horn" || id === "shriek" ? 1 : -1;
  const lacquer = s > 0 ? red : blue;
  const metal = batch(T, base, "Coiled brass", { metalness: 0.56, roughness: 0.28 });
  stool(metal);
  const h = tall ? 61 : 34,
    z = (tall ? 47 : 39) * s;
  metal.sweep(
    [
      [34, 17, 0],
      [38, 1, -16 * s],
      [41, -24, 0],
      [35, -27, z * 0.72],
      [24, -13, z],
      [16, 12, z],
      [15, h, z],
    ],
    [2.1, 2.9, 3.5, 4.6, 5.34, 6.5, 8],
    gold,
    12,
    35,
  );
  for (let k = 0; k < 3; k++) {
    const y = -11 + 4 * k;
    metal.sweep(
      [
        [35, 12, k * 6 * s],
        [39, y, k * 6 * s],
        [39, y - 5, (22 + k * 3) * s],
        [34, 18, (22 + k * 3) * s],
        [29, 20, 13 * s],
      ],
      [1.67, 1.81, 1.62, 1.92, 1.74],
      k === 1 ? chrome : gold,
    );
    metal.rod([37, -9, (k - 1) * 5.42], [37, 14, (k - 1) * 5.42], 2.31, 2.31, lacquer, 10);
    metal.rod([37, 13, (k - 1) * 5.42], [37, 18, (k - 1) * 5.42], 1.19, 1.33, chrome);
    metal.oval([37, 18, (k - 1) * 5.42], [2.52, 0.86, 2.52], gold);
  }
  for (let y = 5; y < h; y += 8) metal.ring([15.6, y, z], 7.18, 1.32, lacquer, flat, 14);
  metal.build();
  const bell = group(T, base, "Flared bell", [15, h, z]);
  const bellMetal = batch(T, bell, "Bell mouth", { metalness: 0.48, roughness: 0.31 });
  const light = batch(T, bell, "Resonator", { lit: false });
  const len = tall ? 54 : 38,
    radius = tall ? 31 : 22;
  const lip = (u) => 7 + (radius - 7) * u ** 3;
  const path = Array.from({ length: 13 }, (_, i) => new T.Vector2(lip(i / 12), (len * i) / 12));
  bellMetal.add(new T.LatheGeometry(path, 32), gold);
  bellMetal.add(
    new T.LatheGeometry(
      path.map((v) => new T.Vector2(v.x - 0.56, v.y)),
      32,
    ),
    lacquer,
  );
  bellMetal.ring([0, len, 0], radius, 1.81, gold, flat, 32);
  bellMetal.rod([0, len * 0.49, 0], [0, len * 0.5, 0], lip(0.5) - 0.35, lip(0.5) - 0.4, black, 24);
  light.ring([0, len * 0.56, 0], lip(0.56) - 0.9, 0.86, accent, flat, 24);
  light.ring([0, len, 0], radius - 1.84, 0.83, accent, flat, 32);
  for (let j = 0; j < 12; j++) {
    const a = (j * turn) / 12;
    const at = (r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
    bellMetal.sweep(
      [0.05, 0.46, 0.72, 0.9, 1].map((u) => at(lip(u), u * len)),
      [1.21, 1.43, 1.57, 2.18, 0.95],
      j % 2 ? lacquer : gold,
      6,
    );
    if (tall && j % 2 === 0) bellMetal.rod(at(radius, len), at(radius + 6, len + 12), 2.58, 0.06, gold, 6);
  }
  bellMetal.build();
  const coil = light.build();
  const mouth = group(T, bell, "Resonator lip", [0, len, 0]);
  return {
    group: base,
    mouth,
    update(_q, { drive }) {
      bell.rotation.z = (tall ? -0.32 : -0.74) + 0.19 * drive.p;
      bell.rotation.x = s * (0.23 + 0.14 * drive.f);
      coil.material.color.setScalar(0.34 + 1.84 * drive.l);
    },
    dispose() {
      disposeTree(base);
    },
  };
}

export function keyPose(t, { drive }, score) {
  const beat = beatAt(score, t);
  const play = score.reduced ? 0 : Math.min(1, drive.slow * 1.7);
  const sway = play * Math.sin((Math.PI * beat) / 2 + score.seed * 6);
  const S = stance({
    y: -43.5,
    x: -2,
    sf: 8 + sway * 3,
    nf: 9 + play * 7 * Math.cos(Math.PI * beat),
    sb: sway * 3,
    z: sway * 2,
    Rx: 40,
    Lx: 40,
    Rz: 16,
    Lz: -16,
    Rs: 6,
    Ls: 6,
  });
  const hand = (k) => {
    const { up } = strike(t, k > 0 ? score.right : score.left, score.reduced);
    const offset = score.reduced ? 0 : (drive.f - 0.5) * 13;
    const y = 12.14 + 3.6 * up * play + 2.4 * (1 - play);
    return { at: [37.5, y, k * 17 + offset + 2.4 * sway], pole: [0.1, -1, k * 0.7], turn: 58, wrist: 30 };
  };
  return solve(S, () => ({ R: hand(1), L: hand(-1) }));
}

export function keyboard(T, rig) {
  const synth = new T.Group();
  const b = batch(T, synth, "Crystal keys", { metalness: 0.42, roughness: 0.34 });
  stool(b);
  for (const k of [-1, 1]) {
    b.rod([56, floor, k * 31], [56, -4, -k * 35], 2.6, 2.21, chrome);
    b.rod([41, floor, k * 31], [68, floor, k * 31], 1.84, 1.84, black);
    b.box([55, 1, k * 49], [25, 11, 6], blue);
  }
  b.box([54, -1, 0], [23, 6, 96], black);
  b.box([65, 2, 0], [6, 11, 95], blue);
  b.box([68, 5, 0], [0.54, 1.22, 93], gold);
  for (let j = -14; j <= 14; j++) {
    b.box([52, 2.43, j * 3.1], [16, 1.41, 2.92], 0xf5eee0);
    if (j < 14 && ![2, 6].includes((j + 14) % 7)) b.box([56, 3.91, j * 3.1 + 1.55], [8, 1.91, 1.65], black);
  }
  b.build();
  const light = new T.InstancedMesh(new T.OctahedronGeometry(), new T.MeshBasicMaterial({ toneMapped: false }), 21);
  const m = new T.Matrix4(),
    colour = new T.Color();
  light.frustumCulled = false;
  synth.add(light);
  // Curve the tips down to the front of the white keys. The wrist
  // rises between strikes while the hands travel along the manual.
  const hands = [-1, 1].map((s) => {
    const bone = rig.bone(s > 0 ? "hand.R" : "hand.L");
    const points = handPoints(T, rig, bone).map(({ i, blend, x, reach, z }) => ({
      i,
      blend,
      x: 0.72 * reach,
      y: 0.86 * s * z - 5.23 * ramp(11, 19, reach),
      z: -s * x,
    }));
    return { bone, points };
  });
  return {
    group: synth,
    update(q, state, _t, posed) {
      for (const { bone, points } of hands) {
        const w = rig.P[bone];
        for (const { i, blend, x, y, z } of points) {
          posed[i] += blend * (w.x + x - posed[i]);
          posed[i + 1] += blend * (w.y + y - posed[i + 1]);
          posed[i + 2] += blend * (w.z + z - posed[i + 2]);
        }
      }
      const { l, f } = state.drive;
      for (let j = 0; j < 21; j++) {
        const e = l * Math.exp(-0.14 * (j - f * 20) ** 2);
        const h = 2 + Math.abs(j - 10) * 0.41 + e * 15;
        light.setMatrixAt(j, m.makeScale(1.91, h, 1.96).setPosition(67, 6 + h * 0.36, (j - 10) * 4.21));
        light.setColorAt(j, colour.setRGB(0.025 + 0.86 * e, 0.46 + 0.53 * e, 1.0));
      }
      light.instanceMatrix.needsUpdate = light.instanceColor.needsUpdate = true;
    },
    dispose() {
      disposeTree(synth);
    },
  };
}
