import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SCORE } from "./song-paths.ts";
import { speechMelodies, type SpeechStyle, type Syllable, type Word } from "./chimera-speech.ts";

export const YODEL_GUESTS = [
  {
    id: "yodel-lead",
    body: "male",
    name: "CHIMERA · Alpine soloist",
    source: { pressure: 12.6, tension: 0.62, roughness: 0.13, breathiness: 0.14, brightness: 0.44 },
    human: { time: 0.002, cents: 3, seed: 1 },
  },
  {
    id: "yodel-santa",
    body: "male",
    name: "CHIMERA · Clockwork Santa",
    source: { pressure: 11.4, tension: 0.48, roughness: 0.14, breathiness: 0.2, brightness: 0.26 },
    human: { time: 0.003, cents: 4, seed: 2 },
  },
  {
    id: "yodel-grandma",
    body: "female",
    name: "CHIMERA · Grandma",
    source: { pressure: 14.2, tension: 0.72, roughness: 0.34, breathiness: 0.14, brightness: 0.44 },
    human: { time: 0.003, cents: 5, seed: 3 },
  },
  {
    id: "yodel-choir1",
    body: "female",
    name: "CHIMERA · Caroller Soprano",
    source: { pressure: 10.6, tension: 0.56, roughness: 0.07, breathiness: 0.26, brightness: 0.36 },
    human: { time: 0.005, cents: 6, seed: 11 },
  },
  {
    id: "yodel-choir2",
    body: "female",
    name: "CHIMERA · Caroller Alto",
    source: { pressure: 10.4, tension: 0.52, roughness: 0.08, breathiness: 0.28, brightness: 0.28 },
    human: { time: 0.007, cents: 7, seed: 17 },
  },
  {
    id: "yodel-choir3",
    body: "male",
    name: "CHIMERA · Caroller Bass",
    source: { pressure: 11.4, tension: 0.46, roughness: 0.12, breathiness: 0.24, brightness: 0.22 },
    human: { time: 0.008, cents: 7, seed: 23 },
  },
] as const;

// A word may hold several notes. The long yodels have more notes than
// syllables and borrow their exact turns from the lead valve.
type SungWord = Word & { pitch?: number | number[] };
type Part = { t: number; midi: number }[];
const choir = {
  Eb: [67, 58, 51],
  Ab: [68, 63, 48],
  Bb: [65, 62, 46],
  Fm: [68, 60, 53],
  Cm: [67, 63, 48],
};
type Change = [number, keyof typeof choir];

// The close "Sammy" responses sit in the lower register. Their inner
// part sustains the third as the top voice steps down on the weak syllables.
const replyParts = {
  Eb: [63, 55, 51],
  Ab: [63, 56, 44],
  Bb: [62, 58, 46],
  Fm: [65, 60, 53],
  Cm: [63, 55, 48],
};
const isAnswer = (text: string) => /^\(Sammy|^Alty/.test(text);

function last<T>(events: T[], time: number, at: (x: T) => number) {
  let lo = 0,
    hi = events.length;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (at(events[mid]) <= time) lo = mid;
    else hi = mid;
  }
  return lo;
}

// Write each line separately so a response can enter before the soloist
// finishes. Passing notes in the bass mustn't change the whole chord.
export function vocalParts(words: SungWord[], melody: Part, harmony: Change[]) {
  const chordAt = (t: number) => harmony[last(harmony, t, (c) => c[0])][1];
  const changes = harmony.map(([t]) => t);
  return YODEL_GUESTS.map(({ id }, j) => {
    const line: Part = [];
    for (const w of words) {
      if (w.voice !== id && !w.with?.includes(id)) continue;
      const end = w.t + w.dur;
      if (!w.pitch && w.label.startsWith("BEATBOX")) {
        const bass = j === 5,
          root = choir[chordAt(w.t)][2];
        line.push({ t: w.t, midi: bass ? root : 62 });
      } else if (w.voice === id && w.text.startsWith("Yo-de-")) {
        const k = last(melody, w.t + 0.06, (n) => n.t);
        line.push({ t: w.t, midi: melody[k].midi });
        for (let i = k + 1; i < melody.length && melody[i].t < end - 0.025; i++) {
          line.push({ t: melody[i].t, midi: melody[i].midi });
        }
      } else if (w.voice === id && w.pitch) {
        const pitches = Array.isArray(w.pitch) ? w.pitch : [w.pitch];
        pitches.forEach((midi, i) =>
          line.push({
            t: w.starts?.length === pitches.length ? w.starts[i] : w.t + (w.dur * i) / pitches.length,
            midi,
          }),
        );
      } else {
        // A moving reply above the held inner voices. Grandma takes the
        // soprano part when the three carollers answer the final yodel.
        const voice = Math.max(0, j - 3);
        const reply = isAnswer(w.text);
        const starts = reply ? (w.starts ?? [w.t]) : [w.t, ...changes.filter((t) => t > w.t + 0.06 && t < end - 0.06)];
        starts.forEach((t, i) => {
          const key = chordAt(t);
          let midi = (reply ? replyParts : choir)[key][voice];
          if (reply && voice === 0 && i % 2) midi -= key === "Eb" || key === "Ab" || key === "Cm" ? 3 : 2;
          line.push({ t, midi });
        });
      }
    }
    return line;
  });
}

export function pitchCurve(line: Part, j: number) {
  return (time: number) => {
    const k = last(line, time + 0.014, (n) => n.t);
    const n = line[k],
      dt = time - n.t,
      prev = line[k - 1];
    const from = prev && n.t - prev.t < 0.75 ? prev.midi : n.midi - 0.85;
    // A rapid register change has a much shorter glide than a sung slide.
    const u = Math.min(1, Math.max(0, (dt + 0.014) / (Math.abs(n.midi - from) > 6 ? 0.036 : 0.058)));
    const vibrato =
      Math.min(1, Math.max(0, (dt - 0.12) / 0.19)) *
      (j === 5 ? 0.1 : 0.18) *
      Math.sin(dt * 2 * Math.PI * (5.12 + j * 0.12));
    return from + (n.midi - from) * u * u * (3 - 2 * u) + vibrato;
  };
}

const phones = (s: string) => (s ? s.split(" ").map((ipa) => ({ ipa })) : []);
// The short schwas leave room for the consonants in the beatbox breaks.
const syllable = (name: string, onset: string, nucleus: string, coda = "", stress = 1): Syllable => ({
  text: name,
  onset: phones(onset),
  nucleus: { ipa: nucleus, stress },
  coda: phones(coda),
});
const pieces: Record<string, [string, string, string?, number?]> = {
  ah: ["", "ɑ"],
  yo: ["j", "oʊ"],
  de: ["d", "ə", "", 0],
  lay: ["l", "eɪ"],
  ee: ["", "i", "", 0],
  ram: ["ɹ", "æ", "m"],
  oo: ["", "u"],
  ay: ["", "eɪ"],
  zoom: ["z", "u", "m"],
  sam: ["s", "æ", "m"],
  my: ["m", "i", "", 0],
  al: ["", "ɔ", "l"],
  ty: ["t", "i", "", 0],
  shoo: ["ʃ", "u"],
  gon: ["ɡ", "ɑ", "n"],
  ny: ["n", "i", "", 0],
  way: ["w", "eɪ"],
  ho: ["h", "oʊ"],
  hold: ["h", "oʊ", "l d"],
  dimm: ["d", "ɪ", "m"],
  bmm: ["b", "ʊ", "m"],
  btk: ["b", "ə", "t k"],
  ts: ["t", "ɪ", "s", 0],
  tss: ["t", "ɪ", "s s", 0],
  tk: ["t", "ə", "k", 0],
  ka: ["k", "ə", "", 0],
  pff: ["p", "ə", "f", 0],
  psh: ["p", "ə", "ʃ", 0],
  koo: ["k", "u"],
  brrr: ["b", "ɚ", ""],
  vrrr: ["v", "ɚ", ""],
  waa: ["w", "ɑ"],
  woo: ["w", "u"],
  ya: ["j", "ɑ"],
  dmm: ["d", "ʊ", "m"],
  ba: ["b", "ɑ"],
  ow: ["", "aʊ"],
  doom: ["d", "u", "m"],
  doob: ["d", "u", "b"],
};
const split: Record<string, string> = { sammy: "sam-my", alty: "al-ty", gonny: "gon-ny" };
const special: Record<string, Syllable[]> = {
  "gpu's": [syllable("G", "dʒ", "i"), syllable("P", "p", "i"), syllable("U's", "j", "u", "z")],
  "tv's": [syllable("T", "t", "i"), syllable("V's", "v", "i", "z")],
  dario: [syllable("Da", "d", "ɑ"), syllable("ri", "ɹ", "i", "", 0), syllable("o", "", "oʊ")],
  altman: [syllable("Alt", "", "ɔ", "l t"), syllable("man", "m", "ə", "n", 0)],
  twas: [syllable("Twas", "t w", "ʌ", "z")],
  counteroffer: [
    syllable("coun", "k", "aʊ", "n"),
    syllable("ter", "t", "ɚ", "", 0),
    syllable("of", "", "ɔ"),
    syllable("fer", "f", "ɚ", "", 0),
  ],
  "back—yahoo": [syllable("back", "b", "æ", "k"), syllable("ya", "j", "ɑ"), syllable("hoo", "h", "u")],
  "back—or": [syllable("back", "b", "æ", "k"), syllable("or", "", "ɔ", "ɹ", 0)],
  queued: [syllable("queued", "k j", "u", "d")],
};

function pronounce(text: string): Syllable[] | undefined {
  const t = text.toLowerCase().replace(/^'|[^a-z]+$/g, "");
  const parts = t.split(/[-, ]+/).flatMap((p) => (split[p] ?? p).split("-"));
  if (parts.every((p) => pieces[p]) && (parts.length > 1 || !["my", "al", "way"].includes(t)))
    return parts.map((p) => syllable(p, ...pieces[p]));
  return special[t]?.map((part) => ({ ...part }));
}

export function yodelMelodies(cli: string, cwd: string, _reference: string, words: SungWord[]) {
  const read = (p: string) => JSON.parse(readFileSync(join(SCORE, p), "utf8"));
  const parts = vocalParts(words, read("parts/yodel.json").notes, read("data/harmony.json"));
  const style: SpeechStyle = {
    guests: YODEL_GUESTS,
    deliveries: Object.fromEntries(
      YODEL_GUESTS.map(({ id }, j) => [
        id,
        {
          register: 65,
          range: 14,
          scale: 1,
          arc: 0,
          fall: 0,
          pitchAt: pitchCurve(parts[j], j),
          attackLead: j === 0 ? 0.026 : 0.021,
          accent: { emphasis: 1.45, stressed: 1.2, weak: 0.94 },
        },
      ]),
    ),
    cast: (w) =>
      [w.voice!, ...(w.with ?? [])].map((id) => {
        const guest = YODEL_GUESTS.findIndex((g) => g.id === id);
        if (guest < 0) throw new Error("Unknown singer " + id);
        return { guest, delivery: id };
      }),
    level(word, guest) {
      if (word.label.startsWith("BEATBOX")) return guest === 5 ? 1.6 : 0.6;
      if (isAnswer(word.text)) return guest === 5 ? 2.85 : guest === 4 ? 0.43 : -1.1;
      if (word.text.startsWith("Yo-de-") && guest >= 3) {
        // The first pass in each chorus is almost a solo. Let its echo build.
        return word.t < 52 ? -10 : word.text.includes(",") || word.t >= 194 ? -0.83 : -4.6;
      }
      if (word.t < 4.5) return -2;
      if (word.voice === YODEL_GUESTS[guest].id) return guest === 2 ? 1.7 : 1.15;
      if (word.t >= 177 && word.t < 201) return -1;
      return -2.3;
    },
    pronounce,
    centre: () => false,
    centreRms: 0,
    nextWord: "voice",
    rhymes: new Set(
      "wrong chimney suit compute ham ram sack back seat receipt scale mail black you away two room console goal seized please flue cut glare billionaire night bright pray day snow high counteroffer dry zoom yahoo stack dario".split(
        " ",
      ),
    ),
    weak: new Set(
      "a an the in to of is at on my our his her your for and or by we he she it then that with from".split(" "),
    ),
    pickup: 0.11,
  };
  return speechMelodies(cli, cwd, null, words, style);
}
