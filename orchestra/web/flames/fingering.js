import { lastAt, lerp, ramp } from "../rig/performer.js";

// Guitar-local centimetres. The gold bridge is at z=9, the nut at z=-length.
// Pitch in the score is sounding MIDI. The bass is tuned down one tone.
const six = { length: 64, tuning: [40, 45, 50, 55, 59, 64] };
const four = { length: 71, tuning: [26, 31, 36, 41] };
export const guitars = { ember: six, frost: six, rhythm: six, brand: six, rime: six, cb: four };
export const fretZ = (length, fret) => 9 - (9 + length) * 2 ** (-fret / 12);
export const stringY = (count, i) => 1.94 - (3.88 * i) / (count - 1);
export const stringX = (length, z) => 4.17 + (0.87 * (z - 9)) / (length + 9);

// A position is the fret under the index finger. Search the four-fret
// stretches on each string, folding the upper harmonics onto their stops.
function grips({ tuning }, notes) {
  const out = [];
  const low = tuning.length === 4 ? 3 : 1;
  const high = 14;
  const pitch = (p) => {
    while (p > tuning.at(-1) + high + 3) p -= 12;
    return p;
  };
  for (let s = 0; s < tuning.length; s++) {
    const fret = pitch(notes[0]) - tuning[s];
    for (let pos = Math.max(low, fret - 3); pos <= Math.min(high, fret); pos++) {
      const fingers = [null, null, null, null];
      fingers[fret - pos] = stringY(tuning.length, s);
      // Chord attacks are 3–4 ms apart. Barre adjacent strings that
      // share a fret, or stop the second note with another finger.
      let missing = notes.length - 1;
      if (notes.length > 1 && s + 1 < tuning.length) {
        const other = pitch(notes[1]) - tuning[s + 1] - pos;
        if (other >= 0 && other <= 3) {
          fingers[other] = stringY(tuning.length, s + (other === fret - pos ? 0.5 : 1));
          missing--;
        }
      }
      const cost = 5 * missing + 0.022 * Math.abs(pos - 6) + 0.015 * Math.abs(fret - pos - 1);
      out.push({ pos, fingers, s, cost });
    }
  }
  return out;
}

// Plan the whole phrase, so the player can choose a different string for
// the same note instead of sliding the entire hand for every pull-off.
export function fingering(meta, id) {
  const spans = meta.noteSpans[id],
    pitches = meta.pitches[id],
    times = [],
    chords = [];
  for (let i = 0; i < pitches.length; i++) {
    const t = spans[2 * i];
    if (!times.length || t - times.at(-1) > 0.02) {
      times.push(t);
      chords.push([]);
    }
    chords.at(-1).push(pitches[i]);
  }
  let prev = [];
  const plan = [];
  for (const [i, notes] of chords.entries()) {
    const choices = grips(
      guitars[id],
      notes.sort((a, b) => a - b),
    );
    if (!choices.length) throw new Error(`No grip for ${id} at ${times[i]}`);
    const quick = 1 - ramp(0.055, 0.27, times[i] - (times[i - 1] ?? -1));
    for (const g of choices) {
      let best = Infinity;
      for (const p of prev) {
        const shift = Math.abs(g.pos - p.pos);
        const cost = p.cost + (0.045 + 0.12 * quick) * shift * shift + 0.12 * shift + 0.055 * Math.abs(g.s - p.s);
        if (cost < best) {
          best = cost;
          g.prev = p;
        }
      }
      if (g.prev) g.cost += best;
    }
    prev = choices;
  }
  let grip = prev.reduce((a, b) => (a.cost <= b.cost ? a : b));
  for (let i = times.length - 1; i >= 0; i--) {
    plan[i] = { pos: grip.pos, fingers: grip.fingers };
    grip = grip.prev;
  }
  return { times, plan };
}

export function playingAt(id, t, { times, plan }, reduced) {
  const i = lastAt(times, t);
  const a = plan[Math.max(0, i)],
    b = plan[i + 1] ?? a;
  const dt = t - (times[i] ?? -10),
    next = (times[i + 1] ?? Infinity) - t;
  const length = guitars[id].length;
  // Anticipate shifts, but don't move a fingertip off a string until the
  // pick has cleared it. A short lift separates consecutive stopped notes.
  const span = dt + next;
  const pos = reduced ? 6 : lerp(a.pos, b.pos, 1 - ramp(0, Math.min(0.14, span), next));
  const fret = -fretZ(length, pos + 1.28);
  const change = 1 - ramp(0, Math.min(0.04, span * 0.72), next);
  const fingers = a.fingers.map((from, k) => {
    const to = b.fingers[k];
    const press = lerp(+(from != null), +(to != null), change) * (1 - 0.76 * Math.sin(Math.PI * change));
    const rest = (1.5 - k) * 0.35;
    const y = lerp(from ?? rest, to ?? rest, change);
    return { z: fretZ(length, pos + k - 0.22), y: reduced ? 0 : y, press: reduced ? +(k === 0) : press };
  });
  const dir = i % 2 ? 1 : -1;
  const pick = reduced ? 0 : dir * 3.05 * Math.sin((Math.PI / 2) * Math.min(1, dt / 0.034, next / 0.034));
  return { fret, fingers, pick };
}
