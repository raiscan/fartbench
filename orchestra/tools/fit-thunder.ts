#!/usr/bin/env bun
/**
 * Fit Thunderstruck's 10 FartBench voices and per-stem mix gains against resampled 44.1 kHz private stems.
 *
 * Generalized copy of orchestra/tools/fit_voices.ts + render.ts (--stage levels) that does not require
 * One-Winged Angel reference data or form.json (owned by the sibling vocal/stage agent).
 *
 * Usage:
 *   bun orchestra/tools/fit-thunder.ts --stems44k /path/to/stems44k --work /path/to/band [--jobs 4] [--only id,id] [--levels-only]
 */
import { existsSync, mkdirSync, openSync, readFileSync, readSync, closeSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const SCORE = join(ROOT, "songs/thunderstruck");
const SR = 44100;

(globalThis as any).window = globalThis;
await import(join(ROOT, "web/engine.js"));
const E: any = (globalThis as any).FartEngine;

type Note = { t: number; dur: number; midi: number | null; vel?: number; art?: string };
type Member = { id: string; name: string; section: string; range: [number, number] | null; voice: any; stem: string };
type FP = { H?: number[]; A?: number[]; G?: number[]; air?: number; nhr?: number; cent?: number; attack: number; decay?: number; bands?: number[]; energy: number; sal?: number; f0?: number; kmax?: number };
type Mask = { hk: boolean[]; gk: boolean[] };
type Sel = { n: Note; idx: number; conflict: number; fp: FP; mask?: Mask };

const args = process.argv.slice(2);
const arg = (k: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const STEMS44K = arg("--stems44k");
const WORK = arg("--work");
if (!STEMS44K || !WORK) {
  console.error("Usage: bun orchestra/tools/fit-thunder.ts --stems44k DIR --work DIR [--jobs 4] [--only id,id] [--levels-only]");
  process.exit(2);
}
const FITDIR = join(WORK, "fit");
mkdirSync(FITDIR, { recursive: true });
const STEM = (s: string) => join(STEMS44K, s + ".wav");

const roster: Member[] = JSON.parse(readFileSync(join(SCORE, "data/roster.json"), "utf8")).members;
const byId = (id: string) => roster.find((m) => m.id === id)!;
function loadPart(id: string): Note[] {
  const p = JSON.parse(readFileSync(join(SCORE, "parts", id + ".json"), "utf8"));
  return (p.notes as Note[]).filter((n) => isFinite(n.t) && isFinite(n.dur) && n.dur > 0).sort((a, b) => a.t - b.t);
}
function loadVoices(): Record<string, any> {
  const f = join(SCORE, "data/voices.json");
  return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : {};
}

const PERC_FIXED = new Set(["timp", "snare", "bd", "cym", "bells"]);
const UNPITCHED = new Set(["snare", "bd", "cym"]);
const CHOKE = new Set(["snare", "bd"]);
const STRUCK = new Set(["timp", "bells", "pno"]);
const kind = (id: string) => (UNPITCHED.has(id) ? "unpitched" : STRUCK.has(id) ? "struck" : "sustained");
const PERC_BANDS = [30, 80, 200, 500, 1200, 3000, 7000, 15000];
const PERC_WIN: Record<string, number> = { snare: 0.3, bd: 0.2, cym: 0.45 };
const harmCount = (f0: number) => Math.max(3, Math.min(10, Math.floor(15000 / f0)));
const TAU = 0.25;
const MAX_NOTES = 10;

const EXT = new Set(["swell", "gain"]);
function noteSpec(m: Member, voice: any, n: Note, i: number, ioi = Infinity) {
  const pitched = !!m.range;
  const sp: any = {};
  for (const k in voice) if (!EXT.has(k)) sp[k] = voice[k];
  let dur = n.dur;
  if (PERC_FIXED.has(m.id) && voice.duration && n.art !== "roll") dur = voice.duration;
  if (CHOKE.has(m.id) && n.art !== "roll") dur = Math.min(dur, Math.max(0.05, ioi * 0.92));
  sp.duration = E.clamp(dur, 0.05, 10);
  if (pitched) sp.pitch = E.clamp(E.midiHz(n.midi!), 20, 2000);
  const S = E.resolveSpec(sp);
  S.v.duration = E.clamp(dur, 0.03, 10);
  if (pitched) S.v.pitch = E.clamp(E.midiHz(n.midi!), 20, 4000);
  S.v.seed = (S.v.seed + i * 7919) >>> 0;
  const vel = E.clamp(n.vel ?? 0.8, 0, 1);
  S.pmul = 0.55 + 0.45 * vel;
  S.tail = 0.12;
  if (pitched && !PERC_FIXED.has(m.id)) { S.squeak = 1; S.clarity = 1; }
  const sw = +voice.swell || 0;
  if (sw > 0.004 && !S.auto.pressure) {
    const P = S.v.pressure;
    S.auto.pressure = [[0, P * 0.25], [Math.min(sw, S.v.duration * 0.6), P]];
  }
  return { S, gain: vel };
}

function renderPart(m: Member, voice: any, notes: Note[], t0: number, t1: number, idxOf?: (k: number) => number) {
  const N = Math.ceil((t1 - t0) * SR), out = new Float32Array(N);
  notes.forEach((n, k) => {
    if (n.t > t1 || n.t + Math.max(n.dur, 0.6) + 0.5 < t0) return;
    const { S, gain: g } = noteSpec(m, voice, n, idxOf ? idxOf(k) : k, notes[k + 1] ? notes[k + 1].t - n.t : Infinity);
    const b: Float32Array = E.synthVoice(S, SR).buf;
    const off = Math.round((n.t - t0) * SR);
    for (let j = Math.max(0, -off); j < b.length && off + j < N; j++) out[off + j] += b[j] * g;
  });
  return { buf: out };
}

function wavInfo(path: string) {
  const fd = openSync(path, "r"); const h = Buffer.alloc(4096); readSync(fd, h, 0, 4096, 0); closeSync(fd);
  let p = 12, fmt = 0, ch = 0, sr = 0, bits = 0, dataOff = 0, dataLen = 0;
  while (p < 4088) {
    const id = h.toString("ascii", p, p + 4), len = h.readUInt32LE(p + 4);
    if (id === "fmt ") { fmt = h.readUInt16LE(p + 8); ch = h.readUInt16LE(p + 10); sr = h.readUInt32LE(p + 12); bits = h.readUInt16LE(p + 22); if (fmt === 0xfffe) fmt = h.readUInt16LE(p + 32); }
    if (id === "data") { dataOff = p + 8; dataLen = len; break; }
    p += 8 + len + (len & 1);
  }
  if (!dataOff) throw new Error("no data chunk in " + path);
  if (sr !== SR) throw new Error(`Expected ${SR} Hz WAV in stems44k: ${path} (got ${sr})`);
  return { fmt, ch, sr, bits, dataOff, dataLen, frames: Math.floor(dataLen / (ch * bits / 8)) };
}

function readWavMono(path: string, t0: number, t1: number): Float32Array {
  const I = wavInfo(path), bpf = I.ch * I.bits / 8;
  const f0 = Math.max(0, Math.round(t0 * I.sr)), f1 = Math.min(I.frames, Math.round(t1 * I.sr));
  const n = Math.max(0, f1 - f0), out = new Float32Array(Math.max(0, Math.round((t1 - t0) * I.sr)));
  if (!n) return out;
  const buf = Buffer.alloc(n * bpf), fd = openSync(path, "r"); readSync(fd, buf, 0, n * bpf, I.dataOff + f0 * bpf); closeSync(fd);
  const lead = f0 - Math.round(t0 * I.sr);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let c = 0; c < I.ch; c++) {
      const o = i * bpf + c * I.bits / 8;
      s += I.fmt === 3 ? buf.readFloatLE(o) : I.bits === 16 ? buf.readInt16LE(o) / 32768 : buf.readInt32LE(o) / 2147483648;
    }
    if (lead + i < out.length) out[lead + i] = s / I.ch;
  }
  return out;
}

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

function powerSpec(x: Float32Array, a: number, b: number, Nfft: number) {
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

function envelope(x: Float32Array, a: number, b: number, win: number) {
  const out: number[] = [];
  for (let s = Math.max(0, a); s + win <= Math.min(x.length, b); s += win) { let e = 0; for (let i = 0; i < win; i++) e += x[s + i] * x[s + i]; out.push(Math.sqrt(e / win)); }
  return out;
}
function attackDecay(x: Float32Array, off: number, dur: number, decayMax: number) {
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

function analysisRegion(off: number, n: Note, id: string): [number, number] {
  const struck = kind(id) === "struck", dur = n.dur;
  const a = off + Math.round(SR * (struck ? 0.012 : Math.min(0.04, 0.2 * dur)));
  let b = off + Math.round(SR * (struck ? Math.min(0.3, Math.max(dur, 0.25)) : dur * 0.9));
  if (b - a < 2048) b = a + 2048;
  return [a, b];
}

function fingerprint(x: Float32Array, off: number, n: Note, id: string): FP {
  const k = kind(id);
  if (k === "unpitched") {
    const Wn = PERC_WIN[id] || 0.2, Nfft = 4096, P = powerSpec(x, off, off + Math.round(Wn * SR), Nfft), df = SR / Nfft;
    const e = PERC_BANDS.slice(0, -1).map((lo, i) => bandSum(P, df, lo, PERC_BANDS[i + 1]));
    const tot = e.reduce((a, b) => a + b, 0) + 1e-20;
    let num = 0, den = 0; for (let q = 1; q < P.length; q++) { const f = q * df; if (f < 30 || f > 15000) continue; num += f * P[q]; den += P[q]; }
    const ad = attackDecay(x, off, Wn, id === "cym" ? 2.0 : 0.8);
    return { bands: e.map((v) => Math.max(-40, db(v / tot))), cent: Math.log2(num / (den + 1e-20) / 100), attack: ad.attack, decay: ad.decay, energy: db(tot) };
  }
  const f0 = E.midiHz(n.midi!), struck = k === "struck", dur = n.dur;
  const [a, b] = analysisRegion(off, n, id);
  const Nfft = f0 < 60 ? 16384 : f0 < 140 ? 8192 : 4096;
  const P = powerSpec(x, a, b, Nfft), df = SR / Nfft, kmax = harmCount(f0), hw = Math.max(df * 1.5, 0.25 * f0);
  const A: number[] = [], G: number[] = []; let hs = 0;
  for (let q = 1; q <= kmax; q++) { const v = bandSum(P, df, q * f0 - hw, q * f0 + hw); A.push(v); hs += v; }
  for (let g = 0; g < kmax; g++) G.push(bandSum(P, df, g === 0 ? 0.5 * f0 : g * f0 + hw, (g + 1) * f0 - hw) / Math.max(1, ((g === 0 ? 0.5 * f0 - hw : f0 - 2 * hw)) / df));
  const air = bandSum(P, df, (kmax + 0.5) * f0, 16000);
  const all = bandSum(P, df, 0.5 * f0, (kmax + 0.5) * f0);
  const mx = Math.max(...A, 1e-20);
  const comb = (f: number) => { let s = 0; for (let q = 1; q <= Math.min(6, kmax); q++) { const w = Math.max(df * 1.01, 0.02 * q * f); s += bandSum(P, df, q * f - w, q * f + w); } return s; };
  const sal = db(comb(f0)) - db(Math.max(comb(f0 * 1.0595), comb(f0 / 1.0595)));
  const ad = attackDecay(x, off, dur, struck ? 2.0 : 0.6);
  return { H: A.map((v) => Math.max(-50, db(v / mx))), A, G, air: db(air) - db(hs), nhr: db(Math.max(all - hs, 1e-20)) - db(hs), attack: ad.attack, decay: struck ? ad.decay : undefined, energy: db(all), sal, f0, kmax };
}

function collisionMask(n: Note, otherF0: number[]): Mask {
  const f0 = E.midiHz(n.midi!), kmax = harmCount(f0), hw = 0.25 * f0;
  const hk = Array(kmax).fill(true), gk = Array(kmax).fill(true);
  for (const fo of otherF0) for (let j = 1; j * fo < (kmax + 0.6) * f0 && j <= 8; j++) {
    const f = j * fo, kk = Math.round(f / f0);
    if (kk >= 1 && kk <= kmax && Math.abs(f - kk * f0) < hw + 0.04 * f0) hk[kk - 1] = false;
    const g = Math.floor(f / f0);
    if (g >= 0 && g < kmax && f > (g === 0 ? 0.5 * f0 : g * f0 + hw * 0.6) && f < (g + 1) * f0 - hw * 0.6) gk[g] = false;
  }
  return { hk, gk };
}

function fpDist(a: FP, b: FP, mask?: Mask) {
  const c: Record<string, number> = {}; const cap = (x: number) => Math.min(3, x); let cleanFrac = 1;
  if (a.A && b.A) {
    const K = Math.min(a.A.length, b.A.length);
    let ks = Array.from({ length: K }, (_, i) => i).filter((i) => !mask || mask.hk[i]);
    if (ks.length < 3) ks = Array.from({ length: K }, (_, i) => i);
    cleanFrac = ks.length / K;
    const ma = Math.max(...ks.map((i) => db(a.A![i]))), mb = Math.max(...ks.map((i) => db(b.A![i])));
    const va = ks.map((i) => Math.max(ma - 45, db(a.A![i])) - ma), vb = ks.map((i) => Math.max(mb - 45, db(b.A![i])) - mb);
    const diff = va.map((v, j) => v - vb[j]), mu = diff.reduce((s, v) => s + v, 0) / diff.length;
    c.harm = cap(Math.sqrt(diff.reduce((s, v) => s + (v - mu) ** 2, 0) / diff.length) / 6);
    const gs = Array.from({ length: K }, (_, i) => i).filter((i) => !mask || mask.gk[i]);
    if (gs.length >= 2) {
      const nh = (f: FP) => db(gs.reduce((s, i) => s + f.G![i], 0) / gs.length) - db(ks.reduce((s, i) => s + f.A![i], 0) / ks.length);
      const dn = nh(b) - nh(a); c.noise = cap((dn > 0 ? dn : -0.5 * dn) / 6);
    }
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
function meanDist(A: FP[], B: FP[], masks?: (Mask | undefined)[]) {
  const per = A.map((a, i) => fpDist(a, B[i], masks?.[i]));
  const d = per.reduce((s, p) => s + p.d, 0) / per.length;
  const comp: Record<string, number> = {};
  for (const p of per) for (const k in p.c) comp[k] = (comp[k] || 0) + p.c[k] / per.length;
  return { d, comp };
}
function meanFP(F: FP[]) {
  const avg = (sel: (f: FP) => number | undefined) => { const v = F.map(sel).filter((x) => x != null && isFinite(x as number)) as number[]; return v.length ? +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(3) : undefined; };
  const vec = (sel: (f: FP) => number[] | undefined) => { const v = F.map(sel).filter(Boolean) as number[][]; if (!v.length) return undefined; const K = Math.min(...v.map((x) => x.length)); return Array.from({ length: K }, (_, i) => +(v.reduce((s, x) => s + x[i], 0) / v.length).toFixed(1)); };
  return { H: vec((f) => f.H), bands: vec((f) => f.bands), nhr: avg((f) => f.nhr), air: avg((f) => f.air), cent: avg((f) => f.cent), attack: avg((f) => f.attack), decay: avg((f) => f.decay) };
}

function yinF0(x: Float32Array, a: number, b: number, target: number) {
  const tauMin = Math.max(2, Math.floor(SR / (target * 2.3))), tauMax = Math.ceil(SR / (target / 2.3));
  const Wn = Math.max(1024, Math.min(4096, Math.round(2.2 * SR / target)));
  const ests: number[] = [], d = new Float64Array(tauMax + 2);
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
const cents = (f: number, ref: number) => (f > 0 ? 1200 * Math.log2(f / ref) : NaN);

function biquad(b: number[], a: number[]) { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; return (x: number) => { const y = b[0] * x + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; }; }
function kWeight(x: Float32Array, sr = SR) {
  let G = 4.0, Q = 0.7071752, fc = 1681.974450955533, A = Math.pow(10, G / 40), w = 2 * Math.PI * fc / sr, al = Math.sin(w) / (2 * Q), c = Math.cos(w), sA = Math.sqrt(A);
  let a0 = (A + 1) - (A - 1) * c + 2 * sA * al;
  const shelf = biquad([A * ((A + 1) + (A - 1) * c + 2 * sA * al) / a0, -2 * A * ((A - 1) + (A + 1) * c) / a0, A * ((A + 1) + (A - 1) * c - 2 * sA * al) / a0], [1, 2 * ((A - 1) - (A + 1) * c) / a0, ((A + 1) - (A - 1) * c - 2 * sA * al) / a0]);
  fc = 38.13547087602444; Q = 0.5003270373238773; w = 2 * Math.PI * fc / sr; al = Math.sin(w) / (2 * Q); c = Math.cos(w); a0 = 1 + al;
  const hpf = biquad([(1 + c) / 2 / a0, -(1 + c) / a0, (1 + c) / 2 / a0], [1, -2 * c / a0, (1 - al) / a0]);
  const y = new Float32Array(x.length); for (let i = 0; i < x.length; i++) y[i] = hpf(shelf(x[i])); return y;
}
function frameEnergy(x: Float32Array, hopS: number, sr = SR) {
  const k = kWeight(x, sr), hop = Math.round(hopS * sr), nf = Math.floor(x.length / hop), out = new Float64Array(nf);
  for (let f = 0; f < nf; f++) { let a = 0; for (let i = f * hop; i < (f + 1) * hop; i++) a += k[i] * k[i]; out[f] = a / hop; }
  return out;
}

const PIECE_DUR = 292.049;

function conflictWeight(d: number) { return Math.abs(d) <= 12 ? 1 : d < 0 ? 0.6 : 0.3; }
function selectExposed(m: Member, parts: Record<string, Note[]>): { sel: Sel[]; considered: number } {
  const notes = parts[m.id], k = kind(m.id);
  const others = roster.filter((o) => o.stem === m.stem && o.id !== m.id && parts[o.id]);
  const win = (n: Note) => (k === "unpitched" ? (PERC_WIN[m.id] || 0.2) : n.dur);
  const minDur = m.id === "riff" ? 0.08 : (k === "sustained" ? 0.14 : 0);
  let cand = notes.map((n, idx) => ({ n, idx })).filter(({ n }) => n.dur >= minDur && n.t + 2 < PIECE_DUR && n.art !== "roll");
  // For riff guitar, prioritize exposed intro hammer-on notes (< 50s, zero rhythm bleed!)
  if (m.id === "riff") {
    const intro = cand.filter(({ n }) => n.t < 50.0 && n.art === "riff");
    if (intro.length >= 20) cand = intro;
  }
  if (cand.length < 10 && k === "sustained") cand = notes.map((n, idx) => ({ n, idx })).filter(({ n }) => n.dur >= 0.06 && n.t + 1 < PIECE_DUR);
  const scored = cand.map(({ n, idx }) => {
    const a = n.t - (k === "sustained" ? 0 : 0.04), b = n.t + win(n);
    let c = 0;
    const add = (o: Note, pitchedOther: boolean) => {
      const oe = o.t + Math.max(o.dur, 0.12); if (o.t >= b || oe <= a) return;
      const ov = (Math.min(b, oe) - Math.max(a, o.t)) / Math.max(0.02, b - a);
      c += ov * (pitchedOther && k !== "unpitched" && o.midi != null && n.midi != null ? conflictWeight(o.midi - n.midi) : 1);
    };
    for (const o of others) for (const on of parts[o.id]) { if (on.t > b) break; add(on, !!o.range); }
    for (const on of notes) { if (on === n) continue; if (on.t > b) break; add(on, true); }
    return { n, idx, conflict: c };
  }).sort((p, q) => p.conflict - q.conflict || q.n.dur - p.n.dur || (q.n.vel ?? 0.8) - (p.n.vel ?? 0.8));

  const maskOf = (n: Note) => {
    if (!m.range || n.midi == null) return undefined;
    const [ra, rb] = analysisRegion(0, n, m.id), t0 = n.t + ra / SR, t1 = n.t + rb / SR, f0s: number[] = [];
    for (const o of roster) { if (o.stem !== m.stem || !o.range || !parts[o.id]) continue;
      for (const on of parts[o.id]) { if (on === n || on.midi == null) continue; if (on.t >= t1) break;
        const ov = Math.min(t1, on.t + Math.max(on.dur, 0.08) + 0.04) - Math.max(t0, on.t); if (ov > 0.3 * (t1 - t0)) f0s.push(E.midiHz(on.midi)); } }
    return collisionMask(n, f0s);
  };
  const clean6 = (mk?: Mask) => (mk ? mk.hk.slice(0, 6).filter(Boolean).length + 0.5 * mk.gk.slice(0, 6).filter(Boolean).length : 0);
  const ranked = scored.slice(0, 600).map((s) => ({ ...s, mask: maskOf(s.n) }))
    .sort((p, q) => clean6(q.mask) - clean6(p.mask) || p.conflict - q.conflict || q.n.dur - p.n.dur);

  const minGap = m.id === "solo" ? 0.45 : 1.2;
  const pool: typeof ranked = [], perPitch: Record<number, number> = {};
  for (const s of ranked) {
    if (pool.length >= 28) break;
    if (pool.some((p) => Math.abs(p.n.t - s.n.t) < minGap)) continue;
    const pm = s.n.midi ?? -1;
    if ((perPitch[pm] || 0) >= (k === "unpitched" ? 99 : 3)) continue;
    perPitch[pm] = (perPitch[pm] || 0) + 1; pool.push(s);
  }
  const withFp = pool.map((s) => {
    const x = readWavMono(STEM(m.stem), s.n.t - 0.1, s.n.t + Math.max(s.n.dur, 0.3) + 1.5);
    return { ...s, fp: fingerprint(x, Math.round(0.1 * SR), s.n, m.id) };
  });
  const loud = Math.max(...withFp.map((s) => s.fp.energy));
  let ok = withFp.filter((s) => s.fp.energy > loud - 30 && (s.fp.sal == null || s.fp.sal >= 1.5));
  if (ok.length < 4) ok = withFp.filter((s) => s.fp.energy > loud - 30).sort((p, q) => (q.fp.sal ?? 0) - (p.fp.sal ?? 0)).slice(0, 6);
  return { sel: ok.slice(0, MAX_NOTES), considered: cand.length };
}

function renderFPs(m: Member, voice: any, sel: { n: Note; idx: number }[], withPitch = false) {
  const fps: FP[] = [], errs: number[] = [];
  for (const s of sel) {
    const r = renderPart(m, voice, [s.n], s.n.t - 0.1, s.n.t + Math.max(s.n.dur, 0.3) + 1.5, () => s.idx);
    const off = Math.round(0.1 * SR);
    fps.push(fingerprint(r.buf, off, s.n, m.id));
    if (withPitch && m.range && s.n.midi != null) {
      const f = E.midiHz(s.n.midi), dur = s.n.dur;
      const a = off + Math.round(SR * Math.min(0.03, 0.2 * dur)), b = off + Math.round(SR * Math.max(0.055, dur * 0.85));
      errs.push(cents(yinF0(r.buf, a, b, f), Math.min(f, 4000)));
    }
  }
  return { fps, errs };
}
function pitchStats(errs: number[]) {
  const v = errs.filter((e) => isFinite(e)), abs = v.map(Math.abs).sort((a, b) => a - b);
  const med = abs.length ? abs[abs.length >> 1] : NaN;
  const gross = errs.filter((e) => !isFinite(e) || Math.abs(e) > 100).length / Math.max(1, errs.length);
  return { medianAbsCents: +med.toFixed(1), grossFrac: +gross.toFixed(2), ok: abs.length > 0 && med <= 30 && gross <= 0.2 };
}

type P = { k: string; lo: number; hi: number; discrete?: number[] };
function space(m: Member, start: any): P[] {
  const k = kind(m.id), t0 = start.tension;
  if (m.id === "riff") {
    // Bright, cutting Marshall-like riff valve: higher tension/potency & smaller cheeks push energy into 0.5-2.5 kHz
    // while keeping tension <= 0.84 (Tc*0.9 <= 0.756 < 0.78) so low/mid notes never trigger squeak octave hops.
    return [
      { k: "pressure", lo: 0.80, hi: 1.0 },
      { k: "tension", lo: 0.72, hi: 0.84 },
      { k: "wetness", lo: 0.03, hi: 0.07 },
      { k: "flutter", lo: 0.09, hi: 0.14 },
      { k: "cheeks", lo: 0.10, hi: 0.28 },
      { k: "breath", lo: 0, hi: 0.05 },
      { k: "potency", lo: 0.80, hi: 1.0 },
      { k: "room", lo: 0.05, hi: 0.25 },
      { k: "decay", lo: 0.02, hi: 0.09 },
      { k: "surface", lo: 0, hi: 2, discrete: [0, 2] },
    ];
  }
  if (m.id === "cym") {
    // Crisp high-air hi-hat/cymbal chick: high breath + high tension + low wetness kills the 97 Hz buzz & wet bubbles
    // so the intro quarter-note pulse (0.55-29.3s) sounds like a tight closed hi-hat instead of a low thud.
    return [
      { k: "pressure", lo: 0.85, hi: 1.0 },
      { k: "tension", lo: 0.72, hi: 0.92 },
      { k: "wetness", lo: 0.04, hi: 0.15 },
      { k: "flutter", lo: 0.45, hi: 0.75 },
      { k: "cheeks", lo: 0.10, hi: 0.25 },
      { k: "breath", lo: 0.86, hi: 0.96 },
      { k: "potency", lo: 0.85, hi: 1.0 },
      { k: "room", lo: 0.05, hi: 0.20 },
      { k: "decay", lo: 0.02, hi: 0.10 },
      { k: "duration", lo: 0.045, hi: 0.060 },
      { k: "surface", lo: 0, hi: 2, discrete: [0, 2] },
    ];
  }
  if (m.id === "solo") {
    // Clean, singing lead guitar without squeak-hop jitter or oak-pew stuck partials
    return [
      { k: "pressure", lo: 0.55, hi: 0.95 },
      { k: "tension", lo: 0.45, hi: 0.72 },
      { k: "wetness", lo: 0.03, hi: 0.14 },
      { k: "flutter", lo: 0.10, hi: 0.22 },
      { k: "cheeks", lo: 0.15, hi: 0.65 },
      { k: "breath", lo: 0, hi: 0.14 },
      { k: "potency", lo: 0.30, hi: 1.0 },
      { k: "room", lo: 0.10, hi: 0.45 },
      { k: "decay", lo: 0.04, hi: 0.18 },
      { k: "surface", lo: 0, hi: 3, discrete: [0, 2, 3] },
      { k: "swell", lo: 0, hi: 0.03 },
    ];
  }
  if (m.id === "ten" || m.id === "alto" || m.id === "sop") {
    // Clean backing vocal valves: no oak-pew (surface=1) 190/1150 Hz stuck partials,
    // and cap tension <= 0.68 (ten/alto) / 0.76 (sop) + low flutter to prevent squeak octave hops.
    return [
      { k: "pressure", lo: 0.55, hi: 0.98 },
      { k: "tension", lo: m.id === "sop" ? 0.58 : 0.38, hi: m.id === "sop" ? 0.76 : 0.68 },
      { k: "wetness", lo: 0.03, hi: m.id === "sop" ? 0.08 : 0.18 },
      { k: "flutter", lo: 0.10, hi: m.id === "sop" ? 0.18 : 0.24 },
      { k: "cheeks", lo: 0.20, hi: 0.85 },
      { k: "breath", lo: 0.05, hi: 0.38 },
      { k: "potency", lo: 0.15, hi: 1.0 },
      { k: "room", lo: 0.05, hi: 0.35 },
      { k: "decay", lo: 0.08, hi: 0.35 },
      { k: "surface", lo: 0, hi: 3, discrete: [0, 2, 3] },
      { k: "swell", lo: 0, hi: 0.06 },
    ];
  }
  const ps: P[] = [
    { k: "pressure", lo: 0.45, hi: 1 },
    { k: "tension", lo: Math.max(0, t0 - 0.35), hi: Math.min(m.range ? 0.76 : 1, t0 + 0.35) },
    { k: "wetness", lo: 0.03, hi: 0.55 },
    { k: "flutter", lo: 0.08, hi: 0.65 },
    { k: "cheeks", lo: 0.1, hi: 1 },
    { k: "breath", lo: 0, hi: 0.55 },
    { k: "potency", lo: 0, hi: 1 },
    { k: "room", lo: 0.05, hi: 0.55 },
    { k: "decay", lo: 0, hi: m.id === "cb" ? 0.35 : 0.75 },
    { k: "surface", lo: 0, hi: 3, discrete: m.range ? [0, 2, 3] : [0, 2, 3, 4] },
  ];
  if (k === "sustained") ps.push({ k: "swell", lo: 0, hi: m.id === "rhythm" ? 0.04 : 0.10 });
  if (PERC_FIXED.has(m.id)) {
    if (m.id === "snare") ps.push({ k: "duration", lo: 0.06, hi: 0.11 });
    else if (m.id === "bd") ps.push({ k: "duration", lo: 0.08, hi: 0.16 });
  }
  return ps;
}
function guard(v: any) {
  v.stealth = 0; v.clench = 0;
  if (v.wetness + v.flutter < 0.15) v.flutter = +(0.15 - v.wetness).toFixed(3);
  if (v.bend != null) v.bend = E.clamp(v.bend, -1, 1);
  return v;
}
const r3 = (x: number) => Math.round(x * 1000) / 1000;
function toSpec(m: Member, x: Record<string, number>) {
  const sp: any = { preset: m.voice.preset };
  for (const k in x) sp[k] = r3(x[k]);
  if (m.voice.bend != null) sp.bend = m.voice.bend;
  if (m.voice.duration != null && sp.duration == null) sp.duration = m.voice.duration;
  if (m.id === "snare" || m.id === "cb") sp.burst = 0;
  return guard(sp);
}

type Avoid = { id: string; sel: { n: Note; idx: number }[]; fps: FP[] };
function fitMember(m: Member, sel: Sel[], opts: { avoid?: Avoid[]; budget?: number; seed?: number } = {}) {
  const stemFP = sel.map((s) => s.fp), sv = E.resolveSpec(m.voice).v;
  const startX: Record<string, number> = {}, ps = space(m, sv);
  for (const p of ps) startX[p.k] = p.k === "swell" ? 0 : p.k === "duration" ? (m.voice.duration ?? sv.duration) : sv[p.k];
  for (const p of ps) startX[p.k] = E.clamp(startX[p.k], p.lo, p.hi);
  let evals = 0; const cache = new Map<string, any>();
  const evalX = (x: Record<string, number>) => {
    const spec = toSpec(m, x), key = JSON.stringify(spec);
    if (cache.has(key)) return cache.get(key);
    evals++;
    const { fps } = renderFPs(m, spec, sel);
    const md = meanDist(stemFP, fps, sel.map((s) => s.mask));
    let pen = 0; const pair: Record<string, number> = {};
    for (const a of opts.avoid || []) { const o = renderFPs(m, spec, a.sel).fps; const d = meanDist(a.fps, o).d; pair[a.id] = +d.toFixed(3); pen += 2 * Math.max(0, TAU - d); }
    const res = { spec, x, d: md.d, comp: md.comp, J: md.d + pen, pair, fps };
    cache.set(key, res); return res;
  };
  const pitchOk = (spec: any) => (m.range ? pitchStats(renderFPs(m, spec, sel, true).errs) : { ok: true, medianAbsCents: NaN, grossFrac: 0 });
  const before = evalX(startX), beforePitch = pitchOk(before.spec);
  let best = before, bestPitch = beforePitch;
  if (!beforePitch.ok) best = { ...before, J: before.J + 1 };
  const accept = (c: any) => {
    if (!(c.J < best.J - 1e-4)) return false;
    const pc = pitchOk(c.spec); if (!pc.ok) return false;
    best = c; bestPitch = pc; return true;
  };
  let rs = (opts.seed ?? 12345) >>> 0;
  const rnd = () => { rs = (Math.imul(rs, 1664525) + 1013904223) >>> 0; return rs / 4294967296; };
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  const budget = opts.budget ?? 260;
  for (let r = 0; r < 30 && evals < budget; r++) {
    const x: Record<string, number> = {};
    for (const p of ps) x[p.k] = p.discrete ? (rnd() < 0.5 ? startX[p.k] : p.discrete[Math.floor(rnd() * p.discrete.length)]) : E.clamp(startX[p.k] + gauss() * 0.22 * (p.hi - p.lo), p.lo, p.hi);
    accept(evalX(x));
  }
  for (const step of [0.16, 0.08, 0.04, 0.02]) {
    for (let sweep = 0; sweep < 3 && evals < budget; sweep++) {
      let improved = false;
      for (const p of ps.slice().sort(() => rnd() - 0.5)) {
        if (evals >= budget) break;
        if (p.discrete) { if (step < 0.16) continue; for (const v of p.discrete) if (v !== best.x[p.k]) improved = accept(evalX({ ...best.x, [p.k]: v })) || improved; continue; }
        for (const sgn of [1, -1]) {
          const v = E.clamp(best.x[p.k] + sgn * step * (p.hi - p.lo), p.lo, p.hi);
          if (v === best.x[p.k]) continue;
          if (accept(evalX({ ...best.x, [p.k]: v }))) { improved = true; break; }
        }
      }
      if (!improved) break;
    }
  }
  const comp = (o: any) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +(v as number).toFixed(3)]));
  return {
    spec: best.spec, evals,
    before: { d: +before.d.toFixed(3), comp: comp(before.comp), pitch: beforePitch, fp: meanFP(before.fps) },
    after: { d: +best.d.toFixed(3), comp: comp(best.comp), pitch: bestPitch, fp: meanFP(best.fps), pair: best.pair },
    stem: { fp: meanFP(stemFP) },
  };
}

function overlap(a: Member, b: Member) { if (!a.range || !b.range) return a.stem === b.stem && !a.range && !b.range ? 99 : 0; return Math.min(a.range[1], b.range[1]) - Math.max(a.range[0], b.range[0]); }
function commonNotes(a: Member, b: Member, selA: Sel[], selB: Sel[]) {
  if (!a.range || !b.range) return selA.slice(0, 6);
  const inB = selA.filter((s) => s.n.midi != null && s.n.midi >= b.range![0] && s.n.midi <= b.range![1]);
  const inA = selB.filter((s) => s.n.midi != null && s.n.midi >= a.range![0] && s.n.midi <= a.range![1]);
  return (inB.length >= 3 ? inB : inB.concat(inA)).slice(0, 6);
}
function voiceDist(a: Member, specA: any, b: Member, specB: any, notes: { n: Note; idx: number }[]) {
  if (!notes.length) return 1.0;
  return meanDist(renderFPs(a, specA, notes).fps, renderFPs(a, specB, notes).fps).d;
}

const parts: Record<string, Note[]> = Object.fromEntries(roster.map((m) => [m.id, loadPart(m.id)]));

if (arg("--one")) {
  const m = byId(arg("--one")!);
  const t = performance.now();
  const { sel, considered } = selectExposed(m, parts);
  const res = fitMember(m, sel);
  const out = {
    id: m.id, ...res,
    notes: sel.map((s) => ({ t: +s.n.t.toFixed(3), dur: +s.n.dur.toFixed(3), midi: s.n.midi, idx: s.idx, conflict: +s.conflict.toFixed(2), sal: s.fp.sal != null ? +s.fp.sal.toFixed(1) : null })),
    considered, secs: +((performance.now() - t) / 1000).toFixed(1),
  };
  writeFileSync(join(FITDIR, m.id + ".json"), JSON.stringify(out, null, 1));
  console.log(`${m.id.padEnd(7)}: d ${res.before.d} -> ${res.after.d}  pitch=${res.after.pitch.medianAbsCents}c  (${res.evals} evals, ${sel.length} notes, ${out.secs}s)`);
  process.exit(0);
}

const jobs = +(arg("--jobs") || 2);
const only = arg("--only")?.split(",");
const ids = roster.map((m) => m.id).filter((id) => !only || only.includes(id));

if (!args.includes("--levels-only")) {
  const queue = ids.slice(); let fail = 0;
  const worker = async () => {
    while (queue.length) {
      const id = queue.shift()!;
      const p = Bun.spawn(["bun", new URL(import.meta.url).pathname, "--stems44k", STEMS44K, "--work", WORK, "--one", id], { stdout: "inherit", stderr: "inherit" });
      if ((await p.exited) !== 0) { fail++; console.error("FAILED", id); }
    }
  };
  await Promise.all(Array.from({ length: jobs }, worker));
  if (fail) process.exit(1);
}

const fits: Record<string, any> = Object.fromEntries(roster.map((m) => [m.id, existsSync(join(FITDIR, m.id + ".json")) ? JSON.parse(readFileSync(join(FITDIR, m.id + ".json"), "utf8")) : null]));
const selOf: Record<string, Sel[]> = {};
const getSel = (id: string) => (selOf[id] ||= selectExposed(byId(id), parts).sel);

// Phase 2: Distinctness check between members sharing stem & overlapping register
const pairs: [string, string][] = [];
for (let i = 0; i < roster.length; i++) for (let j = i + 1; j < roster.length; j++) {
  const a = roster[i], b = roster[j];
  if (a.stem === b.stem && overlap(a, b) >= 7 && fits[a.id] && fits[b.id]) pairs.push([a.id, b.id]);
}
const pairReport: any[] = [];
if (!args.includes("--levels-only")) {
  for (let round = 0; round < 3; round++) {
    const bad: [string, string, number][] = []; pairReport.length = 0;
    for (const [ia, ib] of pairs) {
      const a = byId(ia), b = byId(ib), notes = commonNotes(a, b, getSel(ia), getSel(ib));
      const dAfter = voiceDist(a, fits[ia].spec, b, fits[ib].spec, notes);
      const dBefore = voiceDist(a, a.voice, b, b.voice, notes);
      pairReport.push({ a: ia, b: ib, before: +dBefore.toFixed(3), after: +dAfter.toFixed(3) });
      if (dAfter < TAU) bad.push([ia, ib, dAfter]);
    }
    console.log(`distinctness round ${round}: ${bad.length} pairs under ${TAU}`, bad.map((x) => `${x[0]}/${x[1]} ${x[2].toFixed(3)}`).join(", "));
    if (!bad.length || round === 2) break;
    const refit = new Map<string, string[]>();
    for (const [ia, ib] of bad) { const who = fits[ia].after.d <= fits[ib].after.d ? ia : ib, other = who === ia ? ib : ia; refit.set(who, [...(refit.get(who) || []), other]); }
    for (const [id, avoidIds] of refit) {
      const m = byId(id), sel = getSel(id);
      const avoid: Avoid[] = avoidIds.map((oid) => { const notes = commonNotes(m, byId(oid), sel, getSel(oid)); return { id: oid, sel: notes, fps: renderFPs(m, fits[oid].spec, notes).fps }; });
      const res = fitMember(m, sel, { avoid, budget: 200, seed: 777 + round });
      console.log(`refit ${id} avoiding ${avoidIds}: d ${fits[id].after.d} -> ${res.after.d}`, res.after.pair);
      fits[id] = { ...fits[id], ...res, before: fits[id].before, refit: avoidIds };
      writeFileSync(join(FITDIR, id + ".json"), JSON.stringify(fits[id], null, 1));
    }
  }
}

// Phase 3: Compute active K-weighted energy per member + NNLS reference, calibrated to rock-band balance.
// Because the 4 isolated YouTube stems were mastered independently (bass RMS 0.20 vs intro guitar RMS 0.04),
// we calibrate active K-weighted levels to an AC/DC rock mix where the riff guitar cuts cleanly on top,
// snare/kick punch hard, rhythm guitar + bass lock the bed, and backing choir sits behind CHIMERA vocals.
console.log("Computing rendered part levels and rock-band mix balance...");
const HOP = 0.5;
const energies: Record<string, Float64Array> = {};
const activeRmsDb: Record<string, number> = {};
for (const m of roster) {
  const spec = fits[m.id]?.spec ?? m.voice;
  const r = renderPart(m, spec, parts[m.id], 0, PIECE_DUR);
  const fe = frameEnergy(r.buf, HOP);
  energies[m.id] = fe;
  const sorted = Array.from(fe).filter((v) => v > 1e-8).sort((a, b) => a - b);
  const p75 = sorted.length ? sorted[Math.floor(sorted.length * 0.75)] : 1e-6;
  activeRmsDb[m.id] = 10 * Math.log10(p75 + 1e-20);
}
// Target active 75th-percentile K-weighted dB per role (relative to riff = -16 dB; render.ts normalizes master to -15 LUFS):
// Note: render.ts applies -4 dB SNARE_TRIM and -6 dB @ 800 Hz carve to snare & cym, so snare gets +4 dB pre-trim!
const TARGET_DB: Record<string, number> = {
  riff:   -15.5, // bright cutting hero riff on top
  solo:   -15.0, // screaming lead solo spotlight
  rhythm: -18.0, // thick 3-note power-chord bed under riff
  cb:     -19.5, // punchy low-end rock bass
  bd:     -16.5, // heavy kick/stomp (ducks low band <160 Hz)
  snare:  -13.0, // pre-SNARE_TRIM (-4 dB) -> -17.0 dB crack in mix
  cym:    -26.0, // crisp hi-hat/crash shimmer without washing out intro guitar
  ten:    -25.5, // backing gang chant behind CHIMERA
  alto:   -26.5, // backing mid harmony behind CHIMERA
  sop:    -27.0, // backing high "(ah-ah)" behind CHIMERA
};
const levelReport: Record<string, any> = {};
const gains: Record<string, number> = {};
const stems = [...new Set(roster.map((m) => m.stem))];
for (const m of roster) {
  const target = TARGET_DB[m.id] ?? -20;
  const g = Math.pow(10, (target - activeRmsDb[m.id]) / 20);
  gains[m.id] = +E.clamp(g, 0.08, 2.2).toPrecision(4);
  levelReport[m.id] = {
    stem: m.stem,
    gain: gains[m.id],
    rawActiveDb: +activeRmsDb[m.id].toFixed(2),
    targetActiveDb: target,
    scaledActiveDb: +(activeRmsDb[m.id] + 20 * Math.log10(gains[m.id])).toFixed(2),
  };
}
// Also report per-stem log-energy correlation against the private stems for verification!
for (const s of stems) {
  const ms = roster.filter((m) => m.stem === s);
  const S = frameEnergy(readWavMono(STEM(s), 0, PIECE_DUR), HOP);
  const R = ms.map((m) => energies[m.id]);
  const nf = Math.min(S.length, ...R.map((r) => r.length));
  const sorted = Array.from(S.slice(0, nf)).sort((a, b) => a - b), p95 = sorted[Math.floor(nf * 0.95)], eps = 1e-3 * p95;
  const use: number[] = []; for (let f = 0; f < nf; f++) if (S[f] > p95 * 1e-3 && R.some((r) => r[f] > 0)) use.push(f);
  const pred = use.map((f) => ms.reduce((a, m, i) => a + gains[m.id] ** 2 * R[i][f], 0));
  const lx = use.map((f) => Math.log10(S[f] + eps)), ly = pred.map((p) => Math.log10(p + eps));
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length, mx = mean(lx), my = mean(ly);
  let sxy = 0, sxx = 0, syy = 0; lx.forEach((x, k) => { sxy += (x - mx) * (ly[k] - my); sxx += (x - mx) ** 2; syy += (ly[k] - my) ** 2; });
  levelReport["_stem_" + s] = { frames: use.length, logEnergyCorr: +(sxy / Math.sqrt(sxx * syy + 1e-12)).toFixed(3) };
  console.log(`levels ${s.padEnd(8)}: ${ms.map((m) => m.id + "=" + gains[m.id]).join(", ")}  corr=${levelReport["_stem_" + s].logEnergyCorr}`);
}

const out: any = {};
for (const m of roster) {
  const f = fits[m.id];
  out[m.id] = {
    spec: f ? f.spec : m.voice,
    gain: gains[m.id] ?? 1,
  };
}
writeFileSync(join(SCORE, "data/voices.json"), JSON.stringify(out, null, 2) + "\n");
// Also save detailed fit report into scratch work dir (keeps voices.json crisp and Flush-like!)
writeFileSync(join(WORK, "fit-report.json"), JSON.stringify({
  pairs: pairReport,
  levels: levelReport,
  members: Object.fromEntries(roster.map((m) => [m.id, fits[m.id] ? {
    before: fits[m.id].before.d, after: fits[m.id].after.d,
    pitchMedianCents: fits[m.id].after.pitch.medianAbsCents,
    notes: fits[m.id].notes?.length, evals: fits[m.id].evals, refit: fits[m.id].refit,
  } : null])),
}, null, 2) + "\n");
console.log("Wrote orchestra/songs/thunderstruck/data/voices.json and fit-report.json");
