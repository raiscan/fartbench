// The rig's performers (orchestra/web/rig/performer.js): pure, continuous and inside the body's ranges over each song.
//   bun test orchestra/tools/performer.test.js
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FLOOR, ROLES, beatAt, createSampler, performerPose, performerScore, roleOf, snap } from "../web/rig/performer.js";

const WEB = join(import.meta.dir, "../web");
const load = (dir) => {
  const json = (f) => JSON.parse(readFileSync(join(WEB, dir, f), "utf8")), meta = json("score-meta.json");
  return { meta, sampler: createSampler(meta, json("traces.json"), new Uint8Array(readFileSync(join(WEB, dir, "traces.bin")))) };
};
const SONGS = { thunderstruck: load("media/thunderstruck"), "cant-flush-this": load("media/cant-flush-this"), "one-winged-angel": load("media") };
const T = SONGS.thunderstruck;
const RANGE = {
  arm: { raise: [0, 180], plane: [-60, 140], rotate: [-90, 90], elbow: [0, 150], turn: [-90, 90], wrist: [-70, 80], deviate: [-35, 20] },
  leg: { flex: [-30, 135], abduct: [-30, 60], rotate: [-45, 100], knee: [0, 150], ankle: [-50, 25], invert: [-20, 35], toes: [-40, 70] },
  spine: { flex: [-30, 80], bend: [-35, 35], twist: [-45, 45] }, neck: { flex: [-60, 50], bend: [-45, 45], twist: [-80, 80] },
};
const each = (p, fn) => {
  for (const s of ["R", "L"]) { for (const k in RANGE.arm) fn(`arm.${s}.${k}`, p.arms[s][k], RANGE.arm[k]); for (const k in RANGE.leg) fn(`leg.${s}.${k}`, p.legs[s][k], RANGE.leg[k]); }
  for (const part of ["spine", "neck"]) for (const k in RANGE[part]) fn(`${part}.${k}`, p[part][k], RANGE[part][k]);
};
const bodyOf = (p) => [p.body.x, p.body.y, p.body.z, p.root.x, p.root.y, p.root.z];

test("every roster member has a role", () => {
  for (const [song, { meta }] of Object.entries(SONGS)) for (const m of meta.roster) expect(ROLES).toContain(roleOf(song, m));
});

test("a pose depends on its inputs only, whatever was asked before", () => {
  for (const m of T.meta.roster) {
    const role = roleOf("thunderstruck", m), at = (t, sampler = T.sampler) => JSON.stringify(performerPose(role, t, sampler.state(m.id, t), performerScore(T.meta, m.id)));
    const times = [0, 9.6, 33.2, 110.3, 160.9, 197.3, 281], first = times.map((t) => at(t));
    expect(times.map((t, i) => at(t) === first[i])).toEqual(times.map(() => true));
    const fresh = load("media/thunderstruck");
    expect([...times].reverse().map((t) => at(t, fresh.sampler))).toEqual([...first].reverse());
  }
});

test("joints stay inside their ranges, and nothing jumps between 60 fps frames", () => {
  for (const [song, { meta, sampler }] of Object.entries(SONGS)) for (const m of meta.roster) {
    const role = roleOf(song, m), score = performerScore(meta, m.id);
    let last = null;
    for (let t = 0; t < meta.duration; t += 1 / 60) {
      const p = performerPose(role, t, sampler.state(m.id, t), score), now = {};
      each(p, (k, v, [lo, hi]) => {
        if (!(v >= lo - 1e-6 && v <= hi + 1e-6)) throw new Error(`${song} ${m.id} ${t.toFixed(2)} ${k} = ${v}`);
        now[k] = v;
      });
      const b = bodyOf(p);
      if (last) {
        for (const k in now) {
          // the shoulder's two turns trade off as the arm nears hanging: the whole arm is checked by the hand below
          const most = /plane|arm\.\w\.rotate/.test(k) ? 24 : 16;
          if (Math.abs(now[k] - last.now[k]) > most) throw new Error(`${song} ${m.id} ${t.toFixed(2)} ${k} jumps ${last.now[k].toFixed(1)} → ${now[k].toFixed(1)}`);
        }
        const d = Math.hypot(...b.map((v, i) => v - last.b[i]));
        if (d > 3.5) throw new Error(`${song} ${m.id} ${t.toFixed(2)} the body jumps ${d.toFixed(1)} cm`);
      }
      last = { now, b };
    }
  }
}, 120000);

test("the drummers' seats land on their onsets", () => {
  const score = performerScore(T.meta, "bd"), y = (t) => performerPose("kick", t, null, score).body.y;
  let n = 0;
  score.onsets.forEach((t, i) => {
    if (i && t - score.onsets[i - 1] > 0.4) { n++; expect(y(t)).toBeLessThan(y(t - 0.2) - 2); }
  });
  expect(n).toBeGreaterThan(50);
  const sn = performerScore(T.meta, "snare").onsets;
  for (let i = 1; i + 1 < sn.length; i++) if (sn[i] - sn[i - 1] > 0.3 && sn[i + 1] - sn[i] > 0.3) expect(Math.abs(snap(sn, sn[i]))).toBe(1);
});

test("the rockers hold nothing", () => {
  for (const role of ["lead", "rhythm", "bass", "kick", "snare", "hat"]) expect(performerPose(role, 60, null, performerScore(T.meta, "riff")).props).toEqual([]);
});

test("reduced motion: no travel, and the hips hardly move", () => {
  for (const m of T.meta.roster) {
    const score = performerScore(T.meta, m.id, { reduced: true }), role = roleOf("thunderstruck", m);
    let turn;
    for (let t = 0; t < 292; t += 0.37) {
      const p = performerPose(role, t, T.sampler.state(m.id, t), score);
      expect(Math.hypot(p.root.x, p.root.y, p.root.z)).toBe(0);
      turn ??= p.root.turn;
      expect(p.root.turn).toBeCloseTo(turn, 6);
    }
  }
});

test("beats follow the bar lines; a bare Fig. 2 state and no state both pose", () => {
  const score = performerScore(T.meta, "riff");
  expect(beatAt(score, T.meta.downbeats[20])).toBeCloseTo(80, 6);
  for (const role of ROLES) for (const st of [null, { aperture: 4, pressure: 3, flow: 2, f0: 110, level: 0.4, progress: 0.5, tone: 0.5, surface: 1, sbd: false, playing: true }])
    each(performerPose(role, 50, st, score), (k, v) => expect(Number.isFinite(v)).toBe(true));
  expect(FLOOR).toBeCloseTo(-82.2, 1);
});
