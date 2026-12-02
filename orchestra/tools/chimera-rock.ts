// Thunderstruck: the cast, deliveries and voice sources for the shared English front end.
// Every word carries its guest in form.json (`voice`). The lead shouts high and rough on the
// stem's own pitch; the gang chants "Thunder!" and the "ah-ah" answers; the aside voice takes
// the spoken interjections. All three follow the stem's contour around their own measured
// centres, with the timed speech planner and the patched CLI's per-voice `source`.
import { join } from "node:path";
import { speechMelodies, type SpeechStyle, type Word } from "./chimera-speech.ts";

export const ROCK_GUESTS = [
  // A pressed, high-pressure source with period-doubling roughness: the raspy shout.
  { id: "thunder-lead", body: "male", name: "CHIMERA · Lead", source: { pressure: 15, tension: 0.86, roughness: 0.55, breathiness: 0.12, brightness: 0.7 } },
  { id: "thunder-gang", body: "male", name: "CHIMERA · Gang", source: { pressure: 13, tension: 0.74, roughness: 0.35, breathiness: 0.2, brightness: 0.5 } },
  { id: "thunder-aside", body: "male", name: "CHIMERA · Asides", source: { pressure: 11, tension: 0.7, roughness: 0.45, fry: 0.15, brightness: 0.45 } },
] as const;

export const ROCK_STYLE: SpeechStyle = {
  guests: ROCK_GUESTS,
  deliveries: {
    // A fourth below the stem keeps the shout high (about F#4-A4) where the male body stays
    // intelligible: at the stem's own pitch the CTC check lost a sixth of phrase-final words.
    shout: { register: "measured", offset: -5, range: 9, scale: 0.95, arc: 0.45, fall: 0.3, accent: { emphasis: 1.5, stressed: 1.32, weak: 1.05 }, attackLead: 0.03, confidence: 0.6, spread: 4 },
    // "Thunder!" is shouted (the stem holds no steady pitch there); the "ah"s are a falsetto
    // line around G#5, sung an octave down in the gang's chest voice.
    chant: { register: 64, range: 3, scale: 0.3, arc: 1.2, fall: 1.2, accent: 1.5, attackLead: 0.03 },
    ah: { register: "measured", offset: -12, range: 5, scale: 0.8, arc: 0.3, fall: 0.3, accent: 1.2, attackLead: 0.03 },
    aside: { register: "measured", offset: -2, range: 6, scale: 0.7, arc: 1.0, fall: 1.0, accent: 1.35, attackLead: 0.04, confidence: 0.6, spread: 4 },
  },
  cast(word) {
    const guest = ROCK_GUESTS.findIndex(({ id }) => id === word.voice);
    if (guest < 0) throw new Error(`No CHIMERA voice for ${word.text} at ${word.t}`);
    const delivery = guest === 1 && /^\W*ah/i.test(word.text) ? "ah" : ["shout", "chant", "aside"][guest];
    return { guest, delivery };
  },
  // Section balance against the backing, from tools/section-levels.py: the lead's verses sat
  // about 1.8 LU under the original's vocal-to-band balance and its choruses about 0.9 over.
  level: (word) => word.voice !== "thunder-lead" ? 0 : word.label.startsWith("VERSE") ? 1.8 : word.label === "CHORUS" ? -0.9 : 0,
  centre: (word) => word.voice === "thunder-lead",
  centreRms: 0.012,
  nextWord: "voice",
  rhymes: new Set("track back do you heart apart town fun time fools minds knees please kind".split(" ")),
  weak: new Set("a an and the in to it its of is at on i my you me we our were was them who".split(" ")),
  pronounce(text) {
    // "ah-ah-ah": open vowels split by glottal stops.
    if (/^(ah-?)+$/i.test(text)) return text.split("-").filter(Boolean).map((_, k) => ({ text, onset: k ? [{ ipa: "ʔ" }] : [], nucleus: { ipa: "ɑ", stress: 1 }, coda: [] }));
    if (/^ow$/i.test(text)) return [{ text, onset: [], nucleus: { ipa: "aʊ", stress: 1 }, coda: [] }];
  },
  spell: (text) => text.replace(/^doin'$/i, "doing"),
};

export function rockMelodies(cli: string, cwd: string, reference: string, words: Word[]) {
  return speechMelodies(cli, cwd, join(reference, "thunderstruck-vocal-control.json"), words, ROCK_STYLE);
}
