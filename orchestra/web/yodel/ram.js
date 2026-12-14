// A wind-up ram with a floating winding key, flapping clockwork wings
// and two joints per leg. The spiral is swept from the skull to the tip.
import { batch, group, glow } from "../flames/geometry.js";
import { bell, cherry, dimm, flat, gold, ivory, midnight, spruce, star } from "./craft.js";
import { ramAt } from "./play.js";

const { sin, cos, PI } = Math;
const wool = 0xffedd1,
  shadow = 0xd5b68c,
  caramel = 0x884229,
  hoof = 0x372133;
const brass = { metalness: 0.46, roughness: 0.33 };

function horn(T, head, s) {
  const b = batch(T, head, "Spiral horn", brass);
  const p = [],
    r = [];
  for (let i = 0; i < 64; i++) {
    const f = i / 63,
      a = 2.53 - f * 7.24;
    const d = 0.54 - 0.329 * f;
    p.push([s * (0.813 + d * cos(a)), 0.018 + d * sin(a), -0.065 + f * 0.595]);
    r.push(0.205 * (1 - f ** 1.41) + 0.012);
  }
  b.sweep(p, r, gold, 14, 84);
  for (let i = 2; i < 60; i += 3) {
    const edge = r[i] * 1.045;
    b.rod(p[i], p[i + 1], edge, edge, i % 2 ? 0xb66824 : 0xffdb7a, 14);
  }
  b.oval(p.at(-1), [0.046, 0.046, 0.046], ivory);
  b.build();
}

function ramHead(T, ram, map) {
  const head = group(T, ram, "Head", [0, 0.37, 0.87]);
  const b = batch(T, head, "Fleece and muzzle", { metalness: 0.05, roughness: 0.8 });
  const trim = batch(T, head, "Bridle", brass);
  b.oval([0, 0.01, 0.02], [0.633, 0.6, 0.55], caramel, undefined, 3);
  b.oval([0, -0.187, 0.3], [0.57, 0.57, 0.53], 0xae6641, undefined, 3);
  b.oval([0, -0.43, 0.64], [0.465, 0.309, 0.342], 0xf1b488, undefined, 3);
  for (const s of [-1, 1]) {
    b.oval([s * 0.78, -0.17, -0.07], [0.46, 0.139, 0.22], caramel, [0, 0, -s * 0.49], 2);
    b.oval([s * 0.78, -0.19, 0.038], [0.418, 0.085, 0.136], 0xea977e, [0, 0, -s * 0.49], 2);
    b.oval([s * 0.292, -0.092, 0.678], [0.147, 0.183, 0.124], 0xfff7dc, [0, s * 0.34, 0], 2);
    b.oval([s * 0.282, -0.092, 0.76], [0.105, 0.145, 0.08], midnight, [0, s * 0.34, 0], 2);
    b.oval([s * 0.262, -0.045, 0.83], [0.036, 0.041, 0.026], 0xffffff);
    b.oval([s * 0.186, -0.39, 0.932], [0.092, 0.05, 0.043], hoof, [0, s * 0.32, -s * 0.51], 2);
    b.oval([s * 0.42, -0.291, 0.655], [0.121, 0.066, 0.064], 0xfb8863, [0, s * 0.55, 0]);
    b.sweep(
      [
        [0, -0.56, 0.923],
        [s * 0.1, -0.606, 0.903],
        [s * 0.23, -0.555, 0.89],
      ],
      [0.015, 0.015, 0.006],
      hoof,
      6,
    );
    for (let i = 0; i < 4; i++) b.oval([s * (0.076 + 0.151 * i), 0.445 - 0.106 * i, 0.39], [0.207, 0.218, 0.208], wool);
    trim.sweep(
      [
        [s * 0.49, 0.12, 0.529],
        [s * 0.54, -0.25, 0.464],
        [s * 0.393, -0.56, 0.455],
      ],
      [0.042, 0.042, 0.033],
      cherry,
      8,
    );
    trim.oval([s * 0.492, -0.272, 0.534], [0.06, 0.06, 0.06], gold);
    horn(T, head, s);
  }
  // Curls break up the silhouette above the brow.
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    b.oval(
      [0.41 * sin(a), 0.47 + 0.12 * cos(a), 0.16 + 0.257 * cos(a * 1.31)],
      [0.252, 0.214, 0.28],
      i % 3 ? ivory : wool,
      undefined,
      2,
    );
  }
  trim.ring([0, 0.342, 0.596], 0.148, 0.032, gold, undefined, 20);
  star(T, trim, [0, 0.342, 0.602], 0.124, gold, 6);
  const gem = glow(T, head, map, 0xffc556, [0, 0.342, 0.696], 0.66, 0.42);
  b.build();
  trim.build();
  const jaw = group(T, head, "Jaw", [0, -0.596, 0.538]);
  const j = batch(T, jaw, "Chin");
  j.oval([0, -0.043, 0.068], [0.313, 0.116, 0.22], 0x663233);
  for (const s of [-1, 0, 1])
    j.oval([s * 0.117, -0.119, 0.093], [0.137, 0.212 - 0.053 * Math.abs(s), 0.13], ivory, [0, 0, s * 0.31]);
  j.build();
  return (r, show) => {
    head.rotation.x = r.nod;
    head.rotation.y = -r.yaw * 0.36;
    head.rotation.z = -r.roll * 0.66;
    jaw.rotation.x = 0.08 + show.voice * 0.31 + show.yodel * 0.22;
    gem.material.opacity = 0.46 + show.accent * 0.55;
  };
}

function leg(T, ram, s, front) {
  const thigh = group(T, ram, "Haunch", [s * 0.45, -0.31, 0.572 * front]);
  const shin = group(T, thigh, "Knee", [0, -0.55, 0]);
  const upper = batch(T, thigh, "Flank"),
    lower = batch(T, shin, "Cloven hoof");
  upper.oval([0, -0.073, 0], [0.285, 0.361, 0.28], shadow, undefined, 2);
  upper.rod([0, 0, 0], [0, -0.55, 0], 0.203, 0.118, caramel, 12);
  upper.oval([0, -0.539, 0], [0.15, 0.15, 0.15], caramel);
  upper.rod([0, -0.28, 0], [0, -0.388, 0], 0.186, 0.173, cherry, 12);
  upper.ring([0, -0.33, 0], 0.177, 0.023, gold, flat, 14);
  lower.rod([0, 0, 0], [0, -0.39, 0], 0.113, 0.12, caramel, 12);
  lower.rod([0, -0.29, 0], [0, -0.429, 0], 0.15, 0.18, gold, 12);
  for (const k of [-1, 1]) lower.oval([k * 0.087, -0.479, 0.046], [0.094, 0.145, 0.219], hoof);
  upper.build();
  lower.build();
  return (phase, flight) => {
    const stride = sin(phase + 0.83 * s + (front < 0 ? 2.17 : 0));
    thigh.rotation.x = flight * (0.65 * stride - 0.42 * front);
    shin.rotation.x = flight * (0.62 * front + 0.22 + 0.43 * stride);
  };
}

function wing(T, ram, s) {
  const hinge = group(T, ram, "Wing", [s * 0.49, 0.19, -0.13]);
  const b = batch(T, hinge, "Enamel feathers", { metalness: 0.28, roughness: 0.4 });
  for (let i = 0; i < 6; i++) {
    const angle = 0.85 - i * 0.158,
      length = 1.96 - 0.18 * i;
    const x = s * length * cos(angle),
      y = length * sin(angle),
      z = -0.13 * i;
    b.sweep(
      [
        [0, 0, 0],
        [x * 0.47, y * 0.38 + 0.119, z * 0.55],
        [x * 0.85, y * 0.77, z],
        [x, y, z - 0.143],
      ],
      [0.094, 0.163, 0.101, 0.008],
      i % 2 ? 0xffdb79 : ivory,
      10,
      12,
    );
    b.rod([x * 0.22, y * 0.22, z * 0.26 + 0.141], [x * 0.84, y * 0.77, z + 0.113], 0.034, 0.009, 0xb67a2e);
  }
  b.sweep(
    [
      [0, 0, 0.1],
      [s * 0.45, 0.39, 0.12],
      [s * 0.79, 0.38, 0.089],
      [s * 1.04, 0.29, 0.052],
    ],
    [0.17, 0.21, 0.14, 0.018],
    spruce,
    10,
  );
  for (let j = 0; j < 3; j++) b.oval([s * (0.23 + 0.226 * j), 0.28 + 0.129 * j, 0.316], [0.068, 0.068, 0.068], gold);
  b.build();
  return (phase) => {
    hinge.rotation.z = s * (0.13 + 0.49 * sin(phase));
    hinge.rotation.x = 0.13 * cos(phase);
  };
}

export function flyingRam(T, world, map) {
  const ram = group(T, world, "Flying ram");
  const fleece = batch(T, ram, "Wool", { metalness: 0.02, roughness: 0.81 });
  fleece.oval([0, 0, 0], [0.745, 0.684, 1.15], wool, undefined, 3);
  for (let j = 0; j < 6; j++) {
    const z = (j - 2.5) * 0.329,
      w = 0.64 - 0.277 * z * z;
    for (let i = 0; i < 12; i++) {
      const a = ((i + j * 0.5) * PI) / 6;
      fleece.oval([w * sin(a), w * 0.9 * cos(a), z], [0.253, 0.25, 0.248], (i + j) % 4 ? wool : ivory);
    }
  }
  fleece.oval([0, 0.28, -1.16], [0.236, 0.248, 0.285], ivory);
  fleece.build();
  const harness = batch(T, ram, "Saddle", brass);
  harness.oval([0, 0.396, -0.198], [0.77, 0.39, 0.652], cherry, undefined, 2);
  harness.ring([0, 0.13, 0.571], 0.75, 0.071, cherry, [-0.38, 0, 0], 40);
  bell(harness, [0, -0.999, 0.98], 0.215);
  for (const s of [-1, 1]) {
    harness.rod([s * 0.49, -0.45, 0.797], [0, -0.657, 0.961], 0.049, 0.049, gold);
    harness.oval([s * 0.48, 0.58, -0.127], [0.139, 0.184, 0.458], gold);
    const d = dimm(T, ram, 1.06);
    d.position.set(s * 0.32, 0.89, -0.35);
    d.rotation.set(-0.19, PI / 2, s * 0.19);
  }
  harness.build();
  const key = group(T, ram, "Winding key", [0, 0.74, -0.53]);
  const metal = batch(T, key, "Bow", brass);
  metal.rod([0, 0, 0], [0, 0.68, 0], 0.066, 0.061, gold);
  for (const s of [-1, 1]) metal.ring([s * 0.166, 0.7, 0], 0.183, 0.051, gold, undefined, 20);
  metal.build();
  const head = ramHead(T, ram, map);
  const legs = [-1, 1].flatMap((s) => [-1, 1].map((f) => leg(T, ram, s, f)));
  const wings = [-1, 1].map((s) => wing(T, ram, s));
  return (show) => {
    const r = ramAt(show);
    ram.position.set(r.x, r.y, r.z);
    ram.rotation.set(0.056 * sin(r.phase), r.yaw, r.roll, "YXZ");
    ram.scale.setScalar(r.size);
    key.rotation.y = r.phase * 0.4;
    head(r, show);
    legs.forEach((f) => f(r.phase, r.size < 0.45 ? 0 : 1));
    wings.forEach((f) => f(r.phase));
  };
}
