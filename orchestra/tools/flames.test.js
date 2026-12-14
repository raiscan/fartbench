// The stage, mixer and web player consume different projections of the same chart.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { speechActs } from "./chimera-speech.ts";
import { getLayout } from "../web/layout.js";
import { dragonAt, marks, showAt } from "../web/layout-flames.js";
import { memberPose } from "../web/flames/band.js";
import { guitars, playingAt } from "../web/flames/fingering.js";
import { FLAME_GUESTS, melody } from "./chimera-flames.ts";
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
const scoreFile = (path) => JSON.parse(readFileSync(join(root, song.score, path)));
const part = (id) => scoreFile("parts/" + id + ".json").notes;

test("all 24 performers have a mark and the eleven edge plates stay in place", () => {
  const { slots, assignments } = json("schedule.json");
  const ids = meta.roster.map((m) => m.id);
  expect(ids).toHaveLength(17);
  expect(FLAME_GUESTS.map((g) => g.id)).toEqual(song.guests);
  expect(Object.keys(layout.seating).sort()).toEqual([...ids].sort());
  expect(layout.guestSeats).toHaveLength(song.guests.length);
  expect(new Set(marks.map((s) => [s.x, s.y, s.z].join(","))).size).toBe(24);
  expect(traces.members).toEqual(ids);
  expect(traces.frames).toBe(Math.ceil(meta.duration * traces.fps));
  expect(bytes.length).toBe(traces.frames * traces.fields.length * ids.length);
  expect(bytes.equals(Buffer.from(media("traces.b64.txt").toString(), "base64"))).toBe(true);
  expect(slots).toBe(11);
  expect(assignments).toEqual(song.tiles.map((member, slot) => ({ slot, member, t0: 0, t1: meta.duration })));
  expect(new Set(song.tiles).size).toBe(slots);
  expect(song.tiles.every((id) => ids.includes(id) || song.guests.includes(id))).toBe(true);
  for (const id of ids) {
    const { notes, range } = scoreFile("parts/" + id + ".json");
    const valid = notes.every(
      ({ t, dur, vel, midi }, i, notes) =>
        t >= (notes[i - 1]?.t ?? 0) &&
        dur > 0 &&
        t + dur <= meta.duration &&
        vel > 0 &&
        vel <= 1 &&
        (range ? Number.isInteger(midi) && midi >= range[0] && midi <= range[1] : midi === null),
    );
    expect(valid, id).toBe(true);
    const centisec = (t) => Math.round(100 * t) / 100;
    expect(meta.noteSpans[id]).toEqual(notes.flatMap((n) => [centisec(n.t), centisec(n.dur)]));
    if (song.pitchTracks.includes(id)) expect(meta.pitches[id]).toEqual(notes.map((n) => n.midi));
  }
});

test("all seven CHIMERA tracks line up with their cues and have signal on every word", () => {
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

test("the choir opens out into four written lines and seven singers in the last refrain", () => {
  const cantus = part("cantus");
  const voices = ["root", "lower", "midi", "upper"].map((line) => melody(cantus, line));
  const phrases = meta.lyrics.filter((w) => w.t > 398 && w.t < 403);
  expect(phrases.length).toBeGreaterThan(0);
  expect(phrases.every((w) => new Set([w.voice, ...w.with]).size === 7)).toBe(true);
  expect(meta.lyrics.some((w) => w.with.length === 1)).toBe(true);
  const chords = cantus.filter((n) => n.t > 398 && n.t < 403);
  expect(chords.length).toBeGreaterThan(0);
  for (const n of chords) {
    expect([n.root, n.lower, n.midi, n.upper].every(Number.isInteger)).toBe(true);
    expect(voices.map((sing) => Math.round(sing(n.t + 0.054)))).toEqual([n.root, n.lower, n.midi, n.upper]);
  }
});

test("the answering guitar and the taps between attacks survive score generation", () => {
  const noteAt = (id, t) => part(id).find((n) => Math.abs(n.t - t) < 0.001)?.midi;
  expect(noteAt("ember", 310.4077)).toBe(84);
  expect(noteAt("frost", 310.4107)).toBe(79);
  expect([345.3667, 346.0372, 346.7943].map((t) => noteAt("ember", t))).toEqual([79, 72, 82]);
});

test("fast notes skip the high-note scoop while the two screeching valves retain it", async () => {
  const { noteSpec, SQUEAK, CLARITY } = await import("./audio-lib.ts");
  const voices = scoreFile("data/voices.json");
  const spec = (id, voice = voices[id].spec) =>
    noteSpec(
      meta.roster.find((m) => m.id === id),
      voice,
      part(id)[0],
      0,
    ).S;
  for (const id of ["ember", "frost", "brand", "pno"]) expect(spec(id).squeak).toBe(0);
  expect(spec("shriek").squeak).toBe(SQUEAK);
  expect(spec("howl").squeak).toBe(SQUEAK);
  expect(spec("shriek").clarity).toBeCloseTo(0.22 * CLARITY);
  expect(spec("howl").clarity).toBe(0);
  const unmodified = spec("ember", { preset: "squeaker" });
  expect(unmodified.squeak).toBe(SQUEAK);
  expect(unmodified.clarity).toBe(CLARITY);
});

test("the two whistles cross registers in the score and the stage traces", () => {
  const lead = part("shriek"),
    answer = part("howl");
  const hz = (n, j) => 440 * 2 ** ((n.midi + n.bend.at(j)[1] - 69) / 12);
  for (const notes of [lead, answer]) {
    expect(
      notes.every(
        (n) => n.bend[0][0] === 0 && n.bend.at(-1)[0] === 1 && n.bend.every(([x], i) => x > (n.bend[i - 1]?.[0] ?? -1)),
      ),
    ).toBe(true);
    const climb = notes.find((n) => n.t === 97.23);
    expect(hz(climb, -1) / hz(climb, 0)).toBeGreaterThan(1.8);
    const dive = notes.at(-1);
    expect(hz(dive, -1)).toBeLessThan(hz(dive, 0) / 10);
  }
  const peak = (id, t, d) =>
    Math.max(...Array.from({ length: Math.ceil(d * 30) }, (_, i) => sampler.state(id, t + i / 30).f0));
  expect(peak("shriek", 282.8, 0.35)).toBeGreaterThan(2400);
  expect(peak("shriek", 318.98, 0.19)).toBeGreaterThan(3000);
  expect(peak("howl", 319.38, 1)).toBeGreaterThan(2000);
});

test("each pick crosses on the attack with at least one fingertip planted", () => {
  for (const id of Object.keys(guitars)) {
    const track = score.fretting[id];
    const sc = performerScore(meta, id);
    expect(track.times).toEqual(sc.onsets);
    for (const t of sc.onsets) {
      const at = (dt) => playingAt(id, t + dt, track, false);
      const hit = at(0);
      if (
        Math.abs(hit.pick) > 1e-6 ||
        at(-0.008).pick * at(0.008).pick >= 0 ||
        !hit.fingers.some((f) => f.press > 0.99)
      )
        throw new Error(`Bad stroke on ${id} at ${t}`);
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
      {
        drums: "bd",
        bass: "cb",
        keys: "pno",
        voice: "cantus",
        aria: "cantus",
        choir: "cantus",
        trio: "cantus",
        strings,
      }[id] ?? id;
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

test("the pipes trade solo cues before the dragons arrive for the last chorus", () => {
  const chorus = meta.sections.find((s) => s.name === "So Far Away III").start;
  expect(meta.downbeats.indexOf(chorus) - meta.downbeats.indexOf(score.flyIn)).toBe(4);
  for (const cut of score.cuts.filter((c) => c.at <= score.flyIn)) expect(showAt(cut.at, score).arrival).toBe(0);
  expect(showAt(307, score).jets).toEqual([1, 0]);
  expect(showAt(326, score).jets).toEqual([0, 1]);
  const middle = (score.flyIn + chorus) / 2;
  expect(showAt(middle, score).arrival).toBeCloseTo(0.5);
  expect(showAt(middle, score, true).arrival).toBe(0);
  for (const reduced of [false, true]) expect(showAt(chorus, score, reduced).arrival).toBe(1);
  expect(showAt(score.ember.at(-1) + 0.25, score).jets).toEqual([1, 1]);
  expect(showAt(meta.duration, score).jets).toEqual([0, 0]);
  expect(showAt(406, score).rush).toEqual([0, 1]);
  expect(showAt(416, score).rush).toEqual([1, 0]);
  expect(showAt(415, score, true).rush).toEqual([0, 0]);
  for (const side of [-1, 1]) {
    const pose = (t) => dragonAt(side, showAt(t, score, true));
    expect(pose(414)).toEqual(pose(415));
  }
  const shot = (t) => layout.shot(t, null, score, false, true);
  expect(shot(414)).toEqual(shot(415));
});

test("the guitarists turn their valves on the crowd only for the breakdown, including after a seek", () => {
  for (const id of Object.keys(guitars)) {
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
