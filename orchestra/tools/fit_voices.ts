// Fit each fart-orchestra member's FartBench voice to the real instrument it imitates.
//
//   bun orchestra/tools/fit_voices.ts [--jobs 8] [--only id,id]   (run it through agent-run)
//
// 1. Exposed notes: from the agreed parts, the member's notes where few other parts of the same stem sound
//    in a colliding register (scored from the parts), whose pitch is confirmed in the stem (harmonic comb
//    salience at the written pitch beats a semitone either side) and which are not near-silent.
// 2. Fingerprint of the stem at each exposed note (pitched: harmonic profile k=1..10 in dB re the strongest,
//    noise-to-harmonic ratio, spectral centroid re f0, attack time, + decay for struck members; unpitched:
//    7-band energy profile, centroid, attack, decay at the hit) and of the same notes rendered alone with a
//    candidate voice (same seeds, durations, velocities and room as the full render).
// 3. Search the engine params around the roster voice (random start + pattern search), inside guard rails
//    that keep it a fart (see GUARDS), rejecting candidates whose rendered pitch (YIN) drifts from the notes.
// 4. Distinctness: members sharing a stem and register must stay apart (fingerprint distance between their
//    voices on common notes ≥ TAU); offenders are refitted with a penalty.
// Writes orchestra/data/voices.json (spec + fit metrics; keeps any existing gain) and $SCRATCH/fit/<id>.json.
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { song } from "./song-paths.ts";
import { E, ROOT, SCRATCH, SR, roster, byId, loadPart, loadVoices, kind, PERC_FIXED, PERC_WIN, renderPart, readWavMono, fingerprint, meanDist, meanFP, yinF0, cents, W, collisionMask, analysisRegion, type Member, type Note, type FP, type Mask } from "./audio-lib.ts";

if (song.score) throw new Error("Voice fitting requires the One-Winged Angel reference data");
const FITDIR = join(SCRATCH, "fit");
mkdirSync(FITDIR, { recursive: true });
const STEM = (s: string) => join(W, "separated", s + ".wav");
const TAU = 0.25;            // minimum voice-to-voice fingerprint distance for members sharing a stem and register
const MAX_NOTES = 10;

/* ------------------------------------------------------------------ exposed notes */
type Sel = { n: Note; idx: number; conflict: number; fp: FP; mask?: Mask };
function conflictWeight(d: number) { return Math.abs(d) <= 12 ? 1 : d < 0 ? 0.6 : 0.3; } // d = other.midi - note.midi
export function selectExposed(m: Member, parts: Record<string, Note[]>): { sel: Sel[]; considered: number } {
  const notes = parts[m.id], k = kind(m.id);
  const others = roster.filter((o) => o.stem === m.stem && o.id !== m.id && parts[o.id]);
  const win = (n: Note) => (k === "unpitched" ? (PERC_WIN[m.id] || 0.2) : k === "struck" ? 0.3 : n.dur);
  const minDur = k === "sustained" ? 0.15 : 0;
  let cand = notes.map((n, idx) => ({ n, idx })).filter(({ n }) => n.dur >= minDur && n.t + 3 < 431 && n.art !== "roll");
  if (cand.length < 12 && k === "sustained") cand = notes.map((n, idx) => ({ n, idx })).filter(({ n }) => n.dur >= 0.06);
  const scored = cand.map(({ n, idx }) => {
    const a = n.t - (k === "sustained" ? 0 : 0.05), b = n.t + win(n);
    let c = 0;
    const add = (o: Note, pitchedOther: boolean) => {
      const oe = o.t + Math.max(o.dur, 0.15); if (o.t >= b || oe <= a) return;
      const ov = (Math.min(b, oe) - Math.max(a, o.t)) / (b - a);
      c += ov * (pitchedOther && k !== "unpitched" ? conflictWeight(o.midi - n.midi) : 1);
    };
    for (const o of others) for (const on of parts[o.id]) { if (on.t > b) break; add(on, !!o.range); }
    for (const on of notes) { if (on === n) continue; if (on.t > b) break; add(on, true); }
    return { n, idx, conflict: c };
  }).sort((p, q) => p.conflict - q.conflict || q.n.dur - p.n.dur || (q.n.vel ?? 0.8) - (p.n.vel ?? 0.8));
  // collision mask from the parts: partials of other same-stem notes covering >= 30 % of the analysis region
  const maskOf = (n: Note) => {
    if (!m.range) return undefined;
    const [ra, rb] = analysisRegion(0, n, m.id), t0 = n.t + ra / SR, t1 = n.t + rb / SR, f0s: number[] = [];
    for (const o of roster) { if (o.stem !== m.stem || !o.range || !parts[o.id]) continue;
      for (const on of parts[o.id]) { if (on === n) continue; if (on.t >= t1) break;
        const ov = Math.min(t1, on.t + Math.max(on.dur, 0.1) + 0.05) - Math.max(t0, on.t); if (ov > 0.3 * (t1 - t0)) f0s.push(E.midiHz(on.midi)); } }
    return collisionMask(n, f0s);
  };
  const clean6 = (mk?: Mask) => (mk ? mk.hk.slice(0, 6).filter(Boolean).length + 0.5 * mk.gk.slice(0, 6).filter(Boolean).length : 0);
  const ranked = scored.slice(0, 600).map((s) => ({ ...s, mask: maskOf(s.n) }))
    .sort((p, q) => clean6(q.mask) - clean6(p.mask) || p.conflict - q.conflict || q.n.dur - p.n.dur);
  // spread over the piece: at least 1.5 s apart and not the same pitch more than twice
  const pool: typeof ranked = [], perPitch: Record<number, number> = {};
  for (const s of ranked) {
    if (pool.length >= 30) break;
    if (pool.some((p) => Math.abs(p.n.t - s.n.t) < 1.5)) continue;
    if ((perPitch[s.n.midi] || 0) >= (k === "unpitched" ? 99 : 2)) continue;
    perPitch[s.n.midi] = (perPitch[s.n.midi] || 0) + 1; pool.push(s);
  }
  const withFp = pool.map((s) => {
    const x = readWavMono(STEM(m.stem), s.n.t - 0.1, s.n.t + Math.max(s.n.dur, 0.3) + 2.7);
    return { ...s, fp: fingerprint(x, Math.round(0.1 * SR), s.n, m.id) };
  });
  const loud = Math.max(...withFp.map((s) => s.fp.energy));
  let ok = withFp.filter((s) => s.fp.energy > loud - 30 && (s.fp.sal == null || s.fp.sal >= 2));
  if (ok.length < 4) ok = withFp.filter((s) => s.fp.energy > loud - 30).sort((p, q) => (q.fp.sal ?? 0) - (p.fp.sal ?? 0)).slice(0, 6);
  return { sel: ok.slice(0, MAX_NOTES), considered: cand.length };
}

/* ------------------------------------------------------------------ rendering + scoring a candidate voice */
function renderFPs(m: Member, voice: any, sel: { n: Note; idx: number }[], withPitch = false) {
  const fps: FP[] = [], errs: number[] = [];
  for (const s of sel) {
    const r = renderPart(m, voice, [s.n], s.n.t - 0.1, s.n.t + Math.max(s.n.dur, 0.3) + 2.7, false, () => s.idx);
    const off = Math.round(0.1 * SR);
    fps.push(fingerprint(r.buf, off, s.n, m.id));
    if (withPitch && m.range) {
      const k = kind(m.id), f = E.midiHz(s.n.midi);
      const dur = PERC_FIXED.has(m.id) && voice.duration ? voice.duration : s.n.dur;
      const a = off + Math.round(SR * (k === "struck" ? 0.01 : Math.min(0.05, 0.2 * dur))), b = off + Math.round(SR * Math.max(0.06, k === "struck" ? Math.min(0.25, dur) : dur * 0.85));
      errs.push(cents(yinF0(r.buf, a, b, f), Math.min(f, 4000)));
    }
  }
  return { fps, errs };
}
function pitchStats(errs: number[]) {
  const v = errs.filter((e) => isFinite(e)), abs = v.map(Math.abs).sort((a, b) => a - b);
  const med = abs.length ? abs[abs.length >> 1] : NaN, gross = errs.filter((e) => !isFinite(e) || Math.abs(e) > 100).length / Math.max(1, errs.length);
  return { medianAbsCents: +med.toFixed(1), grossFrac: +gross.toFixed(2), ok: abs.length > 0 && med <= 30 && gross <= 0.15 };
}

/* ------------------------------------------------------------------ search space and guard rails */
type P = { k: string; lo: number; hi: number; discrete?: number[] };
function space(m: Member, start: any): P[] {
  const k = kind(m.id), t0 = start.tension;
  const ps: P[] = [
    { k: "pressure", lo: 0.35, hi: 1 },
    { k: "tension", lo: Math.max(0, t0 - 0.35), hi: Math.min(1, t0 + 0.35) },
    { k: "wetness", lo: 0.03, hi: 0.7 },
    { k: "flutter", lo: 0.08, hi: 0.8 },
    { k: "cheeks", lo: 0.1, hi: 1 },
    { k: "breath", lo: 0, hi: m.id === "fl" ? 0.75 : 0.6 },
    { k: "potency", lo: 0, hi: 1 },
    { k: "room", lo: 0.05, hi: 0.7 },
    { k: "decay", lo: 0, hi: 0.9 },
    { k: "surface", lo: 0, hi: 4, discrete: [0, 1, 2, 3, 4] },
  ];
  if (k === "sustained") ps.push({ k: "swell", lo: 0, hi: 0.2 });
  if (PERC_FIXED.has(m.id) && m.id !== "cym") ps.push(m.id === "timp" ? { k: "duration", lo: 0.3, hi: 1.5 } : m.id === "bells" ? { k: "duration", lo: 0.15, hi: 1.0 } : m.id === "snare" ? { k: "duration", lo: 0.06, hi: 0.11 } : { k: "duration", lo: 0.06, hi: 0.6 });
  // the snare is one hit per note: no burst train (a 5 Hz train put 3 stutters on every written note)
  return ps;
}
// GUARDS: never stealth, never clench; breath capped (0.6, flutes 0.75); wetness ≥ 0.03 and flutter ≥ 0.08,
// with wetness + flutter ≥ 0.15 so the valve always sputters or wobbles a little; pitched members keep the
// roster's inflection (|bend| ≤ 1 st). Everything else stays inside the engine's documented ranges.
function guard(v: any) {
  v.stealth = 0; v.clench = 0;
  if (v.wetness + v.flutter < 0.15) v.flutter = 0.15 - v.wetness;
  if (v.bend != null) v.bend = E.clamp(v.bend, -1, 1);
  return v;
}
const r3 = (x: number) => Math.round(x * 1000) / 1000;
function toSpec(m: Member, x: Record<string, number>) {
  const sp: any = { preset: m.voice.preset };
  for (const k in x) sp[k] = r3(x[k]);
  if (m.voice.bend != null) sp.bend = m.voice.bend;
  if (m.voice.duration != null && sp.duration == null) sp.duration = m.voice.duration;
  if (m.id === "snare") sp.burst = 0;
  return guard(sp);
}

/* ------------------------------------------------------------------ fit one member */
export type Avoid = { id: string; sel: { n: Note; idx: number }[]; fps: FP[] };
export function fitMember(m: Member, sel: Sel[], opts: { avoid?: Avoid[]; budget?: number; seed?: number } = {}) {
  const stemFP = sel.map((s) => s.fp);
  const sv = E.resolveSpec(m.voice).v;
  const startX: Record<string, number> = {};
  const ps = space(m, sv);
  for (const p of ps) startX[p.k] = p.k === "swell" ? 0 : p.k === "duration" ? (m.voice.duration ?? sv.duration) : sv[p.k];
  for (const p of ps) startX[p.k] = E.clamp(startX[p.k], p.lo, p.hi);
  let evals = 0;
  const cache = new Map<string, any>();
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
  const before = evalX(startX);
  const beforePitch = pitchOk(before.spec);
  let best = before, bestPitch = beforePitch;
  if (!beforePitch.ok) best = { ...before, J: before.J + 1 };   // a failing start is beatable by any in-tune voice
  const accept = (c: any) => {
    if (!(c.J < best.J - 1e-4)) return false;
    const pc = pitchOk(c.spec); if (!pc.ok) return false;
    best = c; bestPitch = pc; return true;
  };
  let rs = (opts.seed ?? 12345) >>> 0;
  const rnd = () => { rs = (Math.imul(rs, 1664525) + 1013904223) >>> 0; return rs / 4294967296; };
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  const budget = opts.budget ?? 320;
  // A: random exploration around the start
  for (let r = 0; r < 36 && evals < budget; r++) {
    const x: Record<string, number> = {};
    for (const p of ps) {
      if (p.discrete) x[p.k] = rnd() < 0.5 ? startX[p.k] : p.discrete[Math.floor(rnd() * p.discrete.length)];
      else x[p.k] = E.clamp(startX[p.k] + gauss() * 0.22 * (p.hi - p.lo), p.lo, p.hi);
    }
    accept(evalX(x));
  }
  // B: pattern search from the best
  for (const step of [0.16, 0.08, 0.04, 0.02]) {
    for (let sweep = 0; sweep < 3 && evals < budget; sweep++) {
      let improved = false;
      const order = ps.slice().sort(() => rnd() - 0.5);
      for (const p of order) {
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

/* ------------------------------------------------------------------ distinctness */
function overlap(a: Member, b: Member) { if (!a.range || !b.range) return a.stem === b.stem && !a.range && !b.range ? 99 : 0; return Math.min(a.range[1], b.range[1]) - Math.max(a.range[0], b.range[0]); }
function commonNotes(a: Member, b: Member, selA: Sel[], selB: Sel[]) {
  if (!a.range || !b.range) return selA.slice(0, 6);
  const inB = selA.filter((s) => s.n.midi >= b.range![0] && s.n.midi <= b.range![1]);
  const inA = selB.filter((s) => s.n.midi >= a.range![0] && s.n.midi <= a.range![1]);
  return (inB.length >= 3 ? inB : inB.concat(inA)).slice(0, 6);
}
/** voice-to-voice distance: member a's voice vs member b's voice playing the same notes (rendered as a) */
function voiceDist(a: Member, specA: any, b: Member, specB: any, notes: { n: Note; idx: number }[]) {
  // both render through a's member class (pitched/struck), so only the voice differs
  const fa = renderFPs(a, specA, notes).fps, fb = renderFPs(a, specB, notes).fps;
  return meanDist(fa, fb).d;
}

/* ------------------------------------------------------------------ main */
const args = process.argv.slice(2);
const arg = (k: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const parts: Record<string, Note[]> = Object.fromEntries(roster.map((m) => [m.id, loadPart(m.id)]));

if (args.includes("--one") && !arg("--one")) { console.error("--one needs a member id"); process.exit(2); }
if (arg("--one")) {
  const m = byId(arg("--one")!);
  const t = performance.now();
  const { sel, considered } = selectExposed(m, parts);
  const res = fitMember(m, sel);
  const out = { id: m.id, ...res, notes: sel.map((s) => ({ cleanHarm: s.mask ? s.mask.hk.filter(Boolean).length + "/" + s.mask.hk.length : null, t: +s.n.t.toFixed(3), dur: +s.n.dur.toFixed(3), midi: s.n.midi, idx: s.idx, conflict: +s.conflict.toFixed(2), sal: s.fp.sal != null ? +s.fp.sal.toFixed(1) : null })), considered, secs: +((performance.now() - t) / 1000).toFixed(1) };
  writeFileSync(join(FITDIR, m.id + ".json"), JSON.stringify(out, null, 1));
  console.log(`${m.id}: d ${res.before.d} -> ${res.after.d}  (${res.evals} evals, ${sel.length} notes, ${out.secs}s)`);
  process.exit(0);
}

const jobs = +(arg("--jobs") || 8);
const only = arg("--only")?.split(",");
const ids = roster.map((m) => m.id).filter((id) => !only || only.includes(id));
// phase 1: one process per member
{
  const queue = ids.slice(); let fail = 0;
  const worker = async () => { while (queue.length) { const id = queue.shift()!;
    const p = Bun.spawn(["bun", new URL(import.meta.url).pathname, "--one", id], { stdout: "inherit", stderr: "inherit" });
    if ((await p.exited) !== 0) { fail++; console.error("FAILED", id); } } };
  await Promise.all(Array.from({ length: jobs }, worker));
  if (fail) process.exit(1);
}
// phase 2: distinctness between members sharing a stem and register
const fits: Record<string, any> = Object.fromEntries(roster.map((m) => [m.id, existsSync(join(FITDIR, m.id + ".json")) ? JSON.parse(readFileSync(join(FITDIR, m.id + ".json"), "utf8")) : null]));
const selOf: Record<string, Sel[]> = {};
const getSel = (id: string) => (selOf[id] ||= selectExposed(byId(id), parts).sel);
const pairs: [string, string][] = [];
for (let i = 0; i < roster.length; i++) for (let j = i + 1; j < roster.length; j++) { const a = roster[i], b = roster[j]; if (a.stem === b.stem && overlap(a, b) >= 7 && fits[a.id] && fits[b.id]) pairs.push([a.id, b.id]); }
const pairReport: any[] = [];
for (let round = 0; round < 3; round++) {
  const bad: [string, string, number][] = [];
  pairReport.length = 0;
  for (const [ia, ib] of pairs) {
    const a = byId(ia), b = byId(ib), notes = commonNotes(a, b, getSel(ia), getSel(ib));
    const dAfter = voiceDist(a, fits[ia].spec, b, fits[ib].spec, notes);
    const dBefore = voiceDist(a, a.voice, b, b.voice, notes);
    pairReport.push({ a: ia, b: ib, before: +dBefore.toFixed(3), after: +dAfter.toFixed(3) });
    if (dAfter < TAU) bad.push([ia, ib, dAfter]);
  }
  console.log(`distinctness round ${round}: ${bad.length} pairs under ${TAU}`, bad.map((x) => `${x[0]}/${x[1]} ${x[2].toFixed(3)}`).join(", "));
  if (!bad.length || round === 2) break;
  // refit the member of each bad pair whose own fit is better (it has more slack), penalising closeness to the other
  const refit = new Map<string, string[]>();
  for (const [ia, ib] of bad) { const who = fits[ia].after.d <= fits[ib].after.d ? ia : ib, other = who === ia ? ib : ia; refit.set(who, [...(refit.get(who) || []), other]); }
  for (const [id, avoidIds] of refit) {
    const m = byId(id), sel = getSel(id);
    const avoid: Avoid[] = avoidIds.map((oid) => { const notes = commonNotes(m, byId(oid), sel, getSel(oid)); return { id: oid, sel: notes, fps: renderFPs(m, fits[oid].spec, notes).fps }; });
    const res = fitMember(m, sel, { avoid, budget: 260, seed: 777 + round });
    console.log(`refit ${id} avoiding ${avoidIds}: d ${fits[id].after.d} -> ${res.after.d}`, res.after.pair);
    fits[id] = { ...fits[id], ...res, before: fits[id].before, refit: avoidIds };
    writeFileSync(join(FITDIR, id + ".json"), JSON.stringify(fits[id], null, 1));
  }
}
// write voices.json (keeps gains computed by render.ts --levels)
const prev = loadVoices();
const out: any = { _readme: "Fitted FartBench voices per member (orchestra/tools/fit_voices.ts). spec: engine params (preset = roster starting point; swell = orchestra extension, a pressure ramp in s). gain: linear level from render.ts --levels. fit: fingerprint distance to the stem at exposed notes (1 ≈ clearly audible difference), before = roster voice, after = fitted.", _pairs: pairReport };
for (const m of roster) {
  const f = fits[m.id]; if (!f) { if (prev[m.id]) out[m.id] = prev[m.id]; continue; }
  out[m.id] = { spec: f.spec, gain: prev[m.id]?.gain ?? 1, fit: { before: f.before, after: f.after, stem: f.stem, notes: f.notes, evals: f.evals, refit: f.refit } };
}
writeFileSync(join(ROOT, "data/voices.json"), JSON.stringify(out, null, 1));
console.log("wrote data/voices.json");
for (const m of roster) if (fits[m.id]) console.log(m.id.padEnd(8), String(fits[m.id].before.d).padEnd(6), "->", fits[m.id].after.d, " pitch", fits[m.id].after.pitch.medianAbsCents);
