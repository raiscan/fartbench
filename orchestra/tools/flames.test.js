// The stage, mixer and web player consume different projections of the same chart.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { speechActs } from "./chimera-speech.ts";
import { getLayout } from "../web/layout.js";
import { dragonAt, showAt } from "../web/layout-flames.js";
import { memberPose } from "../web/flames/band.js";
import { createSampler, performerScore } from "../web/rig/performer.js";
import { SONGS } from "../web/songs.js";

const song = SONGS["through-the-fire-and-flames"];
const layout = getLayout(song.layout);
const root = join(import.meta.dir, "..");
const media = (file) => readFileSync(join(root, "web", song.media, file));
const json = (file) => JSON.parse(media(file));
const meta = json("score-meta.json");
const score = layout.cameraScore(meta);
const traces = json("traces.json");
const bytes = media("traces.bin");
const sampler = createSampler(meta, traces, bytes);

test("the score, valve traces, twelve performers and eleven edge plates agree", () => {
  const { slots, assignments } = json("schedule.json");
  const ids = meta.roster.map((m) => m.id);
  expect(ids).toHaveLength(9);
  expect(Object.keys(layout.seating).sort()).toEqual([...ids].sort());
  expect(layout.guestSeats).toHaveLength(song.guests.length);
  expect(traces.members).toEqual(ids);
  expect(traces.frames).toBe(Math.ceil(meta.duration * traces.fps));
  expect(bytes.length).toBe(traces.frames * traces.fields.length * ids.length);
  expect(bytes.equals(Buffer.from(media("traces.b64.txt").toString(), "base64"))).toBe(true);
  expect(slots).toBe(11);
  expect(assignments).toEqual(song.tiles.map((member, slot) => ({ slot, member, t0: 0, t1: meta.duration })));
  expect([...song.tiles, "cantus"].sort()).toEqual([...ids, ...song.guests].sort());
  for (const id of ids) {
    const part = JSON.parse(readFileSync(join(root, song.score, "parts", id + ".json")));
    const valid = part.notes.every(
      ({ t, dur, vel, midi }, i, notes) =>
        t >= (notes[i - 1]?.t ?? 0) &&
        dur > 0 &&
        t + dur <= meta.duration &&
        vel > 0 &&
        vel <= 1 &&
        (part.range ? Number.isInteger(midi) && midi >= part.range[0] && midi <= part.range[1] : midi === null),
    );
    expect(valid, id).toBe(true);
    const centisec = (t) => Math.round(100 * t) / 100;
    expect(meta.noteSpans[id]).toEqual(part.notes.flatMap((n) => [centisec(n.t), centisec(n.dur)]));
    if (song.pitchTracks.includes(id)) expect(meta.pitches[id]).toEqual(part.notes.map((n) => n.midi));
  }
});

test("all three CHIMERA tracks line up with their cues and have signal on every word", () => {
  expect(meta.lyrics).toHaveLength(384);
  expect(meta.lyrics.flatMap((w) => w.starts)).toHaveLength(479);
  for (const id of song.guests) {
    const words = meta.lyrics.filter((w) => w.voice === id || w.with.includes(id));
    const { fps, frames, keys, level, syl } = json("chimera-" + id + ".json");
    expect(fps).toBe(100);
    expect(frames.length).toBe(level.length);
    expect(frames.every((f) => f.length === keys.length)).toBe(true);
    expect(syl).toHaveLength(words.length);
    for (const [i, [start, end, text]] of syl.entries()) {
      const word = words[i];
      expect(text).toBe(word.text);
      expect(Math.abs(start - word.t)).toBeLessThan(0.012); // ensemble timing scatter
      expect(end).toBeCloseTo(word.t + word.dur, 5);
      expect(level.slice(Math.floor(start * fps), Math.ceil(end * fps)).some((v) => v > 0)).toBe(true);
    }
  }
});

test("splitting long speech for CHIMERA preserves syllable offsets and the original pitch track", () => {
  const phrase = (start, end) => ({ start, syllables: [{ start, end }], pitch: [440, 441], hop: 0.01 });
  const phrases = [phrase(0.2, 0.75), phrase(4.74, 5.08), phrase(9.08, 9.61), phrase(10, 10.75)];
  const original = structuredClone(phrases);
  const { acts, end } = speechActs(phrases);
  expect(acts.map((a) => a.start)).toEqual([0, 8]);
  expect(end).toBe(10.75);
  let i = 0;
  for (const { start, speech } of acts)
    for (const p of speech) {
      const ref = original[i++];
      expect(p.start + start).toBeCloseTo(ref.start, 8);
      expect(p.syllables[0].start + start).toBeCloseTo(ref.syllables[0].start, 8);
      expect(p.syllables[0].end + start).toBeCloseTo(ref.syllables[0].end, 8);
      expect(p.pitch).toEqual(ref.pitch);
    }
  expect(i).toBe(original.length);
  expect(phrases).toEqual(original);
  expect(() => speechActs([{ start: 0, syllables: [] }])).toThrow("Empty CHIMERA phrase");
});

test("the camera and transport stay on the chart through the tempo changes", () => {
  expect(meta.sections).toHaveLength(33);
  expect(meta.beats.filter((_, i) => i % 4 === 0)).toEqual(meta.downbeats);
  expect(meta.beats.every((t, i) => t > (meta.beats[i - 1] ?? -1) && layout.transport(meta, t).beat === i)).toBe(true);
  expect(layout.transport(meta, 245).bpm).toBe(170);
  expect(layout.transport(meta, 370).bpm).toBe(200);
  expect(score.times).toHaveLength(91);
  expect(meta.sections.every((s) => score.times.includes(s.start))).toBe(true);
  for (const [i, { at, id }] of score.cuts.entries()) {
    const end = score.times[i + 1] ?? meta.duration;
    expect(meta.downbeats.includes(at)).toBe(true);
    expect(end - at).toBeGreaterThan(2.35);
    // A close-up should catch the player whose notes we can hear.
    const strings = showAt(at, score).section === 20 ? "frost" : "ember";
    const player =
      { drums: "bd", bass: "cb", keys: "pno", voice: "cantus", choir: "cantus", trio: "cantus", strings }[id] ?? id;
    if (meta.noteSpans[player]) {
      expect(
        meta.noteSpans[player].some((t, j) => !(j % 2) && t >= at - 0.005 && t < end - 0.005),
        id + " at " + at,
      ).toBe(true);
    }
    for (const t of [at, (at + end) / 2, end - 0.001])
      for (const aspect of [16 / 9, 9 / 16]) {
        const shot = layout.shot(t, null, score, aspect < 1, false, aspect);
        expect([...shot.pos, ...shot.look, shot.fov, shot.roll].every(Number.isFinite)).toBe(true);
        expect(shot.fov).toBeGreaterThan(0);
        expect(shot.fov).toBeLessThan(130);
      }
  }
});

test("dragons trade solos, meet on the last chord and calm down in reduced motion", () => {
  expect(showAt(307, score).breath).toEqual([1, 0]);
  expect(showAt(326, score).breath).toEqual([0, 1]);
  expect(showAt(score.ember.at(-1) + 0.25, score).breath).toEqual([1, 1]);
  expect(showAt(meta.duration, score).breath).toEqual([0, 0]);
  expect(showAt(415, score).rush).toBe(1);
  expect(showAt(415, score, true).rush).toBe(0);
  for (const side of [-1, 1]) {
    const pose = (t) => dragonAt(side, showAt(t, score, true));
    expect(pose(414)).toEqual(pose(415));
  }
  const shot = (t) => layout.shot(t, null, score, false, true);
  expect(shot(414)).toEqual(shot(415));
});

test("the guitarists turn their valves on the crowd only for the breakdown, including after a seek", () => {
  for (const id of ["ember", "frost", "rhythm", "cb"]) {
    const normal = performerScore(meta, id),
      reduced = performerScore(meta, id, { reduced: true });
    const at = (t, part = normal) => memberPose(id, t, sampler.state(id, t), part, score);
    const action = at(346);
    expect(Math.abs(action.root.turn)).toBe(180);
    expect(Math.abs(at(353).root.turn)).toBeLessThan(20);
    expect(at(346, reduced).root.turn).toBeCloseTo(0);
    expect(at(346)).toEqual(action);
    expect(showAt(346, score).afterburner).toBe(1);
    expect(showAt(346, score, true).afterburner).toBe(0);
  }
});
