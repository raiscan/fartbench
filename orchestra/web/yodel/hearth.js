import { batch, group, glow } from "../flames/geometry.js";
import { cherry, flat, gold, ivory, midnight, spruce, star } from "./craft.js";

const { sin, cos, PI } = Math;
export function stocking(b, x, y, z, s = 1) {
  b.rod([x, y, z], [x, y - 0.41, z], 0.126, 0.09, cherry, 12);
  b.rod([x, y, z], [x, y + 0.121, z], 0.147, 0.147, ivory, 12);
  b.oval([x + 0.073 * s, y - 0.4, z], [0.201, 0.12, 0.112], cherry, [0, 0, 0.24 * s]);
  b.oval([x + 0.214 * s, y - 0.37, z], [0.111, 0.116, 0.116], ivory);
  b.ring([x, y - 0.197, z], 0.11, 0.018, gold, flat, 12);
}

function firebox(T, world, wood, trim, buds, map) {
  // The mantel is also the toy soldiers' riser.
  const z = -3.04;
  wood.box([0, 1.21, -4.12], [3.82, 2.4, 0.36], 0x2f1621);
  for (let row = 0; row < 8; row++) {
    for (const s of [-1, 1]) {
      const width = row < 6 ? 0.83 : 1.67;
      const n = row < 6 ? (row % 2 === 0 ? 1 : 2) : 3;
      for (let j = 0; j < n; j++) {
        const x = s * (1.86 - (width * (j + 0.5)) / n),
          y = 0.16 + row * 0.281;
        wood.box([x, y, z], [width / n - 0.015, 0.266, 1.64], [0x93332a, 0x7c302c, 0xaa4030, 0x743132][(row + j) % 4]);
      }
    }
  }
  for (const s of [-1, 1]) {
    for (const x of [1.1, 1.65]) {
      trim.rod([s * x, 0.15, -2.14], [s * x, 1.71, -2.14], 0.092, 0.092, gold, 10);
      for (const y of [0.217, 1.61])
        trim.rod([s * x, y - 0.11, -2.14], [s * x, y + 0.11, -2.14], 0.147, 0.154, ivory, 12);
    }
    stocking(wood, 1.361 * s, 2.19, -1.923, -s);
    trim.rod([s * 1.328, 2.23, -2.32], [s * 1.328, 2.23, -1.9], 0.052, 0.051, gold);
  }
  for (const [y, w, h, colour] of [
    [0.1, 3.98, 0.167, 0x661b24],
    [2.23, 3.96, 0.195, 0x631836],
    [2.463, 4.29, 0.256, 0x733e27],
  ]) {
    wood.box([0, y, z], [w, h, 1.91], colour);
    trim.box([0, y + h * 0.5, z], [w + 0.03, 0.055, 1.94], gold);
  }
  wood.box([0, 0.25, -3.17], [2.13, 0.165, 1.53], midnight);
  for (let j = 0; j < 9; j++) {
    const x = (j - 4) * 0.226;
    trim.rod([x, 0.27, -2.35], [x, 0.65, -2.35], 0.036, 0.025, 0x563426);
    trim.oval([x, 0.65, -2.35], [0.061, 0.064, 0.06], gold, undefined, 0);
  }
  trim.rod([-0.98, 0.41, -2.35], [0.98, 0.41, -2.35], 0.041, 0.041, gold);
  for (let j = 0; j < 5; j++) {
    wood.rod(
      [-0.91, 0.334 + j * 0.04, -3.14 + j * 0.147],
      [0.91, 0.581 - j * 0.053, -2.55 - j * 0.113],
      0.115,
      0.126,
      j % 2 ? 0x762618 : 0x3f1f22,
    );
  }
  for (let j = 0; j < 23; j++) {
    const x = -2 + j * 0.18,
      y = 2.41 - 0.154 * Math.abs(sin(3 * x));
    wood.oval([x, y, -2.04], [0.173, 0.143, 0.111], spruce, undefined, 0);
    if (j % 3 === 0) wood.oval([x, y - 0.043, -1.931], [0.078, 0.081, 0.077], cherry);
    else buds.push([[x, y - 0.026, -1.9], 0xffb454, 0.3, j]);
  }
  star(T, trim, [0, 2.19, -1.89], 0.235, gold, 6);
  const fire = group(T, world, "Log fire", [0, 0.37, -2.911]);
  const flames = Array.from({ length: 3 }, (_, j) => {
    const f = batch(T, fire, "Flame", { lit: false });
    for (let i = -3; i <= 3; i++) {
      const x = 0.244 * i,
        height = 0.974 + 0.132 * cos(i * 4) - 0.109 * Math.abs(i) - 0.156 * j;
      f.sweep(
        [
          [x, 0, 0],
          [x - 0.045, 0.337 * height, 0.041],
          [x + 0.071, 0.61 * height, 0.052],
          [x - 0.04, height, 0.068],
        ],
        [0.178, 0.192, 0.111, 0.002],
        [0xef3913, 0xff971d, 0xffe777][j],
        7,
      );
    }
    const m = f.build();
    m.position.z = 0.146 * j;
    return m;
  });
  const aura = glow(T, fire, map, 0xff7323, [0, 0.389, 0.613], 3.8, 1);
  return (show) => {
    fire.scale.y = 1 - 0.87 * show.flue;
    flames.forEach((m, i) => {
      m.scale.y = 0.86 + 0.11 * sin(show.clock * 8.7 + i) + 0.135 * cos(show.clock * 5.4 + 3 * i);
      m.rotation.z = 0.069 * sin(show.clock * 4.5 + 2 * i);
    });
    aura.material.opacity = 0.89 + 0.114 * sin(show.clock * 8.06) + show.voice * 0.1;
  };
}

function chair(T, world) {
  const seat = group(T, world, "Grandma’s fireside chair", [-3.65, 0, 1.56]);
  seat.rotation.y = 0.6;
  const b = batch(T, seat, "Buttoned velvet");
  b.box([0, 0.28, -0.15], [1.16, 0.35, 0.92], 0x682036);
  b.oval([0, 0.462, -0.11], [0.58, 0.149, 0.49], cherry, undefined, 2);
  b.oval([0, 0.94, -0.438], [0.618, 0.813, 0.212], 0x7f1a3c, [-0.16, 0, 0], 2);
  b.oval([0, 0.93, -0.344], [0.557, 0.716, 0.176], cherry, [-0.16, 0, 0], 2);
  for (let j = -1; j <= 1; j++)
    for (let k = 0; k < 3; k++)
      b.oval(
        [0.209 * j, 0.89 + 0.24 * k, -0.171 - 0.032 * k - 0.011 * j * j],
        [0.025, 0.026, 0.03],
        gold,
        undefined,
        0,
      );
  for (const s of [-1, 1]) {
    b.oval([s * 0.5, 0.64, -0.09], [0.146, 0.183, 0.56], cherry);
    b.rod([s * 0.5, 0.23, 0.282], [s * 0.5, 0.69, 0.282], 0.093, 0.071, 0x8c5324);
    b.oval([s * 0.5, 0.66, 0.427], [0.077, 0.082, 0.068], gold);
    for (const z of [-0.46, 0.19]) b.rod([s * 0.46, 0.018, z], [s * 0.46, 0.251, z], 0.07, 0.084, 0x692e23);
  }
  b.build();
}

function gifts(b) {
  for (const [x, z, r, h, col] of [
    [-4.72, -1.79, 0.57, 0.61, cherry],
    [-4.33, -0.19, 0.41, 0.44, spruce],
    [-5.11, -1.02, 0.59, 0.37, 0x316389],
    [-4.86, -1.51, 0.39, 1.01, spruce],
    [4.92, -1.4, 0.78, 0.61, cherry],
    [4.25, -0.76, 0.48, 0.72, 0x417a93],
    [-2.27, -0.24, 0.37, 0.37, cherry],
  ]) {
    b.box([x, h / 2, z], [r, h, r], col);
    b.box([x, h, z], [r * 1.06, 0.076, r * 1.06], col);
    b.box([x, h / 2, z], [r * 1.07, h + 0.03, 0.068], gold);
    b.box([x, h / 2, z], [0.068, h + 0.03, r * 1.07], gold);
    for (const s of [-1, 1]) b.oval([x + 0.096 * s, h + 0.083, z], [0.136, 0.072, 0.079], gold, [0, 0, s * 0.42]);
  }
  // The ham is left untouched.
  const x = -3.25,
    z = -0.094;
  b.rod([x, 0.018, z], [x, 0.53, z], 0.181, 0.064, 0x733727);
  b.rod([x, 0.49, z], [x, 0.54, z], 0.384, 0.41, gold, 20);
  b.oval([x, 0.548, z], [0.378, 0.049, 0.305], ivory);
  b.oval([x, 0.692, z], [0.288, 0.18, 0.21], 0xce5f27, [0, 0, -0.24], 2);
  b.rod([x + 0.125, 0.74, z], [x + 0.347, 0.947, z], 0.043, 0.049, ivory);
  for (const s of [-1, 1]) b.oval([x + 0.34 + 0.04 * s, 0.946 - 0.039 * s, z], [0.06, 0.06, 0.054], ivory);
  for (let j = 0; j < 7; j++)
    b.oval([x + 0.22 * cos(j), 0.602, z + 0.198 * sin(j)], [0.082, 0.062, 0.08], spruce, undefined, 0);
}

export function hearth(T, world, wood, trim, buds, map) {
  chair(T, world);
  gifts(wood);
  return firebox(T, world, wood, trim, buds, map);
}
