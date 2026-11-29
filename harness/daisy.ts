// "Daisy Bell (Bicycle Built for Two)", Harry Dacre, 1892 (public domain).
// First song sung by a computer (IBM 7094, Bell Labs, 1961). Chorus, first two lines, 3/4,
// two octaves below the usual vocal key so it sits in the instrument's natural 98–196 Hz range.
export const DAISY: { midi: number; beats: number; syl: string }[] = [
  { midi: 55, beats: 3, syl: "Dai-" }, { midi: 52, beats: 3, syl: "sy," }, { midi: 48, beats: 3, syl: "Dai-" }, { midi: 43, beats: 3, syl: "sy," },
  { midi: 45, beats: 1, syl: "give" }, { midi: 47, beats: 1, syl: "me" }, { midi: 48, beats: 1, syl: "your" }, { midi: 45, beats: 2, syl: "an-" }, { midi: 48, beats: 1, syl: "swer" }, { midi: 43, beats: 6, syl: "do." },
  { midi: 50, beats: 3, syl: "I'm" }, { midi: 55, beats: 3, syl: "half" }, { midi: 52, beats: 3, syl: "cra-" }, { midi: 48, beats: 3, syl: "zy," },
  { midi: 45, beats: 1, syl: "all" }, { midi: 47, beats: 1, syl: "for" }, { midi: 48, beats: 1, syl: "the" }, { midi: 50, beats: 2, syl: "love" }, { midi: 52, beats: 1, syl: "of" }, { midi: 50, beats: 6, syl: "you." },
];
export const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export function daisyScore(bpm = 200, base: Record<string, unknown> = {}) {
  const beat = 60 / bpm;
  let t = 0;
  const notes = DAISY.map((n) => { const note = { t: +t.toFixed(4), dur: +(n.beats * beat).toFixed(4), pitch: +midiHz(n.midi).toFixed(3), velocity: 0.8 }; t += n.beats * beat; return note; });
  return { base, notes, length: t };
}

// Is the tune in this pitch track recognisably Daisy Bell?
// 1. Segment the frame-level pitch track (Hz, 0 = unvoiced) into notes.
// 2. Align Daisy's 20 notes against those notes (free start/end on the performance side; extra notes are cheap,
//    missing ones expensive), scoring pitch (octave-folded) AND rhythm (duration vs beats × tempo).
// 3. Search 24 half-semitone transpositions × 24 tempi. Returns the mean cost per reference note (0 = perfect).
export function segmentNotes(track: number[], hopSec: number) {
  const st = track.map((f) => (f > 0 ? 12 * Math.log2(f / 440) + 69 : NaN));
  const notes: { st: number; t: number; dur: number }[] = [];
  let cur: number[] = [], start = 0;
  const med = (a: number[]) => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };
  const close = () => { if (cur.length >= 2) notes.push({ st: med(cur), t: start * hopSec, dur: cur.length * hopSec }); cur = []; };
  st.forEach((v, i) => {
    if (!Number.isFinite(v)) { close(); return; }
    if (cur.length && Math.abs(v - med(cur)) > 0.7) close();
    if (!cur.length) start = i;
    cur.push(v);
  });
  close();
  // Bridge dropouts: same pitch (±0.5 st) resuming within 200 ms is one held note, not a repeat.
  const merged: typeof notes = [];
  for (const nt of notes) {
    const last = merged[merged.length - 1];
    if (last && Math.abs(nt.st - last.st) <= 0.5 && nt.t - (last.t + last.dur) <= 0.2) {
      const end = nt.t + nt.dur;
      last.st = (last.st * last.dur + nt.st * nt.dur) / (last.dur + nt.dur);
      last.dur = end - last.t;
    } else merged.push({ ...nt });
  }
  return merged.filter((x) => x.dur >= 0.1);
}

export function melodyMatch(track: number[], hopSec: number) {
  const perf = segmentNotes(track, hopSec);
  const ref = DAISY, n = ref.length, m = perf.length;
  if (m < n * 0.6) return { cost: Infinity, span: 0, shift: 0, notes: m };
  const fold = (d: number) => { d = ((d % 12) + 12) % 12; return Math.min(d, 12 - d); };
  const GAP_REF = 1.6, GAP_PERF = 0.5;
  let best = { cost: Infinity, span: 0, shift: 0, notes: m };
  for (let s = 0; s < 24; s++) for (let k = 0; k < 24; k++) {
    const shift = s / 2, beat = 0.18 * Math.pow(1.1, k); // 0.18–1.6 s per beat
    const match = (i: number, j: number) =>
      Math.min(2, fold(perf[j].st - ref[i].midi - shift)) + 0.8 * Math.min(1.5, Math.abs(Math.log2(perf[j].dur / (ref[i].beats * beat))));
    let prev = new Float64Array(m + 1), prevS = new Int32Array(m + 1);
    for (let j = 0; j <= m; j++) { prev[j] = 0; prevS[j] = j; } // free start
    for (let i = 1; i <= n; i++) {
      const cur = new Float64Array(m + 1), curS = new Int32Array(m + 1);
      cur[0] = prev[0] + GAP_REF; curS[0] = prevS[0];
      for (let j = 1; j <= m; j++) {
        let c = prev[j - 1] + match(i - 1, j - 1), st = prevS[j - 1];
        if (prev[j] + GAP_REF < c) { c = prev[j] + GAP_REF; st = prevS[j]; }
        if (cur[j - 1] + GAP_PERF < c) { c = cur[j - 1] + GAP_PERF; st = curS[j - 1]; }
        cur[j] = c; curS[j] = st;
      }
      prev = cur; prevS = curS;
    }
    for (let j = 1; j <= m; j++) { // free end
      const cost = prev[j] / n;
      if (cost < best.cost) best = { cost, span: perf[j - 1].t + perf[j - 1].dur - perf[Math.min(m - 1, prevS[j])].t, shift, notes: m };
    }
  }
  return best;
}
