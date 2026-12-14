// Move the painted lips and the toy's lower jaw with the very same 100 Hz
// articulators as its CHIMERA plate. A bilabial closure wins over jaw angle.
import { batch, group } from "../flames/geometry.js";
import { clamp, ramp } from "../rig/performer.js";
import { ivory, midnight } from "./craft.js";

export function vowel(state) {
  const { a, level, syl } = state ?? {};
  if (!a) return { aperture: 0, width: 1, round: 0 };
  const energy = clamp(6 * level, 0, 1);
  const singing = syl ? 0.79 + 0.21 * energy : energy;
  const gap = ramp(-0.075, 0.52, a.lipAp);
  return {
    aperture: singing * gap * clamp(0.17 + 0.48 * (a.jaw - 0.47) + 0.29 * a.lipAp, 0, 1),
    width: 1 + singing * (a.lipWidth - 0.46) * 0.77,
    round: singing * clamp(a.lipProt - 0.12, 0, 1),
  };
}

const woods = {
  lead: [0xf4ba79, 0x632f24, 0xc44331],
  grandma: [0xf0b886, 0x713e42, 0xc53b60],
  choir1: [0xa35d3b, 0x371524, 0xbd393e],
  choir2: [0xf1a573, 0x58201f, 0xdb3349],
  choir3: [0xcd8651, 0x2f1620, 0x902b33],
};

export function marionette(T, head, b, role) {
  const [wood, brow, blush] = woods[role];
  const gran = role === "grandma",
    bass = role === "choir3";
  const seed = ["lead", "grandma", "choir1", "choir2", "choir3"].indexOf(role);
  b.oval([0.65, -0.56, 0], [10.47, 10.21, 10.13], wood, undefined, 3);
  b.oval([3.26, -5.43, 0], [6.66, 5.04, 7.87], wood, undefined, 2);
  b.oval([11.16, -2.01, 0], [2.09, 1.73, 1.82], 0xe0824c, undefined, 2);
  const eyes = group(T, head, "Painted eyes", [0, 0.28, 0]);
  const enamel = batch(T, eyes, "Glass inlays");
  const brows = [];
  for (const side of [-1, 1]) {
    const z = side * 4.17;
    b.oval([8.4, -3.04, side * 5.77], [1.17, 1.69, 1.86], blush, [0, -side * 0.55, 0], 2);
    b.oval([0.53, -0.21, side * 9.73], [1.32, 2.14, 1.34], wood);
    enamel.oval([9.68, 0, z], [1.13, 2.02, 1.67], 0x341621, undefined, 2);
    enamel.oval([10.52, 0.64, z - 0.24], [0.59, 0.59, 0.58], ivory, undefined, 1);
    const paint = batch(T, head, "Brows");
    paint.oval([0, 0, 0], [0.77, bass ? 0.91 : 0.58, 2.04], brow, undefined, 1);
    const m = paint.build();
    m.position.set(9.31, 3.62, z);
    brows.push({ side, m });
    if (bass) b.oval([10.66, -3.49, side * 2.38], [1.31, 1.04, 2.619], brow, [side * 0.21, 0, 0], 2);
    if (!gran && !bass)
      for (let j = 0; j < 3; j++)
        b.oval(
          [9.53 - j * 0.28, -2.79 + 0.51 * Math.cos(j * 3), side * (5.37 + 0.4 * j)],
          [0.25, 0.22, 0.23],
          0x843322,
          undefined,
          0,
        );
  }
  enamel.build();
  const lips = batch(T, head, "Singing mouth");
  lips.oval([0, 0, 0], [0.97, 1.06, 1.14], blush, undefined, 2);
  lips.oval([0.24, 0.08, 0], [0.88, 0.92, 1], midnight, undefined, 3);
  lips.oval([0.92, -0.45, 0], [0.154, 0.32, 0.623], 0xf45964, undefined, 2);
  lips.oval([0.76, 0.632, 0], [0.21, 0.18, 0.655], ivory, undefined, 2);
  const mouth = lips.build();
  const chin = batch(T, head, "Jaw");
  chin.oval([3.76, -6.88, 0], [6.02, 4.08, 6.67], wood, undefined, 2);
  const lower = chin.build();
  return (state, expr = {}, t = 0) => {
    const { aperture: v, width, round } = vowel(state);
    const rest = bass ? -5.52 : -4.91;
    mouth.position.set(9.93 + 0.79 * round, rest - 1.53 * v, 0);
    mouth.scale.set(1 + 0.235 * round, 0.24 + 2.59 * v, (3.13 + 0.28 * v) * width - 0.61 * round);
    lower.position.y = -v * 1.55;
    const phase = (t + seed * 1.434) % (3.64 + 0.23 * seed);
    const blink = phase < 0.166 ? Math.sin((phase * Math.PI) / 0.166) : 0;
    eyes.scale.y = Math.max(0.055, 1 - Math.max(blink, expr.lid ?? 0));
    eyes.position.y = 0.12 + 0.91 * (expr.look ?? 0);
    for (const { side, m } of brows) {
      const raise = expr.brow ?? 0;
      m.position.y = (gran ? 3.29 : 3.13) + 0.73 * raise + 0.45 * v;
      m.rotation.x = side * (0.12 + 0.44 * raise);
    }
  };
}
