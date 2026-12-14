import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { YODEL_GUESTS, vocalParts, pitchCurve } from "./chimera-yodel.ts";
import { getLayout } from "../web/layout.js";
import { SONGS } from "../web/songs.js";
import { performerScore, createSampler } from "../web/rig/performer.js";
import { yodelPose, memberPose } from "../web/yodel/acting.js";
import { cast, blockAt, playAt, ramAt } from "../web/yodel/play.js";
import { rackState } from "../web/yodel/heist.js";
import { vowel } from "../web/yodel/faces.js";

const song = SONGS["yodelay-ram-ee-oo"];
const root = join(import.meta.dir, "..");
const source = (file) => JSON.parse(readFileSync(join(root, song.score, file)));
const part = (id) => source("parts/" + id + ".json");
const media = (file) => readFileSync(join(root, "web", song.media, file));
const json = (file) => JSON.parse(media(file));
const meta = json("score-meta.json");
const layout = getLayout(song.layout),
  score = layout.cameraScore(meta);
const traces = json("traces.json"),
  bytes = media("traces.bin");
const ids = meta.roster.map((m) => m.id);
const voices = vocalParts(meta.lyrics, part("yodel").notes, source("data/harmony.json"));

test("the seated orchestra, guests, plates and recorded traces match the published chart", () => {
  expect(ids).toHaveLength(9);
  expect(Object.keys(layout.seating)).toEqual(ids);
  expect(YODEL_GUESTS.map((g) => g.id)).toEqual(song.guests);
  expect(Object.keys(cast)).toEqual(song.guests);
  const stage = [...Object.values(layout.seating), ...layout.guestSeats];
  expect(new Set(stage.map(({ x, y, z }) => [x, y, z].join(","))).size).toBe(15);
  expect(traces.members).toEqual(ids);
  expect(traces.frames).toBe(meta.duration * traces.fps);
  expect(bytes.length).toBe(traces.frames * ids.length * traces.fields.length);
  expect(Buffer.from(media("traces.b64.txt").toString(), "base64").equals(bytes)).toBe(true);
  const { slots, assignments } = json("schedule.json");
  expect(slots).toBe(11);
  expect(new Set(song.tiles).size).toBe(slots);
  expect(assignments).toEqual(song.tiles.map((member, slot) => ({ slot, member, t0: 0, t1: meta.duration })));
  const centisec = (t) => Math.round(100 * t) / 100;
  for (const id of ids) {
    const { notes, range } = part(id);
    expect(
      notes.every(
        ({ t, dur, midi, vel }, i) =>
          t >= (notes[i - 1]?.t ?? 0) &&
          dur > 0 &&
          t + dur <= meta.duration &&
          vel > 0 &&
          vel <= 1 &&
          (range ? Number.isInteger(midi) && midi >= range[0] && midi <= range[1] : midi === null),
      ),
      id,
    ).toBe(true);
    expect(meta.noteSpans[id]).toEqual(notes.flatMap((n) => [centisec(n.t), centisec(n.dur)]));
    if (song.pitchTracks.includes(id)) expect(meta.pitches[id]).toEqual(notes.map((n) => n.midi));
  }
});

test("word onsets, melismas and beatbox syllables survive synthesis and scheduling", () => {
  const words = source("data/form.json").lyrics;
  expect(meta.lyrics).toEqual(words);
  expect(score.syllables).toHaveLength(597);
  expect(score.phrases).toHaveLength(74);
  expect(words.filter((w) => w.label.startsWith("BEATBOX"))).toHaveLength(45);
  for (const [i, w] of words.entries()) {
    expect(w.t).toBeGreaterThanOrEqual(words[i - 1]?.t ?? 0);
    if (!w.syllables) continue;
    expect(w.starts).toHaveLength(w.syllables.length);
    expect(w.syllables.join("")).toBe(w.text);
    expect(w.starts[0]).toBe(w.t);
    expect(w.starts.every((t, j) => t > (w.starts[j - 1] ?? -1) && t < w.t + w.dur)).toBe(true);
  }
  for (const id of song.guests) {
    const cues = words.filter((w) => w.voice === id || w.with.includes(id));
    const { keys, fps, frames, level, syl } = json("chimera-" + id + ".json");
    expect(fps).toBe(100);
    expect(frames).toHaveLength(level.length);
    expect(frames.every((f) => f.length === keys.length)).toBe(true);
    expect(syl).toHaveLength(cues.length);
    for (const [i, [start, end, text]] of syl.entries()) {
      const w = cues[i];
      expect(text).toBe(w.text);
      expect(Math.abs(start - w.t)).toBeLessThan(0.009);
      expect(end).toBeCloseTo(w.t + w.dur, 5);
      expect(
        level.slice(Math.floor(start * fps), Math.ceil(end * fps)).some((x) => x > 0),
        id + " " + start + " " + text,
      ).toBe(true);
    }
  }
});

test("the yodel changes register within a vowel and the choir answers in three parts over its tail", () => {
  expect(score.hooks).toHaveLength(12);
  const lead = pitchCurve(voices[0], 0);
  expect(Math.round(lead(51.86))).toBe(58);
  expect(score.hooks[0].starts).toHaveLength(13);
  const scat = voices[5].filter((n) => n.t >= 73.76 && n.t < 75.29);
  expect(scat.map((n) => n.midi)).toEqual([67, 67, 67, 63, 67, 63, 67, 63, 63]);
  expect([52.87, 53.04, 53.21, 53.38, 53.56, 53.73].map((t) => Math.round(lead(t)))).toEqual([70, 79, 70, 79, 70, 79]);
  expect(voices.every((line) => line.every((n, j) => n.t >= (line[j - 1]?.t ?? 0) && Number.isFinite(n.midi)))).toBe(
    true,
  );
  const reply = meta.lyrics.find((w) => w.t === 183.83);
  const hook = score.hooks.find((w) => w.t === 182.81);
  expect(hook.t + hook.dur).toBeGreaterThan(reply.t + 0.5);
  expect(reply.starts).toHaveLength(5);
  for (const at of reply.starts) {
    const chord = voices.slice(3).map((line) => line.find((n) => n.t === at)?.midi);
    expect(chord[0]).toBeGreaterThan(chord[1]);
    expect(chord[1]).toBeGreaterThan(chord[2]);
  }
});

test("a bilabial closes the puppet's mouth even when its jaw is open", () => {
  const frame = (lipAp) => vowel({ syl: "RAM", level: 0.81, a: { lipAp, jaw: 1.33, lipWidth: 0.6, lipProt: 0.32 } });
  expect(frame(-0.12).aperture).toBe(0);
  expect(frame(1.4).aperture).toBeGreaterThan(0.8);
  expect(vowel(null).aperture).toBe(0);
});

test("a seek reconstructs the robbery, overhead flight and all four returned DIMMs", () => {
  const present = (t) => rackState(t).slots.filter((s) => s.out === s.back).length;
  expect([28, 29.4, 30.2, 31, 32, 174.51, 176.1, 203, 29.4].map(present)).toEqual([4, 3, 2, 1, 0, 0, 4, 4, 3]);
  expect([27, 30, 48, 129, 175.9, 176.1].map((t) => rackState(t).screen)).toEqual([0, 1, 2, 3, 3, 4]);
  expect(playAt(score, 125).servers).toBe(1);
  expect(playAt(score, 173).fountain).toBe(1);
  expect(playAt(score, 212.7).dark).toBe(1);
  expect(ramAt(playAt(score, 79)).y).toBeGreaterThan(7);
  expect(ramAt(playAt(score, 111)).size).toBeCloseTo(0.31);
  expect(playAt(score, score.ram[0], true).accent).toBe(0);
});

test("tempo follows the recorded downbeats and every cut resolves in landscape, portrait and reduced motion", () => {
  expect(score.cuts[0].at).toBe(0);
  expect(score.cuts.every(({ at }, i) => at > (score.times[i - 1] ?? -1) && at < meta.duration)).toBe(true);
  for (const [i, t] of meta.downbeats.entries()) expect(layout.transport(score, t).bar).toBeCloseTo(i + 1, 5);
  for (const { at } of score.cuts) {
    for (const aspect of [16 / 9, 9 / 16]) {
      for (const reduced of [false, true]) {
        const shot = (t) => layout.shot(t, null, score, aspect < 1, reduced, aspect);
        const frame = shot(at);
        const { pos, look, fov, roll, label } = frame;
        expect(label.length).toBeGreaterThan(0);
        expect([...pos, ...look, fov, roll].every(Number.isFinite)).toBe(true);
        if (reduced) expect(roll).toBe(0);
        shot(181.4);
        expect(shot(at)).toEqual(frame);
      }
    }
  }
});

test("the cast can cross the stage without a sudden turn, a coincident mark or an invalid IK solution", () => {
  const principals = song.guests.slice(0, 3);
  let previous,
    closest = Infinity,
    turn = 0;
  for (let frame = 0; frame < meta.duration * 60; frame++) {
    const now = principals.map((id) => blockAt(id, frame / 60));
    for (const [i, p] of now.entries()) {
      const q = now[(i + 1) % now.length];
      closest = Math.min(closest, Math.hypot(p.x - q.x, p.z - q.z));
      if (previous) turn = Math.max(turn, Math.abs(p.face - previous[i].face));
    }
    previous = now;
  }
  expect(closest).toBeGreaterThan(0.85);
  expect(turn).toBeLessThan(6);
  const sampler = createSampler(meta, traces, bytes);
  const finite = (x) =>
    typeof x === "number" ? Number.isFinite(x) : !x || typeof x !== "object" || Object.values(x).every(finite);
  for (const reduced of [false, true]) {
    const parts = ids.map((id) => performerScore(meta, id, { reduced }));
    for (const { at } of score.cuts) {
      for (const id of song.guests)
        expect(finite(yodelPose(id, at, score, { level: 0.7 }, { k: 0.012, reduced })), id).toBe(true);
      for (const [i, id] of ids.entries())
        expect(finite(memberPose(id, at, sampler.state(id, at), parts[i])), id).toBe(true);
    }
  }
});
