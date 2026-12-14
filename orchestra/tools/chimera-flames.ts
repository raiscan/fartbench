// A scored power-metal trio. The lead and chest stay an octave apart, then the high
// harmony joins on the refrains and the held "whoa"s. All three share the valve's notes.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SCORE } from "./song-paths.ts";
import { speechMelodies, type Word, type Delivery } from "./chimera-speech.ts";

export const FLAME_GUESTS = [
  {
    id: "flame-lead",
    body: "female",
    name: "CHIMERA · Lead",
    source: { pressure: 13.5, tension: 0.68, roughness: 0.21, breathiness: 0.1, brightness: 0.39 },
    human: { time: 0.003, cents: 5, seed: 29 },
  },
  {
    id: "flame-body",
    body: "male",
    name: "CHIMERA · Octave",
    shift: -12,
    source: { pressure: 14, tension: 0.67, roughness: 0.42, breathiness: 0.15, brightness: 0.32 },
    human: { time: 0.008, cents: 9, seed: 41 },
  },
  {
    id: "flame-scream",
    body: "female",
    name: "CHIMERA · Harmony",
    source: { pressure: 12, tension: 0.62, roughness: 0.31, breathiness: 0.27, brightness: 0.32 },
    human: { time: 0.011, cents: 10, seed: 17 },
  },
];

type Note = { t: number; dur: number; midi: number };
const clamp = (u: number) => Math.max(0, Math.min(1, u));
const thirdBelow = [4, 0, 4, 3, 0, 3, 0, 4, 3, 0, 3, 4];

function melody(notes: Note[], harmony: boolean) {
  const pitch = (n: Note) => n.midi - (harmony ? thirdBelow[n.midi % 12] : 0);
  return (t: number) => {
    let lo = 0,
      hi = notes.length;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (notes[mid].t <= t + 0.014) lo = mid;
      else hi = mid;
    }
    const n = notes[lo],
      prev = notes[lo - 1],
      dt = t - n.t;
    const from = prev && n.t - prev.t - prev.dur < 0.08 ? pitch(prev) : pitch(n) - 1.15;
    const u = clamp((dt + 0.014) / 0.055);
    const vibrato = 0.21 * clamp((dt - 0.15) / 0.22) * Math.sin(dt * Math.PI * (harmony ? 11.6 : 10.7));
    return from + (pitch(n) - from) * u * u * (3 - 2 * u) + vibrato;
  };
}

export function flameMelodies(cli: string, cwd: string, _reference: string, words: Word[]) {
  const notes: Note[] = JSON.parse(readFileSync(join(SCORE, "parts/cantus.json"), "utf8")).notes;
  const lead: Delivery = {
    pitchAt: melody(notes, false),
    register: 66,
    range: 12,
    scale: 1,
    arc: 0,
    fall: 0,
    attackLead: 0.035,
    accent: { emphasis: 1.35, stressed: 1.15, weak: 0.88 },
    vowels: { i: "ɪ" },
  };
  // The first "fire" occupies a single beat. Give its unstressed second vowel the tail.
  const cues = words.map((w) =>
    w.text === "fire" && w.starts?.length === 1 ? { ...w, starts: [w.t, w.t + w.dur * 0.7] } : w,
  );
  return speechMelodies(cli, cwd, null, cues, {
    guests: FLAME_GUESTS,
    deliveries: { lead, harmony: { ...lead, pitchAt: melody(notes, true) } },
    cast: (word) =>
      [word.voice, ...(word.with ?? [])].map((id) => ({
        guest: FLAME_GUESTS.findIndex((g) => g.id === id),
        delivery: id === "flame-scream" ? "harmony" : "lead",
      })),
    centre: () => false,
    centreRms: 0,
    nextWord: "voice",
    rhymes: new Set(["day", "on", "away", "light", "fight", "tonight", "free", "gone"]),
    weak: new Set(["a", "of", "the", "for", "in", "and", "we", "to", "as"]),
    pronounce(text) {
      if (/^our$/i.test(text)) return [{ text, onset: [], nucleus: { ipa: "aʊ", stress: 1 }, coda: [{ ipa: "ɹ" }] }];
      if (/^wastelands$/i.test(text))
        return [
          {
            text: "waste",
            onset: [{ ipa: "w" }],
            nucleus: { ipa: "eɪ", stress: 1 },
            coda: [{ ipa: "s" }, { ipa: "t" }],
          },
          {
            text: "lands",
            onset: [{ ipa: "l" }],
            nucleus: { ipa: "æ", stress: 1 },
            coda: [{ ipa: "n" }, { ipa: "d" }, { ipa: "z" }],
          },
        ];
    },
  });
}
