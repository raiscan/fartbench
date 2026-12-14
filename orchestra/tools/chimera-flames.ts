// The vocal valve carries the lead and the written harmony pitches. The two
// outer singers double the hook and the descant an octave apart on the big answers.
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
    name: "CHIMERA · Alto",
    source: { pressure: 12, tension: 0.62, roughness: 0.31, breathiness: 0.27, brightness: 0.32 },
    human: { time: 0.011, cents: 10, seed: 17 },
  },
  {
    id: "flame-crown",
    body: "female",
    name: "CHIMERA · Descant",
    source: { pressure: 13.2, tension: 0.72, roughness: 0.13, breathiness: 0.16, brightness: 0.4 },
    human: { time: 0.009, cents: 7, seed: 53 },
  },
  {
    id: "flame-root",
    body: "male",
    name: "CHIMERA · Bass",
    source: { pressure: 15.2, tension: 0.56, roughness: 0.22, breathiness: 0.08, brightness: 0.28 },
    human: { time: 0.01, cents: 8, seed: 73 },
  },
  {
    id: "flame-west",
    body: "female",
    name: "CHIMERA · West gallery",
    source: { pressure: 14.4, tension: 0.6, roughness: 0.36, breathiness: 0.13, brightness: 0.29 },
    human: { time: 0.011, cents: 13, seed: 89 },
  },
  {
    id: "flame-east",
    body: "male",
    name: "CHIMERA · East gallery",
    shift: -12,
    source: { pressure: 13.6, tension: 0.64, roughness: 0.31, breathiness: 0.19, brightness: 0.41 },
    human: { time: 0.011, cents: 12, seed: 97 },
  },
];

type Line = "midi" | "lower" | "upper" | "root";
type Note = { t: number; dur: number; midi: number; lower?: number; upper?: number; root?: number };
const clamp = (u: number) => Math.max(0, Math.min(1, u));

export function melody(notes: Note[], line: Line) {
  const pitch = (n: Note) => n[line] ?? n.midi;
  const rate = { midi: 5.35, lower: 5.8, upper: 5.6, root: 4.8 }[line];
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
    const from = prev && prev[line] != null && n.t - prev.t - prev.dur < 0.08 ? pitch(prev) : pitch(n) - 1.15;
    const u = clamp((dt + 0.014) / 0.055);
    const vibrato = (line === "root" ? 0.1 : 0.21) * clamp((dt - 0.15) / 0.22) * Math.sin(dt * Math.PI * 2 * rate);
    return from + (pitch(n) - from) * u * u * (3 - 2 * u) + vibrato;
  };
}

export function flameMelodies(cli: string, cwd: string, _reference: string, words: Word[]) {
  const notes: Note[] = JSON.parse(readFileSync(join(SCORE, "parts/cantus.json"), "utf8")).notes;
  const lead: Delivery = {
    pitchAt: melody(notes, "midi"),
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
    deliveries: {
      lead,
      alto: { ...lead, pitchAt: melody(notes, "lower") },
      descant: { ...lead, pitchAt: melody(notes, "upper") },
      bass: { ...lead, pitchAt: melody(notes, "root") },
    },
    cast: (word) =>
      [word.voice, ...(word.with ?? [])].map((id) => ({
        guest: FLAME_GUESTS.findIndex((g) => g.id === id),
        delivery:
          { "flame-scream": "alto", "flame-crown": "descant", "flame-root": "bass", "flame-east": "descant" }[id] ??
          "lead",
      })),
    level(word, guest) {
      // Thin the octave in the verses. Let the high line bloom in the last refrain.
      if (guest === 1 && !word.with?.includes("flame-scream")) return -4;
      if (guest >= 2 && word.phrase >= 56) return 1.4;
      return 0;
    },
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
