import { batch, group, random } from "../flames/geometry.js";
import { seating } from "../layout-yodel.js";
import { lights } from "./sky.js";
import { bell, dial, flat, gold, ivory, spruce, star } from "./craft.js";

const { sin, cos, PI } = Math;
const tau = PI * 2;

function clockwork(T, world) {
  const frame = group(T, world, "Midnight", [0, 6.08, -5.36]);
  const casework = batch(T, frame, "Brass escapement", { metalness: 0.46 });
  const bright = batch(T, frame, "Luminous hour markers", { lit: false });
  dial(T, frame, [0, 0, 0], 2.88, true);
  for (const [r, w, col] of [
    [3.23, 0.19, 0x86372c],
    [3.1, 0.085, gold],
    [2.92, 0.074, ivory],
    [2.07, 0.044, gold],
  ])
    casework.ring([0, 0, 0.02], r, w, col, undefined, 96);
  for (let j = 0; j < 60; j++) {
    const a = (j * tau) / 60,
      x = sin(a),
      y = cos(a);
    casework.box([x * 3.41, y * 3.41, 0], [0.146, 0.3, 0.35], gold, [0, 0, -a]);
    bright.oval([x * 3.02, y * 3.02, 0.137], [0.042, 0.042, 0.042], j % 5 ? 0xffb35b : 0xadfffe, undefined, 0);
    if (j % 5 === 0) star(T, casework, [x * 3.38, y * 3.38, 0.31], 0.19, gold);
  }
  for (const s of [-1, 1]) {
    casework.rod([s * 2.4, -5.98, -0.16], [s * 2.4, -2.14, -0.16], 0.25, 0.23, 0x802c37);
    casework.rod([s * 2.4, -2.31, -0.16], [s * 2.4, -2.14, -0.16], 0.36, 0.36, gold, 16);
    casework.sweep(
      [
        [s * 2.49, -2.72, -0.03],
        [s * 4.24, -1.69, -0.13],
        [s * 5.03, 0.39, -0.36],
        [s * 4.33, 1.2, -0.33],
        [s * 3.79, 0.61, -0.29],
        [s * 4.2, 0.21, -0.16],
      ],
      [0.15, 0.11, 0.104, 0.1, 0.076, 0.01],
      gold,
      8,
      32,
    );
    casework.sweep(
      [
        [s * 2.29, 2.57, -0.11],
        [s * 4.7, 2.09, 0.09],
        [s * 7.56, 1.59, 0.46],
        [s * 8.78, 0.88, 1],
      ],
      [0.17, 0.11, 0.08, 0.01],
      gold,
      8,
      28,
    );
  }
  casework.build();
  bright.build();
  const hands = [1.38, 1.98].map((length, j) => {
    const hand = group(T, frame, "Clock hand", [0, 0, 0.12 + 0.066 * j]);
    const b = batch(T, hand, "Lance", { metalness: 0.28 });
    b.rod([0, -0.41, 0], [0, length, 0], 0.075, 0.022, j ? ivory : gold);
    b.ring([0, length * 0.78, 0], 0.118, 0.031, gold, undefined, 12);
    star(T, b, [0, length, 0], 0.162, gold, 4);
    b.build();
    return hand;
  });
  const wheels = [];
  for (const s of [-1, 1])
    for (let i = 0; i < 2; i++) {
      const g = group(T, frame, "Wheel", [s * (i ? 5.63 : 3.69), i ? -2.15 : -1.28, 0.23]);
      const b = batch(T, g, "Cog", { metalness: 0.56 });
      for (let j = 0; j < 20; j++) {
        const a = (j * tau) / 20;
        b.box([cos(a), sin(a), 0], [0.25, 0.136, 0.12], gold, [0, 0, a]);
        if (!(j % 4)) b.rod([0, 0, 0], [cos(a), sin(a), 0], 0.06, 0.04, 0xb8642d);
      }
      b.ring([0, 0, 0], 0.91, 0.081, gold, undefined, 40);
      b.ring([0, 0, 0], 0.24, 0.063, ivory, undefined, 16);
      b.build();
      wheels.push(g);
    }
  return (show) => {
    const beat = show.reduced ? 0 : show.beat;
    const turns = beat / 64 + show.servers * 1.83;
    hands[0].rotation.z = 0.96 - (turns * PI) / 6;
    hands[1].rotation.z = -0.86 - turns * tau;
    wheels.forEach((w, i) => (w.rotation.z = (i % 2 ? 1 : -1) * turns * PI + 0.13 * i));
  };
}

function deck(T, world, wood, metal, buds) {
  const plinth = group(T, world, "Turntable", [0, 0, -0.65]);
  plinth.scale.z = 0.786;
  const b = batch(T, plinth, "Rosewood and gold");
  for (const [r, y, h, col] of [
    [8.96, -0.1, 0.1, 0x91452b],
    [8.89, -0.36, 0.24, 0x6d142c],
    [9.04, -0.61, 0.07, gold],
    [8.92, -0.87, 0.21, 0x124948],
    [9.12, -1.09, 0.074, 0xf8b54f],
    [8.83, -1.67, 0.54, 0x3d1d32],
    [8.94, -2.37, 0.2, 0x59182a],
  ]) {
    b.rod([0, y - h, 0], [0, y + h, 0], r, r, col, 96);
  }
  for (const r of [8.91, 8.62, 8.52, 7.95]) b.ring([0, 0.007, 0], r, 0.026, gold, flat, 96);
  for (let j = 0; j < 128; j++) {
    const a = (tau * j) / 128;
    b.box([8.22 * sin(a), 0.001, 8.22 * cos(a)], [0.17, 0.028, 0.28], j % 2 ? 0xebae41 : 0x0c4947, [0, a, 0]);
    if (!(j % 4)) {
      star(T, b, [sin(a) * 8.86, -1.65, cos(a) * 8.86], 0.33, gold, 6, [0, a, 0]);
      b.oval([8.91 * sin(a), -0.32, 8.91 * cos(a)], [0.075, 0.075, 0.075], ivory, undefined, 0);
      buds.push([[8.98 * sin(a), -0.31, 7.06 * cos(a) - 0.65], 0xffcc66, 0.67, j]);
    }
  }
  b.build();
  for (let j = -12; j <= 12; j++) {
    const x = j * 0.589;
    wood.box(
      [x, 0.003, -0.65],
      [0.58, 0.011, 1.55 * Math.sqrt(7.91 ** 2 - x * x)],
      [0x7e3e30, 0x824132, 0x914b31, 0x733c32][(j + 12) % 4],
    );
  }
  dial(T, world, [0, 0.018, 1.33], 3.64, false);
  // Choir gallery and individual valve pedestals.
  wood.box([-2.73, 0.25, -1.29], [3.67, 0.53, 1.24], 0x005449);
  for (const y of [0.08, 0.49]) metal.box([-2.73, y, -1.29], [3.74, 0.092, 1.3], gold);
  for (let j = 0; j < 12; j++) star(T, metal, [-4.32 + 0.29 * j, 0.28, -0.658], 0.093, gold, 4);
  for (const { x, y, z } of Object.values(seating)) {
    if (y > 2) continue;
    wood.rod([x, 0, z], [x, y, z], 1.07, 0.84, spruce, 16);
    for (const h of [y - 0.058, y * 0.32])
      metal.rod([x, h - 0.04, z], [x, h + 0.035, z], 1.07 - (0.21 * h) / y, 1.07 - (0.21 * h) / y, gold, 16);
    for (let i = 0; i < 7; i++) {
      const a = (i - 3) * 0.38;
      metal.rod([x + sin(a), 0.06, z + cos(a)], [x + 0.83 * sin(a), y - 0.04, z + 0.83 * cos(a)], 0.025, 0.026, gold);
    }
  }
  for (let i = -8; i <= 8; i++) {
    const a = i * 0.126,
      x = 8.38 * sin(a),
      z = 6.45 * cos(a) - 0.65;
    metal.rod([x, 0.01, z], [x, 0.16, z], 0.19, 0.13, 0x944b2d, 12);
    metal.oval([x, 0.192, z], [0.125, 0.1, 0.13], ivory, undefined, 1);
    buds.push([[x, 0.243, z], 0xffbc51, 0.71, i]);
  }
}

function canopy(T, b, buds) {
  for (const s of [-1, 1]) {
    const x = s * 8.4;
    b.rod([x, -0.5, -2.5], [x, 7.13, -2.5], 0.27, 0.19, 0x92322b, 12);
    for (const y of [0, 0.3, 3.6, 6.51, 6.77, 7.02])
      b.rod([x, y - 0.08, -2.5], [x, y + 0.08, -2.5], 0.339, 0.337, gold, 12);
    b.oval([x, 7.26, -2.5], [0.32, 0.43, 0.32], gold);
    star(T, b, [x, 7.84, -2.5], 0.54, gold);
    for (const k of [0, 1]) {
      const arc = [];
      for (let j = 0; j <= 32; j++) {
        const f = j / 32;
        const p = [s * (2.39 + f * 6), 8.08 - 1.02 * f - (2.16 + k * 1.52) * sin(PI * f), -4.83 + 2.31 * f + 0.57 * k];
        arc.push(p);
        if (!(j % 2)) {
          const [x, y, z] = p;
          const col = [0xffc53c, 0xff6d3c, 0x6fffd1, 0xffec9d][(j / 2 + k) % 4];
          b.oval([x, y - 0.086, z], [0.076, 0.116, 0.077], col, undefined, 0);
          buds.push([[x, y - 0.11, z + 0.033], col, 0.55, j]);
          if (j % 8 === 4) {
            const len = k ? 0.52 : 1.09;
            b.rod(p, [x, y - len, z], 0.012, 0.012, gold, 5);
            if (k) bell(b, [x, y - len - 0.21, z], 0.154);
            else star(T, b, [x, y - len - 0.23, z], 0.327, gold);
          }
        }
      }
      b.sweep(
        arc,
        arc.map(() => (k ? 0.035 : 0.062)),
        k ? gold : spruce,
        6,
        38,
      );
    }
  }
}

export function tree(T, world, x, z, h, buds) {
  const b = batch(T, world, "Festive fir", { facets: true, metalness: 0.08 });
  b.rod([x, 0, z], [x, h * 0.7, z], 0.2, 0.13, 0x503028);
  const rng = random(x < 0 ? 42 : 78);
  for (let j = 0; j < 6; j++) {
    const y = h * (0.105 + 0.133 * j),
      w = h * (0.262 - 0.032 * j);
    b.rod([x, y, z], [x, y + h * 0.27, z], w, 0.025, j % 2 ? spruce : 0x094237, 12);
    b.rod([x, y + 0.08, z], [x, y + h * 0.27 + 0.05, z], w * 0.91, 0.001, 0x97d8ca, 12);
    const string = [];
    for (let i = 0; i < 23; i++) {
      const a = (i * tau) / 22 + 0.49 * j,
        f = 0.137 + 0.128 * cos(4 * a + j),
        r = w * (1 - f * 0.92);
      const p = [x + sin(a) * r, y + h * 0.27 * f, z + cos(a) * r];
      string.push(p);
      if (i % 2 === 0) {
        const col = [0xf61135, 0xffbd3a, 0x0da9a6][Math.floor(rng() * 3)];
        b.oval([p[0], p[1] - 0.066, p[2]], [0.089, 0.107, 0.089], col, undefined, 1);
      } else buds.push([p, 0xffbb4b, 0.56 + rng() * 0.1, i + j]);
    }
    b.sweep(
      string,
      string.map(() => 0.02),
      gold,
      5,
      32,
    );
  }
  star(T, b, [x, h + 0.16, z], 0.44, gold);
  buds.push([[x, h + 0.19, z + 0.19], 0xffc04e, 1.42, x]);
  b.build();
}

export function musicBox(T, world, extras) {
  const wood = batch(T, world, "Carpentry", { roughness: 0.64, metalness: 0.09 });
  const metal = batch(T, world, "Gilding", { roughness: 0.31, metalness: 0.42 });
  const buds = [];
  deck(T, world, wood, metal, buds);
  canopy(T, metal, buds);
  tree(T, world, -4.69, -3.23, 4.89, buds);
  tree(T, world, 4.61, -3.11, 4.67, buds);
  extras(wood, metal, buds);
  wood.build();
  metal.build();
  const clock = clockwork(T, world);
  const garland = lights(T, world, "Fairy lights", buds);
  return (show, res) => {
    clock(show);
    garland(show.clock, res, 0.94 + show.servers * 0.07 + show.voice * 0.27 + show.chorus * 0.23 + show.accent * 0.45);
  };
}
