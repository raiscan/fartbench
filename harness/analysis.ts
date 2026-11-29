// FartBench audio analysis: everything the harness needs to "hear" a submission.
// Pure TS, no deps. Operates on mono Float32Array.
import { PNG } from "pngjs";

export interface Features {
  sampleRate: number;
  samples: number;
  nan: number;
  peak: number;
  clipFrac: number;
  rmsDb: number;          // over the active region
  totalLen: number;       // seconds, whole buffer
  activeLen: number;      // seconds, first→last frame above threshold
  onsets: number;
  amDepth: number;        // std/mean of envelope over active region
  amRate: number;         // dominant envelope modulation frequency (Hz), 0 if none
  centroid: number;       // Hz, energy-weighted mean
  flatness: number;       // 0..1, energy-weighted mean (50 Hz..8 kHz), bins floored at -60 dB re frame peak
  aperiodicity: number;   // 0 (perfectly periodic) .. 1 (noise): energy-weighted YIN CMNDF minimum
  voicedFrac: number;     // fraction of active frames with a confident f0
  f0Median: number;       // Hz, 0 if unvoiced
  f0Mid: number;          // median f0 over middle 50% of active region
  f0Last: number;         // median f0 over last 25% of active region
  f0Track: number[];      // per-frame f0 (0 = unvoiced), 50 ms hop
}

const db = (x: number) => 20 * Math.log10(Math.max(x, 1e-10));
const median = (a: number[]) => {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

// ---------- FFT (radix-2, in place) ----------
export function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const ncr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = ncr;
      }
    }
  }
}

const hann = (n: number) => Float64Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)));

// ---------- envelope ----------
export function envelope(x: Float32Array, sr: number, frameSec = 0.005) {
  const hop = Math.max(1, Math.round(sr * frameSec));
  const out: number[] = [];
  for (let i = 0; i + hop <= x.length; i += hop) {
    let s = 0;
    for (let j = i; j < i + hop; j++) s += x[j] * x[j];
    out.push(Math.sqrt(s / hop));
  }
  return { env: out, rate: sr / hop };
}

// ---------- YIN pitch ----------
function yin(frame: Float32Array, sr: number, fmin = 40, fmax = 1200, thresh = 0.15) {
  const tauMin = Math.floor(sr / fmax), tauMax = Math.min(Math.floor(sr / fmin), frame.length >> 1);
  const W = frame.length - tauMax;
  const d = new Float64Array(tauMax + 1);
  for (let tau = 1; tau <= tauMax; tau++) {
    let s = 0;
    for (let j = 0; j < W; j++) { const v = frame[j] - frame[j + tau]; s += v * v; }
    d[tau] = s;
  }
  // cumulative mean normalised difference
  let run = 0;
  const c = new Float64Array(tauMax + 1); c[0] = 1;
  for (let tau = 1; tau <= tauMax; tau++) { run += d[tau]; c[tau] = run > 0 ? (d[tau] * tau) / run : 1; }
  let best = -1;
  for (let tau = tauMin; tau <= tauMax; tau++) {
    if (c[tau] < thresh) {
      while (tau + 1 <= tauMax && c[tau + 1] < c[tau]) tau++;
      best = tau; break;
    }
  }
  let cmin = 1;
  for (let tau = tauMin; tau <= tauMax; tau++) if (c[tau] < cmin) cmin = c[tau];
  if (best < 0) return { f0: 0, conf: 0, aper: Math.min(1, cmin) };
  // parabolic interpolation
  const a = c[best - 1] ?? c[best], b = c[best], cc = c[best + 1] ?? c[best];
  const denom = a - 2 * b + cc;
  const shift = denom !== 0 ? (0.5 * (a - cc)) / denom : 0;
  return { f0: sr / (best + shift), conf: 1 - b, aper: Math.min(1, cmin) };
}

// ---------- main ----------
export function analyse(x: Float32Array, sr: number): Features {
  let nan = 0, peak = 0, clip = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    if (!Number.isFinite(v)) { nan++; x[i] = 0; continue; }
    const a = Math.abs(v);
    if (a > peak) peak = a;
    if (a >= 0.999) clip++;
  }
  const { env, rate } = envelope(x, sr, 0.005);
  const envDb = env.map(db);
  const maxDb = Math.max(-200, ...envDb);
  const gate = Math.max(-65, maxDb - 45);
  let first = envDb.findIndex((v) => v > gate);
  let last = envDb.length - 1 - [...envDb].reverse().findIndex((v) => v > gate);
  if (first < 0) { first = 0; last = -1; }
  const activeLen = last >= first ? (last - first + 1) / rate : 0;
  const a0 = Math.floor((first / rate) * sr), a1 = Math.min(x.length, Math.ceil(((last + 1) / rate) * sr));
  const act = x.subarray(a0, Math.max(a0, a1));

  let s2 = 0;
  for (let i = 0; i < act.length; i++) s2 += act[i] * act[i];
  const rmsDb = act.length ? db(Math.sqrt(s2 / act.length)) : -200;

  // onsets: hysteresis on a 15 ms-smoothed dB envelope
  const sm: number[] = [];
  const k = 3;
  for (let i = 0; i < envDb.length; i++) {
    let s = 0, n = 0;
    for (let j = i - k; j <= i + k; j++) if (j >= 0 && j < envDb.length) { s += envDb[j]; n++; }
    sm.push(s / n);
  }
  let onsets = 0, armed = true;
  for (const v of sm) {
    if (armed && v > maxDb - 12) { onsets++; armed = false; }
    else if (!armed && v < maxDb - 24) armed = true;
  }

  // AM: depth + dominant rate over active envelope
  const ea = env.slice(first, last + 1);
  let amDepth = 0, amRate = 0;
  if (ea.length > 8) {
    const mean = ea.reduce((p, q) => p + q, 0) / ea.length;
    const sd = Math.sqrt(ea.reduce((p, q) => p + (q - mean) ** 2, 0) / ea.length);
    amDepth = mean > 0 ? sd / mean : 0;
    const z = ea.map((v) => v - mean);
    let bestR = 0, bestLag = 0;
    const r0 = z.reduce((p, q) => p + q * q, 0) || 1;
    const lagMin = Math.max(2, Math.floor(rate / 40)), lagMax = Math.min(Math.floor(rate / 4), z.length >> 1);
    const ac = (lag: number) => { let r = 0; for (let i = 0; i + lag < z.length; i++) r += z[i] * z[i + lag]; return r / r0; };
    // only interior local maxima count: a periodic flap, not a smooth envelope's falloff
    const peaks: [number, number][] = [];
    for (let lag = lagMin; lag <= lagMax; lag++) { const r = ac(lag); if (r > ac(lag - 1) && r >= ac(lag + 1)) peaks.push([lag, r]); }
    const top = Math.max(0, ...peaks.map((p) => p[1]));
    const pick = peaks.find((p) => p[1] >= 0.85 * top); // shortest strong period (avoid octave errors)
    if (pick) { bestLag = pick[0]; bestR = pick[1]; }
    if (bestR > 0.3 && bestLag) amRate = rate / bestLag;
  }

  // spectrum: centroid + flatness
  const N = 2048, hop = 1024, w = hann(N);
  let cNum = 0, cDen = 0, fNum = 0, fDen = 0;
  const lo = Math.ceil((50 * N) / sr), hi = Math.min(N / 2, Math.floor((8000 * N) / sr));
  for (let i = 0; i + N <= act.length || (i === 0 && act.length > 0); i += hop) {
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let j = 0; j < N; j++) re[j] = (act[i + j] ?? 0) * w[j];
    fft(re, im);
    let e = 0, num = 0, logSum = 0, lin = 0, nb = 0, pMax = 0;
    const pw = new Float64Array(N / 2);
    for (let b = 1; b < N / 2; b++) {
      const p = re[b] * re[b] + im[b] * im[b];
      pw[b] = p; e += p; num += p * ((b * sr) / N);
      if (b >= lo && b <= hi && p > pMax) pMax = p;
    }
    // Floor bins at -60 dB re the frame peak so filtered-out bands don't swamp the geometric mean.
    for (let b = lo; b <= hi; b++) { const p = Math.max(pw[b], pMax * 1e-6) + 1e-20; logSum += Math.log(p); lin += p; nb++; }
    if (e <= 1e-9) continue;
    cNum += num; cDen += e;
    const flat = Math.exp(logSum / nb) / (lin / nb);
    fNum += flat * e; fDen += e;
    if (i + N > act.length) break;
  }

  // pitch track
  const fN = 1024, fHop = Math.round(sr * 0.05);
  const f0Track: number[] = [];
  const times: number[] = [];
  let voiced = 0, frames = 0, apNum = 0, apDen = 0;
  for (let i = 0; i + fN <= act.length; i += fHop) {
    const fr = act.subarray(i, i + fN);
    let e = 0; for (let j = 0; j < fN; j++) e += fr[j] * fr[j];
    const fdb = db(Math.sqrt(e / fN));
    frames++;
    if (fdb < maxDb - 30) { f0Track.push(0); times.push(i / act.length); continue; }
    const { f0, conf, aper } = yin(fr, sr);
    apNum += aper * e; apDen += e;
    const ok = f0 > 0 && conf > 0.75;
    if (ok) voiced++;
    f0Track.push(ok ? f0 : 0); times.push(i / act.length);
  }
  const seg = (t0: number, t1: number) => median(f0Track.filter((f, i) => f > 0 && times[i] >= t0 && times[i] < t1));

  return {
    sampleRate: sr, samples: x.length, nan, peak, clipFrac: x.length ? clip / x.length : 0,
    rmsDb, totalLen: x.length / sr, activeLen, onsets, amDepth, amRate,
    centroid: cDen ? cNum / cDen : 0, flatness: fDen ? fNum / fDen : 0, aperiodicity: apDen ? apNum / apDen : 0,
    voicedFrac: frames ? voiced / frames : 0,
    f0Median: median(f0Track.filter((f) => f > 0)),
    f0Mid: seg(0.25, 0.75), f0Last: seg(0.75, 1.01), f0Track,
  };
}

// Median f0 over ~5 frames centred on time t (s); 0 if unvoiced.
export function pitchAt(x: Float32Array, sr: number, t: number): number {
  const fN = 1024, out: number[] = [];
  for (let k = -2; k <= 2; k++) {
    const c = Math.round((t + k * 0.02) * sr) - fN / 2;
    if (c < 0 || c + fN > x.length) continue;
    const { f0, conf } = yin(x.subarray(c, c + fN), sr);
    if (f0 > 0 && conf > 0.7) out.push(f0);
  }
  return out.length >= 2 ? median(out) : 0;
}

// Frame-level pitch track over the whole buffer (Hz, 0 = unvoiced/quiet).
export function pitchTrack(x: Float32Array, sr: number, hopSec = 0.05): number[] {
  const fN = 1024, hop = Math.round(sr * hopSec), out: number[] = [];
  let peak = 0;
  for (let i = 0; i + fN <= x.length; i += hop) { let e = 0; for (let j = i; j < i + fN; j++) e += x[j] * x[j]; peak = Math.max(peak, e); }
  for (let i = 0; i + fN <= x.length; i += hop) {
    const fr = x.subarray(i, i + fN);
    let e = 0; for (let j = 0; j < fN; j++) e += fr[j] * fr[j];
    if (e < peak * 1e-3) { out.push(0); continue; }
    const { f0, conf } = yin(fr, sr);
    out.push(f0 > 0 && conf > 0.7 ? f0 : 0);
  }
  return out;
}

// Click metrics: untapered edges and single-sample discontinuities (naive oscillators, unfaded gates).
export function clickiness(x: Float32Array) {
  const edge = Math.max(Math.abs(x[0] ?? 0), Math.abs(x[x.length - 1] ?? 0));
  let jumps = 0;
  for (let i = 1; i < x.length; i++) if (Math.abs(x[i] - x[i - 1]) > 0.35) jumps++;
  return { edge, jumpRate: x.length ? jumps / x.length : 0 };
}

export const cents = (f: number, target: number) => (f > 0 ? 1200 * Math.log2(f / target) : Infinity);

// Feature vector for distinctness. Scales chosen so ~1.0 ≈ "clearly different".
export function featureVector(f: Features): number[] {
  return [
    Math.max(f.rmsDb, -60) / 8,
    Math.log2(Math.max(f.centroid, 50)) * 1.2,
    f.aperiodicity * 4,
    f.f0Median > 0 ? Math.log2(f.f0Median) * 1.2 : 4,
    Math.log2(f.onsets + 1),
    Math.log2(Math.max(f.activeLen, 0.05)) * 1.2,
    Math.min(f.amDepth, 1.5) * 2,
    f.f0Mid > 0 && f.f0Last > 0 ? Math.max(-12, Math.min(12, 12 * Math.log2(f.f0Last / f.f0Mid))) / 3 : 0, // contour
  ];
}
export const dist = (a: number[], b: number[]) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0));

// ---------- outputs ----------
export function wav(x: Float32Array, sr: number): Uint8Array {
  const buf = new ArrayBuffer(44 + x.length * 2), v = new DataView(buf);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + x.length * 2, true); w(8, "WAVE"); w(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, "data"); v.setUint32(40, x.length * 2, true);
  for (let i = 0; i < x.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i] || 0)) * 32767, true);
  return new Uint8Array(buf);
}

// Log-frequency spectrogram (40 Hz–10 kHz), magma-ish palette, with a label-free time axis.
export function spectrogramPng(x: Float32Array, sr: number, W = 640, H = 240): Buffer {
  const N = 2048, w = hann(N);
  const png = new PNG({ width: W, height: H });
  const cols: Float64Array[] = [];
  let maxP = 1e-12;
  for (let c = 0; c < W; c++) {
    const start = Math.floor((c / W) * Math.max(1, x.length - N));
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let j = 0; j < N; j++) re[j] = (x[start + j] ?? 0) * w[j];
    fft(re, im);
    const col = new Float64Array(H);
    for (let r = 0; r < H; r++) {
      const f = 40 * Math.pow(10000 / 40, 1 - r / (H - 1));
      const b = Math.min(N / 2 - 1, Math.max(1, Math.round((f * N) / sr)));
      const p = re[b] * re[b] + im[b] * im[b];
      col[r] = p; if (p > maxP) maxP = p;
    }
    cols.push(col);
  }
  const pal = (t: number): [number, number, number] => {
    t = Math.max(0, Math.min(1, t));
    return [Math.round(255 * Math.min(1, 1.6 * t)), Math.round(255 * Math.max(0, Math.min(1, 1.8 * t - 0.6))), Math.round(255 * (0.35 * Math.sin(Math.PI * t) + Math.max(0, 2.5 * t - 1.8)))];
  };
  for (let c = 0; c < W; c++) for (let r = 0; r < H; r++) {
    const t = (10 * Math.log10(cols[c][r] / maxP + 1e-12) + 80) / 80;
    const [R, G, B] = pal(t);
    const i = (r * W + c) * 4;
    png.data[i] = R; png.data[i + 1] = G; png.data[i + 2] = B; png.data[i + 3] = 255;
  }
  return PNG.sync.write(png);
}

export function pixelDiff(a: Buffer, b: Buffer): number {
  const A = PNG.sync.read(a), B = PNG.sync.read(b);
  if (A.width !== B.width || A.height !== B.height) return 1;
  let diff = 0;
  for (let i = 0; i < A.data.length; i += 4) {
    if (Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2]) > 24) diff++;
  }
  return diff / (A.width * A.height);
}
