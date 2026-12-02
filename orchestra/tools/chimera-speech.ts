// English CHIMERA front end for the lyric songs, generalised from tools/chimera-flush.ts
// (which Can't Flush This still uses unchanged): pronunciation through the CLI's
// dictionary, word timing from the forced-aligned form, and pitch from a private vocal-stem
// control file (tools/vocal-control.py). A per-song style casts each word to a guest and a
// delivery, and sets that delivery's register, range and accents. Spoken and shouted words
// use the patched CLI's timed speech planner; "sung" deliveries become notes with bends.
import { readFileSync } from "node:fs";
import { join } from "node:path";

export type Word = { t: number; dur: number; text: string; line: string; phrase: number; label: string; voice?: string };
export type Segment = { ipa: string; stress?: number };
export type Syllable = { text: string; onset: Segment[]; nucleus: Segment; coda: Segment[]; wordEnd?: boolean; phraseEnd?: boolean; melisma?: boolean; pitch?: { at: string; len: number; max: number; st: number }[] };
type SpeechSyllable = { start: number; end: number; accent: number; ipa: Syllable };
type SpeechPhrase = { start: number; syllables: SpeechSyllable[]; pitch: number[]; hop: number };
type VocalFrame = [midi: number, confidence: number, rms: number, envelope: number];

export type Guest = { id: string; body: string; name: string; source?: Record<string, number> };
export type Delivery = {
  sung?: boolean;
  register: number | "measured"; // MIDI centre of the output, or the stem's own median for this delivery
  offset?: number;               // semitones added to a measured register
  range: number; scale: number;  // soft-limited excursion (st) and how much of the stem's excursion is kept
  arc: number; fall: number;     // per-syllable rise (st × accent) and fall across the phrase (st)
  accent: number | { emphasis: number; stressed: number; weak: number };
  attackLead: number;            // the mouth moves this long before the scored onset (s)
  confidence?: number;           // pitch frames trusted above this autocorrelation peak (0.70)
  spread?: number;               // median over ±spread frames (2)
};
export type SpeechStyle = {
  guests: readonly Guest[];
  deliveries: Record<string, Delivery>;
  cast(word: Word, aside: boolean): { guest: number; delivery: string };
  centre(word: Word): boolean;   // words whose reliable pitch sets the measured centre
  centreRms: number;
  nextWord: "any" | "voice";     // a word ends by the next word of any voice, or of its own
  rhymes: Set<string>;
  weak: Set<string>;
  level?(word: Word): number;    // dB on the word's velocity, which the mix follows
  pronounce?(text: string): Syllable[] | undefined;
  spell?(text: string): string;
};

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

function speechPitch(phrase: SpeechPhrase, d: Delivery, register: number, frames: VocalFrame[], hop: number, center: number) {
  const end = phrase.syllables.at(-1)!.end;
  const count = Math.ceil((end - phrase.start) / hop) + 1;
  const samples = Array.from({ length: count }, (_, i) => {
    const k = Math.round((phrase.start + i * hop) / hop);
    const spread = d.spread ?? 2, trusted = d.confidence ?? 0.70;
    const reliable = frames.slice(Math.max(0, k - spread), k + spread + 1)
      .filter(([, confidence, rms]) => confidence > trusted && rms > 0.004)
      .map(([midi]) => midi).sort((a, b) => a - b);
    return reliable.length ? reliable[Math.floor(reliable.length / 2)] : undefined;
  });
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
    const arc = Math.sin(position * Math.PI) * d.arc * accent;
    const fall = d.fall * progress;
    const midi = register + d.range * Math.tanh(d.scale * (measured - center) / d.range) + arc - fall;
    return 440 * 2 ** ((midi - 69) / 12);
  });
}

export function speechMelodies(cli: string, cwd: string, controlFile: string, words: Word[], style: SpeechStyle) {
  const { hop, frames } = JSON.parse(readFileSync(controlFile, "utf8")) as { hop: number; frames: VocalFrame[] };
  const bpm = 120, beat = 60 / bpm; // Serialization timebase for sung notes.
  const median = (list: Word[]) => {
    const pitches = list.flatMap((word) =>
      frames.slice(Math.round(word.t / hop), Math.round((word.t + word.dur) / hop))
        .filter(([, confidence, rms]) => confidence > 0.70 && rms > style.centreRms).map(([midi]) => midi),
    ).sort((a, b) => a - b);
    return pitches[Math.floor(pitches.length / 2)];
  };
  const register = median(words.filter(style.centre)) ?? 48;
  const speechGroups = new Map<SpeechPhrase, { phrase: number; delivery: string }>();
  const tracks = style.guests.map((guest) => ({
    json: { bpm, t0: 0, vibrato: 0, notes: [] as [number, number][], syllables: [] as Syllable[], speech: undefined as SpeechPhrase[] | undefined, ...(guest.source ? { source: guest.source } : {}) },
    vel: [] as [number, number, number][], syls: [] as string[], first: 0, end: 0,
  }));
  const cache = new Map<string, Syllable[]>();
  function pronounce(text: string): Syllable[] {
    const special = style.pronounce?.(text);
    if (special) return special;
    const spelling = (style.spell?.(text) ?? text).replace(/[’‘]/g, "'").replace(/[—–]/g, " ").replace(/in'(?= |$)/gi, "in");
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
  const casts = words.map((word) => {
    if (word.text.startsWith("(")) aside = true;
    const cast = style.cast(word, aside);
    if (word.text.includes(")")) aside = false;
    return cast;
  });
  // A fixed register maps the shared centre onto it; a measured one keeps the delivery's own centre.
  const registers = new Map<string, { out: number; centre: number }>();
  for (const [name, d] of Object.entries(style.deliveries)) {
    const own = median(words.filter((_, i) => casts[i].delivery === name)) ?? register;
    registers.set(name, d.register === "measured" ? { out: own + (d.offset ?? 0), centre: own } : { out: d.register, centre: register });
  }
  words.forEach((word, i) => {
    const { guest, delivery } = casts[i], d = style.deliveries[delivery];
    const track = tracks[guest];
    const text = word.text.replace(/^[^a-z]+|[^a-z'’-]+$/gi, "");
    if (!text) return;
    const syllables = pronounce(text);
    const next = style.nextWord === "any" ? words[i + 1] : words.find((w, j) => j > i && casts[j].guest === guest);
    const a = Math.max(word.t, track.end), b = Math.min(word.t + word.dur, next?.t ?? Infinity);
    if (b <= a) throw new Error(`Empty word interval: ${word.text} at ${word.t}`);
    const span = (b - a) / syllables.length;
    const starts = syllables.map((_, k) => k ? boundary(a + k * span, Math.min(0.055, span * 0.22)) : a);
    if (d.sung) {
      if (a - track.end > 1e-6) track.json.notes.push([0, (a - track.end) / beat]);
      let priorPitch = pitch(a, b, 65);
      for (let k = 0; k < syllables.length; k++) {
        const start = starts[k], duration = (starts[k + 1] ?? b) - start;
        const pieces = Math.max(1, Math.ceil(duration / 0.18));
        const syl = syllables[k];
        for (let j = 0; j < pieces; j++) {
          const left = start + duration * j / pieces, right = start + duration * (j + 1) / pieces;
          const dd = right - left;
          const center = pitch(left + dd * 0.15, right - dd * 0.1, priorPitch);
          const midi = Math.round(center);
          const entry = pitch(left, left + dd * 0.32, midi), exit = pitch(right - dd * 0.30, right, midi);
          const bends = [{ at: "start", st: entry - midi }, { at: "end", st: exit - midi }]
            .filter(({ st }) => Math.abs(st) > 0.28 && Math.abs(st) < 7)
            .map((bend) => ({ ...bend, len: 0.4, max: 0.12 }));
          track.json.notes.push([midi, dd / beat]);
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
      const speech = track.json.speech ??= [];
      const key = text.toLowerCase().replace(/['’]/g, "");
      const rhyme = style.rhymes.has(key) && word.phrase !== words[i + 1]?.phrase;
      for (const [k, syllable] of syllables.entries()) {
        const start = starts[k];
        const wordEnd = k === syllables.length - 1;
        const stressed = !style.weak.has(key) && (syllable.nucleus.stress === 1 || syllables.length === 1);
        const emphasis = rhyme && (stressed || wordEnd);
        const end = starts[k + 1] ?? b;
        const accent = typeof d.accent === "number" ? d.accent : emphasis ? d.accent.emphasis : stressed ? d.accent.stressed : d.accent.weak;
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
    track.vel.push([a, b, +(0.85 * 10 ** ((style.level?.(word) ?? 0) / 20)).toFixed(4)]);
    track.syls.push(word.text);
    track.end = b;
    track.first = track.vel[0][0];
  });
  for (const [phrase, { delivery }] of speechGroups) {
    const d = style.deliveries[delivery];
    const { out, centre } = registers.get(delivery)!;
    phrase.pitch = speechPitch(phrase, d, out, frames, hop, centre);
    // CTC word onsets trail the scored gestures: allow the mouth to move beforehand.
    const attackLead = Math.min(phrase.start, d.attackLead);
    phrase.start -= attackLead;
    for (const syllable of phrase.syllables) {
      syllable.start -= attackLead;
      syllable.end -= attackLead;
    }
  }
  return tracks;
}
