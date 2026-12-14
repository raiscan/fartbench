import { brass, keyboard, percussion, drumPose, keyPose } from "./backline.js";
import { add, beatAt, lastAt, lerp, qrot, ramp, solve, stance } from "../rig/performer.js";
import { batch, disposeTree, group } from "./geometry.js";
import { fretZ, guitars, playingAt, stringX, stringY } from "./fingering.js";
import { gauntlets } from "./gauntlets.js";

const cold = (id) =>
  [
    "frost",
    "cb",
    "rime",
    "cym",
    "cantus",
    "clarion",
    "organ",
    "howl",
    "flame-scream",
    "flame-root",
    "flame-east",
  ].includes(id);
const accent = (id) => (cold(id) ? 0x38edff : id === "flame-lead" ? 0xffde71 : 0xff542a);
const gold = 0xeab555;

function armour(T, rig, id, box) {
  const mesh = new T.Group(),
    skull = group(T, mesh, "Head joint"),
    shoulders = group(T, mesh, "Pauldrons");
  // Helm dimensions are relative to the neutral mannequin. CHIMERA's models
  // have different skulls and a higher hairline, all measured in bone space.
  const head = group(T, skull, "Dragon helm", box.center);
  head.scale.set(box.size[0] / 20.2, box.size[1] / 23, box.size[2] / 16.1);
  head.position.x += 1.1 * head.scale.x;
  head.position.y -= 5.6 * head.scale.y;
  const steel = cold(id) ? 0x163557 : 0x511832;
  const singer = id.startsWith("flame-");
  const crown = batch(T, head, "Helm", { facets: true, metalness: 0.55 });
  const edge = batch(T, head, "Gems", { lit: false });
  const cape = batch(T, shoulders, "Mantle", { facets: true });
  const hi = accent(id);
  const king = id === "flame-lead";
  crown.oval([-2, 12, 0], [10, 6.5, 9.1], steel);
  crown.ring([-1, 11, 0], 9.28, 1.37, gold, [Math.PI / 2, 0, 0], 20);
  for (const s of [-1, 1]) {
    crown.sweep(
      [
        [-0.6, 10, 8 * s],
        [-3, 13, 13 * s],
        [-7, 18, 15 * s],
        [-5, king ? 30 : 24, 16 * s],
      ],
      [3.64, 2.95, 1.64, 0.075],
      gold,
      7,
    );
    crown.oval([0, 6, 8.35 * s], [4.7, 6.4, 2.1], steel);
    edge.oval([0, 7, 10.48 * s], [2, 2.5, 0.49], hi);
    cape.oval([5, 10, 19 * s], [10, 5.38, 9], steel, [s * 0.36, 0, 0]);
    for (let k = 0; k < 3; k++) {
      cape.rod([4, 12, (16 + k * 4) * s], [1, 20 - k * 1.75, (18 + 5 * k) * s], 2.35, 0.14, gold, 5);
    }
    cape.sweep(
      [
        [12, 9, 17 * s],
        [12, 6, 12 * s],
        [13, 2, 0],
      ],
      [1.15, 0.83, 1.21],
      gold,
    );
  }
  for (let j = -2; j <= 2; j++) {
    const z = j * 3.36;
    const h = (king ? 28 : 21) - Math.abs(j) * 2.8;
    crown.rod([8 - 0.42 * Math.abs(j), 10, z], [3.4, h, z * 1.16], 2.4, 0.16, gold, 5);
  }
  edge.oval([9.47, 12.8, 0], [1.8, 3.85, 2.3], hi, undefined, 0);
  if (singer) {
    // A wireless boom from the right ear, leaving the animated lips visible.
    crown.sweep(
      [
        [1, 6, 10],
        [7, 2, 10],
        [12, 1.35, 7.35],
        [13, 1.72, 3.93],
      ],
      [0.78, 0.49, 0.49, 0.62],
      0x1d1322,
      7,
    );
    crown.oval([13, 1.72, 3.93], [1.67, 1.42, 2.35], 0x39324d);
    edge.rod([13, 1.72, 4.9], [13, 1.72, 5.45], 1.24, 1.15, hi, 8);
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const z = s * (7.6 - 1.7 * i);
        crown.sweep(
          [
            [-5, 11, z],
            [-10, 4, z],
            [-11.34, -4, z * 1.25],
            [-16 + i, -11 - i * 2, z * 1.65],
          ],
          [2.12, 3.16, 2.58, 0.01],
          i % 2 ? steel : 0x241531,
          6,
        );
      }
  } else {
    // The valve rigs have blank heads. Open the visor in a single line of light.
    crown.oval([6.36, 5.4, 0], [6.1, 7.2, 8.41], steel);
    for (const s of [-1, 1]) edge.oval([11.61, 7, 3.02 * s], [0.96, 1.06, 3.26], hi, [s * 0.24, s * 0.18, 0]);
  }
  crown.build();
  edge.build();
  cape.build();
  const h = rig.bone("head"),
    chest = rig.bone("upperchest");
  return {
    mesh,
    update() {
      skull.position.copy(rig.P[h]);
      skull.quaternion.copy(rig.S[h]);
      shoulders.position.copy(rig.P[chest]);
      shoulders.quaternion.copy(rig.S[chest]);
    },
    dispose() {
      disposeTree(mesh);
    },
  };
}

export function outfitOf(_song, id) {
  const colour =
    {
      "flame-lead": "flushGold",
      "flame-crown": "flushPink",
      "flame-root": "navy",
      "flame-west": "bandanaRed",
      "flame-east": "bandanaBlue",
    }[id] ?? (cold(id) ? "flushTeal" : "red");
  return {
    cloth: [
      ["shirt", "black", { sleeve: 48, neck: "crew" }],
      ["waistcoat", colour, { open: 2 }],
      ["trousers", "denimBlack"],
      ["belt", "leather"],
      ["wristbands", "flushGold"],
    ],
    shoes: { upper: "black", sole: colour },
    outer: (T, rig, box) => armour(T, rig, id, box),
  };
}

export function conduct(kind, t, show, score, singing) {
  if (score.reduced) return singing;
  const at = lastAt(score.starts, t),
    before = score.words[at],
    after = score.words[at + 1];
  const weight = ramp(0.52, 1.7, t - (before?.t1 ?? -10)) * ramp(0.4, 1.7, (after?.t0 ?? Infinity) - t);
  if (weight === 0) return singing;
  const b = beatAt(score, t),
    side = kind === "lead" ? 0 : ["body", "crown", "west"].includes(kind) ? -1 : 1;
  const pump = 0.5 + 0.5 * Math.cos(Math.PI * (b - side * 0.24)),
    sway = Math.sin((b * Math.PI) / 4);
  const salute = ramp(show.ember.at(-1) - 0.42, show.ember.at(-1) + 0.24, t);
  const mark = (n) => ramp(show.starts[n] - 0.84, show.starts[n] + 0.84, t);
  const lead = -1 + 2 * (mark(20) - mark(22) + mark(24) - mark(25));
  const look = side ? -13 * side : lead * 28;
  const forward = 1 - salute;
  const S = stance({
    Rx: -4,
    Lx: 5,
    Rz: 21,
    Lz: -21,
    Rs: 20,
    Ls: 18,
    y: -7 - 4 * pump * forward,
    sf: 8 + (10 * pump - 1) * forward - 13 * salute,
    tip: 3 + 5 * pump * forward,
    sb: 5 * sway * forward,
    nt: (look + 11 * sway) * forward,
    nf: 4 + 16 * pump * forward - 20 * salute,
    rt: look * 0.64 * forward,
  });
  const q = solve(S, (_, frames) => {
    const { p, q } = frames.upperchest;
    const fist = (k) => {
      const raised = (1 - k * (side || lead)) * 0.5 * (0.48 + pump * 0.52);
      const u = lerp(raised, 1, salute);
      return {
        at: add(p, qrot(q, [23 + 13 * (1 - u), -15 + 68 * u, k * (24 + 11 * u)])),
        pole: [0.09, -0.4, k * 0.92],
        turn: 22,
        wrist: 3,
      };
    };
    return { R: fist(1), L: fist(-1) };
  });
  function fade(a, b) {
    for (const k in a) a[k] = lerp(b[k] ?? 0, a[k], weight);
  }
  for (const k of ["body", "spine", "neck", "root"]) fade(q[k], singing[k]);
  for (const k of ["arms", "legs"]) for (const side of ["R", "L"]) fade(q[k][side], singing[k][side]);
  q.face = { ...singing.face, brow: 0.36 * weight, look: (look / 50) * weight };
  return q;
}

// The solved arm targets and the mesh use the same tilted frame, in body cm.
// +X faces the crowd, -Z runs up the neck. A high note brings the fretting
// hand back towards the bridge. The pick alternates on chart attacks.
export function memberPose(id, t, state, score, show) {
  if (["bd", "snare", "cym"].includes(id)) return drumPose(id, t, state, score);
  if (["pno", "glass", "organ"].includes(id)) return keyPose(t, state, score);
  if (!guitars[id]) return;
  const d = state.drive;
  const b = beatAt(score, t),
    right = cold(id) ? 1 : -1;
  const drive = Math.min(1, d.slow),
    movement = score.reduced ? 0 : 1;
  const beat = Math.cos(Math.PI * b),
    sway = movement * Math.sin((Math.PI * b) / 4) * right;
  const lead = id === "ember" || id === "frost";
  const section = lastAt(show.starts, t);
  const solo = lead
    ? ramp(show.starts[18] - 0.75, show.starts[18] + 0.75, t) *
      (1 - ramp(show.starts[28] - 0.75, show.starts[28] + 0.75, t))
    : 0;
  const lift = movement * drive * (0.43 + 0.57 * solo);
  const arm = movement * drive * beat;
  const flip =
    movement *
    ramp(show.starts[26] - 0.39, show.starts[26] + 0.43, t) *
    (1 - ramp(show.starts[27] - 0.46, show.starts[27] + 0.35, t));
  const land = ((b + 1.05) % 8) / 1.05;
  const jump = movement * ([8, 15, 27, 29, 30].includes(section) && land < 1 ? 4 * land * (1 - land) : 0);
  const crouch = 4 + drive * 4 + arm * 2.5 + lift * 6 + 7 * flip - 3 * jump;
  const S = stance({
    Rz: 24,
    Lz: -24,
    Rx: -5,
    Lx: 6,
    Rs: 19,
    Ls: 17,
    y: -crouch,
    z: 5 * sway,
    tip: 4 + arm * 4 + 11 * flip,
    st: -9 + 6 * sway,
    sb: 4 * sway,
    sf: 3 + arm * 7 - lift * 14 + 18 * flip,
    nf: 9 + arm * 22 - lift * 12 - 16 * flip,
    nt: 16 + 7 * sway,
    rt: -right * (180 * flip + movement * solo * drive * 14 * (1 - flip)),
    ry: 17 * jump,
  });
  const angle = 0.29 + lift * 0.39 + sway * 0.072;
  const pivot = [23 + arm * 2 + flip * 9, 12 - crouch + 1.8 * sway, 9 + S.z];
  const grip = playingAt(id, t, show.fretting[id], score.reduced);
  const at = (n, h, x) => [
    pivot[0] + x,
    pivot[1] + n * Math.sin(angle) + h * Math.cos(angle),
    pivot[2] - n * Math.cos(angle) + h * Math.sin(angle),
  ];
  const q = solve(S, () => ({
    L: { at: at(grip.fret, -8.45, -6.6), pole: [-0.5, -1, -1.35], turn: 44, wrist: -19 },
    R: {
      at: at(-1.12, 14.1 + grip.pick * 0.73 + flip * 2.65, 9.6),
      pole: [0.33, -0.13 + 0.23 * flip, 1],
      turn: 24,
      wrist: -12,
    },
  }));
  q.guitar = { pivot, angle, ...grip };
  return q;
}

export function instrument(T, id, role, rig) {
  if (role === "orchestral-percussion") return percussion(T, id, rig);
  if (role === "keys") return keyboard(T, rig);
  if (role === "winds") return brass(T, id, accent(id));
  if (!guitars[id]) return null;
  const base = new T.Group(),
    guitar = group(T, base, "Flying V");
  const metal = batch(T, guitar, "Lacquer", { roughness: 0.3, metalness: 0.42 });
  const light = batch(T, guitar, "Fret lights", { lit: false });
  const finish = cold(id) ? 0x176cbc : 0xc01a28,
    hi = accent(id);
  const { length, tuning } = guitars[id];
  // Double bevel, gold binding, two pickups and a swept headstock.
  const v = new T.Shape();
  v.moveTo(-17, 0);
  v.lineTo(27, -21);
  v.lineTo(13, 0);
  v.lineTo(27, 21);
  v.closePath();
  const body = new T.ExtrudeGeometry(v, { depth: 4.6, bevelSize: 1.18, bevelThickness: 0.66, bevelSegments: 2 });
  metal.add(body, finish, [2.3, 0, 0], [1, 1, 1], [0, -Math.PI / 2, 0]);
  metal.box([0, 0, -length * 0.56], [4.3, 6.4, length * 0.92], 0x1e1923);
  const mid = (-length - 10) / 2;
  metal.box([stringX(length, mid) - 1.21, 0, mid], [1.44, 6.27, length - 10], 0x261422, [
    0,
    Math.atan(0.87 / (9 + length)),
    0,
  ]);
  for (const s of [-1, 1]) {
    metal.rod([2.76, 0, -17], [2.76, 21 * s, 27], 0.76, 0.29, gold, 5);
    light.rod([3.3, 0.8 * s, -11], [3.3, 18 * s, 23], 0.55, 0.12, hi, 5);
    metal.box([1.62, s * 3.2, -length * 0.56], [0.9, 0.52, length * 0.9], gold);
  }
  for (let i = 0; i < 20; i++) {
    const z = fretZ(length, i);
    const x = stringX(length, z) - 0.42;
    metal.box([x, 0, z], [0.32, 6.18, 0.21], gold);
    if ([3, 5, 7, 9, 12, 15, 17].includes(i)) {
      for (const y of i === 12 ? [-1.42, 1.42] : [0])
        light.oval([x, y, 0.5 * (z + fretZ(length, i - 1))], [0.2, 0.89, 0.61], hi, undefined, 0);
    }
  }
  metal.oval([0.17, 1.4, -length - 6.26], [2.12, 5.56, 11], finish, [0.29, 0, 0]);
  for (let k = 0; k < tuning.length; k++) {
    const s = k < tuning.length / 2 ? 1 : -1;
    const tuner = s > 0 ? 2 * k : 2 * (tuning.length - 1 - k) + 1;
    const post = -length - 2 - 1.72 * tuner;
    metal.oval([0.3, 1 + s * 5.18, post], [1.63, 1.45, 1.42], gold, undefined, 0);
    const y = stringY(tuning.length, k);
    metal.rod([4.17, y, 9], [3.3, y, -length], 0.105, 0.087, 0xf6eee4, 4);
    metal.rod([3.3, y, -length], [1.48, s * 4 + 1, post], 0.087, 0.065, 0xd2b490, 4);
  }
  for (const z of [9, 15.4]) {
    metal.rod([2.84, -0.47 * z - 2, z], [4.25, -0.47 * z - 2, z], 1.16, 0.91, gold, 10);
    metal.rod([4.25, -0.47 * z - 2, z], [4.62, -0.47 * z - 2, z], 0.91, 0.77, 0x2e2133, 10);
  }
  for (const z of [-8, 3, 9]) metal.box([3, 0, z], [1.63, 7.87, 2.62], z === 9 ? gold : 0x221a22);
  metal.build();
  const leds = light.build();
  const play = gauntlets(T, guitar, rig, length, hi);
  return {
    group: base,
    update(q, state, _t, posed) {
      guitar.position.set(...q.guitar.pivot);
      guitar.rotation.x = q.guitar.angle;
      play(q.guitar, posed);
      leds.material.color.setScalar(0.47 + 0.99 * state.drive.l);
    },
    dispose() {
      disposeTree(base);
    },
  };
}
