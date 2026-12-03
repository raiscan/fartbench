import { expect, test } from "bun:test";
import { getLayout } from "../web/layout.js";
import { SONGS } from "../web/songs.js";
import meta from "../web/media/cant-flush-this/score-meta.json";
import { FLUSH_DANCERS, flushDanceAt, flushDancePose } from "../web/rig/flush-dance.js";

const layout = getLayout("cant-flush-this", { v2: true });
const score = layout.cameraScore(meta);

test("Flush uses the bathroom stage only when v2 is enabled", () => {
  expect(SONGS["cant-flush-this"].v2).toBe(true);
  expect(layout.performers).toBe(true);
  expect(layout.bath).toEqual(["cb"]);
  expect(getLayout("cant-flush-this").performers).toBeUndefined();
});

test("dance lanes stay clear throughout the song and return home", () => {
  for (let t = 0; t <= meta.duration; t += 1 / 60) {
    const dancers = Object.keys(FLUSH_DANCERS).map((id) => flushDanceAt(id, t, score));
    for (const [i, a] of dancers.entries()) for (const b of dancers.slice(i + 1)) {
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(0.7);
    }
  }
  for (const [id, home] of Object.entries(FLUSH_DANCERS)) {
    const end = flushDanceAt(id, meta.duration, score);
    expect([end.x, end.z]).toEqual([home.x, home.z]);
    expect(end.amount).toBe(0);
  }
});

test("the scored Stop locks the choreography until the burst", () => {
  const { start, cut } = score.breaks.at(-1);
  const at = (t) => flushDanceAt("flush-lead", t, score);
  expect(at(start + 0.5)).toEqual(at(cut - 0.01));
  const pose = (t, level) => flushDancePose("flush-lead", t, score, { level }, { k: 0.012, reduced: false });
  expect(pose(start + 0.5, 0)).toEqual(pose(cut - 0.01, 1));
  expect(at(cut + 0.25).burst).toBeGreaterThan(0.4);
  expect(flushDanceAt("flush-lead", cut + 0.25, score, true).amount).toBe(0);
});

test("camera holds last at least four bars, with wide shots throughout choruses", () => {
  const hold = 4 * 240 / meta.bpm;
  for (const [i, cue] of score.shots.entries()) {
    expect((score.shots[i + 1]?.at ?? meta.duration) - cue.at + 1e-6).toBeGreaterThanOrEqual(hold);
  }
  for (const { name, start, end } of meta.sections.filter((s) => s.name === "Chorus")) {
    for (let t = start; t < end; t += 0.05) {
      expect(layout.shot(t, { name }, score, false, false).label).toBe("FULL BAND");
    }
  }
});

test("the bridge and the whole freeze and burst have their own shots", () => {
  const shotAt = (t) => layout.shot(t, null, score, false, false).label;
  const cue = score.breaks.at(-1);
  expect(shotAt(score.bridge.start + 2)).toBe("ANGELIC BRIDGE");
  expect(shotAt(cue.start)).toBe("PLUMBER TIME");
  expect(shotAt(cue.cut + 1)).toBe("PLUMBER TIME");
});
