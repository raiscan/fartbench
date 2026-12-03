import { expect, test } from "bun:test";
import meta from "../web/media/score-meta.json";
import { getLayout } from "../web/layout.js";
import { SONGS } from "../web/songs.js";
import { angelHit } from "../web/stage-angel.js";
import { ANGEL_OUTFITS } from "../web/rig/angel.js";
import { performerPose, performerScore, roleOf } from "../web/rig/performer.js";

const song = "one-winged-angel";

test("only Angel opts into the new seating and theme path", () => {
  const classic = getLayout(song);
  const angel = getLayout(song, { v2: true });
  expect(classic.camera).toBe("orchestra");
  expect(angel.performers).toBe(true);
  expect(Object.keys(angel.seating).sort()).toEqual(meta.roster.map(({ id }) => id).sort());
  expect(angel.guestSeats).toHaveLength(4);
  expect(Object.keys(SONGS).filter((id) => SONGS[id].v2)).toEqual([song]);
  for (const id of ["cant-flush-this", "thunderstruck"]) {
    expect(getLayout(id, { v2: true })).toEqual(getLayout(id));
  }
});

test("Angel camera holds and widens on the scored hits, including on a phone", () => {
  const { shot, cameraScore } = getLayout(song, { v2: true });
  const score = cameraScore(meta);
  for (const section of meta.sections) {
    const start = section.start;
    const label = shot(start, section, score, false, false).label;
    expect(shot(start + 7.9, section, score, false, false).label).toBe(label);
  }
  const hit = meta.sephirothHits[0];
  const section = meta.sections.find(({ start, end }) => hit >= start && hit < end);
  const frame = (t, phone = false, reduced = false) => shot(t, section, score, phone, reduced);
  expect(frame(hit).pos[2]).toBeGreaterThan(frame(hit - 0.6).pos[2]);
  expect(frame(hit, true).fov).toBeGreaterThan(frame(hit).fov);
  const atHit = frame(hit);
  frame(hit + 1.5);
  frame(hit - 1.5);
  expect(frame(hit)).toEqual(atHit);
  expect(frame(hit, false, true)).toEqual(frame(hit + 0.5, false, true));
});

test("orchestra players sit, strike, or stand", () => {
  const expected = { vln1: "strings", fl: "winds", timp: "orchestral-percussion", sop: "chorister" };
  for (const [id, role] of Object.entries(expected)) {
    const member = meta.roster.find((m) => m.id === id);
    const score = performerScore(meta, id);
    const t = score.onsets[0];
    const pose = performerPose(roleOf(song, member), t, { level: 0.8 }, score);
    expect(roleOf(song, member)).toBe(role);
    expect(pose.root.turn).toBe(0);
    expect(pose.props.some((p) => p.kind === "stool")).toBe(role !== "chorister");
    if (role === "orchestral-percussion") {
      expect(pose.arms).not.toEqual(performerPose(role, t - 0.13, { level: 0.8 }, score).arms);
    }
  }
});

test("the flash peaks at the scored onset and fades back to the storm", () => {
  const hits = [10, 11];
  const flash = (t) => angelHit(t, hits, 0.08, 0.78);
  expect(flash(9.9)).toBe(0);
  expect(flash(10)).toBe(1);
  expect(flash(10.5)).toBeGreaterThan(flash(10.7));
  expect(flash(10.9)).toBe(0);
  expect(flash(11)).toBe(1);
});

test("all Angel players and guests have concert dress", () => {
  for (const member of meta.roster) expect(ANGEL_OUTFITS[member.id]?.cloth.length).toBeGreaterThan(1);
  for (const id of SONGS[song].guests) expect(ANGEL_OUTFITS[id]?.outer).toBeFunction();
});
