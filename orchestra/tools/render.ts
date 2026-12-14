// Render the whole fart-orchestra performance with the fitted voices and write the media contract.
//
//   bun orchestra/tools/render.ts [--song id] [--jobs 8] [--stage members,levels,mix,clips]
// Use agent-run for the render. The second song defaults to the members and mix stages.
//
// members: each member's full part (431.1 s), one process per member, with the voice from data/voices.json
//          (roster voice if absent); mono float32 + a 256-sample block trace into $SCRATCH/render/.
//          Notes are rendered exactly as audition.html renders them (seeds, pmul from velocity, gain = vel,
//          fixed durations for percussion, rolls). Dry: the per-voice engine room is off (ORCH_VOICE_ROOM=1 restores it).
// levels:  per-member gain from the stems. For each stem, weighted least squares on 0.5 s K-weighted frame
//          energies: stem(f) ≈ Σ gain² · member(f), relative error weighting (quiet passages count as much as
//          loud ones), non-negative, with a weak ridge towards "every member equally loud per active second".
//          Because the stems sum to the mix, matching each stem's energy also sets section against section.
// mix:     pan by seat, send each seat into one shared stereo hall (hallIR + convolve), sum (the deep drums duck the rest's low band), normalise to −15 LUFS integrated, look-ahead limiter at −2 dBFS, then
//          web/media/mix.ogg (Opus 128 kb/s) + mix.mp3, traces.json + traces.bin (30 fps, per the contract).
// clips:   the local-only A/B clips for web/local/ab.html (fart solo + fart stem-group per member at the
//          audition window, loudness-matched to the stem clip; and 30 s original mix vs fart mix).
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { MEDIA, SCORE, song, songOption } from "./song-paths.ts";
import { E, ROOT, SCRATCH, SR, PIECE_DUR, W, form, roster, byId, loadPart, loadVoices, renderPart, readWavMono, writeWav, frameEnergy, lufs, hallIR, convolve } from "./audio-lib.ts";

const RD = join(SCRATCH, "render"), LOCAL = join(ROOT, "web/local");
mkdirSync(RD, { recursive: true }); mkdirSync(MEDIA, { recursive: true }); mkdirSync(LOCAL, { recursive: true });
const N = Math.round(PIECE_DUR * SR);
const args = process.argv.slice(2);
const arg = (k: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const voiceOf = (id: string) => loadVoices()[id]?.spec ?? byId(id).voice;
const FIELDS = ["ap", "P", "flow", "f0", "level"] as const;

/* ------------------------------------------------------------------ one member */
if (args.includes("--one")) {
  const id = arg("--one"); if (!id) { console.error("--one needs a member id"); process.exit(2); }
  const m = byId(id), t = performance.now();
  const r = renderPart(m, voiceOf(id), loadPart(id), 0, PIECE_DUR, true);
  writeFileSync(join(RD, id + ".f32"), Buffer.from(r.buf.buffer));
  const T = r.trace!, tb = new Float32Array(T.n * 5);
  FIELDS.forEach((f, j) => tb.set((T as any)[f], j * T.n));
  writeFileSync(join(RD, id + ".trace.f32"), Buffer.from(tb.buffer));
  let pk = 0; for (const v of r.buf) pk = Math.max(pk, Math.abs(v));
  console.log(`${id}: rendered in ${((performance.now() - t) / 1000).toFixed(1)} s, peak ${pk.toFixed(3)}`);
  process.exit(0);
}
const loadBuf = (id: string) => new Float32Array(readFileSync(join(RD, id + ".f32")).buffer.slice(0));
const stages = (arg("--stage") || (song.score ? "members,mix" : "members,levels,mix,clips")).split(",");

if (song.score && (stages.includes("levels") || stages.includes("clips"))) {
  throw new Error("The levels and clips stages require the One-Winged Angel reference data");
}

/* ------------------------------------------------------------------ stage: members */
if (stages.includes("members")) {
  const jobs = +(arg("--jobs") || 8), queue = roster.map((m) => m.id); let fail = 0;
  const worker = async () => { while (queue.length) { const id = queue.shift()!;
    const p = Bun.spawn(["bun", new URL(import.meta.url).pathname, ...songOption, "--one", id], { stdout: "inherit", stderr: "inherit" });
    if ((await p.exited) !== 0) { fail++; console.error("FAILED", id); } } };
  await Promise.all(Array.from({ length: jobs }, worker));
  if (fail) process.exit(1);
}

/* ------------------------------------------------------------------ stage: levels */
if (stages.includes("levels")) {
  const HOP = 0.5, voices = loadVoices(), report: any = {};
  const stems = [...new Set(roster.map((m) => m.stem))];
  for (const s of stems) {
    const ms = roster.filter((m) => m.stem === s);
    const S = frameEnergy(readWavMono(join(W, "separated", s + ".wav"), 0, PIECE_DUR), HOP);
    const R = ms.map((m) => frameEnergy(loadBuf(m.id), HOP));
    const nf = Math.min(S.length, ...R.map((r) => r.length));
    const sorted = Array.from(S.slice(0, nf)).sort((a, b) => a - b), p95 = sorted[Math.floor(nf * 0.95)], eps = 1e-3 * p95;
    // frames used: the stem is active (> −30 dB re its 95th percentile) and at least one member sounds
    const use: number[] = []; for (let f = 0; f < nf; f++) if (S[f] > p95 * 1e-3 && R.some((r) => r[f] > 0)) use.push(f);
    const wgt = (f: number) => 1 / (S[f] + eps) ** 2;
    const act = R.map((r) => { const mx = Math.max(...r); return use.filter((f) => r[f] > mx * 1e-3).length; });
    const totS = use.reduce((a, f) => a + S[f], 0), totAct = act.reduce((a, b) => a + b, 0);
    const w0 = R.map((r, i) => { const e = use.reduce((a, f) => a + r[f], 0); return e > 0 ? (totS * act[i] / totAct) / e : 0; });
    // normal equations of the weighted problem + ridge
    const K = ms.length, Aq = Array.from({ length: K }, () => new Float64Array(K)), bq = new Float64Array(K), lam = new Float64Array(K);
    for (const f of use) { const wf = wgt(f); for (let i = 0; i < K; i++) { bq[i] += wf * R[i][f] * S[f]; for (let j = 0; j < K; j++) Aq[i][j] += wf * R[i][f] * R[j][f]; } }
    for (let i = 0; i < K; i++) lam[i] = 0.15 * Aq[i][i];
    const w = Float64Array.from(w0);
    for (let it = 0; it < 500; it++) for (let i = 0; i < K; i++) {      // projected coordinate descent
      if (Aq[i][i] <= 0) { w[i] = 0; continue; }
      let r = bq[i] + lam[i] * w0[i]; for (let j = 0; j < K; j++) if (j !== i) r -= Aq[i][j] * w[j];
      w[i] = Math.max(0, r / (Aq[i][i] + lam[i]));
    }
    ms.forEach((m, i) => {
      const g0 = Math.sqrt(w0[i]); let g = Math.sqrt(w[i]);
      g = E.clamp(g, 0.25 * g0, 4 * g0);
      report[m.id] = { stem: s, gain: +g.toPrecision(4), prior: +g0.toPrecision(4), activeFrames: act[i] };
      voices[m.id] = { ...(voices[m.id] || { spec: m.voice }), gain: +g.toPrecision(4) };
    });
    // fit quality: correlation of log energies over used frames
    const pred = use.map((f) => ms.reduce((a, m, i) => a + report[m.id].gain ** 2 * R[i][f], 0));
    const lx = use.map((f) => Math.log10(S[f] + eps)), ly = pred.map((p) => Math.log10(p + eps));
    const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length, mx = mean(lx), my = mean(ly);
    let sxy = 0, sxx = 0, syy = 0; lx.forEach((x, k) => { sxy += (x - mx) * (ly[k] - my); sxx += (x - mx) ** 2; syy += (ly[k] - my) ** 2; });
    const ratio = 10 * Math.log10(pred.reduce((a, b) => a + b, 0) / totS);
    report["_stem_" + s] = { frames: use.length, logEnergyCorr: +(sxy / Math.sqrt(sxx * syy)).toFixed(3), totalEnergyErrDb: +ratio.toFixed(2) };
    console.log(`levels ${s}: ${ms.map((m) => m.id + " " + report[m.id].gain).join(", ")}  corr ${report["_stem_" + s].logEnergyCorr}`);
  }
  voices._levels = { method: "per-stem weighted NNLS on 0.5 s K-weighted frame energies (render.ts --stage levels); gains are relative to the stems' true levels; the master is then normalised to −14 LUFS", report };
  writeFileSync(join(SCORE, "data/voices.json"), JSON.stringify(voices, null, 1));
}

/* ------------------------------------------------------------------ stage: mix */
const PAN: Record<string, number> = { vln1: -0.6, vln2: -0.35, vla: 0.15, vc: 0.4, cb: 0.65, hn: -0.35, tpt: 0.1, tbn: 0.3, tba: 0.45, picc: -0.2, fl: -0.15, ob: 0.0, cl: -0.05, bsn: 0.12, pno: -0.7, bells: -0.5, timp: 0.0, snare: 0.25, bd: 0.3, cym: 0.4, sop: -0.5, alto: -0.2, ten: 0.2, bass_ch: 0.5 };
// Hall send by section (further back = wetter), low instruments drier; WET is the return level.
const SEND: Record<string, number> = { strings: 0.30, woodwinds: 0.36, brass: 0.40, choir: 0.42, percussion: 0.40, keys: 0.38 };
const LOW = new Set(["cb", "tba", "bd", "timp", "bass_ch"]), WET = +(process.env.ORCH_WET ?? 0.9), GUEST_DB = +(process.env.ORCH_GUEST_DB ?? song.guestDb ?? -4.5);
const DRUM_MATCH = !song.score && process.env.ORCH_DRUM_MATCH !== "0", KICK = new Set(["bd", "timp"]), DUCK_DB = +(process.env.ORCH_DUCK_DB ?? 5), TARGET_LUFS = +(process.env.ORCH_LUFS ?? -15);
// Snare and cymbals are pure air, spread across the tune's register: a −6 dB bell at 800 Hz (Q 0.7) carves room
// for the melody and keeps their body (≈200 Hz) and crack (> 2 kHz). (The chorus measured 65 % of its 100–5000 Hz
// energy on the score's harmonics; 36 % of the rest came from the snare alone.)
// The levels stage matches the snare's energy to the drums stem, but a real snare's energy is a crack above 2 kHz
// and a fart snare's is air across the tune's register; trimmed by 4 dB so the choruses keep their melody.
const SNARE_TRIM = Math.pow(10, +(process.env.ORCH_SNARE_TRIM_DB ?? -4) / 20);
const CARVE: Record<string, { f: number; q: number; db: number }> = process.env.ORCH_CARVE === "0" ? {} : { snare: { f: 800, q: 0.7, db: -6 }, cym: { f: 800, q: 0.7, db: -6 } };
function peakEQ(x: Float32Array, f: number, q: number, db: number) { // RBJ peaking biquad, in place
  const A = Math.pow(10, db / 40), w = 2 * Math.PI * f / SR, al = Math.sin(w) / (2 * q), c = Math.cos(w);
  const a0 = 1 + al / A, b0 = (1 + al * A) / a0, b1 = -2 * c / a0, b2 = (1 - al * A) / a0, a1 = -2 * c / a0, a2 = (1 - al / A) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const x0 = x[i], y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x0; y2 = y1; y1 = y0; x[i] = y0; }
}
function limiter(L: Float32Array, R: Float32Array, ceil: number) {
  const n = L.length, La = Math.round(0.005 * SR), req = new Float32Array(n);
  for (let i = 0; i < n; i++) { const a = Math.max(Math.abs(L[i]), Math.abs(R[i])); req[i] = a > ceil ? ceil / a : 1; }
  const mn = new Float32Array(n); const dq: number[] = []; let h = 0;   // sliding min over [i, i+La]
  for (let i = n - 1; i >= 0; i--) { while (dq.length > h && req[dq[dq.length - 1]] >= req[i]) dq.pop(); dq.push(i); while (dq[h] > i + La) h++; mn[i] = req[dq[h]]; if (h > 4096) { dq.splice(0, h); h = 0; } }
  // box average of the sliding min over the last La samples (≤ the required gain at i, so no overs)
  let acc = La, g = 1, minG = 1; const kr = 1 - Math.exp(-1 / (0.08 * SR)), hop = Math.round(SR / 100), gr = new Float32Array(Math.ceil(n / hop)).fill(1);
  for (let i = 0; i < n; i++) { acc += mn[i] - (i >= La ? mn[i - La] : 1); const av = acc / La;
    const tgt = av; g = tgt < g ? tgt : g + (tgt - g) * kr; if (g > tgt) g = tgt; L[i] *= g; R[i] *= g; minG = Math.min(minG, g); const j = (i / hop) | 0; if (g < gr[j]) gr[j] = g; }
  // its gain at 100 Hz (the least in each 10 ms), beside the mix, to find where it works hardest
  writeFileSync(join(SCRATCH, "limiter-gain.f32"), Buffer.from(gr.buffer));
  return minG;
}
const ff = (a: string[]) => { const r = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...a], { stdio: "inherit" }); if (r.status !== 0) throw new Error("ffmpeg failed: " + a.join(" ")); };
function ebur(path: string) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", path, "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" });
  const t = r.stderr.slice(r.stderr.lastIndexOf("Summary")); const I = /I:\s+(-?[\d.]+) LUFS/.exec(t), P = /Peak:\s+(-?[\d.]+) dBFS/.exec(t);
  return { I: I ? +I[1] : NaN, TP: P ? +P[1] : NaN };
}
/** A gain curve from [start s, end s, dB] lifts, each eased in and out over half a second; null when there are none. */
function rideCurve(rides?: [number, number, number][]) {
  if (!rides?.length) return null;
  const g = new Float32Array(N).fill(1), ramp = 0.5;
  for (const [t0, t1, db] of rides) {
    const k = Math.pow(10, db / 20);
    for (let i = Math.max(0, Math.floor((t0 - ramp) * SR)); i < Math.min(N, Math.ceil((t1 + ramp) * SR)); i++) {
      const t = i / SR, u = Math.min(1, Math.max(0, (t - t0 + ramp) / ramp), Math.max(0, (t1 + ramp - t) / ramp));
      g[i] *= 1 + (k - 1) * (0.5 - 0.5 * Math.cos(Math.PI * u));
    }
  }
  return g;
}
if (stages.includes("mix")) {
  const voices = loadVoices(), L = new Float32Array(N), Rr = new Float32Array(N), SL = new Float32Array(N), SR_ = new Float32Array(N), DL = new Float32Array(N), DR = new Float32Array(N), KEY = new Float32Array(N);
  for (const m of roster) {
    if ((process.env.ORCH_MUTE || "").split(",").includes(m.id)) continue; // diagnosis only
    const b = loadBuf(m.id), g = (voices[m.id]?.gain ?? 1) * (m.id === "snare" ? SNARE_TRIM : 1);
    if (CARVE[m.id]) peakEQ(b, CARVE[m.id].f, CARVE[m.id].q, CARVE[m.id].db); // keep the snare's air out of the tune's register
    const pan = song.pan?.[m.id] ?? PAN[m.id] ?? 0;
    const th = (E.clamp(pan, -1, 1) + 1) * Math.PI / 4, gl = g * Math.cos(th) * Math.SQRT2, gr = g * Math.sin(th) * Math.SQRT2;
    const kick = KICK.has(m.id), oL = kick ? DL : L, oR = kick ? DR : Rr;
    for (let i = 0; i < N; i++) { oL[i] += b[i] * gl; oR[i] += b[i] * gr; }
    if (kick) for (let i = 0; i < N; i++) KEY[i] += Math.abs(b[i] * g);
    // hall send: seat-dependent depth, panned at half width so the reverb comes from the whole room
    const send = g * (song.hallSend?.[m.id] ?? SEND[m.section] ?? 0.34) * (LOW.has(m.id) ? 0.6 : 1), ths = (pan * 0.5 + 1) * Math.PI / 4;
    const sl = send * Math.cos(ths) * Math.SQRT2, sr = send * Math.sin(ths) * Math.SQRT2;
    for (let i = 0; i < N; i++) { SL[i] += b[i] * sl; SR_[i] += b[i] * sr; }
  }
  // Physically modelled guest voices from tools/chimera.ts.
  const CH = join(SCRATCH, "chimera"), GUEST_PAN: Record<string, number> = { sop: -0.3, alto: -0.1, ten: 0.1, bass_ch: 0.3, "flush-lead": 0, "flush-calls": 0.17, "flush-bridge": 0, "thunder-lead": 0, "thunder-gang": 0.24, "thunder-aside": -0.2, "thunder-body": -0.14, "thunder-scream": 0.14, "thunder-gang2": -0.5, "thunder-gang3": 0.6, "thunder-gang4": -0.8, "thunder-gang5": 0.8 };
  const guests = song.guests.filter((id) => existsSync(join(CH, id + ".wav")));
  if (song.guestDb !== undefined && guests.length !== song.guests.length && process.env.ORCH_GUESTS !== "0") {
    throw new Error("Run tools/chimera.ts for this song before mixing");
  }
  // Stale-render guard: songs whose words name their CHIMERA voice must mix renders made from
  // this form. Every rendered word starts at its cue (or right after the voice's previous word).
  for (const id of guests) {
    const words = (form.lyrics as { t: number; text: string; voice?: string; with?: string[] }[]).filter((w) => (w.voice === id || w.with?.includes(id)) && /[a-z]/i.test(w.text));
    if (!words.length) continue;
    const vel: [number, number, number][] = JSON.parse(readFileSync(join(CH, id + ".vel.json"), "utf8"));
    const off = words.map((w, k) => Math.abs((vel[k]?.[0] ?? Infinity) - w.t));
    if (vel.length !== words.length || Math.max(...off) > 0.25) {
      throw new Error(`${join(CH, id)}: CHIMERA render does not match form.json (${vel.length}/${words.length} words, worst ${(Math.max(...off) * 1000).toFixed(0)} ms); re-run tools/chimera.ts or fix ORCH_W`);
    }
    console.log(`guests: ${id} matches form.json (${words.length} words, worst start ${(Math.max(...off) * 1000).toFixed(1)} ms) from ${CH}`);
  }
  if (guests.length && process.env.ORCH_GUESTS !== "0") {
    const bufs = guests.map((id) => {
      const w44 = join(CH, id + ".44k.wav"); ff(["-i", join(CH, id + ".wav"), "-af", "aresample=44100:resampler=soxr", "-c:a", "pcm_f32le", w44]);
      const b = readWavMono(w44, 0, PIECE_DUR), vel: [number, number, number][] = JSON.parse(readFileSync(join(CH, id + ".vel.json"), "utf8"));
      // CHIMERA has no velocity: follow the part's (the outro fade), smoothed over 50 ms, held through rests
      const env = new Float32Array(N); let k = 0, cur = vel[0]?.[2] ?? 0.8;
      for (let i = 0; i < N; i++) { const t = i / SR; while (k < vel.length && vel[k][0] <= t) cur = vel[k++][2]; env[i] = cur; }
      let g = env[0], a = 1 - Math.exp(-1 / (0.05 * SR)); for (let i = 0; i < N; i++) { g += a * (env[i] - g); b[i] *= g; }
      return b;
    });
    // Like a lead vocal: while the guests sing, their loudness sits GUEST_DB above the orchestra's over the same
    // passages (the orchestra measured dry, in stereo, before the guests and the hall are added).
    const gL = new Float32Array(N); for (const b of bufs) for (let i = 0; i < N; i++) gL[i] += b[i];
    const on = new Uint8Array(N); for (const id of guests) for (const [s0, s1] of JSON.parse(readFileSync(join(CH, id + ".vel.json"), "utf8")) as [number, number][]) on.fill(1, Math.round(s0 * SR), Math.min(N, Math.round(s1 * SR)));
    let n = 0; for (let i = 0; i < N; i++) n += on[i];
    const pick = (x: Float32Array) => { const y = new Float32Array(n); let k = 0; for (let i = 0; i < N; i++) if (on[i]) y[k++] = x[i]; return y; };
    const orchL = lufs([pick(L), pick(Rr)]), guestL = lufs([pick(gL)]);
    const kG = Math.pow(10, (orchL + GUEST_DB - guestL) / 20);
    // Timed lifts against the record's section levels (song.rides), measured after the guest level is set so they
    // move only their own passages: the band's dry and hall-send buses, and each guest.
    const band = rideCurve(song.rides?.band), vox = rideCurve(song.rides?.guests);
    if (band) for (let i = 0; i < N; i++) { L[i] *= band[i]; Rr[i] *= band[i]; SL[i] *= band[i]; SR_[i] *= band[i]; }
    if (vox) for (const b of bufs) for (let i = 0; i < N; i++) b[i] *= vox[i];
    // The dry band and guest buses, for section-levels.py (private, beside the mix).
    writeWav(join(SCRATCH, "bus-band.wav"), [L, Rr]);
    const VL = new Float32Array(N), VR = new Float32Array(N);
    guests.forEach((id, j) => {
      const trim = Math.pow(10, (song.guestTrimDb?.[id] ?? 0) / 20); // per-voice offset from the shared guest level
      const pan = song.pan?.[id] ?? GUEST_PAN[id] ?? 0;
      const b = bufs[j].map((v) => v * trim), th = (pan + 1) * Math.PI / 4, gl = kG * Math.cos(th) * Math.SQRT2, gr = kG * Math.sin(th) * Math.SQRT2;
      const ths = (pan * 0.5 + 1) * Math.PI / 4, send = kG * SEND.choir * 0.85, sl = send * Math.cos(ths) * Math.SQRT2, sr = send * Math.sin(ths) * Math.SQRT2;
      for (let i = 0; i < N; i++) { L[i] += b[i] * gl; Rr[i] += b[i] * gr; SL[i] += b[i] * sl; SR_[i] += b[i] * sr; VL[i] += b[i] * gl; VR[i] += b[i] * gr; }
    });
    writeWav(join(SCRATCH, "bus-vocals.wav"), [VL, VR]);
    console.log(`guests: CHIMERA ${guests.join(", ")} at ${GUEST_DB >= 0 ? "+" : ""}${GUEST_DB} dB against the orchestra while they sing (${(n / SR).toFixed(0)} s; orchestra ${orchL.toFixed(1)} LUFS, guests ${guestL.toFixed(1)} LUFS before gain ${(20 * Math.log10(kG)).toFixed(1)} dB)`);
  }
  // Deep drums follow the recording section by section: for every bass-drum / timpani hit, how far the drums
  // stand out of everything else in 40–300 Hz over the first 100 ms (median per section), in the original stems
  // and in ours; the drum bus is automated by the difference (−3..+9 dB, 1 s crossfades between sections).
  if (DRUM_MATCH) {
    const band = (x: Float32Array) => { const y = Float32Array.from(x), a1 = 1 - Math.exp(-2 * Math.PI * 300 / SR), h = Math.exp(-2 * Math.PI * 40 / SR);
      for (let p = 0; p < 2; p++) { let l = 0; for (let i = 0; i < y.length; i++) { l += a1 * (y[i] - l); y[i] = l; } }
      for (let p = 0; p < 2; p++) { let xp = 0, yp = 0; for (let i = 0; i < y.length; i++) { const v = h * (yp + y[i] - xp); xp = y[i]; y[i] = v; yp = v; } }
      return y; };
    const STEMS = join(W, "separated"), oD = band(readWavMono(join(STEMS, "drums.wav"), 0, PIECE_DUR)), oR = new Float32Array(N);
    for (const st of ["bass", "other", "vocals", "piano"]) { const b = readWavMono(join(STEMS, st + ".wav"), 0, PIECE_DUR); for (let i = 0; i < N; i++) oR[i] += b[i]; }
    const oRb = band(oR), uD = new Float32Array(N), uR = new Float32Array(N);
    for (let i = 0; i < N; i++) { uD[i] = 0.5 * (DL[i] + DR[i]); uR[i] = 0.5 * (L[i] + Rr[i]); }
    const uDb = band(uD), uRb = band(uR);
    const en = (x: Float32Array, t: number) => { let e = 0; const a = Math.round(t * SR), b = Math.min(N, a + Math.round(0.1 * SR)); for (let i = a; i < b; i++) e += x[i] * x[i]; return e + 1e-12; };
    const hits = [...KICK].flatMap((id) => loadPart(id).map((n: any) => n.t)).filter((t: number) => t > 0.1 && t < PIECE_DUR - 0.2);
    const sections = form.sections as { name: string; start: number; end: number }[];
    const med = (a: number[]) => { const b = a.slice().sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
    const secGain = sections.map((sc) => {
      const hs = hits.filter((t: number) => t >= sc.start && t < sc.end);
      if (hs.length < 3) return 0;
      const o = med(hs.map((t: number) => 10 * Math.log10(en(oD, t) / en(oRb, t)))), u = med(hs.map((t: number) => 10 * Math.log10(en(uDb, t) / en(uRb, t))));
      return Math.max(-3, Math.min(9, o - u));
    });
    // the overall drum level stays where the levels stage put it: only the section-to-section shape changes
    const wts = sections.map((sc) => hits.filter((t: number) => t >= sc.start && t < sc.end).length), tot = wts.reduce((a, b) => a + b, 0) || 1;
    const mean = secGain.reduce((a, g, i) => a + g * wts[i], 0) / tot, gdb = secGain.map((g, i) => (wts[i] >= 3 ? g - mean : 0));
    const gainAt = (t: number) => { let k = sections.findIndex((sc) => t >= sc.start && t < sc.end); if (k < 0) k = sections.length - 1;
      const sc = sections[k], into = t - sc.start; let g = gdb[k]; if (into < 1 && k > 0) g = gdb[k - 1] + (g - gdb[k - 1]) * (0.5 - 0.5 * Math.cos(Math.PI * into)); return Math.pow(10, g / 20); };
    for (let i = 0; i < N; i += 256) { const g = gainAt(i / SR); for (let j = i; j < Math.min(N, i + 256); j++) { DL[j] *= g; DR[j] *= g; KEY[j] *= g; } }
    console.log("drum match by section (dB): " + sections.map((sc, i) => `${sc.name.replace(/ \(.*?\)/, "").replace(" - reprise", "ʳ")} ${gdb[i] >= 0 ? "+" : ""}${gdb[i].toFixed(1)}`).join(", "));
  }
  // Sidechain: the deep drums (bass drum, timpani) duck the low end of everything else by up to DUCK_DB for
  // ~150 ms on each hit, so they keep their punch when the tuba, contrabass, bassoons and basses are busy.
  if (DUCK_DB > 0) {
    const att = 1 - Math.exp(-1 / (0.003 * SR)), rel = 1 - Math.exp(-1 / (0.15 * SR)), env = new Float32Array(N); let e = 0;
    for (let i = 0; i < N; i++) { const x = KEY[i]; e += (x > e ? att : rel) * (x - e); env[i] = e; }
    const srt = Float32Array.from(env.filter((_, i) => i % 64 === 0 && env[i] > 1e-4)).sort(), ref = srt[Math.floor(srt.length * 0.95)] || 1;
    const lpA = 1 - Math.exp(-2 * Math.PI * 160 / SR);
    let duckSum = 0, duckN = 0;
    for (const ch of [L, Rr]) { let s1 = 0, s2 = 0;
      for (let i = 0; i < N; i++) { s1 += lpA * (ch[i] - s1); s2 += lpA * (s1 - s2); // 12 dB/oct low band; high = x − low
        const d = DUCK_DB * Math.min(1, env[i] / ref), g = Math.pow(10, -d / 20); ch[i] += s2 * (g - 1); if (ch === L && d > 0.5) { duckSum += d; duckN++; } } }
    console.log(`duck: deep drums duck the rest's low band (< 160 Hz) by up to ${DUCK_DB} dB; mean ${(duckSum / Math.max(1, duckN)).toFixed(1)} dB over ${(duckN / SR).toFixed(0)} s`);
  }
  for (let i = 0; i < N; i++) { L[i] += DL[i]; Rr[i] += DR[i]; }
  // the send is high-passed (two poles at 140 Hz) so the low end stays dry and tight, then convolved with the hall
  const hpA = Math.exp(-2 * Math.PI * 140 / SR);
  for (const s of [SL, SR_]) for (let pass = 0; pass < 2; pass++) { let xp = 0, yp = 0; for (let i = 0; i < N; i++) { const y = hpA * (yp + s[i] - xp); xp = s[i]; s[i] = y; yp = y; } }
  const [hL, hR] = hallIR(SR), wL = convolve(SL, hL), wR = convolve(SR_, hR);
  let eD = 0, eW = 0; for (let i = 0; i < N; i++) { eD += L[i] * L[i] + Rr[i] * Rr[i]; eW += wL[i] * wL[i] + wR[i] * wR[i]; }
  for (let i = 0; i < N; i++) { L[i] += WET * wL[i]; Rr[i] += WET * wR[i]; }
  console.log(`hall: direct-to-reverb ${(10 * Math.log10(eD / (WET * WET * eW))).toFixed(1)} dB`);
  const pre = lufs([L, Rr]), k = Math.pow(10, (TARGET_LUFS - pre) / 20);
  for (let i = 0; i < N; i++) { L[i] *= k; Rr[i] *= k; }
  const minG = limiter(L, Rr, Math.pow(10, (song.ceilingDb ?? -2.0) / 20)); // -2.0 dBFS sample ceiling keeps the Opus/MP3 encodes under -1 dBTP (songs with sharper transients set their own)
  const wav = join(SCRATCH, "mix.wav"); writeWav(wav, [L, Rr]);
  ff(["-i", wav, "-c:a", "libopus", "-b:a", "128k", "-vbr", "on", join(MEDIA, "mix.ogg")]);
  ff(["-i", wav, "-c:a", "libmp3lame", "-b:a", "160k", join(MEDIA, "mix.mp3")]);
  const meas = ebur(wav), measOgg = ebur(join(MEDIA, "mix.ogg"));
  console.log(`mix: pre-norm ${pre.toFixed(2)} LUFS, gain ${(20 * Math.log10(k)).toFixed(2)} dB, limiter min gain ${(20 * Math.log10(minG)).toFixed(2)} dB; wav ${meas.I} LUFS / ${meas.TP} dBTP; ogg ${measOgg.I} LUFS / ${measOgg.TP} dBTP`);
  // traces at 30 fps, frame-major [frame][member][field]
  const FPS = 30, frames = Math.ceil(PIECE_DUR * FPS), M = roster.length, B = 256;
  const tr = roster.map((m) => { const a = new Float32Array(readFileSync(join(RD, m.id + ".trace.f32")).buffer.slice(0)); const nb = a.length / 5; return Object.fromEntries(FIELDS.map((f, j) => [f, a.subarray(j * nb, (j + 1) * nb)])) as Record<string, Float32Array>; });
  const pick = new Int32Array(frames * M).fill(-1);
  for (let f = 0; f < frames; f++) {
    const b0 = Math.floor(f / FPS * SR / B), b1 = Math.max(b0 + 1, Math.floor((f + 1) / FPS * SR / B));
    for (let q = 0; q < M; q++) { let best = -1, bl = 0; const lv = tr[q].level; for (let b = b0; b < b1 && b < lv.length; b++) if (lv[b] > bl) { bl = lv[b]; best = b; } pick[f * M + q] = best; }
  }
  const scale: Record<string, number> = {};
  for (const fld of ["ap", "P", "flow", "level"]) { let mx = 0; for (let f = 0; f < frames; f++) for (let q = 0; q < M; q++) { const b = pick[f * M + q]; if (b >= 0) mx = Math.max(mx, tr[q][fld][b]); } scale[fld] = +mx.toPrecision(5); }
  scale.f0 = 4000;
  const bin = new Uint8Array(frames * M * 5), lf = Math.log2(4000 / 20);
  for (let f = 0; f < frames; f++) for (let q = 0; q < M; q++) {
    const b = pick[f * M + q], o = (f * M + q) * 5; if (b < 0) continue;
    FIELDS.forEach((fld, j) => {
      const x = tr[q][fld][b];
      bin[o + j] = fld === "f0" ? (x > 0 ? E.clamp(Math.round(255 * Math.log2(Math.max(x, 20) / 20) / lf), 1, 255) : 0) : E.clamp(Math.round(255 * x / (scale[fld] || 1)), 0, 255);
    });
  }
  writeFileSync(join(MEDIA, "traces.bin"), bin);
  if (song.score) writeFileSync(join(MEDIA, "traces.b64.txt"), Buffer.from(bin).toString("base64"));
  writeFileSync(join(MEDIA, "traces.json"), JSON.stringify({ fps: FPS, frames, members: roster.map((m) => m.id), fields: [...FIELDS], scale, layout: "frame-major", f0: "log: byte = round(255*log2(f0/20)/log2(4000/20)), 0 = unvoiced", source: "orchestra/tools/render.ts: per member, the loudest 256-sample engine block in each frame (level = engine RMS × velocity, not including the mix gain)" }, null, 1));
  console.log(`traces: ${frames} frames × ${M} members × 5 fields`);
}

/* ------------------------------------------------------------------ stage: clips (local only) */
if (stages.includes("clips")) {
  globalThis.window = globalThis as any;
  const D = (await import(join(ROOT, "web/audition-data.js")), (globalThis as any).ORCH);
  const voices = loadVoices();
  const tmp = join(SCRATCH, "clips"); mkdirSync(tmp, { recursive: true });
  const lufsOfFile = (p: string) => ebur(p).I;
  const write = (name: string, x: Float32Array, targetLufs: number) => {
    let cur = lufs([x]); const k = isFinite(cur) && cur > -69 ? Math.pow(10, (targetLufs - cur) / 20) : 1;
    let pk = 0; for (let i = 0; i < x.length; i++) { x[i] *= k; pk = Math.max(pk, Math.abs(x[i])); }
    if (pk > 0.95) for (let i = 0; i < x.length; i++) x[i] *= 0.95 / pk;
    const w = join(tmp, name + ".wav"); writeWav(w, [x]); ff(["-i", w, "-c:a", "libmp3lame", "-b:a", "128k", join(LOCAL, name + ".mp3")]);
  };
  const seg = (b: Float32Array, t0: number, dur: number) => b.slice(Math.round(t0 * SR), Math.round((t0 + dur) * SR));
  const bufs: Record<string, Float32Array> = Object.fromEntries(roster.map((m) => [m.id, loadBuf(m.id)]));
  const clips: any = {};
  for (const m of roster) {
    const ex = D.excerpts[m.id]; if (!ex || ex.t0 == null) continue;
    const stemClip = join(LOCAL, m.id + ".stem.mp3"); const ref = existsSync(stemClip) ? lufsOfFile(stemClip) : -20;
    write(m.id + ".fart", seg(bufs[m.id], ex.t0, 8), ref);
    const grp = new Float32Array(Math.round(8 * SR));
    for (const o of roster) if (o.stem === m.stem) { const s = seg(bufs[o.id], ex.t0, 8), g = voices[o.id]?.gain ?? 1; for (let i = 0; i < grp.length; i++) grp[i] += (s[i] || 0) * g; }
    write(m.id + ".fartstem", grp, ref);
    clips[m.id] = { t0: ex.t0, section: ex.section, stemLufs: +ref.toFixed(1) };
  }
  // 30 s full-mix comparison at the first chorus
  const T0 = 69.21, TD = 30;
  ff(["-ss", String(T0), "-t", String(TD), "-i", join(W, "mix.wav"), "-af", "loudnorm=I=-16:TP=-1.5:LRA=20:linear=true", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "160k", join(LOCAL, "fullmix.orig.mp3")]);
  ff(["-ss", String(T0), "-t", String(TD), "-i", join(SCRATCH, "mix.wav"), "-af", "loudnorm=I=-16:TP=-1.5:LRA=20:linear=true", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "160k", join(LOCAL, "fullmix.fart.mp3")]);
  const pub = Object.fromEntries(Object.entries(voices).filter(([k]) => !k.startsWith("_")).map(([k, v]: any) => [k, { gain: v.gain, spec: v.spec, before: v.fit?.before && { d: v.fit.before.d, comp: v.fit.before.comp, pitch: v.fit.before.pitch }, after: v.fit?.after && { d: v.fit.after.d, comp: v.fit.after.comp, pitch: v.fit.after.pitch }, notes: v.fit?.notes?.length, stemFP: v.fit?.stem?.fp, afterFP: v.fit?.after?.fp }]));
  writeFileSync(join(LOCAL, "ab-data.js"), "window.AB=" + JSON.stringify({ built: new Date().toISOString(), roster: roster.map((m) => ({ id: m.id, name: m.name, section: m.section, stem: m.stem, preset: m.voice.preset })), clips, voices: pub, pairs: voices._pairs, levels: voices._levels?.report, full: { t0: T0, dur: TD } }) + ";\n");
  console.log("clips written to web/local/");
}
