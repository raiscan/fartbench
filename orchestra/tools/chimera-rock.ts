// Thunderstruck: the cast, deliveries and voice sources for the shared English front end.
// Every word carries its guest in form.json (`voice`), and the further singers of a stacked word
// (`with`). Three singers shout the lead line together, on the stem's notes and an octave below;
// the gang chants "Thunder!" and the "ah-ah" answers; the aside voice takes the interjections.
// All use the timed speech planner and the patched CLI's per-voice `source`.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { speechMelodies, type SpeechStyle, type Word } from "./chimera-speech.ts";

export const ROCK_GUESTS = [
  // A pressed, high-pressure source with period-doubling roughness: the raspy shout at the stem's own pitch,
  // where the female body keeps the words and the male body loses a quarter of them (README.md).
  { id: "thunder-lead", body: "female", name: "CHIMERA · Lead", source: { pressure: 15, tension: 0.7, roughness: 0.65, breathiness: 0.15, brightness: 0.35 }, human: { time: 0.004, cents: 6, seed: 1 } },
  { id: "thunder-gang", body: "male", name: "CHIMERA · Gang", source: { pressure: 13, tension: 0.74, roughness: 0.35, breathiness: 0.2, brightness: 0.5 } },
  { id: "thunder-aside", body: "female", name: "CHIMERA · Asides", source: { pressure: 14, tension: 0.72, roughness: 0.5, brightness: 0.4 } },
  // the chest: a male shout an octave down, which carries the words
  { id: "thunder-body", body: "male", name: "CHIMERA · Body", source: { pressure: 15, tension: 0.68, roughness: 0.6, breathiness: 0.12, brightness: 0.3 }, human: { time: 0.006, cents: 8, seed: 2 } },
  // the edge: a breathier, rougher voice at the sung pitch on the long and the last words
  { id: "thunder-scream", body: "female", name: "CHIMERA · Scream", source: { pressure: 13, tension: 0.64, roughness: 0.8, breathiness: 0.25, brightness: 0.3 }, human: { time: 0.008, cents: 10, seed: 3 } },
] as const;
// The rhythm guitar root sounding longest over a word: B, A or E.
function rootOver(word: Word) {
  const notes = JSON.parse(readFileSync(join(import.meta.dir, "../songs/thunderstruck/parts/rhythm.json"), "utf8")).notes as { t: number; dur: number; midi: number }[];
  const roots = notes.filter((n) => [11, 9, 4].includes(n.midi % 12) && !notes.some((m) => m.t === n.t && m.midi < n.midi));
  const time: Record<string, number> = { B: 0, A: 0, E: 0 };
  for (const n of roots) time[{ 11: "B", 9: "A", 4: "E" }[n.midi % 12]!] += Math.max(0, Math.min(n.t + n.dur, word.t + word.dur) - Math.max(n.t, word.t));
  return Object.entries(time).sort((a, b) => b[1] - a[1])[0][0];
}
const guestIndex = (id?: string) => ROCK_GUESTS.findIndex((guest) => guest.id === id);

// The lead's notes: the stem stays in B minor pentatonic with the A chord's C sharp, between A4 and G#5.
const LEAD_NOTES = { lo: 68, hi: 80, expression: 0.35, key: [11, 1, 2, 4, 6, 9], outOfKey: 0.35, home: 72 };
const SHOUT = { register: "measured" as const, range: 9, scale: 1, arc: 0, fall: 0, accent: { emphasis: 1.5, stressed: 1.32, weak: 1.05 }, attackLead: 0.03, confidence: 0.6, spread: 4, notes: LEAD_NOTES };

export const ROCK_STYLE: SpeechStyle = {
  guests: ROCK_GUESTS,
  deliveries: {
    // Up here a pure "ee" puts its third formant on a harmonic near 2.6 kHz, 14 dB over the fundamental: a whistle.
    shout: { ...SHOUT, vowels: { i: "ɪ", eɪ: "ɛ" } },
    body: { ...SHOUT, offset: -12 },
    scream: { ...SHOUT, vowels: { i: "ɪ", eɪ: "ɛ" } },
    // "Thunder!" is shouted (the stem holds no steady pitch there; its voices sit near 95-160 Hz). F#3, the riff's fifth: at B2 the word check lost two of the fourteen.
    chant: { register: 54, range: 3, scale: 0, arc: 0.6, fall: 0.6, accent: 1.5, attackLead: 0.03, breath: 0.1 },
    // The "ah"s are a crowd with no sung pitch: the stem's G#5-B5 cluster is the vowel's resonance, over voices
    // between about 115 and 185 Hz. The Gang takes F#3 and Body B2 below it, the riff's fifth and root.
    ah: { register: 54, range: 2, scale: 0, arc: 0.3, fall: 0.3, accent: 1.2, attackLead: 0, breath: 0.06 },
    // the last "ah"s follow the rhythm guitar's root
    ahB: { register: 47, range: 2, scale: 0, arc: 0.3, fall: 0.3, accent: 1.2, attackLead: 0, breath: 0.06 },
    ahA: { register: 45, range: 2, scale: 0, arc: 0.3, fall: 0.3, accent: 1.2, attackLead: 0, breath: 0.06 },
    ahE: { register: 52, range: 2, scale: 0, arc: 0.3, fall: 0.3, accent: 1.2, attackLead: 0, breath: 0.06 },
    ahLow: { register: 47, range: 2, scale: 0, arc: 0.3, fall: 0.3, accent: 1.2, attackLead: 0, breath: 0.06 },
    aside: { ...SHOUT, accent: 1.35, attackLead: 0.04, vowels: { i: "ɪ", eɪ: "ɛ" } },
  },
  cast(word) {
    return [word.voice, ...word.with ?? []].map((id) => {
      const guest = guestIndex(id);
      if (guest < 0) throw new Error(`No CHIMERA voice ${id} for ${word.text} at ${word.t}`);
      const delivery = /^\W*ah/i.test(word.text) && guest === 1 ? word.t < 64 ? "ah" : `ah${rootOver(word)}` : /^\W*ah/i.test(word.text) && guest === 3 ? "ahLow" : ["shout", "chant", "aside", "body", "scream"][guest];
      return { guest, delivery };
    });
  },
  // Section balance against the backing, from tools/section-levels.py: dB on every singer of a lead word.
  // The wordless intro calls swell in by 7 dB, as they do on the stem.
  level: (word) => word.label === "INTRO" ? -7 * Math.max(0, 1 - (word.t - 9) / 17.8) : word.label === "THUNDER!" ? -1.5 : word.voice !== "thunder-lead" ? 0 :
    word.label.startsWith("VERSE") ? 0.9 : word.label === "CHORUS" ? -3 : word.label === "BRIDGE" ? -1.6 : 0.6,
  centre: (word) => word.voice === "thunder-lead",
  centreRms: 0.012,
  nextWord: "voice",
  rhymes: new Set("track back do you heart apart town fun time fools minds knees please kind".split(" ")),
  weak: new Set("a an and the in to it its of is at on i my you me we our were was them who".split(" ")),
  pickup: 0.11, // "a-part", "a-gain"
  pronounce(text) {
    // "please?" is held for 1.5 s twice: longer consonants keep it a word
    if (/^please$/i.test(text)) return [{ text, onset: ["p", "l", "l"].map((ipa) => ({ ipa })), nucleus: { ipa: "i", stress: 1 }, coda: [{ ipa: "z" }, { ipa: "z" }] }];
    // "ah-ah-ah": open vowels split by glottal stops.
    if (/^(ah-?)+$/i.test(text)) return text.split("-").filter(Boolean).map((_, k) => ({ text, onset: k ? [{ ipa: "ʔ" }] : [], nucleus: { ipa: "ɑ", stress: 1 }, coda: [] }));
    if (/^ow$/i.test(text)) return [{ text, onset: [], nucleus: { ipa: "aʊ", stress: 1 }, coda: [] }];
  },
  spell: (text) => text.replace(/^doin'$/i, "doing"),
};

export function rockMelodies(cli: string, cwd: string, reference: string, words: Word[]) {
  return speechMelodies(cli, cwd, join(reference, "thunderstruck-vocal-control.json"), words, ROCK_STYLE);
}
