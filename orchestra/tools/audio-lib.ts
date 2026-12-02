// Shared audio code for the Shrillfarttonic Orchasstra audio track (fit_voices.ts, render.ts).
// One implementation measures both the real stems and the fart renders, so the fingerprints are comparable.
import { readFileSync, existsSync, openSync, readSync, closeSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, SCORE, song } from "./song-paths.ts";
export { ROOT };

const reference = song.score ? join(ROOT, "web/local") : "/home/farrell/scratch/agent-tmp/runtime/task-S3sXQcwj";
export const W = process.env.ORCH_W || reference;
export const SCRATCH = join(W, song.scratch ?? (song.score ? "cant-flush-this-render" : "team-opus-audio"));
export const SR = 44100;
export const form = JSON.parse(readFileSync(join(SCORE, "data/form.json"), "utf8"));
export const PIECE_DUR = Math.max(...form.sections.map((section: { end: number }) => section.end));

(globalThis as any).window = globalThis;
await import(join(ROOT, "web/engine.js"));
export const E: any = (globalThis as any).FartEngine;

export type Note = { t: number; dur: number; midi: number; vel?: number; syl?: string; art?: string; gain?: number; bend?: [number, number][] }; // bend: [position 0..1, semitones] points along the note
export type Member = { id: string; name: string; section: string; range: [number, number] | null; voice: any; stem: string };

const rosterFile = join(SCORE, "data/roster.json"); // a new song's CHIMERA front end can run before its band exists
export const roster: Member[] = existsSync(rosterFile) ? JSON.parse(readFileSync(rosterFile, "utf8")).members : [];
export const byId = (id: string) => roster.find((m) => m.id === id)!;
export function loadPart(id: string): Note[] {
  const p = JSON.parse(readFileSync(join(SCORE, "parts", id + ".json"), "utf8"));
  return (p.notes as Note[]).filter((n) => isFinite(n.t) && isFinite(n.dur) && n.dur > 0).sort((a, b) => a.t - b.t);
}
export function loadVoices(): Record<string, any> {
  const f = join(SCORE, "data/voices.json");
  return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : {};
}

/* ------------------------------------------------------------------ member classes */
// Fixed-duration percussion, as in audition.html (PERC_FIXED): the hit length is the voice's own duration.
export const PERC_FIXED = new Set(["timp", "snare", "bd", "cym", "bells"]);
export const UNPITCHED = new Set(["snare", "bd", "cym"]);
export const CHOKE = new Set(["snare", "bd"]);
export const SQUEAK = +(process.env.ORCH_SQUEAK ?? 1), CLARITY = +(process.env.ORCH_CLARITY ?? 1);
// members whose notes decay (struck): fingerprint adds a decay time and measures just after the hit
export const STRUCK = new Set(["timp", "bells", "pno"]);
export const kind = (id: string) => (UNPITCHED.has(id) ? "unpitched" : STRUCK.has(id) ? "struck" : "sustained");

/* ------------------------------------------------------------------ note -> engine spec */
// Orchestra extension keys in a voice spec (not engine params): swell (s), a pressure ramp from 25 % at
// note-on to full at `swell` s, written into the engine's own pressure automation per note.
const EXT = new Set(["swell", "gain"]);
export function noteSpec(m: Member, voice: any, n: Note, i: number, ioi = Infinity) {
  const pitched = !!m.range;
  const sp: any = {};
  for (const k in voice) if (!EXT.has(k)) sp[k] = voice[k];
  let dur = n.dur;
  if (PERC_FIXED.has(m.id) && voice.duration && n.art !== "roll") dur = voice.duration;
  if (n.art === "roll") { sp.burst = 14; sp.duty = 0.5; }
  // short drums: a hit never runs into the next one (fast figures stay separate hits instead of smearing)
  if (CHOKE.has(m.id) && n.art !== "roll") dur = Math.min(dur, Math.max(0.05, ioi * 0.92));
  sp.duration = E.clamp(dur, 0.05, 10);
  if (pitched) sp.pitch = E.clamp(E.midiHz(n.midi), 20, 2000);
  const S = E.resolveSpec(sp);
  S.v.duration = E.clamp(dur, 0.03, 10);
  if (pitched) S.v.pitch = E.clamp(E.midiHz(n.midi), 20, 4000);
  if (pitched && n.bend) S.auto.pitch = n.bend.map(([x, st]) => [x * S.v.duration, E.clamp(E.midiHz(n.midi + st), 20, 4000)]);
  S.v.seed = (S.v.seed + i * 7919) >>> 0;
  const vel = E.clamp(n.vel ?? 0.8, 0, 1);
  S.pmul = 0.55 + 0.45 * vel;
  S.tail = 0.12;
  if (pitched && !PERC_FIXED.has(m.id)) { S.squeak = SQUEAK; S.clarity = CLARITY; } // clarity: a firmer seal on sustained tones // the stiff-valve regime on high notes (engine.js, "squeak regime")
  const sw = +voice.swell || 0;
  if (sw > 0.004 && !S.auto.pressure) { const P = S.v.pressure; S.auto.pressure = [[0, P * 0.25], [Math.min(sw, S.v.duration * 0.6), P]]; }
  return { S, gain: vel * (n.gain ?? 1) };
}

/* ------------------------------------------------------------------ room (the engine's master reverb, without its limiter) */
export function reverb(x: Float32Array, sr: number, room: number) {
  if (room <= 0.002) return x;
  const N = x.length, sc = sr / 44100;
  const cd = [1116, 1188, 1277, 1356, 1422].map((d) => Math.max(2, Math.round(d * sc))), ad = [556, 441].map((d) => Math.max(2, Math.round(d * sc)));
  const cb = cd.map((d) => new Float32Array(d)), cix = cd.map(() => 0), cf = cd.map(() => 0), ab = ad.map((d) => new Float32Array(d)), aix = [0, 0];
  const fb = 0.72 + 0.2 * room, damp = 0.35, wet = 0.32 * room;
  for (let i = 0; i < N; i++) {
    const inp = x[i] * 0.25; let s = 0;
    for (let c = 0; c < 5; c++) { const buf = cb[c], j = cix[c]; const yv = buf[j]; cf[c] = yv * (1 - damp) + cf[c] * damp; buf[j] = inp + cf[c] * fb; cix[c] = j + 1 >= cd[c] ? 0 : j + 1; s += yv; }
    for (let a = 0; a < 2; a++) { const buf = ab[a], j = aix[a]; const bo = buf[j]; const yv = -s + bo; buf[j] = s + bo * 0.5; aix[a] = j + 1 >= ad[a] ? 0 : j + 1; s = yv; }
    x[i] += wet * s;
  }
  return x;
}
export const VOICE_ROOM = process.env.ORCH_VOICE_ROOM === "1"; // 1 = old behaviour: each voice keeps its own engine room

/* ------------------------------------------------------------------ the shared hall: synthetic stereo IR + FFT convolution */
// A ~1.9 s mid-band RT60 concert hall: 21 ms pre-delay, sparse early reflections that differ left/right, then a
// decorrelated noise tail with a frequency-dependent decay (lows ring longer, highs die early, as air and seats do).
export function hallIR(sr: number, seed = 7) {
  let st = seed >>> 0; const rnd = () => ((st = (st * 1664525 + 1013904223) >>> 0) / 4294967296);
  const gauss = () => { let u = 0; for (let k = 0; k < 6; k++) u += rnd(); return u - 3; };
  const len = Math.round(3.4 * sr), pre = Math.round(0.021 * sr), out: Float32Array[] = [];
  for (let ch = 0; ch < 2; ch++) {
    const h = new Float32Array(len);
    for (let k = 0; k < 16; k++) { // early reflections, 6–85 ms after the pre-delay
      const t = 0.006 + 0.079 * Math.pow(rnd(), 0.8), i = pre + Math.round(t * sr);
      h[i] += (rnd() < 0.5 ? -1 : 1) * 0.55 * Math.exp(-t / 0.05) * (0.6 + 0.4 * rnd());
    }
    const RT = [2.3, 1.9, 1.05], lpA = 1 - Math.exp(-2 * Math.PI * 320 / sr), hpA = 1 - Math.exp(-2 * Math.PI * 4200 / sr);
    let lp = 0, lp2 = 0; const t0 = pre + Math.round(0.012 * sr);
    for (let i = t0; i < len; i++) {
      const t = (i - t0) / sr, n = gauss(); lp += lpA * (n - lp); lp2 += hpA * (n - lp2);
      const lo = lp, hi = n - lp2, mid = n - lo - hi;
      const env = (r: number) => Math.exp(-6.9078 * t / r);
      const build = Math.min(1, t / 0.06); // diffusion builds up over the first 60 ms
      const fadeOut = i > len - sr * 0.3 ? (len - i) / (sr * 0.3) : 1;
      h[i] += 0.11 * build * fadeOut * (lo * env(RT[0]) + mid * env(RT[1]) + hi * env(RT[2]));
    }
    let e = 0; for (let i = 0; i < len; i++) e += h[i] * h[i]; const g = 1 / Math.sqrt(e); for (let i = 0; i < len; i++) h[i] *= g;
    out.push(h);
  }
  return out;
}
function fft(re: Float64Array, im: Float64Array, inv: boolean) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (inv ? 2 : -2) * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) { const p = i + k, q = p + len / 2, xr = re[q] * cr - im[q] * ci, xi = re[q] * ci + im[q] * cr;
        re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
  }
  if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
/** Overlap-add convolution of x with h; returns a buffer of x.length (the tail past the end is dropped). */
export function convolve(x: Float32Array, h: Float32Array) {
  let F = 1; while (F < h.length * 2) F <<= 1; const B = F - h.length + 1, y = new Float32Array(x.length);
  const Hr = new Float64Array(F), Hi = new Float64Array(F); Hr.set(h); fft(Hr, Hi, false);
  const re = new Float64Array(F), im = new Float64Array(F);
  for (let s = 0; s < x.length; s += B) {
    re.fill(0); im.fill(0); for (let i = 0; i < B && s + i < x.length; i++) re[i] = x[s + i];
    fft(re, im, false);
    for (let k = 0; k < F; k++) { const a = re[k] * Hr[k] - im[k] * Hi[k]; im[k] = re[k] * Hi[k] + im[k] * Hr[k]; re[k] = a; }
    fft(re, im, true);
    for (let i = 0; i < F && s + i < y.length; i++) y[s + i] += re[i];
  }
  return y;
}
export const roomOf = (voice: any) => E.resolveSpec(voice).v.room * 0.6; // as audition.html's mix()

/* ------------------------------------------------------------------ render a whole part (or a window of it) */
export type Trace = { B: number; n: number; ap: Float32Array; P: Float32Array; flow: Float32Array; f0: Float32Array; level: Float32Array };
export function renderPart(m: Member, voice: any, notes: Note[], t0: number, t1: number, withTrace = false, idxOf?: (k: number) => number) {
  const N = Math.ceil((t1 - t0) * SR), out = new Float32Array(N), B = 256, nb = Math.ceil(N / B);
  const T: Trace | null = withTrace ? { B, n: nb, ap: new Float32Array(nb), P: new Float32Array(nb), flow: new Float32Array(nb), f0: new Float32Array(nb), level: new Float32Array(nb) } : null;
  const Wt = withTrace ? new Float32Array(nb) : null;
  notes.forEach((n, k) => {
    if (n.t > t1 || n.t + Math.max(n.dur, 0.6) + 0.5 < t0) return;
    const { S, gain: g } = noteSpec(m, voice, n, idxOf ? idxOf(k) : k, notes[k + 1] ? notes[k + 1].t - n.t : Infinity);
    const r = E.synthVoice(S, SR), b: Float32Array = r.buf;
    const off = Math.round((n.t - t0) * SR);
    for (let j = Math.max(0, -off); j < b.length && off + j < N; j++) out[off + j] += b[j] * g;
    if (T && Wt) {
      const tr = r.trace;
      for (let q = 0; q < tr.n; q++) {
        const bi = Math.floor((off + q * B) / B); if (bi < 0 || bi >= nb) continue;
        const w = tr.level[q] * g + 1e-4 * tr.flow[q];
        if (w > Wt[bi]) { Wt[bi] = w; T.ap[bi] = tr.ap[q]; T.P[bi] = tr.P[q] * (0.4 + 0.6 * g); T.flow[bi] = tr.flow[q] * g; T.f0[bi] = tr.f0[q]; T.level[bi] = tr.level[q] * g; }
      }
    }
  });
  if (VOICE_ROOM) reverb(out, SR, roomOf(voice)); // the performance renders dry; the shared hall (hall()) goes on in the mix
  return { buf: out, trace: T };
}

/* ------------------------------------------------------------------ WAV I/O */
export function wavInfo(path: string) {
  const fd = openSync(path, "r"); const h = Buffer.alloc(4096); readSync(fd, h, 0, 4096, 0); closeSync(fd);
  let p = 12, fmt = 0, ch = 0, sr = 0, bits = 0, dataOff = 0, dataLen = 0;
  while (p < 4088) {
    const id = h.toString("ascii", p, p + 4), len = h.readUInt32LE(p + 4);
    if (id === "fmt ") { fmt = h.readUInt16LE(p + 8); ch = h.readUInt16LE(p + 10); sr = h.readUInt32LE(p + 12); bits = h.readUInt16LE(p + 22); if (fmt === 0xfffe) fmt = h.readUInt16LE(p + 32); }
    if (id === "data") { dataOff = p + 8; dataLen = len; break; }
    p += 8 + len + (len & 1);
  }
  if (!dataOff) throw new Error("no data chunk in " + path);
  return { fmt, ch, sr, bits, dataOff, dataLen, frames: Math.floor(dataLen / (ch * bits / 8)) };
}
/** mono (channel mean) samples of [t0, t1) seconds */
export function readWavMono(path: string, t0: number, t1: number): Float32Array {
  const I = wavInfo(path), bpf = I.ch * I.bits / 8;
  const f0 = Math.max(0, Math.round(t0 * I.sr)), f1 = Math.min(I.frames, Math.round(t1 * I.sr));
  const n = Math.max(0, f1 - f0), out = new Float32Array(Math.max(0, Math.round((t1 - t0) * I.sr)));
  if (!n) return out;
  const buf = Buffer.alloc(n * bpf), fd = openSync(path, "r"); readSync(fd, buf, 0, n * bpf, I.dataOff + f0 * bpf); closeSync(fd);
  const lead = f0 - Math.round(t0 * I.sr);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let c = 0; c < I.ch; c++) { const o = i * bpf + c * I.bits / 8; s += I.fmt === 3 ? buf.readFloatLE(o) : I.bits === 16 ? buf.readInt16LE(o) / 32768 : buf.readInt32LE(o) / 2147483648; }
    if (lead + i < out.length) out[lead + i] = s / I.ch;
  }
  return out;
}
export function writeWav(path: string, chans: Float32Array[], sr = SR) {
  const ch = chans.length, n = chans[0].length, data = Buffer.alloc(n * ch * 4), h = Buffer.alloc(44);
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) data.writeFloatLE(chans[c][i], (i * ch + c) * 4);
  h.write("RIFF", 0); h.writeUInt32LE(36 + data.length, 4); h.write("WAVE", 8); h.write("fmt ", 12); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(3, 20); h.writeUInt16LE(ch, 22); h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * ch * 4, 28); h.writeUInt16LE(ch * 4, 32); h.writeUInt16LE(32, 34);
  h.write("data", 36); h.writeUInt32LE(data.length, 40);
  writeFileSync(path, Buffer.concat([h, data]));
}

/* ------------------------------------------------------------------ FFT */
function fftInPlace(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) { const a = i + k, b = a + len / 2; const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
  }
}
/** mean power spectrum of x[a:b] with Hann frames of size Nfft (one zero-padded frame if the region is shorter) */
export function powerSpec(x: Float32Array, a: number, b: number, Nfft: number) {
  a = Math.max(0, a); b = Math.min(x.length, b);
  const P = new Float64Array(Nfft / 2 + 1), re = new Float64Array(Nfft), im = new Float64Array(Nfft);
  const L = Math.min(Nfft, b - a), hop = Math.max(1, Math.floor(L / 2));
  let frames = 0;
  for (let s = a; s + L <= b || frames === 0; s += hop) {
    re.fill(0); im.fill(0);
    for (let i = 0; i < L; i++) re[i] = (x[s + i] || 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * (i + 0.5) / L));
    fftInPlace(re, im);
    for (let k = 0; k <= Nfft / 2; k++) P[k] += re[k] * re[k] + im[k] * im[k];
    frames++; if (s + hop + L > b) break;
  }
  for (let k = 0; k < P.length; k++) P[k] /= frames;
  return P;
}
const bandSum = (P: Float64Array, df: number, lo: number, hi: number) => { let s = 0; const a = Math.max(0, Math.ceil(lo / df)), b = Math.min(P.length - 1, Math.floor(hi / df)); for (let k = a; k <= b; k++) s += P[k]; return s; };
const db = (x: number) => 10 * Math.log10(Math.max(x, 1e-20));

/* ------------------------------------------------------------------ envelope features */
function envelope(x: Float32Array, a: number, b: number, win: number) {
  const out: number[] = [];
  for (let s = Math.max(0, a); s + win <= Math.min(x.length, b); s += win) { let e = 0; for (let i = 0; i < win; i++) e += x[s + i] * x[s + i]; out.push(Math.sqrt(e / win)); }
  return out;
}
/** attack: 10 %→90 % rise time of the 5 ms RMS envelope near the onset (s); decay: time from the peak to −12 dB (s) */
export function attackDecay(x: Float32Array, off: number, dur: number, decayMax: number) {
  const win = Math.round(0.005 * SR), pre = Math.round(0.05 * SR);
  const env = envelope(x, off - pre, off + Math.round((Math.min(dur, 0.5) + decayMax) * SR), win);
  const o = Math.floor(pre / win), lim = o + Math.max(4, Math.round(Math.min(dur, 0.4) * SR / win));
  let base = Infinity; for (let i = 0; i <= o + 2 && i < env.length; i++) base = Math.min(base, env[i]);
  let pk = 0, pi = o; for (let i = o; i < Math.min(lim, env.length); i++) if (env[i] > pk) { pk = env[i]; pi = i; }
  if (!(pk > base)) return { attack: 0.003, decay: 0.02, peak: pk };
  let i10 = -1, i90 = -1;
  for (let i = Math.max(0, o - 4); i <= pi; i++) { const v = (env[i] - base) / (pk - base); if (i10 < 0 && v >= 0.1) i10 = i; if (i90 < 0 && v >= 0.9) { i90 = i; break; } }
  const attack = E.clamp(((i90 < 0 ? pi : i90) - Math.max(0, i10)) * 0.005, 0.003, 0.4);
  let di = env.length - 1; for (let i = pi; i < env.length; i++) if (env[i] < pk * 0.251) { di = i; break; }
  return { attack, decay: E.clamp((di - pi) * 0.005, 0.02, decayMax), peak: pk };
}

/* ------------------------------------------------------------------ fingerprints */
export type FP = { H?: number[]; A?: number[]; G?: number[]; air?: number; nhr?: number; cent?: number; attack: number; decay?: number; bands?: number[]; energy: number; sal?: number; f0?: number; kmax?: number };
/** which harmonics / inter-harmonic gaps of a note are free of other notes' partials (from the score) */
export type Mask = { hk: boolean[]; gk: boolean[] };
export const PERC_BANDS = [30, 80, 200, 500, 1200, 3000, 7000, 15000];
export const PERC_WIN: Record<string, number> = { snare: 0.3, bd: 0.2, cym: 0.6 }; // snare 0.3 s: the fit must hear the whole hit, not just its attack
export const harmCount = (f0: number) => Math.max(3, Math.min(10, Math.floor(15000 / f0)));

/** x: signal, off: note-on sample, n: the note, id: member id */
export function fingerprint(x: Float32Array, off: number, n: Note, id: string): FP {
  const k = kind(id);
  if (k === "unpitched") {
    const Wn = PERC_WIN[id] || 0.2, Nfft = 4096, P = powerSpec(x, off, off + Math.round(Wn * SR), Nfft), df = SR / Nfft;
    const e = PERC_BANDS.slice(0, -1).map((lo, i) => bandSum(P, df, lo, PERC_BANDS[i + 1]));
    const tot = e.reduce((a, b) => a + b, 0) + 1e-20;
    let num = 0, den = 0; for (let q = 1; q < P.length; q++) { const f = q * df; if (f < 30 || f > 15000) continue; num += f * P[q]; den += P[q]; }
    const ad = attackDecay(x, off, Wn, id === "cym" ? 2.5 : 0.8);
    return { bands: e.map((v) => Math.max(-40, db(v / tot))), cent: Math.log2(num / (den + 1e-20) / 100), attack: ad.attack, decay: ad.decay, energy: db(tot) };
  }
  const f0 = E.midiHz(n.midi);
  const struck = k === "struck";
  const dur = n.dur;
  const [a, b] = analysisRegion(off, n, id);
  const Nfft = f0 < 60 ? 16384 : f0 < 140 ? 8192 : 4096;
  const P = powerSpec(x, a, b, Nfft), df = SR / Nfft;
  const kmax = harmCount(f0);
  const hw = Math.max(df * 1.5, 0.25 * f0);
  const A: number[] = [], G: number[] = []; let hs = 0;
  for (let q = 1; q <= kmax; q++) { const v = bandSum(P, df, q * f0 - hw, q * f0 + hw); A.push(v); hs += v; }
  // gap g lies between harmonic g and g+1 (g = 0: between 0.5 f0 and the first harmonic)
  for (let g = 0; g < kmax; g++) G.push(bandSum(P, df, g === 0 ? 0.5 * f0 : g * f0 + hw, (g + 1) * f0 - hw) / Math.max(1, ((g === 0 ? 0.5 * f0 - hw : f0 - 2 * hw)) / df));
  const air = bandSum(P, df, (kmax + 0.5) * f0, 16000);
  const all = bandSum(P, df, 0.5 * f0, (kmax + 0.5) * f0);
  const mx = Math.max(...A, 1e-20);
  // pitch salience: harmonic comb at f0 vs a semitone either side (used to verify the transcribed pitch in the stem)
  const comb = (f: number) => { let s = 0; for (let q = 1; q <= Math.min(6, kmax); q++) { const w = Math.max(df * 1.01, 0.02 * q * f); s += bandSum(P, df, q * f - w, q * f + w); } return s; };
  const sal = db(comb(f0)) - db(Math.max(comb(f0 * 1.0595), comb(f0 / 1.0595)));
  const ad = attackDecay(x, off, dur, struck ? 2.0 : 0.6);
  return { H: A.map((v) => Math.max(-50, db(v / mx))), A, G: G.map((v, g) => v), air: db(air) - db(hs), nhr: db(Math.max(all - hs, 1e-20)) - db(hs), attack: ad.attack, decay: struck ? ad.decay : undefined, energy: db(all), sal, f0, kmax };
}
export function analysisRegion(off: number, n: Note, id: string): [number, number] {
  const struck = kind(id) === "struck", dur = n.dur;
  const a = off + Math.round(SR * (struck ? 0.012 : Math.min(0.06, 0.25 * dur)));
  let b = off + Math.round(SR * (struck ? Math.min(0.3, Math.max(dur, 0.25)) : dur * 0.9));
  if (b - a < 2048) b = a + 2048;
  return [a, b];
}
/** mask the harmonics and gaps of note n that other sounding notes' partials (f0s in Hz) fall on */
export function collisionMask(n: Note, otherF0: number[]): Mask {
  const f0 = E.midiHz(n.midi), kmax = harmCount(f0), hw = 0.25 * f0;
  const hk = Array(kmax).fill(true), gk = Array(kmax).fill(true);
  for (const fo of otherF0) for (let j = 1; j * fo < (kmax + 0.6) * f0 && j <= 8; j++) {
    const f = j * fo;
    const kk = Math.round(f / f0);
    if (kk >= 1 && kk <= kmax && Math.abs(f - kk * f0) < hw + 0.04 * f0) hk[kk - 1] = false;
    const g = Math.floor(f / f0); // f between harmonic g and g+1
    if (g >= 0 && g < kmax && f > (g === 0 ? 0.5 * f0 : g * f0 + hw * 0.6) && f < (g + 1) * f0 - hw * 0.6) gk[g] = false;
  }
  return { hk, gk };
}

/** fingerprint distance a (reference) vs b (candidate); components normalised so 1 ≈ a clearly audible difference */
export function fpDist(a: FP, b: FP, mask?: Mask) {
  const c: Record<string, number> = {};
  const cap = (x: number) => Math.min(3, x);
  let cleanFrac = 1;
  if (a.A && b.A) {
    const K = Math.min(a.A.length, b.A.length);
    let ks = Array.from({ length: K }, (_, i) => i).filter((i) => !mask || mask.hk[i]);
    if (ks.length < 3) ks = Array.from({ length: K }, (_, i) => i); // too few clean harmonics: use all (contaminated)
    cleanFrac = ks.length / K;
    const dd = ks.map((i) => Math.max(-50, db(a.A![i])) - Math.max(-50, db(b.A![i])));
    // shape only: remove the mean level offset, and floor each side at 45 dB under its strongest clean harmonic
    const ma = Math.max(...ks.map((i) => db(a.A![i]))), mb = Math.max(...ks.map((i) => db(b.A![i])));
    const va = ks.map((i) => Math.max(ma - 45, db(a.A![i])) - ma), vb = ks.map((i) => Math.max(mb - 45, db(b.A![i])) - mb);
    const diff = va.map((v, j) => v - vb[j]), mu = diff.reduce((s, v) => s + v, 0) / diff.length;
    c.harm = cap(Math.sqrt(diff.reduce((s, v) => s + (v - mu) ** 2, 0) / diff.length) / 6);
    void dd;
    // noise: mean clean-gap density vs mean clean-harmonic power; the stem figure is an upper bound (bleed only adds noise)
    const gs = Array.from({ length: K }, (_, i) => i).filter((i) => !mask || mask.gk[i]);
    if (gs.length >= 2) { // no clean gaps: the stem's noise figure would measure the other parts, so skip it
      const nh = (f: FP) => db(gs.reduce((s, i) => s + f.G![i], 0) / gs.length) - db(ks.reduce((s, i) => s + f.A![i], 0) / ks.length);
      const dn = nh(b) - nh(a);
      c.noise = cap((dn > 0 ? dn : -0.5 * dn) / 6);
    }
    // air above the 10th harmonic: only penalise the fart for being buzzier than the stem
    if (a.air != null && b.air != null) c.air = cap(Math.max(0, b.air - a.air) / 8);
  }
  if (a.bands && b.bands) { let s = 0; for (let i = 0; i < a.bands.length; i++) s += (a.bands[i] - b.bands[i]) ** 2; c.bands = cap(Math.sqrt(s / a.bands.length) / 6); }
  if (a.cent != null && b.cent != null) c.cent = cap(Math.abs(a.cent - b.cent) / 0.5);
  c.attack = cap(Math.abs(Math.log2(a.attack / b.attack)) / 2);
  if (a.decay != null && b.decay != null) c.decay = cap(Math.abs(Math.log2(a.decay / b.decay)) / 1.5);
  const Wt: Record<string, number> = { harm: 2 * (0.5 + 0.5 * cleanFrac), bands: 2, noise: 0.75, air: 0.5, cent: 1, attack: 0.5, decay: 1 };
  let s = 0, w = 0; for (const k in c) { s += Wt[k] * c[k]; w += Wt[k]; }
  return { d: s / w, c };
}
export function meanDist(A: FP[], B: FP[], masks?: (Mask | undefined)[]) {
  const per = A.map((a, i) => fpDist(a, B[i], masks?.[i]));
  const d = per.reduce((s, p) => s + p.d, 0) / per.length;
  const comp: Record<string, number> = {};
  for (const p of per) for (const k in p.c) comp[k] = (comp[k] || 0) + p.c[k] / per.length;
  return { d, comp };
}
/** mean fingerprint (for reporting): average of each field */
export function meanFP(F: FP[]) {
  const avg = (sel: (f: FP) => number | undefined) => { const v = F.map(sel).filter((x) => x != null && isFinite(x as number)) as number[]; return v.length ? +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(3) : undefined; };
  const vec = (sel: (f: FP) => number[] | undefined) => { const v = F.map(sel).filter(Boolean) as number[][]; if (!v.length) return undefined; const K = Math.min(...v.map((x) => x.length)); return Array.from({ length: K }, (_, i) => +(v.reduce((s, x) => s + x[i], 0) / v.length).toFixed(1)); };
  return { H: vec((f) => f.H), bands: vec((f) => f.bands), nhr: avg((f) => f.nhr), air: avg((f) => f.air), cent: avg((f) => f.cent), attack: avg((f) => f.attack), decay: avg((f) => f.decay) };
}

/* ------------------------------------------------------------------ pitch check (YIN, search ±1.2 octaves around the target) */
export function yinF0(x: Float32Array, a: number, b: number, target: number) {
  const tauMin = Math.max(2, Math.floor(SR / (target * 2.3))), tauMax = Math.ceil(SR / (target / 2.3));
  const Wn = Math.max(1024, Math.min(4096, Math.round(2.2 * SR / target)));
  const ests: number[] = [];
  const d = new Float64Array(tauMax + 2);
  for (let s = a; s + Wn + tauMax < Math.min(b + tauMax, x.length) && ests.length < 4; s += Math.max(Wn, Math.floor((b - a) / 4))) {
    d.fill(0);
    for (let tau = 1; tau <= tauMax; tau++) { let acc = 0; for (let i = 0; i < Wn; i++) { const v = x[s + i] - x[s + i + tau]; acc += v * v; } d[tau] = acc; }
    let run = 0, best = -1, bestV = Infinity;
    const cm = new Float64Array(tauMax + 1); cm[0] = 1;
    for (let tau = 1; tau <= tauMax; tau++) { run += d[tau]; cm[tau] = d[tau] * tau / (run || 1); }
    for (let tau = tauMin; tau < tauMax; tau++) { if (cm[tau] < 0.2 && cm[tau] <= cm[tau + 1] && cm[tau] <= cm[tau - 1]) { best = tau; break; } if (cm[tau] < bestV) { bestV = cm[tau]; best = tau; } }
    if (best <= 1 || best >= tauMax) continue;
    const y0 = cm[best - 1], y1 = cm[best], y2 = cm[best + 1], den = y0 - 2 * y1 + y2;
    const tb = best + (Math.abs(den) > 1e-12 ? 0.5 * (y0 - y2) / den : 0);
    ests.push(SR / tb);
  }
  if (!ests.length) return 0;
  ests.sort((p, q) => p - q); return ests[ests.length >> 1];
}
export const cents = (f: number, ref: number) => (f > 0 ? 1200 * Math.log2(f / ref) : NaN);

/* ------------------------------------------------------------------ loudness (ITU-R BS.1770 K-weighting, gated integrated) */
function biquad(b: number[], a: number[]) { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; return (x: number) => { const y = b[0] * x + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; }; }
export function kWeight(x: Float32Array, sr = SR) {
  let G = 4.0, Q = 0.7071752, fc = 1681.974450955533, A = Math.pow(10, G / 40), w = 2 * Math.PI * fc / sr, al = Math.sin(w) / (2 * Q), c = Math.cos(w), sA = Math.sqrt(A);
  let a0 = (A + 1) - (A - 1) * c + 2 * sA * al;
  const shelf = biquad([A * ((A + 1) + (A - 1) * c + 2 * sA * al) / a0, -2 * A * ((A - 1) + (A + 1) * c) / a0, A * ((A + 1) + (A - 1) * c - 2 * sA * al) / a0], [1, 2 * ((A - 1) - (A + 1) * c) / a0, ((A + 1) - (A - 1) * c - 2 * sA * al) / a0]);
  fc = 38.13547087602444; Q = 0.5003270373238773; w = 2 * Math.PI * fc / sr; al = Math.sin(w) / (2 * Q); c = Math.cos(w); a0 = 1 + al;
  const hpf = biquad([(1 + c) / 2 / a0, -(1 + c) / a0, (1 + c) / 2 / a0], [1, -2 * c / a0, (1 - al) / a0]);
  const y = new Float32Array(x.length); for (let i = 0; i < x.length; i++) y[i] = hpf(shelf(x[i])); return y;
}
/** integrated loudness (LUFS) of 1–2 channels */
export function lufs(chans: Float32Array[], sr = SR) {
  const kw = chans.map((c) => kWeight(c, sr)), blk = Math.round(0.4 * sr), hop = Math.round(0.1 * sr), n = chans[0].length;
  const z: number[] = [];
  for (let s = 0; s + blk <= n; s += hop) { let e = 0; for (const k of kw) { let a = 0; for (let i = s; i < s + blk; i++) a += k[i] * k[i]; e += a / blk; } z.push(e); }
  const L = (e: number) => -0.691 + 10 * Math.log10(e + 1e-20);
  const g1 = z.filter((e) => L(e) > -70); if (!g1.length) return -70;
  const rel = L(g1.reduce((a, b) => a + b, 0) / g1.length) - 10;
  const g2 = g1.filter((e) => L(e) > rel);
  return L(g2.reduce((a, b) => a + b, 0) / g2.length);
}
/** K-weighted mean-square energy per frame (for level regression) */
export function frameEnergy(x: Float32Array, hopS: number, sr = SR) {
  const k = kWeight(x, sr), hop = Math.round(hopS * sr), nf = Math.floor(x.length / hop), out = new Float64Array(nf);
  for (let f = 0; f < nf; f++) { let a = 0; for (let i = f * hop; i < (f + 1) * hop; i++) a += k[i] * k[i]; out[f] = a / hop; }
  return out;
}
