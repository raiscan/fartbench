// English CHIMERA front end for the lyric songs, generalised from tools/chimera-flush.ts
// (which Can't Flush This still uses unchanged): pronunciation through the CLI's
// dictionary, word timing from the form, and pitch from the score or a private vocal-stem
// control file (tools/vocal-control.py). A per-song style casts each word to a guest and a
// delivery, and sets that delivery's register, range and accents. Spoken and shouted words
// use the patched CLI's timed speech planner; "sung" deliveries become notes with bends.
import { readFileSync } from "node:fs";
import { join } from "node:path";

export type Word = { t: number; dur: number; text: string; line: string; phrase: number; label: string; voice?: string; with?: string[]; starts?: number[] }; // starts: each syllable's own onset (s)
export type Segment = { ipa: string; stress?: number };
export type Syllable = { text: string; onset: Segment[]; nucleus: Segment; coda: Segment[]; wordEnd?: boolean; phraseEnd?: boolean; melisma?: boolean; pitch?: { at: string; len: number; max: number; st: number }[] };
type SpeechSyllable = { start: number; end: number; accent: number; ipa: Syllable };
export type SpeechPhrase = { start: number; syllables: SpeechSyllable[]; pitch: number[]; hop: number };
type VocalFrame = [midi: number, confidence: number, rms: number, envelope: number];

export type Guest = {
  id: string; body: string; name: string; source?: Record<string, number>;
  // A stacked singer's own small timing (s) and tuning (cents) scatter, fixed per word by `seed`.
  human?: { time: number; cents: number; seed: number };
  shift?: number; // semitones added to a delivery's contour, for a singer an octave away
  keys?: Record<string, number>; // and to one delivery's, for a singer shouting it in a key of their own
};
export type Cast = { guest: number; delivery: string };
export type Delivery = {
  sung?: boolean;
  pitchAt?: (time: number) => number; // explicit MIDI score for timed syllables, no stem required
  register: number | "measured"; // MIDI centre of the output, or the stem's own median for this delivery
  offset?: number;               // semitones added to a measured register
  range: number; scale: number;  // soft-limited excursion (st) and how much of the stem's excursion is kept
  arc: number; fall: number;     // per-syllable rise (st × accent) and fall across the phrase (st)
  accent: number | { emphasis: number; stressed: number; weak: number };
  vowels?: Record<string, string>; // vowels the singer modifies (IPA), as a belter opens "ee" up high
  // A fixed shape instead of the stem's: per syllable of the word, [position 0..1, semitones from `register`].
  contour?: [number, number][][];
  scatter?: number;              // how much of a stacked singer's timing scatter is kept (1)
  nudge?: number[];              // moves each syllable's scored start (s), so its vowel is heard on it
  attackLead: number;            // the mouth moves this long before the scored onset (s)
  breath?: number;               // a word ends at least this long before the voice's next one (s)
  confidence?: number;           // pitch frames trusted above this autocorrelation peak (0.70)
  spread?: number;               // median over ±spread frames (2)
  // Sing the stem's notes instead of its raw contour: one Viterbi path over semitones in [lo, hi] per
  // phrase, so octave flips, bleed and unvoiced frames cannot move the pitch. `expression` is how much of
  // the stem's own deviation from each note is kept; `outOfKey` penalises notes outside the pitch classes,
  // and `home` is where a held vowel sits when the stem gives it no clear pitch.
  notes?: { lo: number; hi: number; expression: number; key?: number[]; outOfKey?: number; home?: number };
};
export type SpeechStyle = {
  guests: readonly Guest[];
  deliveries: Record<string, Delivery>;
  cast(word: Word, aside: boolean): Cast | Cast[]; // several guests may sing one word
  centre(word: Word): boolean;   // words whose reliable pitch sets the measured centre
  centreRms: number;
  nextWord: "any" | "voice";     // a word ends by the next word of any voice, or of its own
  rhymes: Set<string>;
  weak: Set<string>;
  level?(word: Word, guest: number): number; // dB on the word's velocity, which the mix follows
  pickup?: number;               // longest unstressed first syllable before a stressed one (s); otherwise words split evenly
  pronounce?(text: string): Syllable[] | undefined;
  spell?(text: string): string;
};

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

// The stem's note at each frame of a phrase, in semitones, with its expressive deviation.
function noteTrack(phrase: SpeechPhrase, notes: NonNullable<Delivery["notes"]>, d: Delivery, frames: VocalFrame[], hop: number) {
  const { lo, hi, expression, key, outOfKey = 0, home } = notes, S = hi - lo + 1;
  const count = Math.ceil((phrase.syllables.at(-1)!.end - phrase.start) / hop) + 1;
  // Read past the phrase's edges so a short first or last word still sees its own note.
  const pad = 6, total = count + 2 * pad, first = Math.round(phrase.start / hop) - pad;
  const seen = Array.from({ length: total }, (_, i) => {
    const [midi, confidence, rms] = frames[first + i] ?? [0, 0, 0];
    if (confidence <= (d.confidence ?? 0.70) || rms <= 0.004) return undefined;
    // an octave flip is folded back once; anything further out is bleed
    const folded = midi < lo - 0.5 ? midi + 12 : midi > hi + 0.5 ? midi - 12 : midi;
    if (folded < lo - 0.5 || folded > hi + 0.5) return undefined;
    return { midi: folded, weight: confidence * (folded === midi ? 1 : 0.35) };
  });
  const cost = (i: number, s: number) => (seen[i] ? seen[i]!.weight * Math.min(3, Math.abs(seen[i]!.midi - lo - s)) : 0) +
    (key && !key.includes((lo + s) % 12) ? outOfKey : 0) + (home ? 0.03 * Math.abs(lo + s - home) : 0);
  const move = (ds: number) => ds ? 5 + 0.25 * Math.abs(ds) : 0;
  let score = Array.from({ length: S }, (_, s) => cost(0, s));
  const back: Uint8Array[] = [];
  for (let i = 1; i < total; i++) {
    const from = new Uint8Array(S);
    score = score.map((_, s) => {
      let best = Infinity;
      for (let p = 0; p < S; p++) if (score[p] + move(s - p) < best) { best = score[p] + move(s - p); from[s] = p; }
      return best + cost(i, s);
    });
    back.push(from);
  }
  const path = [score.indexOf(Math.min(...score))];
  for (let i = total - 2; i >= 0; i--) path.unshift(back[i][path[0]]);
  // A run that leaps from the note before it (or after it, at the start) is a consonant or a falling tail, not
  // a note: a fourth or more under 120 ms, or a fifth or more under 300 ms (600 ms at the
  // phrase's start); at its end a fourth or more under 450 ms.
  for (let i = 0; i < total;) {
    let j = i; while (j < total && path[j] === path[i]) j++;
    const beside = i ? path[i - 1] : path[j];
    const leap = Math.abs(path[i] - beside), run = j - i;
    if (run < total && (leap >= 5 && run < 12 || leap >= 7 && run < (i ? 30 : 60) || leap >= 5 && j === total && run < 45)) path.fill(beside, i, j);
    i = j;
  }
  const raw = path.map((s, i) => {
    const near = [-2, -1, 0, 1, 2].flatMap((k) => seen[i + k] ? [seen[i + k]!.midi - lo - s] : []).sort((a, b) => a - b);
    return lo + s + expression * (near.length ? clamp(near[near.length >> 1], -0.8, 0.8) : 0);
  });
  return raw.map((_, i) => { // 50 ms portamento
    const around = raw.slice(Math.max(0, i - 2), i + 3);
    return around.reduce((a, b) => a + b, 0) / around.length;
  }).slice(pad, pad + count);
}

function speechPitch(phrase: SpeechPhrase, d: Delivery, register: number, frames: VocalFrame[], hop: number, center: number, cents = 0, seed = 0, shift = 0) {
  const end = phrase.syllables.at(-1)!.end;
  const count = Math.ceil((end - phrase.start) / hop) + 1;
  const tune = (midi: number, i: number) => {
    // each stacked singer's own tuning wanders slowly around its note
    const wander = cents ? cents / 100 * Math.sin((phrase.start + i * hop) * 2 * Math.PI * 0.7 + seed * 2.1) : 0;
    return 440 * 2 ** ((midi + wander - 69) / 12);
  };
  const { pitchAt } = d;
  if (pitchAt) return Array.from({ length: count }, (_, i) => tune(pitchAt(phrase.start + i * hop) + shift, i));
  if (d.notes) return noteTrack(phrase, d.notes, d, frames, hop).map((midi, i) => tune(midi + (d.offset ?? 0), i));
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
    if (d.contour) {
      const shape = d.contour[syl % d.contour.length], j = shape.findIndex(([x]) => x > position);
      const [x0, y0] = shape[j < 0 ? shape.length - 1 : Math.max(0, j - 1)], [x1, y1] = shape[j < 0 ? shape.length - 1 : j];
      const bend = y0 + (y1 - y0) * (x1 > x0 ? clamp((position - x0) / (x1 - x0), 0, 1) : 0);
      return tune(register + shift + bend * (seed ? 1 + 0.12 * Math.sin(seed * 5.3) : 1), i);
    }
    const arc = Math.sin(position * Math.PI) * d.arc * accent;
    const fall = d.fall * progress;
    const midi = register + d.range * Math.tanh(d.scale * (measured - center) / d.range) + arc - fall;
    return tune(midi, i);
  });
}

// A long vocal exceeds CHIMERA's 16,384 gestures. Split at instrumental
// breaks, with a second of pre-roll and the CLI's full release. Whole-second
// offsets put the PCM samples and the 100 Hz articulators on the same grid.
export function speechActs(phrases: SpeechPhrase[]) {
  const acts: { start: number; speech: SpeechPhrase[] }[] = [];
  let end = -Infinity;
  for (const p of phrases) {
    const last = p.syllables.at(-1);
    if (!last) throw new Error("Empty CHIMERA phrase");
    let act = acts.at(-1);
    if (!act || p.start - end >= 4) {
      act = { start: Math.max(0, Math.floor(p.start) - 1), speech: [] };
      acts.push(act);
    }
    const { start } = act;
    const syllables = p.syllables.map((s) => ({ ...s, start: s.start - start, end: s.end - start }));
    act.speech.push({ ...p, start: p.start - start, syllables });
    end = last.end;
  }
  return { acts, end };
}

export function speechMelodies(cli: string, cwd: string, controlFile: string | null, words: Word[], style: SpeechStyle) {
  const { hop, frames }: { hop: number; frames: VocalFrame[] } = controlFile
    ? JSON.parse(readFileSync(controlFile, "utf8")) : { hop: 0.01, frames: [] };
  const bpm = 120, beat = 60 / bpm; // Serialization timebase for sung notes.
  const median = (list: Word[]) => {
    const pitches = list.flatMap((word) =>
      frames.slice(Math.round(word.t / hop), Math.round((word.t + word.dur) / hop))
        .filter(([, confidence, rms]) => confidence > 0.70 && rms > style.centreRms).map(([midi]) => midi),
    ).sort((a, b) => a - b);
    return pitches[Math.floor(pitches.length / 2)];
  };
  const register = median(words.filter(style.centre)) ?? 48;
  const speechGroups = new Map<SpeechPhrase, { phrase: number; delivery: string; guest: number }>();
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
    return Array.isArray(cast) ? cast : [cast];
  });
  // A fixed register maps the shared centre onto it; a measured one keeps the delivery's own centre.
  const registers = new Map<string, { out: number; centre: number }>();
  for (const [name, d] of Object.entries(style.deliveries)) {
    const own = median(words.filter((_, i) => casts[i].some((c) => c.delivery === name))) ?? register;
    registers.set(name, d.register === "measured" ? { out: own + (d.offset ?? 0), centre: own } : { out: d.register, centre: register });
  }
  words.forEach((word, i) => casts[i].forEach(({ guest, delivery }) => {
    const d = style.deliveries[delivery], human = style.guests[guest].human;
    const track = tracks[guest];
    const text = word.text.replace(/^[^a-z]+|[^a-z'’-]+$/gi, "");
    if (!text) return;
    const syllables = pronounce(text);
    for (const syl of syllables) {
      const vowel = d.vowels?.[syl.nucleus.ipa];
      if (vowel) syl.nucleus = { ...syl.nucleus, ipa: vowel };
    }
    const next = style.nextWord === "any" ? words[i + 1] : words.find((w, j) => j > i && casts[j].some((c) => c.guest === guest));
    const scatter = human ? (d.scatter ?? 1) * human.time * Math.sin((i + 1) * 12.9898 + human.seed * 78.233) : 0;
    const a = Math.max(word.t + scatter, track.end), b = Math.min(word.t + word.dur, Math.max((next?.t ?? Infinity) - (d.breath ?? 0), a + 0.1 * Math.sign(d.breath ?? 0)));
    if (b <= a) throw new Error(`Empty word interval: ${word.text} at ${word.t}`);
    const span = (b - a) / syllables.length;
    const pickup = syllables.length === 2 && !syllables[0].nucleus.stress && syllables[1].nucleus.stress === 1 ? Math.min(span, style.pickup ?? span) : span;
    if (word.starts && word.starts.length !== syllables.length) throw new Error(`${word.text} at ${word.t}: ${word.starts.length} starts for ${syllables.length} syllables`);
    const starts = syllables.map((_, k) => word.starts ? Math.max(track.end, (k ? word.starts[k] + scatter : a) + (d.nudge?.[k] ?? 0)) : k === 1 && pickup < span ? boundary(a + pickup, 0.03) : k ? boundary(a + k * span, Math.min(0.055, span * 0.22)) : a);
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
          speechGroups.set(phrase, { phrase: word.phrase, delivery, guest });
        }
        phrase.syllables.push({ start, end, accent, ipa: { ...syllable, wordEnd } });
      }
    }
    track.vel.push([a, b, +(0.85 * 10 ** ((style.level?.(word, guest) ?? 0) / 20)).toFixed(4)]);
    track.syls.push(word.text);
    track.end = b;
    track.first = track.vel[0][0];
  }));
  for (const [phrase, { delivery, guest }] of speechGroups) {
    const d = style.deliveries[delivery], human = style.guests[guest].human;
    const { out, centre } = registers.get(delivery)!;
    phrase.pitch = speechPitch(phrase, d, out, frames, hop, centre, human?.cents, human?.seed, (style.guests[guest].shift ?? 0) + (style.guests[guest].keys?.[delivery] ?? 0));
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
