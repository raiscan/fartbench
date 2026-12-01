// English pronunciation and vocal-stem timing for Can't Flush This.
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const FLUSH_GUESTS = [
  { id: "flush-lead", body: "male", name: "CHIMERA · Lead" },
  { id: "flush-calls", body: "male", name: "CHIMERA · Calls" },
  { id: "flush-bridge", body: "female", name: "CHIMERA · Angelic Bridge" },
] as const;

type Word = { t: number; dur: number; text: string; line: string; phrase: number; label: string };
type Segment = { ipa: string; stress?: number };
type Syllable = { text: string; onset: Segment[]; nucleus: Segment; coda: Segment[]; wordEnd?: boolean; phraseEnd?: boolean; melisma?: boolean; pitch?: { at: string; len: number; max: number; st: number }[] };

type SpeechSyllable = { start: number; end: number; accent: number; ipa: Syllable };
type SpeechPhrase = { start: number; syllables: SpeechSyllable[]; pitch: number[]; hop: number };
type Delivery = "rap" | "call" | "chant";
type VocalFrame = [midi: number, confidence: number, rms: number, envelope: number];

const RHYMES = new Set("bad had see free on marathon go slow vain train rads pro no scoot view wife life".split(" "));
const WEAK_WORDS = new Set("a an and the in to it its is at on i im my you me he we but so".split(" "));
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

function speechPitch(phrase: SpeechPhrase, delivery: Delivery, frames: VocalFrame[], hop: number, center: number) {
  const end = phrase.syllables.at(-1)!.end;
  const count = Math.ceil((end - phrase.start) / hop) + 1;
  const samples = Array.from({ length: count }, (_, i) => {
    const k = Math.round((phrase.start + i * hop) / hop);
    const reliable = frames.slice(Math.max(0, k - 2), k + 3)
      .filter(([, confidence, rms]) => confidence > 0.70 && rms > 0.004)
      .map(([midi]) => midi).sort((a, b) => a - b);
    return reliable.length ? reliable[Math.floor(reliable.length / 2)] : undefined;
  });

  const range = delivery === "chant" ? 2.4 : delivery === "call" ? 5.5 : 4.8;
  const scale = delivery === "chant" ? 0.25 : 0.65;
  const register = delivery === "chant" ? 47 : delivery === "call" ? 46 : 44;
  let previous = -1, next = samples.findIndex((x) => x !== undefined), syl = 0;
  return samples.map((sample, i) => {
    if (i === next) {
      previous = i;
      next = samples.findIndex((x, j) => j > i && x !== undefined);
    }
    const left = previous >= 0 ? samples[previous]! : center;
    const right = next >= 0 ? samples[next]! : center;
    // Interpolate across unvoiced consonants and taper toward the register at phrase edges.
    const from = previous >= 0 ? previous : 0;
    const to = next >= 0 ? next : count - 1;
    const measured = sample ?? (left + (right - left) * (i - from) / Math.max(1, to - from));
    const progress = i / Math.max(1, count - 1);
    const time = phrase.start + i * hop;
    while (syl < phrase.syllables.length - 1 && time >= phrase.syllables[syl + 1].start) syl++;
    const { start, end: stop, accent } = phrase.syllables[syl];
    const position = clamp((time - start) / (stop - start), 0, 1);
    const arc = Math.sin(position * Math.PI) * (delivery === "chant" ? 0.9 : 1.4) * accent;
    const fall = (delivery === "chant" ? 0.4 : 1.5) * progress;
    const midi = register + range * Math.tanh(scale * (measured - center) / range) + arc - fall;
    return 440 * 2 ** ((midi - 69) / 12);
  });
}

export function flushMelodies(cli: string, cwd: string, reference: string, words: Word[]) {
  const { hop, frames } = JSON.parse(readFileSync(join(reference, "flush-vocal-control.json"), "utf8")) as {
    hop: number; frames: VocalFrame[];
  };
  const bpm = 120, beat = 60 / bpm; // Serialization timebase for the existing bridge notes.
  const versePitches = words.filter((word) => word.label.startsWith("VERSE")).flatMap((word) =>
    frames.slice(Math.round(word.t / hop), Math.round((word.t + word.dur) / hop))
      .filter(([, confidence, rms]) => confidence > 0.70 && rms > 0.012).map(([midi]) => midi),
  ).sort((a, b) => a - b);
  const register = versePitches[Math.floor(versePitches.length / 2)] ?? 48;
  const speechGroups = new Map<SpeechPhrase, { phrase: number; delivery: Delivery }>();
  const tracks = FLUSH_GUESTS.map(() => ({
    json: { bpm, t0: 0, vibrato: 0, notes: [] as [number, number][], syllables: [] as Syllable[], speech: undefined as SpeechPhrase[] | undefined },
    vel: [] as [number, number, number][], syls: [] as string[], first: 0, end: 0,
  }));
  const cache = new Map<string, Syllable[]>();
  function pronounce(text: string): Syllable[] {
    if (/^ah+h*$/i.test(text)) return [{ text, onset: [], nucleus: { ipa: "ɑ" }, coda: [] }];
    if (/^ah.*eh.*ah/i.test(text)) return ["ɑ", "ɛ", "ɑ"].map((ipa) => ({ text, onset: [], nucleus: { ipa }, coda: [] }));
    if (/^outta$/i.test(text)) return [
      { text: "out", onset: [], nucleus: { ipa: "aʊ" }, coda: [] },
      { text: "ta", onset: [{ ipa: "ɾ" }], nucleus: { ipa: "ə" }, coda: [] },
    ];
    const spelling = text.replace(/^gunna$/i, "gonna").replace(/[’‘]/g, "'").replace(/[—–]/g, " ").replace(/in'(?= |$)/gi, "in");
    if (!cache.has(spelling)) {
      const result = Bun.spawnSync([cli, "syllables", spelling, "en"], { cwd, stdout: "pipe", stderr: "pipe" });
      if (result.exitCode !== 0) throw new Error(`${text}: ${result.stderr.toString()}`);
      const syllables = JSON.parse(result.stdout.toString()) as Syllable[];
      if (!syllables.length) throw new Error(`No IPA for ${text}`);
      cache.set(spelling, syllables);
    }
    return cache.get(spelling)!.map((syl) => ({ ...syl }));
  }
  const around = (a: number, b: number) => frames.slice(Math.max(0, Math.round(a / hop)), Math.round(b / hop));
  function pitch(a: number, b: number, fallback: number) {
    const pitches = around(a, b).filter(([, confidence, rms]) => confidence > 0.70 && rms > 0.0025)
      .map(([midi]) => midi).sort((x, y) => x - y);
    return pitches.length ? pitches[Math.floor(pitches.length / 2)] : fallback;
  }
  // For inner syllables, search close to the predicted boundary for an
  // envelope trough followed by a rise. The word anchors remain authoritative.
  function boundary(t: number, radius: number) {
    let best = -Infinity, selected = t;
    const i = Math.round(t / hop), n = Math.floor(radius / hop);
    for (let k = Math.max(3, i - n); k <= Math.min(frames.length - 4, i + n); k++) {
      const score = Math.log((frames[k + 3][3] + 0.003) / (frames[k - 2][3] + 0.003)) - 0.13 * Math.abs(k - i);
      if (score > best) { best = score; selected = k * hop; }
    }
    return selected;
  }
  let aside = false;
  words.forEach((word, i) => {
    if (word.text.startsWith("(")) aside = true;
    const stop = /^(?:\()?stop[.,]/i.test(word.line);
    const bridge = word.label === "ANGELIC BRIDGE" && !stop;
    const call = aside || stop || /^no flow\b/i.test(word.line);
    const track = tracks[bridge ? 2 : call ? 1 : 0];
    if (word.text.includes(")")) aside = false;
    const text = word.text.replace(/^[^a-z]+|[^a-z'’-]+$/gi, "");
    if (!text) return;
    const syllables = pronounce(text);
    const a = Math.max(word.t, track.end), b = Math.min(word.t + word.dur, words[i + 1]?.t ?? Infinity);
    if (b <= a) throw new Error(`Empty word interval: ${word.text} at ${word.t}`);
    const span = (b - a) / syllables.length;
    const starts = syllables.map((_, k) => k ? boundary(a + k * span, Math.min(0.055, span * 0.22)) : a);
    if (bridge) {
      if (a - track.end > 1e-6) track.json.notes.push([0, (a - track.end) / beat]);
      let priorPitch = pitch(a, b, 65);
      for (let k = 0; k < syllables.length; k++) {
        const start = starts[k], duration = (starts[k + 1] ?? b) - start;
        const pieces = Math.max(1, Math.ceil(duration / 0.18));
        const syl = syllables[k];
        for (let j = 0; j < pieces; j++) {
          const left = start + duration * j / pieces, right = start + duration * (j + 1) / pieces;
          const d = right - left;
          const center = pitch(left + d * 0.15, right - d * 0.1, priorPitch);
          const midi = Math.round(center);
          const entry = pitch(left, left + d * 0.32, midi), exit = pitch(right - d * 0.30, right, midi);
          const bends = [{ at: "start", st: entry - midi }, { at: "end", st: exit - midi }]
            .filter(({ st }) => Math.abs(st) > 0.28 && Math.abs(st) < 7)
            .map((bend) => ({ ...bend, len: 0.4, max: 0.12 }));
          track.json.notes.push([midi, d / beat]);
          track.json.syllables.push({
            ...syl, onset: j ? [] : syl.onset, coda: j === pieces - 1 ? syl.coda : [],
            melisma: j > 0, wordEnd: k === syllables.length - 1 && j === pieces - 1,
            phraseEnd: k === syllables.length - 1 && j === pieces - 1 && word.phrase !== words[i + 1]?.phrase,
            pitch: bends,
          });
          priorPitch = center;
        }
      }
    } else {
      const delivery = call ? "call" : /can.t flush this/i.test(word.line) ? "chant" : "rap";
      const speech = track.json.speech ??= [];
      const key = text.toLowerCase().replace(/['’]/g, "");
      const rhyme = RHYMES.has(key) && word.phrase !== words[i + 1]?.phrase;
      for (const [k, syllable] of syllables.entries()) {
        const start = starts[k];
        const wordEnd = k === syllables.length - 1;
        const stressed = !WEAK_WORDS.has(key) && (syllable.nucleus.stress === 1 || syllables.length === 1);
        const emphasis = rhyme && (stressed || wordEnd);
        const end = starts[k + 1] ?? b;
        const accent = delivery === "chant" ? 1.42 : delivery === "call" ? 1.40 : emphasis ? 1.48 : stressed ? 1.17 : 0.82;
        let phrase = speech.at(-1);
        const previous = phrase && speechGroups.get(phrase);
        if (!phrase || previous?.phrase !== word.phrase || previous.delivery !== delivery ||
            start - phrase.syllables.at(-1)!.end > 0.075) {
          phrase = { start, syllables: [], pitch: [], hop };
          speech.push(phrase);
          speechGroups.set(phrase, { phrase: word.phrase, delivery });
        }
        phrase.syllables.push({ start, end, accent, ipa: { ...syllable, wordEnd } });
      }
    }
    track.vel.push([a, b, 0.85]);
    track.syls.push(word.text);
    track.end = b;
    track.first = track.vel[0][0];
  });
  for (const [phrase, { delivery }] of speechGroups) {
    phrase.pitch = speechPitch(phrase, delivery, frames, hop, register);
    // Median CTC word onsets trailed the scored gestures by 30 ms on lead
    // and 40 ms on calls. Allow the mouth to move beforehand.
    const attackLead = Math.min(phrase.start, delivery === "call" ? 0.04 : 0.03);
    phrase.start -= attackLead;
    for (const syllable of phrase.syllables) {
      syllable.start -= attackLead;
      syllable.end -= attackLead;
    }
  }
  return tracks;
}
