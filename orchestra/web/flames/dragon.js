import { batch, glow, group } from "./geometry.js";
import { plume } from "./effects.js";
import { dragonAt } from "../layout-flames.js";

const FIRE = {
  mail: 0x9e1726,
  ridge: 0xeb5030,
  dark: 0x3b142b,
  skin: 0x631323,
  spine: 0x47142a,
  trim: 0xfda94d,
  core: 0xffc025,
  eye: 0xffed67,
  light: 0xff5013,
  horn: 0xd78441,
};
const ICE = {
  mail: 0x155194,
  ridge: 0x39b5ce,
  dark: 0x141937,
  skin: 0x18386e,
  spine: 0x14264f,
  trim: 0xadf9fe,
  core: 0x25edff,
  eye: 0xbbffff,
  light: 0x1bcaff,
  horn: 0x62c7f6,
};

function skull(T, neck, p, map) {
  const head = group(T, neck, "Crown", [0, 1.62, 1.73]);
  const bone = batch(T, head, "Carapace", { facets: true, metalness: 0.39, roughness: 0.43 });
  const hot = batch(T, head, "Eyes and nostrils", { lit: false });
  const jaw = group(T, head, "Jaw hinge", [0, -0.19, 0.06]);
  const chin = batch(T, jaw, "Lower jaw", { facets: true });
  const ivory = 0xffe0ad;
  // The bridge, upper lip and chin overlap at the hinge, but separate at the tip.
  bone.oval([0, 0.12, 0.02], [0.61, 0.57, 0.8], p.mail);
  bone.oval([0, 0.08, 0.61], [0.42, 0.37, 0.7], p.mail, [0.22, 0, 0]);
  bone.oval([0, -0.045, 1.13], [0.43, 0.23, 0.4], p.ridge);
  bone.oval([0, -0.205, 0.86], [0.41, 0.063, 0.62], 0x331329);
  bone.oval([0, 0.47, -0.17], [0.35, 0.23, 0.69], p.ridge, [-0.3, 0, 0]);
  chin.oval([0, -0.205, 0.68], [0.38, 0.164, 0.74], p.mail);
  chin.oval([0, -0.072, 0.73], [0.325, 0.09, 0.625], 0x671732);
  chin.oval([0, 0.001, 0.82], [0.179, 0.064, 0.47], 0xf44661);
  chin.sweep(
    [
      [0, -0.26, 1.14],
      [0, -0.44, 1.05],
      [0, -0.58, 0.84],
    ],
    [0.148, 0.081, 0.003],
    p.trim,
  );
  for (const s of [-1, 1]) {
    bone.oval([0.43 * s, -0.067, 0.17], [0.228, 0.31, 0.54], p.ridge, [-0.37, 0, 0.1 * s]);
    bone.oval([0.463 * s, 0.213, 0.465], [0.134, 0.173, 0.29], p.dark, [0.33, 0.43 * s, 0]);
    hot.oval([0.506 * s, 0.207, 0.483], [0.11, 0.101, 0.213], p.eye, [0.32, 0.5 * s, 0]);
    hot.oval([0.621 * s, 0.205, 0.505], [0.026, 0.108, 0.034], 0x190a21, [0.19, 0.48 * s, 0]);
    hot.oval([0.623 * s, 0.253, 0.557], [0.018, 0.028, 0.021], 0xffffff);
    glow(T, head, map, p.light, [0.62 * s, 0.24, 0.55], 0.86, 0.34);
    bone.sweep(
      [
        [0.29 * s, 0.205, 0.86],
        [0.49 * s, 0.39, 0.49],
        [0.548 * s, 0.459, 0.18],
        [0.68 * s, 0.56, -0.19],
      ],
      [0.05, 0.113, 0.126, 0.01],
      p.trim,
      7,
    );
    bone.oval([0.22 * s, 0.075, 1.344], [0.114, 0.095, 0.136], p.dark, [0.1, 0.26 * s, 0]);
    hot.oval([0.228 * s, 0.102, 1.39], [0.072, 0.064, 0.1], p.core);
    // The big horns sweep out and back above three smaller cheek spines.
    bone.sweep(
      [
        [0.38 * s, 0.45, -0.17],
        [0.58 * s, 0.71, -0.41],
        [0.72 * s, 0.92, -0.81],
        [0.67 * s, 1.23, -1.18],
        [0.61 * s, 1.39, -1.27],
      ],
      [0.222, 0.164, 0.119, 0.053, 0.002],
      p.horn,
      9,
      12,
    );
    bone.rod([0.39 * s, 0.46, -0.18], [0.507 * s, 0.607, -0.31], 0.24, 0.206, p.trim, 9);
    bone.rod([0.573 * s, 0.703, -0.41], [0.62 * s, 0.76, -0.49], 0.186, 0.17, p.trim, 9);
    bone.rod([0.688 * s, 0.86, -0.69], [0.707 * s, 0.89, -0.75], 0.15, 0.14, p.trim, 9);
    for (let i = 0; i < 3; i++) {
      const y = 0.3 - 0.22 * i;
      bone.sweep(
        [
          [0.48 * s, y, 0.15],
          [0.705 * s, y + 0.07, -0.23],
          [(0.99 - 0.08 * i) * s, y + 0.295 - 0.13 * i, -0.79],
        ],
        [0.184, 0.155, 0.005],
        i % 2 ? p.mail : p.ridge,
        6,
      );
      hot.rod([0.573 * s, y + 0.11, 0.08], [(0.964 - 0.079 * i) * s, y + 0.292 - 0.13 * i, -0.74], 0.027, 0, p.core, 4);
    }
    for (let i = 0; i < 6; i++) {
      const z = 0.48 + i * 0.17,
        x = s * (0.36 - 0.013 * i),
        fang = i === 4 ? 0.252 : 0.091 + 0.046 * (i % 2);
      bone.rod([x, -0.158, z], [x * 0.93, -0.2 - fang, z + 0.037], i === 4 ? 0.072 : 0.05, 0.002, ivory, 6);
      chin.rod([x * 0.94, -0.12, z], [x * 0.87, 0.014 + 0.075 * (i % 2), z - 0.023], 0.05, 0.003, ivory, 6);
    }
  }
  for (let i = 0; i < 4; i++) {
    const r = 0.145 - i * 0.019,
      z = -0.3 + 0.31 * i;
    bone.rod([0, 0.53 - 0.118 * i, z], [0, 0.96 - 0.21 * i, z - 0.284], r, 0.01, p.trim, 6);
  }
  bone.build();
  hot.build();
  chin.build();
  return { head, jaw };
}

// A bat wing. The membrane spans the fingers, with bowed cloth between
// the spars and a scalloped trailing edge. Each wing pivots at the shoulder.
function wing(T, root, sign, p) {
  const joint = group(T, root, "Shoulder", [0.44 * sign, 0.4, -0.36]);
  const bones = batch(T, joint, "Wing spars", { roughness: 0.49 });
  const marks = batch(T, joint, "Wing fire", { lit: false });
  const wrist = [2.4 * sign, 2.95, -1.08];
  const elbow = [1.22 * sign, 0.83, -0.32];
  bones.sweep([[0, 0, 0], elbow, [1.74 * sign, 2.14, -0.62], wrist], [0.268, 0.212, 0.128, 0.16], p.spine);
  bones.oval(wrist, [0.22, 0.21, 0.23], p.horn);
  bones.sweep([wrist, [2.28 * sign, 3.41, -1.04], [2.47 * sign, 3.83, -1.38]], [0.161, 0.083, 0.002], p.trim);
  const tips = [
    [6.1, 3.56, -3.54],
    [5.5, 1.14, -4.07],
    [4.35, -0.04, -4.06],
    [2.73, -0.66, -3.58],
    [1.14, -0.69, -2.65],
    [0.08, -0.32, -1.38],
    [0, 0, 0],
    [1.22, 0.83, -0.32],
  ].map(([x, y, z]) => [x * sign, y, z]);
  const web = [],
    colours = [],
    indices = [];
  const from = new T.Color(p.dark),
    to = new T.Color(p.ridge);
  const rows = 13,
    cols = 14;
  tips.forEach((end, k) => {
    const next = tips[k + 1];
    const arc = (point, v) =>
      point.map((a, i) => wrist[i] + (a - wrist[i]) * v + (i === 1 ? 0.24 : 0) * Math.sin(Math.PI * v));
    if (k < 6) {
      bones.sweep(
        [wrist, arc(end, 0.43), arc(end, 0.77), end],
        [0.11, 0.079, 0.047, 0.01],
        k === 0 ? p.horn : p.spine,
        6,
      );
      marks.sweep(
        [wrist, arc(end, 0.5), end].map(([x, y, z]) => [x, y + 0.014, z + 0.063]),
        [0.029, 0.019, 0.003],
        p.core,
        4,
      );
    }
    if (!next) return;
    const offset = web.length / 3;
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= cols; j++) {
        const u = j / cols,
          scallop = Math.sin(Math.PI * u),
          v = (i / rows) * (1 - (k < 5 ? 0.19 : 0) * scallop);
        const a = arc(end, v),
          b = arc(next, v);
        for (let d = 0; d < 3; d++)
          web.push(a[d] + u * (b[d] - a[d]) - (d === 2 ? 0.38 : 0) * scallop * Math.sin(Math.PI * v));
        const vein = 1 - 0.095 * Math.sin(u * 11 + Math.sin(v * 7)) ** 4;
        const tint = from.clone().lerp(to, (0.19 + 0.81 * scallop) * (0.37 + 0.6 * Math.sin(2.84 * v)) * vein);
        if (k < 5 && i > rows - 3) tint.lerp(new T.Color(p.horn), 0.24 * (i - rows + 3));
        colours.push(tint.r, tint.g, tint.b);
        const n = offset + i * (cols + 1) + j;
        if (i && j) indices.push(n - cols - 2, n - cols - 1, n, n - cols - 2, n, n - 1);
      }
    if (k < 5) {
      const points = [];
      for (let j = 0; j <= cols; j += 2) {
        const n = offset + rows * (cols + 1) + j;
        points.push(web.slice(3 * n, 3 * n + 3));
      }
      bones.sweep(
        points,
        points.map(() => 0.035),
        p.spine,
        5,
      );
      bones.sweep(
        [
          end,
          [end[0] + 0.04 * sign, end[1] - 0.23, end[2] - 0.06],
          [end[0] + 0.083 * sign, end[1] - 0.42, end[2] - 0.17],
        ],
        [0.091, 0.061, 0.003],
        p.trim,
        6,
      );
    }
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(web, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colours, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.71,
    metalness: 0.12,
    emissive: p.skin,
    emissiveIntensity: 0.34,
  });
  joint.add(new T.Mesh(geo, mat));
  bones.build();
  marks.build();
  return joint;
}

export function dragon(T, parent, side, map) {
  const p = side < 0 ? FIRE : ICE;
  const root = group(T, parent, side < 0 ? "Ember" : "Frost");
  const body = batch(T, root, "Breastplate", { facets: true, roughness: 0.39 });
  body.oval([0, 0, -0.38], [0.88, 0.85, 1.51], p.mail);
  body.oval([0, -0.29, -1.45], [0.74, 0.65, 1.08], p.dark);
  for (let i = 0; i < 8; i++) {
    const z = 0.32 - i * 0.31;
    body.rod([0, 0.49 - i * 0.044, z], [0, 1.26 - 0.095 * i, z - 0.41], 0.19 - 0.014 * i, 0.005, p.horn, 5);
    for (const s of [-1, 1]) {
      body.oval(
        [s * (0.69 - 0.024 * i), 0.06 - 0.037 * i, z],
        [0.24, 0.59, 0.47],
        i % 2 ? p.ridge : p.mail,
        [-0.4, 0, s * 0.3],
        0,
      );
    }
  }
  const feet = [],
    haunches = [];
  for (const s of [-1, 1]) {
    const limb = group(T, root, "Foreleg", [s * 0.54, -0.09, 0.08]);
    const scales = batch(T, limb, "Talons", { facets: true });
    scales.sweep(
      [
        [0, 0, 0],
        [s * 0.39, -0.54, -0.31],
        [s * 0.25, -1, 0.2],
        [s * 0.23, -1.41, 0.47],
      ],
      [0.345, 0.303, 0.176, 0.193],
      p.mail,
      8,
    );
    scales.oval([s * 0.26, -1.38, 0.56], [0.244, 0.192, 0.4], p.ridge);
    for (let j = -1; j <= 1; j++) {
      const x = s * 0.26 + j * 0.142;
      scales.sweep(
        [
          [x, -1.4, 0.59],
          [x + j * 0.034, -1.42, 0.894],
          [x + j * 0.044, -1.66, 1.013],
        ],
        [0.109, 0.068, 0.002],
        p.trim,
        6,
      );
    }
    scales.build();
    feet.push(limb);
    const hind = group(T, root, "Hind leg", [s * 0.48, -0.26, -1.58]);
    const leg = batch(T, hind, "Haunch and claws", { facets: true });
    leg.oval([s * 0.17, -0.22, 0.03], [0.418, 0.6, 0.57], p.mail, [0.25, 0, 0.18 * s]);
    leg.sweep(
      [
        [s * 0.15, -0.19, 0.1],
        [s * 0.41, -0.62, 0.08],
        [s * 0.46, -0.92, -0.5],
        [s * 0.54, -1.23, -0.46],
      ],
      [0.35, 0.28, 0.146, 0.12],
      p.mail,
      8,
    );
    leg.oval([s * 0.38, -0.5, 0.189], [0.281, 0.27, 0.237], p.ridge);
    leg.rod([s * 0.45, -0.86, -0.45], [s * 0.49, -0.76, -0.86], 0.117, 0.002, p.horn, 5);
    leg.oval([s * 0.54, -1.24, -0.37], [0.19, 0.15, 0.3], p.ridge);
    for (let j = -1; j <= 1; j++) {
      const x = s * 0.54 + j * 0.115;
      leg.sweep(
        [
          [x, -1.25, -0.38],
          [x + j * 0.03, -1.33, -0.1],
          [x + j * 0.035, -1.49, -0.04],
        ],
        [0.082, 0.051, 0.003],
        p.trim,
        5,
      );
    }
    leg.build();
    haunches.push(hind);
  }
  body.build();
  const tail = group(T, root, "Tail", [0, -0.24, -1.63]);
  const barb = batch(T, tail, "Tail rings");
  const path = [
    [0, 0, 0],
    [0.13 * side, -0.53, -1.48],
    [0.82 * side, -1.56, -2.67],
    [2.3 * side, -1.7, -4.16],
    [3.9 * side, -0.76, -4.81],
    [4.27 * side, 0.54, -5.21],
  ];
  const taper = [0.61, 0.48, 0.34, 0.21, 0.109, 0.014];
  barb.sweep(path, taper, p.mail, 12, 28);
  const spline = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)));
  for (let i = 1; i <= 14; i++) {
    const v = i / 16,
      { x, y, z } = spline.getPoint(v),
      j = Math.floor(5 * v);
    const r = T.MathUtils.lerp(taper[j], taper[j + 1], v * 5 - j);
    barb.rod(
      [x, y + r * 0.5, z],
      [x + side * 0.12, y + r * 1.9, z - 0.33],
      r * 0.33,
      0.002,
      i % 2 ? p.ridge : p.horn,
      5,
    );
  }
  barb.rod([4.2 * side, 0.22, -5.1], [4.11 * side, 1.17, -5.47], 0.175, 0, p.trim, 5);
  for (const k of [-1, 1])
    barb.rod([4.2 * side, 0.54, -5.21], [4.29 * side, -0.015, -5.21 + 0.36 * k], 0.106, 0, p.horn, 5);
  barb.build();
  const neck = group(T, root, "Neck", [0, 0.18, 0.24]);
  const plates = batch(T, neck, "Gorget", { facets: true });
  const line = [
    [0, 0, 0],
    [0, 0.41, 0.58],
    [0, 1.03, 0.76],
    [0, 1.51, 1.13],
    [0, 1.62, 1.73],
  ];
  plates.sweep(line, [0.67, 0.56, 0.44, 0.404, 0.46], p.mail, 12);
  const curve = new T.CatmullRomCurve3(line.map((x) => new T.Vector3(...x)));
  for (let i = 0; i < 9; i++) {
    const v = i / 10,
      { x, y, z } = curve.getPoint(v),
      radius = 0.545 - 0.165 * v;
    plates.oval([x, y - 0.162, z + 0.177], [radius, 0.227, 0.375], i % 2 ? p.horn : p.trim, [-0.42, 0, 0]);
    plates.rod([x, y + 0.25, z - 0.23], [x, y + 0.69, z - 0.84], 0.152, 0.003, p.horn, 6);
    for (const s of [-1, 1])
      plates.oval(
        [s * (radius - 0.037), y + 0.044, z - 0.056],
        [0.105, 0.241, 0.305],
        i % 2 ? p.ridge : p.mail,
        [-0.64, 0, s * 0.16],
        0,
      );
  }
  plates.build();
  const { head, jaw } = skull(T, neck, p, map);
  const wings = [-1, 1].map((s) => wing(T, root, s, p));
  const light = glow(T, head, map, p.light, [0, -0.29, 1.58], 2.32, 0.76);
  const breath = plume(T, parent, side > 0);
  const from = new T.Vector3(),
    to = new T.Vector3();
  return (show) => {
    const { pos, yaw, roll, phase, flap, fire, dive } = dragonAt(side, show);
    const { reduced, t, flight } = show;
    const whistle = show.whistles[side < 0 ? 0 : 1];
    root.position.set(...pos);
    root.rotation.set(-0.094 * flight, yaw, roll, "YXZ");
    tail.rotation.y = 0.31 * Math.sin(phase - 0.8);
    neck.rotation.set(
      0.112 * Math.sin(phase * 0.84) - 0.09 * fire,
      0.118 * Math.sin(phase * 0.83),
      0.113 * Math.sin(phase + 0.12),
    );
    head.rotation.set(
      0.165 + 0.14 * Math.cos(phase * 1.4) - 0.21 * fire + 0.12 * dive - 0.18 * whistle.l * whistle.f * (1 - fire),
      side * 0.29 * (1 - fire),
      -0.118 * Math.cos(phase * 0.82),
    );
    jaw.rotation.x = 0.103 + 0.08 * Math.cos(phase * 2) + 0.44 * fire + 0.08 * show.snare + 0.36 * whistle.l;
    for (let i = 0; i < 2; i++) {
      const s = i * 2 - 1;
      wings[i].rotation.z = s * (0.012 + flap * (0.225 + flight * 0.31));
      wings[i].rotation.y = s * (0.12 + 0.09 * Math.sin(phase));
      feet[i].rotation.x = 0.16 + 0.22 * flight + 0.134 * Math.sin(phase + i);
      haunches[i].rotation.x = 0.37 + 0.62 * flight + 0.15 * Math.sin(phase - 0.54 + i);
    }
    light.material.opacity = Math.min(
      1,
      0.09 + 0.64 * fire + 0.22 * show.pressure[side < 0 ? 0 : 1] + 0.65 * whistle.l,
    );
    head.localToWorld(from.set(0, -0.32, 1.21));
    const opposed = show.breath[side < 0 ? 1 : 0];
    to.set(-side * (0.74 + 1.85 * (1 - opposed)), 5.24 + 0.23 * Math.sin(phase), -3.61);
    breath(from, to, 1.84 + show.impact, fire, reduced ? 0 : t);
  };
}
