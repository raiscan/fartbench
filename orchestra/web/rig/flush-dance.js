import { beatAt, ramp, solve, stance, qrot, add } from "./performer.js";

export const FLUSH_DANCERS = {
  "flush-lead": { x: 0, y: 0, z: 3.15, face: 0 },
  "flush-calls": { x: 0, y: 0, z: 1.3, face: 0, scale: 0.97 },
  "flush-dancer-left": { x: -2.1, y: 0, z: 1.3 },
  "flush-dancer-right": { x: 2.1, y: 0, z: 1.3 },
};

/** Dance marks are in stage metres. The three backing dancers share their counts and stay in parallel lanes. */
export function flushDanceAt(id, t, score, reduced = false) {
  const home = FLUSH_DANCERS[id], lead = id === "flush-lead";
  const cue = score.breaks.find(({ start, cut }) => t >= start - 0.24 && t < cut + 1.8);
  const frozen = cue && t >= cue.start && t < cue.cut;
  const bridge = score.bridge;
  const away = bridge ? ramp(bridge.start - 0.5, bridge.start + 0.35, t) * (1 - ramp(bridge.end - 0.55, bridge.end + 0.3, t)) : 0;
  const burst = cue && t >= cue.cut ? ramp(cue.cut, cue.cut + 0.12, t) * (1 - ramp(cue.cut + 0.36, cue.cut + 1.65, t)) : 0;
  const stop = cue ? ramp(cue.start - 0.24, cue.start, t) * (1 - ramp(cue.cut, cue.cut + 0.35, t)) : 0;
  const beat = frozen ? beatAt(score, cue.start) : beatAt(score, t);
  const active = ramp(6, 9, t) * (1 - ramp(score.duration - 5, score.duration - 1, t));
  const amount = reduced ? 0 : Math.max(active * (1 - away), burst) * (1 - stop);
  const side = Math.sin(Math.PI * beat / 8), travel = amount * (1 - 0.65 * burst);
  const shuffle = 0.5 - 0.5 * Math.cos(Math.PI * beat / 8);
  return {
    x: home.x + travel * (lead ? 1.58 : 0.38) * side,
    z: home.z + travel * (lead ? 0.22 : 0.09) * Math.cos(Math.PI * beat / 4),
    beat, shuffle, amount, stop: reduced ? 0 : stop, burst: reduced ? 0 : burst,
  };
}

/** Solve alternating knee lifts and the supporting-foot slide against the same beat clock as the floor marks. */
export function flushDancePose(id, t, score, state, { k, reduced }) {
  const { x, z, beat, shuffle, amount, stop, burst } = flushDanceAt(id, t, score, reduced);
  const home = FLUSH_DANCERS[id], lead = id === "flush-lead";
  const phase = Math.PI * beat, pump = Math.sin(phase), shift = Math.sin(phase / 2);
  const running = amount * shuffle, shuffling = amount * (1 - shuffle), voice = Math.min(1, (state?.level ?? 0) * 2) * (1 - stop);
  const foot = (side, sign) => {
    const lift = Math.max(0, sign * pump), plant = Math.max(0, -sign * pump);
    return {
      [side + "x"]: 2 + running * (21 * lift - 15 * plant),
      [side + "y"]: -75.19 + 25 * running * lift + 7 * shuffling * lift,
      [side + "z"]: sign * (14 + 12 * shuffling + 7 * stop + 5 * burst) + shuffling * 12 * shift,
      [side + "s"]: 10 + 18 * shuffling * lift,
      [side + "p"]: -(running * 12 + shuffling * 7) * lift,
    };
  };
  const s = stance({
    y: -5 - 8 * amount - 7 * stop + 4 * burst,
    tip: 7 * running + 8 * stop - 5 * burst,
    lean: 8 * shift * shuffling, turn: 20 * shift * running, st: 15 * pump * amount, nf: -7 * voice - 12 * burst, nt: -9 * stop,
    rx: (z - home.z) / k, rz: (home.x - x) / k,
    ...foot("R", 1), ...foot("L", -1),
  });
  const p = solve(s, (_, { upperchest: { p, q } }) => Object.fromEntries(["R", "L"].map((side, i) => {
    const sign = i === 0 ? 1 : -1, swing = sign * pump * amount, halt = side === "R" ? stop : 0;
    return [side, {
      at: add(p, qrot(q, [13 + 16 * swing + 22 * halt, -25 + 12 * amount + 49 * halt + 34 * burst + (lead ? 6 : 3) * voice, sign * (23 + 9 * shuffling + 24 * burst)])),
      pole: qrot(q, [-0.65, -0.4, sign * 0.65]), turn: 30 * halt, wrist: -15 * halt,
    }];
  })));
  p.face = { lid: 0, brow: 0.45 * (stop + burst), look: 0 };
  return p;
}

/** A sustained entrance from the podium, using the live vocal level over the bridge's slow arm opening. */
export function flushBridgePose(_id, t, score, state, { reduced }) {
  const { start, end } = score.bridge;
  const hold = ramp(start - 0.35, start + 1.5, t) * (1 - ramp(end - 2, end + 0.1, t));
  const voice = hold * Math.min(1, (state?.level ?? 0) * 2);
  const open = hold * (reduced ? 0.2 : 0.72 + 0.28 * voice);
  const p = solve(stance({ y: -3 + 2 * open, sf: -5 * open, nf: -10 * voice, Rz: 13, Lz: -13 }),
    (_, { upperchest: { p, q } }) => Object.fromEntries(["R", "L"].map((side, i) => {
      const sign = i === 0 ? 1 : -1;
      return [side, {
        at: add(p, qrot(q, [10 + 14 * open, -38 + 45 * open, sign * (22 + 22 * open)])),
        pole: qrot(q, [-0.25, -0.9, sign * 0.27]), turn: -35 * open, wrist: 12 * open,
      }];
    })));
  p.face = { lid: 0.4 * voice, brow: 0.4 * voice, look: 0.2 * hold };
  return p;
}
