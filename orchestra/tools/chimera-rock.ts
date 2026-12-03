// Thunderstruck: the cast, deliveries and voice sources for the shared English front end.
// Every word carries its guest in form.json (`voice`), and the further singers of a stacked word
// (`with`). Three singers shout the lead line together, on the stem's notes and an octave below;
// the gang chants "Thunder!" and the "ah-ah" answers; the aside voice takes the interjections.
// All use the timed speech planner and the patched CLI's per-voice `source`.
import { join } from "node:path";
import { speechMelodies, type SpeechStyle, type Word } from "./chimera-speech.ts";

export const ROCK_GUESTS = [
  // A pressed, high-pressure source with period-doubling roughness: the raspy shout at the stem's own pitch,
  // where the female body keeps the words and the male body loses a quarter of them (README.md).
  { id: "thunder-lead", body: "female", name: "CHIMERA · Lead", source: { pressure: 15, tension: 0.7, roughness: 0.65, breathiness: 0.15, brightness: 0.35 }, human: { time: 0.004, cents: 6, seed: 1 } },
  // The gang's sources are breathy and dark, not pressed: pressed and bright, the low "ah" calls closed the folds so
  // hard that the waveform stepped hundreds of times a second, which sounded like clipping (README.md).
  { id: "thunder-gang", body: "male", name: "CHIMERA · Gang", source: { pressure: 9, tension: 0.6, roughness: 0.35, breathiness: 0.35, brightness: 0.25 } },
  { id: "thunder-aside", body: "female", name: "CHIMERA · Asides", source: { pressure: 14, tension: 0.72, roughness: 0.5, brightness: 0.4 } },
  // the chest: a male shout an octave down, which carries the words
  { id: "thunder-body", body: "male", name: "CHIMERA · Body", source: { pressure: 15, tension: 0.68, roughness: 0.6, breathiness: 0.12, brightness: 0.3 }, human: { time: 0.006, cents: 8, seed: 2 } },
  // the edge: a breathier, rougher voice at the sung pitch on the long and the last words
  { id: "thunder-scream", body: "female", name: "CHIMERA · Scream", source: { pressure: 13, tension: 0.64, roughness: 0.8, breathiness: 0.25, brightness: 0.3 }, human: { time: 0.008, cents: 10, seed: 3 } },
  // the gang's other four: each a little off in time and pitch, and bending by its own amount
  { id: "thunder-gang2", body: "male", name: "CHIMERA · Gang 2", keys: { chant: 1.7 }, source: { pressure: 10, tension: 0.58, roughness: 0.45, breathiness: 0.4, brightness: 0.2 }, human: { time: 0.022, cents: 18, seed: 4 } },
  { id: "thunder-gang3", body: "male", name: "CHIMERA · Gang 3", keys: { chant: -2.3 }, source: { pressure: 8, tension: 0.64, roughness: 0.25, breathiness: 0.45, brightness: 0.2 }, human: { time: 0.028, cents: 24, seed: 5 } },
  { id: "thunder-gang4", body: "male", name: "CHIMERA · Gang 4", source: { pressure: 11, tension: 0.58, roughness: 0.5, breathiness: 0.4, brightness: 0.22 }, human: { time: 0.025, cents: 20, seed: 6 } },
  { id: "thunder-gang5", body: "female", name: "CHIMERA · Gang 5", shift: 12, keys: { chant: -1.2 }, source: { pressure: 8, tension: 0.55, roughness: 0.5, breathiness: 0.5, brightness: 0.18 }, human: { time: 0.03, cents: 22, seed: 7 } },
] as const;
// The gang chant's notes and bends, measured from a guide vocal sung over the record (medians over seven "ah" calls
// and ten "Thunder!"s) and checked against the record where Brian joins in (bar 115: 44-46-49, then 49-50-51-52).
// "ah-ah": a scoop to D3, dropping a third before the second scoop. "ah-ah-ah": E3, up to F sharp 3, then a long fall.
const CALL: [number, number][][] = [[[0, -3.5], [0.12, -0.3], [0.2, 0], [0.5, 0], [0.6, -2], [0.7, -4], [0.9, -3.4]], [[0, -1.6], [0.1, -0.3], [0.25, 0], [1, 0.2]]];
const ANSWER: [number, number][][] = [[[0, 1.2], [0.17, 2], [0.5, 2], [0.65, 0.2], [0.8, -0.3], [1, 0]], [[0, 0.8], [0.1, 2], [0.3, 2.5], [0.5, 3.7], [0.7, 3.8], [0.95, 2.9]], [[0, 2.5], [0.2, 1.8], [0.33, 0.5], [0.5, -1.8], [0.7, -3.5], [1, -4.7]]];
const THUNDER: [number, number][][] = [[[0, 1], [0.3, 0.3], [0.6, -0.8], [1, -1.6]], [[0, 0.5], [0.25, 0], [0.4, -1], [0.55, -3.5], [0.75, -9], [1, -11]]];
// one of them shouts it higher and the voice cracks: a flip into falsetto and back on the first syllable
const CRACK: [number, number][][] = [[[0, 3.5], [0.25, 5.5], [0.46, 6.2], [0.5, 13.5], [0.66, 13], [0.7, 5.2], [1, 4.2]], [[0, 4], [0.3, 3], [0.5, -0.5], [0.8, -6], [1, -8]]];
const GANG = { register: 50, range: 2, scale: 0, arc: 0, fall: 0, accent: 1.2, attackLead: 0, breath: 0.06 };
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
    // "Thunder!" from A3, the last syllable falling off a fifth and more
    chant: { ...GANG, register: 57, accent: 1.5, attackLead: 0.03, breath: 0.1, contour: THUNDER },
    crack: { ...GANG, register: 57, accent: 1.7, attackLead: 0.03, breath: 0.1, contour: CRACK },
    // measured on the renders, so that every vowel lands on its beat: a first "ah" speaks at once, the rest after a glottal stop
    call: { ...GANG, scatter: 0.25, attackLead: 0.04, nudge: [0.05, -0.02], contour: CALL },
    answer: { ...GANG, scatter: 0.25, attackLead: 0.04, nudge: [-0.065, -0.022, -0.022], contour: ANSWER },
    aside: { ...SHOUT, accent: 1.35, attackLead: 0.04, vowels: { i: "ɪ", eɪ: "ɛ" } },
  },
  cast(word) {
    return [word.voice, ...word.with ?? []].map((id) => {
      const guest = guestIndex(id);
      if (guest < 0) throw new Error(`No CHIMERA voice ${id} for ${word.text} at ${word.t}`);
      const ahs = word.text.match(/ah/gi)?.length ?? 0, chorus = id.startsWith("thunder-gang");
      const backing = id === "thunder-gang5" ? "aside" : "body"; // the gang on a lyric line: the men an octave below the stem
      const delivery = /^\W*ah/i.test(word.text) ? ahs > 2 ? "answer" : "call" : chorus ? /thunder/i.test(word.text) ? (id === "thunder-gang4" ? "crack" : "chant") : backing : ["shout", "", "aside", "body", "scream"][guest];
      return { guest, delivery };
    });
  },
  // Section balance against the backing, from tools/section-levels.py: dB on every singer of a lead word.
  // The opening "ah" calls grow as on the stem (12 dB there, about 8 here), set so each also sits near the record's
  // balance with the band: a swell to 16 s, a step back when the drums come in, then a climb to the last call.
  level: (word, guest) => word.t < 64 && /^\W*ah/i.test(word.text) ? word.t < 16 ? -8.5 + 6 * (word.t - 9) / 7 : word.t < 29 ? -2.5 : -5.5 + 4.5 * Math.max(0, Math.min(1, (word.t - 38) / 11)) : word.label === "THUNDER!" ? ([0, 2, 3, 7].includes(guest) ? -2 : -5) : word.voice === "thunder-aside" && word.t > 237 && word.t < 251.2 ? (guest === 1 || guest > 4 ? -6 : -2) : word.voice !== "thunder-lead" ? 0 :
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
    // "ah-ah-ah": open vowels split by glottal stops; the answer starts with one too, as it follows the call at once.
    if (/^(ah-?)+$/i.test(text)) return text.split("-").filter(Boolean).map((_, k) => ({ text, onset: k || text.length > 6 ? [{ ipa: "ʔ" }] : [], nucleus: { ipa: "ɑ", stress: 1 }, coda: [] }));
    if (/^ow$/i.test(text)) return [{ text, onset: [], nucleus: { ipa: "aʊ", stress: 1 }, coda: [] }];
  },
  spell: (text) => text.replace(/^doin'$/i, "doing"),
};

export function rockMelodies(cli: string, cwd: string, reference: string, words: Word[]) {
  return speechMelodies(cli, cwd, join(reference, "thunderstruck-vocal-control.json"), words, ROCK_STYLE);
}
