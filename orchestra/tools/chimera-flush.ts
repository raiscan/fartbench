// English pronunciation and vocal-stem timing for Can't Flush This.
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const FLUSH_GUESTS = [
  { id: "flush-lead", body: "male", name: "CHIMERA · Lead" },
  { id: "flush-calls", body: "male", name: "CHIMERA · Calls" },
  { id: "flush-bridge", body: "female", name: "CHIMERA · Angelic Bridge" },
] as const;

type Word = { t: number; dur: number; text: string; line: string; phrase: number; label: string };
type Segment = { ipa: string };
type Syllable = { text: string; onset: Segment[]; nucleus: Segment; coda: Segment[]; wordEnd?: boolean; phraseEnd?: boolean; melisma?: boolean; pitch?: { at: string; len: number; max: number; st: number }[] };

export function flushMelodies(cli: string, cwd: string, reference: string, words: Word[]) {
  const { hop, frames } = JSON.parse(readFileSync(join(reference, "flush-vocal-control.json"), "utf8")) as {
    hop: number; frames: [number, number, number, number][];
  };
  const bpm = 120, beat = 60 / bpm;
  const tracks = FLUSH_GUESTS.map(() => ({
    json: { bpm, t0: 0, vibrato: 0, notes: [] as [number, number][], syllables: [] as Syllable[] },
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
    const call = aside || stop;
    const track = tracks[bridge ? 2 : call ? 1 : 0];
    if (word.text.includes(")")) aside = false;
    const text = word.text.replace(/^[^a-z]+|[^a-z'’-]+$/gi, "");
    if (!text) return;
    const syllables = pronounce(text);
    const a = Math.max(word.t, track.end), b = Math.min(word.t + word.dur, words[i + 1]?.t ?? Infinity);
    if (b <= a) throw new Error(`Empty word interval: ${word.text} at ${word.t}`);
    const span = (b - a) / syllables.length;
    let priorPitch = pitch(a, b, bridge ? 65 : 48);
    const starts = syllables.map((_, k) => k ? boundary(a + k * span, Math.min(0.055, span * 0.22)) : a);
    const sung = bridge || (!call && /can.t flush this/i.test(word.line));
    if (a - track.end > 1e-6) track.json.notes.push([0, (a - track.end) / beat]);
    for (let k = 0; k < syllables.length; k++) {
      const start = starts[k], end = starts[k + 1] ?? b, duration = end - start;
      const pieces = bridge ? Math.max(1, Math.ceil(duration / 0.18)) : 1;
      const syl = syllables[k];
      for (let j = 0; j < pieces; j++) {
        const left = start + duration * j / pieces, right = start + duration * (j + 1) / pieces;
        const d = right - left;
        const center = pitch(left + d * 0.15, right - d * 0.1, priorPitch);
        const midi = sung ? Math.round(center) : center;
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
    track.vel.push([a, b, 0.85]);
    track.syls.push(word.text);
    track.end = b;
    track.first = track.vel[0][0];
  });
  return tracks;
}
