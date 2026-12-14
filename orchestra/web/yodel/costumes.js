import { marionette, vowel } from "./faces.js";
import { batch, group, disposeTree } from "../flames/geometry.js";
import { cherry, flat, gold, ivory, midnight, spruce, star } from "./craft.js";

const { PI, sin, cos } = Math;
const front = [0, PI / 2, 0],
  fur = 0xffedcc,
  berry = 0xd4173a;
const carols = [0x00868a, 0xc82b63, 0x315fb6];

function santa(T, b, shine, head) {
  // Porcelain curls around a brass automaton with luminous shutter eyes.
  b.oval([-0.7, 4.91, 0], [11.64, 9, 10.25], berry, undefined, 2);
  b.sweep(
    [
      [0, 8, 0],
      [-1.7, 13, -1.5],
      [-2.7, 15, -9],
      [-2.6, 10, -16],
      [-2.1, 4, -18],
    ],
    [9.61, 7.3, 5, 3, 1.25],
    berry,
    14,
  );
  b.oval([-2.1, 3, -18], [4.3, 4.3, 4.3], fur, undefined, 2);
  for (let j = 0; j < 16; j++) {
    const a = (PI * j) / 8;
    b.oval([10.62 * cos(a), 6.11, 9.2 * sin(a)], [3.75, 3.1, 3.51], fur);
  }
  b.oval([4, 1.17, 0], [7.2, 5.64, 9.95], 0x663723, undefined, 2);
  for (const s of [-1, 1]) {
    b.rod([10.12, 1.13, 4.47 * s], [12.6, 1.13, 4.47 * s], 4.25, 4.31, gold, 16);
    b.oval([12.62, 1.13, 4.47 * s], [0.46, 3.73, 3.73], midnight, undefined, 2);
    shine.oval([13.05, 1.13, 4.47 * s], [0.44, 2.34, 1.23], 0x7af9e7, undefined, 2);
    b.rod([2, 1, 7 * s], [2, 1, 11.31 * s], 3.85, 3.84, gold, 12);
    b.rod([2, 1, 11.31 * s], [2, 1, 11.87 * s], 2.75, 2.75, midnight, 12);
    for (let j = 0; j < 7; j++) {
      const d = j / 6;
      b.oval([6 + 4 * d, -4 - 10 * d, s * (8.34 - 6.71 * d)], [4.17, 5.3, 3.68], fur);
    }
    b.sweep(
      [
        [11, -5.11, 0],
        [12, -4.82, 3.4 * s],
        [11.4, -6.3, 7 * s],
        [10.72, -5.33, 11 * s],
      ],
      [1.44, 1.81, 1.32, 0.16],
      ivory,
      9,
    );
  }
  b.oval([12.12, -3.28, 0], [2.73, 2.12, 2.66], cherry);
  b.oval([10.09, -8.01, 0], [2.21, 3.95, 5.84], midnight);
  const jaw = batch(T, head, "Hinged beard");
  jaw.oval([11.83, -9.28, 0], [2.62, 2.21, 5.712], ivory);
  jaw.oval([9.16, -15.23, 0], [4.4, 5.96, 4.4], ivory);
  for (const s of [-1, 1]) jaw.oval([10.16, -12.57, s * 2.82], [4.1, 4.12, 3.18], fur);
  const plate = jaw.build();
  star(T, b, [14.33, 6.57, 0], 2.46, gold, 6, front);
  return (voice) => {
    plate.position.y = -4.16 * vowel(voice).aperture;
  };
}

function granny(T, b) {
  const grey = 0xf2e8de;
  b.oval([-4.21, 3.96, 0], [9.78, 9.67, 10.43], grey, undefined, 2);
  b.oval([-8.77, 12.24, 0], [7.8, 7.21, 7.21], grey, undefined, 2);
  b.ring([-8.54, 9.88, 0], 6.61, 0.92, cherry, flat, 22);
  for (let j = 0; j < 11; j++) {
    const a = (PI * (j - 5)) / 10;
    b.oval([7.83 * cos(a), 6.9 - 4.3 * Math.abs(a), 9.43 * sin(a)], [4.01, 4, 3.33], grey);
  }
  for (const s of [-1, 1]) {
    b.ring([11.21, -0.35, s * 4.22], 3.77, 0.48, gold, front, 24);
    b.rod([11, -0.24, s * 7.96], [0.63, 0.02, s * 9.68], 0.35, 0.35, gold);
    b.oval([1.09, -4.82, s * 9.26], [1.53, 1.83, 1.54], gold);
    b.rod([-9, 13, 0], [-10.26, 22, s * 7.51], 0.34, 0.334, 0x995330);
    b.oval([-10.26, 22, s * 7.51], [0.84, 0.84, 0.84], cherry);
  }
  b.rod([11.47, 0.17, -1.12], [11.47, 0.17, 1.12], 0.53, 0.53, gold);
  star(T, b, [3.72, 9.64, 7.6], 3.55, berry, 5, front);
}

function alpine(T, b) {
  b.oval([-0.88, 7.11, 0], [15.92, 1.97, 14.48], spruce, [0.046, 0, -0.085], 2);
  b.rod([-0.75, 6.42, 0], [-2.49, 17.67, 0], 11.55, 6.34, spruce, 18);
  b.oval([-2.36, 16.2, 0], [6.61, 2.63, 6.63], spruce);
  b.rod([-1.15, 8.28, 0], [-1.56, 11.01, 0], 11.19, 9.92, berry, 18);
  b.ring([-1.46, 10.88, 0], 9.94, 0.45, gold, flat, 24);
  for (const s of [-1, 1]) {
    b.oval([-2.3, -0.39, s * 7.38], [6.36, 7.45, 2.48], 0x663326);
    b.oval([2.4, -1.86, s * 8.34], [2.44, 3.67, 2.17], 0xc3744d);
  }
  for (let i = 0; i < 3; i++) {
    const f = i * 3.73;
    b.sweep(
      [
        [3, 8, 9],
        [1, 15, 11 + f * 0.42],
        [-3, 26 - f * 0.49, 12 + f],
        [-7, 30 - f, 14 + f],
      ],
      [0.87, 2.27, 1.89, 0.025],
      [ivory, berry, gold][i],
      7,
    );
  }
  star(T, b, [7.86, 9.89, 9.78], 3.5, gold, 6, front);
}

function cap(T, b, colour, drum, singer) {
  if (drum) {
    b.rod([0, 5, 0], [0, 22, 0], 10.73, 12.14, midnight, 16);
    for (const y of [5, 8, 21.67]) b.ring([0, y, 0], y < 10 ? 10.95 : 12, 0.67, gold, flat, 16);
    b.oval([5.92, 21.67, 0], [3.45, 8.3, 3.51], berry);
    star(T, b, [11.65, 14.49, 0], 4.2, gold, 5, front);
  } else {
    b.oval([-0.61, 6.55, 0], [11.77, 9.31, 10.47], colour, undefined, 2);
    b.oval([-1.9, 16, 0], [4, 4, 4], fur, undefined, 1);
    for (let j = 0; j < 2; j++) b.ring([0, 5.35 + 2.1 * j, 0], 10.36 - j * 0.26, 1.53, j ? gold : fur, flat, 24);
    for (const s of [-1, 1]) {
      b.oval([-1.22, -0.5, 9.1 * s], [5.04, 6.36, 3.61], colour);
      b.oval([-0.72, -0.6, 11.84 * s], [3.4, 4.31, 1.02], gold);
    }
    star(T, b, [11.37, 6.38, 0], 2.46, berry, 5, front);
  }
  if (!singer) {
    b.oval([3.35, -0.12, 0], [7.66, 9.78, 8.2], 0x673324, undefined, 2);
    for (const s of [-1, 1]) {
      b.oval([10.41, 0.88, 3.32 * s], [1.33, 2, 1.14], midnight);
      b.oval([11.63, 1.44, 3.32 * s], [0.42, 0.52, 0.45], ivory);
      b.oval([9.54, -2.13, 5.65 * s], [1.13, 1.59, 1.57], berry);
    }
    b.oval([11.63, -1, 0], [1.84, 1.81, 1.84], gold);
    b.oval([10.4, -4.95, 0], [1.15, 2.18, 1.67], midnight);
  }
}

// A hand is bent into a fist by the singer rig. Centre the mitten between
// the wrist and the base of the middle finger in that rig's rest frame.
function mitten(T, mesh, rig, side, hue) {
  const bone = rig.bone("hand." + side);
  const v = new T.Vector3().fromArray(rig.header.points["finger3-1." + side]).sub(rig.H[bone]);
  const axis = new T.Vector3(0, 1, 0);
  const b = batch(T, mesh, "Woollen mitten");
  b.oval([0, 5.4, 0], [5.14, 7.65, 5.05], hue, undefined, 2);
  b.oval([4.3, 4, 0], [2.76, 4.59, 2.72], hue, [0, 0, -0.47]);
  b.rod([0, -1.59, 0], [0, 0.87, 0], 5.06, 5.2, ivory, 12);
  const glove = b.build();
  const rest = new T.Quaternion().setFromUnitVectors(axis, v.normalize());
  return () => {
    glove.position.copy(rig.P[bone]);
    glove.quaternion.multiplyQuaternions(rig.S[bone], rest);
  };
}

function costume(T, rig, box, id) {
  const mesh = new T.Group(),
    skull = group(T, mesh, "Head"),
    chest = group(T, mesh, "Chest");
  const head = group(T, skull, "Headwear", box.center);
  head.scale.set(box.size[0] / 20.2, box.size[1] / 23, box.size[2] / 16.1);
  const role = id.slice(6),
    singer = id.startsWith("yodel-"),
    drum = ["bd", "snare", "cym"].includes(id);
  const colour = carols[+id.at(-1) - 1] ?? (drum ? cherry : ["sop", "alto", "ten"].includes(id) ? spruce : 0x167697);
  const b = batch(T, head, "Headwear and hair", { metalness: 0.15, roughness: 0.61 });
  let sing;
  if (role === "santa") {
    const shine = batch(T, head, "Mechanical eyes", { lit: false });
    sing = santa(T, b, shine, head);
    shine.build();
  } else if (role === "grandma") granny(T, b);
  else if (role === "lead") alpine(T, b);
  else cap(T, b, colour, drum, singer);
  if (singer) {
    // A turned neck peg fits into a socket below the movable head.
    b.rod([-1.3, -19, 0], [-1.3, -5, 0], 4.49, 4.82, 0x7e3f2b, 14);
    b.ring([-1.3, -12.83, 0], 4.55, 0.51, gold, flat, 18);
    if (role !== "santa") sing = marionette(T, head, b, role);
  }
  if (singer) head.scale.multiplyScalar(role === "santa" ? 1.04 : 1.19);
  b.build();

  const c = batch(T, chest, "Piping and embroidery");
  const lining = role === "santa" ? fur : role === "grandma" ? 0xcc5078 : role === "lead" ? spruce : colour;
  for (const s of [-1, 1]) {
    c.oval([6.9, 10.48, 18.3 * s], [9.4, 6.14, 7.99], role === "lead" ? fur : lining, [s * 0.32, 0, 0]);
    c.oval([6.9, 13.8, 16.9 * s], [8.3, 2.45, 7.65], gold, [s * 0.16, 0, 0]);
    for (let j = 0; j < 3; j++) c.oval([14.93, 6 - j * 5.79, s * 6.51], [1.33, 1.37, 1.41], gold);
    c.sweep(
      [
        [6.41, 15, 15 * s],
        [12.1, 12.76, 12 * s],
        [15.29, 8.71, 8.53 * s],
        [15.16, -8.7, 6.4 * s],
      ],
      [2.8, 1.67, 1.44, 1.09],
      role === "santa" ? ivory : gold,
      7,
    );
    if (role === "lead") c.oval([15.03, 13, s * 4.52], [2.63, 3.21, 5.34], cherry, [s * 0.24, 0, 0]);
  }
  if (role !== "lead") {
    for (let j = 0; j < 2; j++) c.oval([5.14, 16.9 - j * 2.9, 0], [12, 3.92, 13.93], j ? lining : fur, [0, 0, -0.14]);
    if (role !== "santa") c.box([14.1, 3.4, -3.6], [4, 22, 6.47], lining, [0.11, 0, 0.04]);
  }
  star(T, c, [17.45, 9.23, 0], 3.54, gold, 6, front);
  c.build();
  const mittens = singer
    ? ["L", "R"].map((side) =>
        mitten(T, mesh, rig, side, role === "santa" ? berry : role === "lead" ? 0x934626 : lining),
      )
    : [];
  const h = rig.bone("head"),
    u = rig.bone("upperchest");
  return {
    mesh,
    update(voice, expression, t) {
      sing?.(voice, expression, t);
      for (const glove of mittens) glove();
      skull.position.copy(rig.P[h]);
      skull.quaternion.copy(rig.S[h]);
      chest.position.copy(rig.P[u]);
      chest.quaternion.copy(rig.S[u]);
    },
    dispose() {
      disposeTree(mesh);
    },
  };
}

export function outfitOf(_song, id) {
  const lead = id === "yodel-lead",
    santa = id === "yodel-santa";
  const jacket =
    {
      "yodel-santa": "red",
      "yodel-grandma": "flushPink",
      "yodel-lead": "green",
      "yodel-choir1": "flushTeal",
      "yodel-choir2": "maroon",
      "yodel-choir3": "navy",
      sop: "green",
      alto: "green",
      ten: "green",
      bd: "red",
      snare: "red",
      cym: "red",
    }[id] ?? "navy";
  return {
    cloth: [
      ["shirt", lead ? "white" : jacket, { sleeve: 49, neck: "crew" }],
      ["waistcoat", jacket, { open: 3 }],
      ...(lead
        ? [
            ["shorts", "hide"],
            ["socks", "white", { top: -38 }],
            ["sockTop", "green", { top: -38 }],
          ]
        : [["trousers", santa ? "red" : "denimBlack"]]),
      ["belt", "leather"],
      ["wristbands", santa ? "white" : "flushGold"],
    ],
    shoes: { upper: "leather", sole: "black" },
    outer: (T, rig, box) => costume(T, rig, box, id),
  };
}
