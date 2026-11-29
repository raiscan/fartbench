// FartBench automated evaluator (Section A of spec/RUBRIC.md, 45 pts).
// Usage: bun harness/evaluate.ts <submission.html | dir-with-index.html> ... [--out results]
//        bun harness/evaluate.ts --all            (every runs/*/index.html)
import { chromium, type Browser, type Page } from "playwright-core";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { homedir } from "node:os";
import { analyse, cents, clickiness, dist, featureVector, pitchAt, pitchTrack, pixelDiff, spectrogramPng, wav, type Features } from "./analysis";
import { daisyScore, melodyMatch } from "./daisy";

const CANON = ["pressure", "tension", "wetness", "flutter", "duration", "pitch", "seed"];
const CATS = ["squeaker", "trumpet", "tuba", "wet", "machinegun", "motorboat", "deflate", "bathtub", "stifled", "sbd", "question", "pfft", "note"];
const SR = 24000; // analysis rate; 48k is checked separately
const BASE = { pressure: 0.6, tension: 0.5, wetness: 0.2, flutter: 0.2, duration: 1.5, pitch: null, seed: 1 };
const MAX_PRESETS = 48;

interface Check { id: string; pts: number; max: number; detail: string }
interface Rendered { x?: Float32Array; ms: number; type?: string; error?: string }

export function chromePath(): string | undefined {
  if (process.env.FARTBENCH_CHROME) return process.env.FARTBENCH_CHROME;
  const cache = join(homedir(), ".cache/ms-playwright");
  if (existsSync(cache)) {
    for (const d of readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse()) {
      for (const sub of ["chrome-linux64/chrome", "chrome-linux/chrome", "chrome-mac/Chromium.app/Contents/MacOS/Chromium", "chrome-win/chrome.exe"]) {
        const p = join(cache, d, sub);
        if (existsSync(p)) return p;
      }
    }
  }
  for (const p of ["/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome"]) if (existsSync(p)) return p;
  return undefined;
}

export async function launch(): Promise<Browser> {
  return chromium.launch({
    executablePath: chromePath(),
    headless: true,
    args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"],
  });
}

async function render(page: Page, spec: unknown, sr = SR, method: "render" | "perform" | "demo" = "render", capSec = 12): Promise<Rendered> {
  try {
    const r = await page.evaluate(async ([spec, sr, method, capSec]) => {
      const fb = (window as any).fartbench;
      if (typeof fb[method] !== "function") throw new Error(`fartbench.${method} is not a function`);
      const t0 = performance.now();
      const out = await Promise.race([
        fb[method](spec, { sampleRate: sr }),
        new Promise((_, rej) => setTimeout(() => rej(new Error("render timeout (20 s)")), 20000)),
      ]);
      const ms = performance.now() - t0;
      let a: any = out;
      const type = out?.constructor?.name ?? typeof out;
      if (a && typeof a.getChannelData === "function") a = a.getChannelData(0);
      if (Array.isArray(a)) a = Float32Array.from(a);
      if (!(a instanceof Float32Array)) throw new Error(`render returned ${type}, not Float32Array`);
      a = a.subarray(0, Math.min(a.length, (sr as number) * (capSec as number)));
      const bytes = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
      let s = "";
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000) as any);
      return { ms, type, b64: btoa(s) };
    }, [spec, sr, method, capSec] as const);
    const buf = Buffer.from(r.b64, "base64");
    const x = new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
    return { x, ms: r.ms, type: r.type };
  } catch (e: any) {
    return { ms: 0, error: String(e?.message ?? e).slice(0, 300) };
  }
}

const strip = ({ f0Track, ...rest }: Features) => rest;
const r2 = (n: number) => Math.round(n * 100) / 100;

async function shotDiffDuringPlay(page: Page, spec: Record<string, unknown>) {
  const idle1 = await page.screenshot();
  await page.waitForTimeout(350);
  const idle2 = await page.screenshot();
  const idleDiff = pixelDiff(idle1, idle2);
  await page.evaluate((spec) => {
    (window as any).__fbPlay = Promise.resolve().then(() => (window as any).fartbench.play(spec)).catch((e: any) => ((window as any).__fbPlayErr = String(e)));
  }, spec);
  let best = 0, bestShot = idle2;
  for (const t of [250, 450, 450]) {
    await page.waitForTimeout(t);
    const s = await page.screenshot();
    const d = pixelDiff(idle2, s);
    if (d > best) { best = d; bestShot = s; }
  }
  const err = await page.evaluate(() => (window as any).__fbPlayErr ?? null);
  await page.evaluate(() => { try { (window as any).fartbench.stop?.(); } catch {} });
  await page.waitForTimeout(300);
  return { idleDiff, playDiff: best, changed: best > Math.max(0.003, idleDiff * 1.5 + 0.001), shot: bestShot, idleShot: idle2, err };
}

export async function evaluateSubmission(browser: Browser, htmlPath: string, id: string, outRoot: string) {
  const out = join(outRoot, id);
  for (const d of ["", "wav", "spectrograms", "shots"]) mkdirSync(join(out, d), { recursive: true });
  const checks: Check[] = [];
  const add = (id: string, pts: number, max: number, detail: string) => checks.push({ id, pts: r2(Math.max(0, Math.min(max, pts))), max, detail });
  const dq: string[] = [];
  const flags: string[] = [];

  const src = readFileSync(htmlPath, "utf8");
  const size = statSync(htmlPath).size;
  const fileUrl = "file://" + resolve(htmlPath);

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const net: string[] = [];
  await ctx.route("**/*", (route) => {
    const u = route.request().url();
    if (u === fileUrl || u.startsWith("data:") || u.startsWith("blob:")) return route.continue();
    net.push(u.slice(0, 200));
    return route.abort();
  });
  const page = await ctx.newPage();
  const pageErrors = new Set<string>();
  const consoleErrors: string[] = [];
  page.on("pageerror", (e) => pageErrors.add(String(e.message).slice(0, 200)));
  page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text().slice(0, 200)); });

  let ok = false;
  try {
    await page.goto(fileUrl, { waitUntil: "load", timeout: 15000 });
    await page.waitForFunction(() => !!(window as any).fartbench, null, { timeout: 5000 });
    ok = true;
  } catch (e: any) {
    dq.push("window.fartbench not available within 5 s of load: " + String(e?.message ?? e).split("\n")[0]);
  }

  // ---------- A2 hygiene (static) ----------
  const audioSig = [/data:audio\//i, /["'`]UklGR[A-Za-z0-9+/]{100}/, /["'`]SUQz[A-Za-z0-9+/]{100}/, /["'`]T2dnUw[A-Za-z0-9+/]{100}/, /["'`]\/\/[+-][A-Za-z0-9+/]{200}/];
  const sig = audioSig.find((r) => r.test(src));
  if (sig) dq.push(`embedded recorded audio signature ${sig}`);
  const usesDecode = /\bdecodeAudioData\b/.test(src);
  const bigB64 = /[A-Za-z0-9+/]{20000,}/.test(src);
  if (usesDecode) flags.push("uses decodeAudioData (review manually)");
  if (bigB64) flags.push("contains a >20 KB base64 run (review manually)");

  let meta: any = { params: [], presets: [] };
  const presetResults: any[] = [];
  let screenshots: Record<string, string> = {};

  if (ok) {
    await page.waitForTimeout(800);
    meta = await page.evaluate(() => {
      const fb = (window as any).fartbench;
      const safe = (v: any) => { try { return JSON.parse(JSON.stringify(v ?? null)); } catch { return null; } };
      return {
        version: fb.version, params: safe(fb.params) ?? [], presets: safe(fb.presets) ?? [],
        hasRender: typeof fb.render === "function", hasPlay: typeof fb.play === "function", hasStop: typeof fb.stop === "function",
      };
    });
    if (!Array.isArray(meta.params)) meta.params = [];
    if (!Array.isArray(meta.presets)) meta.presets = [];

    // ---------- A3 api ----------
    {
      let pts = 0; const notes: string[] = [];
      if (meta.version === 1) pts += 0.5; else notes.push(`version=${meta.version}`);
      if (meta.params.length && meta.presets.length) pts += 0.5; else notes.push("params/presets empty");
      pts += (meta.hasRender ? 0.25 : 0) + (meta.hasPlay ? 0.25 : 0);
      const ids = new Set(meta.params.map((p: any) => p?.id));
      const missing = CANON.filter((c) => !ids.has(c));
      pts += (0.5 * (CANON.length - missing.length)) / CANON.length;
      if (missing.length) notes.push(`missing params: ${missing.join(",")}`);
      const a = await render(page, { ...BASE, duration: 1 }, 48000);
      const b = await render(page, { ...BASE, duration: 1 }, 24000);
      if (a.x && b.x && a.type === "Float32Array") {
        const ratio = b.x.length / a.x.length;
        const finite = a.x.every(Number.isFinite);
        if (finite && Math.abs(ratio - 0.5) < 0.05) pts += 0.5;
        else notes.push(`sampleRate not respected or non-finite (24k/48k length ratio ${ratio.toFixed(3)})`);
      } else notes.push(`render: ${a.error ?? b.error ?? "returned " + a.type}`);
      add("A3 api", pts, 2.5, notes.join("; ") || "ok");
    }

    // ---------- render all presets ----------
    const presets = meta.presets.slice(0, MAX_PRESETS);
    for (const p of presets) {
      const r = await render(page, { preset: p.id });
      const entry: any = { id: p.id, name: p.name, category: p.category, params: p.params, renderMs: r2(r.ms) };
      if (r.x) {
        const f = analyse(r.x, SR);
        entry.features = strip(f); entry._f = f; entry._x = r.x;
        const safe = String(p.id).replace(/[^\w.-]+/g, "_").slice(0, 60);
        writeFileSync(join(out, "wav", `${safe}.wav`), wav(r.x, SR));
        writeFileSync(join(out, "spectrograms", `${safe}.png`), spectrogramPng(r.x, SR));
        entry.file = safe;
      } else entry.error = r.error;
      presetResults.push(entry);
    }

    // ---------- A4 presets ----------
    {
      const good = presetResults.filter((e) => e._f && e._f.nan === 0 && e._f.clipFrac < 0.01 && (e.category === "sbd" || e._f.rmsDb > -50));
      const bad = presetResults.filter((e) => !good.includes(e)).map((e) => `${e.id}${e.error ? " (" + e.error + ")" : e._f ? ` (rms ${e._f.rmsDb.toFixed(1)} dB, clip ${(e._f.clipFrac * 100).toFixed(1)}%, nan ${e._f.nan})` : ""}`);
      const pts = Math.min(1, meta.presets.length / 12) + (1.5 * good.length) / Math.max(12, presetResults.length);
      add("A4 presets", pts, 2.5, `${meta.presets.length} presets, ${good.length}/${presetResults.length} clean${bad.length ? "; failing: " + bad.slice(0, 8).join(", ") : ""}`);
    }

    // ---------- A5 coverage ----------
    {
      const by = (c: string) => presetResults.filter((e) => e.category === c && e._f).map((e) => e._f as Features);
      const present = CATS.filter((c) => meta.presets.some((p: any) => p.category === c));
      const trumpetAp = Math.min(...by("trumpet").map((f) => f.aperiodicity), Infinity);
      const exp: Record<string, (f: Features) => boolean> = {
        squeaker: (f) => f.f0Median >= 250 || f.centroid >= 1500,
        tuba: (f) => f.f0Median > 0 && f.f0Median <= 120,
        machinegun: (f) => f.onsets >= 4,
        motorboat: (f) => f.amDepth >= 0.3 && f.amRate >= 4 && f.amRate <= 40,
        deflate: (f) => f.activeLen >= 2,
        sbd: (f) => f.rmsDb <= -40,
        question: (f) => f.f0Mid > 0 && f.f0Last > 0 && 12 * Math.log2(f.f0Last / f.f0Mid) >= 2,
        pfft: (f) => f.aperiodicity >= 0.5 || f.voicedFrac <= 0.3,
        wet: (f) => Number.isFinite(trumpetAp) && f.aperiodicity >= trumpetAp + 0.1,
      };
      const met = Object.keys(exp).filter((c) => by(c).some(exp[c]));
      const unmet = Object.keys(exp).filter((c) => !met.includes(c));
      add("A5 coverage", (1.5 * present.length) / CATS.length + (2.5 * met.length) / Object.keys(exp).length, 4,
        `categories ${present.length}/${CATS.length}${present.length < CATS.length ? " (missing " + CATS.filter((c) => !present.includes(c)).join(",") + ")" : ""}; expectations ${met.length}/9${unmet.length ? " (unmet " + unmet.join(",") + ")" : ""}`);
    }

    // ---------- A6 distinctness ----------
    {
      const vs = presetResults.filter((e) => e._f && e.category !== "note").map((e) => ({ id: e.id, v: featureVector(e._f) }));
      let pairs = 0, distinct = 0; const twins: string[] = [];
      for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) {
        pairs++;
        if (dist(vs[i].v, vs[j].v) > 1.0) distinct++; else twins.push(`${vs[i].id}≈${vs[j].id}`);
      }
      add("A6 distinct", pairs ? (2.5 * distinct) / pairs : 0, 2.5, `${distinct}/${pairs} pairs distinct${twins.length ? "; near-twins: " + twins.slice(0, 6).join(", ") : ""}`);
    }

    // ---------- A7 parameter behaviour ----------
    {
      const sweep = async (k: string, vals: unknown[], extra: Record<string, unknown> = {}) => {
        const fs: (Features | null)[] = [];
        for (const v of vals) { const r = await render(page, { ...BASE, ...extra, [k]: v }); fs.push(r.x ? analyse(r.x, SR) : null); }
        return fs;
      };
      const ok3 = (fs: (Features | null)[]) => fs.every(Boolean) as boolean;
      const P = await sweep("pressure", [0.2, 0.5, 0.9]);
      const pOk = ok3(P) && P[0]!.rmsDb < P[1]!.rmsDb && P[1]!.rmsDb < P[2]!.rmsDb && P[2]!.rmsDb - P[0]!.rmsDb >= 3;
      add("A7 pressure→loudness", pOk ? 1 : 0, 1, ok3(P) ? `rms dB ${P.map((f) => f!.rmsDb.toFixed(1)).join(" → ")}` : "render failed");

      const T = await sweep("tension", [0.15, 0.5, 0.85]);
      const tf = T.map((f) => f?.f0Median ?? 0);
      const tOk = tf.every((f) => f > 0) && tf[0] < tf[1] && tf[1] < tf[2] && tf[2] / tf[0] >= 1.12;
      add("A7 tension→pitch", tOk ? 1 : 0, 1, `f0 Hz ${tf.map((f) => f.toFixed(0)).join(" → ")}`);

      const Wt = await sweep("wetness", [0, 0.5, 1]);
      const wf = Wt.map((f) => f?.aperiodicity ?? NaN);
      const wOk = wf[2] - wf[0] >= 0.1 && wf[1] >= wf[0] - 0.02;
      add("A7 wetness→noise", wOk ? 1 : 0, 1, `aperiodicity ${wf.map((f) => f.toFixed(2)).join(" → ")}`);

      const F = await sweep("flutter", [0, 1]);
      const sd = (f: Features | null) => { const t = (f?.f0Track ?? []).filter((v) => v > 0).map(Math.log2); if (t.length < 3) return 0; const m = t.reduce((a, b) => a + b, 0) / t.length; return Math.sqrt(t.reduce((a, b) => a + (b - m) ** 2, 0) / t.length) * 12; };
      const fOk = !!(F[0] && F[1]) && (F[1]!.amDepth - F[0]!.amDepth >= 0.1 || sd(F[1]) - sd(F[0]) >= 0.5);
      add("A7 flutter→instability", fOk ? 1 : 0, 1, F[0] && F[1] ? `AM depth ${F[0].amDepth.toFixed(2)} → ${F[1].amDepth.toFixed(2)}; f0 sd ${sd(F[0]).toFixed(2)} → ${sd(F[1]).toFixed(2)} st` : "render failed");

      const durs = [0.5, 2, 5];
      const D = await sweep("duration", durs);
      const dRes = D.map((f, i) => !!f && f.totalLen >= durs[i] * 0.85 && f.totalLen <= durs[i] * 1.15 + 0.5 && f.activeLen >= durs[i] * 0.6);
      add("A7 duration→length", dRes.filter(Boolean).length / durs.length, 1, D.map((f, i) => `${durs[i]}s→${f ? f.totalLen.toFixed(2) + "s (active " + f.activeLen.toFixed(2) + ")" : "fail"}`).join(", "));

      const s1 = await render(page, { ...BASE, wetness: 0.5, flutter: 0.5, seed: 7 });
      const s1b = await render(page, { ...BASE, wetness: 0.5, flutter: 0.5, seed: 7 });
      const s2 = await render(page, { ...BASE, wetness: 0.5, flutter: 0.5, seed: 8 });
      let same = false, differ = false;
      if (s1.x && s1b.x && s2.x) {
        same = s1.x.length === s1b.x.length && s1.x.every((v, i) => v === s1b.x![i]);
        const n = Math.min(s1.x.length, s2.x.length);
        let md = Math.abs(s1.x.length - s2.x.length) > 0 ? 1 : 0;
        for (let i = 0; i < n && md < 1e-3; i++) md = Math.max(md, Math.abs(s1.x[i] - s2.x[i]));
        differ = md >= 1e-3;
      }
      add("A7 seed", (same ? 0.5 : 0) + (differ ? 0.5 : 0), 1, `same seed identical: ${same}; different seed differs: ${differ}`);
    }

    // ---------- A8 pitch accuracy ----------
    {
      const results: string[] = [];
      let pass = 0, total = 0;
      const targets = [["A2", 110], ["A3", 220], ["C4", 261.63], ["E4", 329.63], ["A4", 440]] as const;
      // clean, then the same notes played wet and wobbly: pitch must survive the mess
      for (const [name, hz, mess] of [...targets.map(([n, h]) => [n, h, 0.1] as const), ...targets.map(([n, h]) => [n + "*", h, 0.5] as const)]) {
        const r = await render(page, { ...BASE, wetness: mess, flutter: mess, pitch: hz, duration: 1.5 });
        const f = r.x ? analyse(r.x, SR) : null;
        const c = f ? cents(f.f0Mid || f.f0Median, hz) : Infinity;
        total++; if (Math.abs(c) <= 50) pass++;
        results.push(`${name}:${Number.isFinite(c) ? (c > 0 ? "+" : "") + c.toFixed(0) + "¢" : "∅"}`);
      }
      const notes = presetResults.filter((e) => e.category === "note");
      for (const e of notes) {
        const hz = Number(e.params?.pitch);
        total++;
        if (!(hz > 0) || !e._f) { results.push(`${e.id}:no pitch`); continue; }
        const c = cents(e._f.f0Mid || e._f.f0Median, hz);
        if (Math.abs(c) <= 50) pass++;
        else results.push(`${e.id}:${Number.isFinite(c) ? c.toFixed(0) + "¢" : "∅"}`);
      }
      if (notes.length < 8) { total += 8 - notes.length; results.push(`only ${notes.length} note presets (8 expected)`); }
      add("A8 pitch", (4 * pass) / total, 4, `${pass}/${total} within 50¢; ${results.join(" ")}`);
    }

    // ---------- A9 perf ----------
    {
      let best = Infinity;
      for (let i = 0; i < 3; i++) { const r = await render(page, { ...BASE, duration: 3 }, 48000); if (r.x) best = Math.min(best, r.ms); }
      add("A9 perf", best < 1000 ? 1.5 : best < 3000 ? 1 : best < 10000 ? 0.5 : 0, 1.5, `3 s @48 kHz in ${Number.isFinite(best) ? best.toFixed(0) + " ms" : "∞"}`);
    }

    // ---------- A11 automation: parameters moving inside one event ----------
    {
      let pts = 0; const notes: string[] = [];
      const T = await render(page, { ...BASE, wetness: 0.1, flutter: 0.1, duration: 2, automation: { tension: [[0, 0.15], [2, 0.85]] } });
      if (T.x) {
        const fs = [0.3, 1.0, 1.7].map((t) => pitchAt(T.x!, SR, t));
        const okT = fs.every((f) => f > 0) && fs[0] < fs[1] && fs[1] < fs[2] && fs[2] / fs[0] >= 1.12;
        if (okT) pts += 1.5; notes.push(`tension ramp f0 ${fs.map((f) => f.toFixed(0)).join("→")}`);
      } else notes.push(`tension: ${T.error}`);
      const P = await render(page, { ...BASE, duration: 2, automation: { pressure: [[0, 0.15], [2, 0.9]] } });
      if (P.x) {
        const seg = (a: number, b: number) => { const s = P.x!.subarray(Math.floor(a * SR), Math.floor(b * SR)); let e = 0; for (const v of s) e += v * v; return s.length ? 10 * Math.log10(e / s.length + 1e-20) : -200; };
        const d = seg(1.2, 1.8) - seg(0.15, 0.75);
        if (d >= 4) pts += 1; notes.push(`pressure swell ${d >= 0 ? "+" : ""}${d.toFixed(1)} dB`);
      }
      const G = await render(page, { ...BASE, wetness: 0.1, flutter: 0.1, duration: 2, automation: { pitch: [[0, 110], [2, 220]] } });
      if (G.x) {
        const errs = [0.5, 1.0, 1.5].map((t) => cents(pitchAt(G.x!, SR, t), 110 + 55 * t));
        const good = errs.filter((c) => Math.abs(c) <= 50).length;
        pts += (1.5 * good) / 3; notes.push(`portamento ${errs.map((c) => (Number.isFinite(c) ? c.toFixed(0) + "¢" : "∅")).join(" ")}`);
      }
      add("A11 automation", pts, 4, notes.join("; "));
    }

    // ---------- A12 robustness: seeded fuzz + clicks ----------
    {
      let rs = 0x2545f491;
      const rnd = () => ((rs = (rs * 1103515245 + 12345) >>> 0) / 2 ** 32);
      const pick = () => (rnd() < 0.25 ? (rnd() < 0.5 ? 0 : 1) : rnd()); // extremes are over-represented on purpose
      const fails: string[] = []; let good = 0; const N = 24;
      for (let i = 0; i < N; i++) {
        const dur = [0.1, 0.3, 1, 3, 10][i % 5];
        const spec: any = { pressure: pick(), tension: pick(), wetness: pick(), flutter: pick(), duration: dur, seed: i * 7919, pitch: i % 3 === 0 ? [30, 55, 440, 1000][i % 4] : null };
        const r = await render(page, spec);
        if (!r.x) { fails.push(`#${i} ${r.error}`); continue; }
        let bad = 0, clip = 0;
        for (const v of r.x) { if (!Number.isFinite(v)) bad++; else if (Math.abs(v) >= 0.999) clip++; }
        const len = r.x.length / SR;
        if (bad || clip / r.x.length > 0.01 || len < dur * 0.85 || len > dur * 1.15 + 0.5) fails.push(`#${i}(${bad ? "nan" : clip / r.x.length > 0.01 ? "clip" : "len " + len.toFixed(2)})`);
        else good++;
      }
      const ck = presetResults.filter((e) => e._x).map((e) => ({ id: e.id, ...clickiness(e._x) }));
      const clicky = ck.filter((c) => c.edge > 0.05 || c.jumpRate > 0.0005);
      const clickPts = ck.length ? 1 - clicky.length / ck.length : 0;
      add("A12 robustness", (2 * good) / N + clickPts, 3, `fuzz ${good}/${N} clean${fails.length ? " (" + fails.slice(0, 5).join(", ") + ")" : ""}; click-free presets ${ck.length - clicky.length}/${ck.length}${clicky.length ? " (" + clicky.slice(0, 4).map((c) => c.id).join(", ") + ")" : ""}`);
    }

    // ---------- A13 seed identity: new takes that remain the same specimen ----------
    {
      const base = presetResults.filter((e) => e._f && e.category !== "note" && e.category !== "sbd").slice(0, 16);
      const vecs = base.map((e) => ({ id: e.id, cat: e.category, v: featureVector(e._f) }));
      let pass = 0; const lost: string[] = [], clones: string[] = [];
      for (const e of base) {
        let okAll = true;
        for (const seed of [101, 202]) {
          const r = await render(page, { preset: e.id, seed });
          if (!r.x) { okAll = false; break; }
          const n = Math.min(r.x.length, e._x.length);
          let md = r.x.length !== e._x.length ? 1 : 0;
          for (let i = 0; i < n && md < 1e-3; i++) md = Math.max(md, Math.abs(r.x[i] - e._x[i]));
          if (md < 1e-3) { okAll = false; clones.push(e.id); break; }
          const v = featureVector(analyse(r.x, SR));
          const nearest = vecs.reduce((b, c) => (dist(v, c.v) < dist(v, b.v) ? c : b));
          if (nearest.id !== e.id && nearest.cat !== e.category) { okAll = false; lost.push(`${e.id}→${nearest.id}`); break; }
        }
        if (okAll) pass++;
      }
      add("A13 seed identity", base.length ? (3 * pass) / base.length : 0, 3, `${pass}/${base.length} presets keep identity across seeds${lost.length ? "; drifted: " + lost.slice(0, 5).join(", ") : ""}${clones.length ? "; seed ignored: " + [...new Set(clones)].slice(0, 5).join(", ") : ""}`);
    }

    // ---------- A14 recital: Daisy Bell ----------
    {
      let pts = 0; const notes: string[] = [];
      // (a) harness-supplied score through perform(), played wet: every note on pitch and on time
      const sc = daisyScore(200, { wetness: 0.4, flutter: 0.25 });
      const r = await render(page, sc, SR, "perform", 30);
      if (r.x) {
        writeFileSync(join(out, "wav", "_daisy-perform.wav"), wav(r.x, SR));
        writeFileSync(join(out, "spectrograms", "_daisy-perform.png"), spectrogramPng(r.x, SR));
        let ok = 0, total = 0; const off: string[] = [];
        sc.notes.forEach((n, k) => {
          for (const frac of [0.3, 0.7]) {
            total++;
            const c = cents(pitchAt(r.x!, SR, n.t + frac * n.dur), n.pitch);
            if (Math.abs(c) <= 50) ok++; else if (off.length < 4) off.push(`#${k + 1}@${frac}:${Number.isFinite(c) ? c.toFixed(0) + "¢" : "∅"}`);
          }
        });
        pts += (1.5 * ok) / total;
        const len = r.x.length / SR;
        if (len >= sc.length * 0.95 && len <= sc.length + 1.5) pts += 0.5;
        notes.push(`perform: ${ok}/${total} probes on pitch${off.length ? " (" + off.join(" ") + ")" : ""}, ${len.toFixed(1)}/${sc.length.toFixed(1)} s`);
      } else notes.push(`perform: ${r.error}`);
      // (b) the model's own arrangement, from memory: is it recognisably Daisy Bell?
      const d = await render(page, "daisy", SR, "demo", 60);
      if (d.x) {
        writeFileSync(join(out, "wav", "_daisy-demo.wav"), wav(d.x, SR));
        writeFileSync(join(out, "spectrograms", "_daisy-demo.png"), spectrogramPng(d.x, SR));
        const mm = melodyMatch(pitchTrack(d.x, SR, 0.05), 0.05);
        if (mm.cost <= 0.6) pts += 1;
        notes.push(`demo: Daisy match cost ${Number.isFinite(mm.cost) ? mm.cost.toFixed(2) + " (pass ≤ 0.6) over " + mm.span.toFixed(1) + " s, " + mm.notes + " notes heard" : "no match (" + mm.notes + " notes heard)"}, ${(d.x.length / SR).toFixed(1)} s`);
      } else notes.push(`demo: ${d.error}`);
      add("A14 recital", pts, 3, notes.join("; "));
    }

    // ---------- A15 internals: a live cross-section driven by the simulation ----------
    {
      let pts = 0; const notes: string[] = [];
      const el = await page.$('[data-fartbench="internals"]');
      const box = el ? await el.boundingBox() : null;
      const ip = presetResults.filter((e) => e._f && e.category !== "note" && e.category !== "sbd");
      if (el && box && box.width >= 200 && box.height >= 150) {
        pts += 0.5; notes.push(`view ${Math.round(box.width)}×${Math.round(box.height)}`);
        await el.scrollIntoViewIfNeeded();
        const shot = () => el.screenshot();
        const idleA = await shot(); await page.waitForTimeout(300); const idleB = await shot();
        const idle = pixelDiff(idleA, idleB);
        const midPlay = async (id: string) => {
          await page.evaluate((id) => { (window as any).fartbench.play({ preset: id }).catch(() => {}); }, id);
          await page.waitForTimeout(450);
          const s = await shot();
          await page.evaluate(() => { try { (window as any).fartbench.stop?.(); } catch {} });
          await page.waitForTimeout(350);
          return s;
        };
        const lo = ip.find((e) => e.category === "tuba") ?? ip[0], hi = ip.find((e) => e.category === "squeaker") ?? ip[1];
        if (lo) {
          const a = await midPlay(lo.id);
          writeFileSync(join(out, "shots", "internals-playing.png"), a);
          const d = pixelDiff(idleB, a);
          if (d > Math.max(0.004, idle * 1.5 + 0.002)) pts += 0.5;
          notes.push(`moves in playback Δ${(d * 100).toFixed(1)}% (idle Δ${(idle * 100).toFixed(1)}%)`);
          if (hi && hi.id !== lo.id) {
            const b = await midPlay(hi.id);
            writeFileSync(join(out, "shots", "internals-playing-2.png"), b);
            const dd = pixelDiff(a, b);
            if (dd > Math.max(0.004, idle * 1.5 + 0.002)) pts += 0.5;
            notes.push(`${lo.id} vs ${hi.id} Δ${(dd * 100).toFixed(1)}%`);
          }
        }
      } else notes.push(el ? "internals view too small or hidden" : 'no [data-fartbench="internals"] element');
      // inspect(): live numeric state that changes during playback and rests at idle
      const insp = ip[0] ? await page.evaluate(async (id) => {
        const fb = (window as any).fartbench;
        if (typeof fb.inspect !== "function") return { err: "fartbench.inspect is not a function" };
        const read = () => { try { const s = fb.inspect(); return { a: Number(s?.aperture), p: Number(s?.pressure), f: Number(s?.flow) }; } catch (e) { return { a: NaN, p: NaN, f: NaN }; } };
        fb.play({ preset: id }).catch(() => {});
        const xs: any[] = [];
        for (let i = 0; i < 16; i++) { await new Promise((r) => setTimeout(r, 50)); xs.push(read()); }
        fb.stop?.(); await new Promise((r) => setTimeout(r, 400));
        return { xs, idle: read() };
      }, ip[0].id) : { err: "no presets" };
      if ("err" in insp) notes.push(insp.err as string);
      else {
        const xs = insp.xs as { a: number; p: number; f: number }[];
        const finite = xs.every((x) => [x.a, x.p, x.f].every(Number.isFinite));
        const varies = (k: "a" | "p" | "f") => new Set(xs.map((x) => x[k].toFixed(4))).size >= 3;
        const live = finite && (varies("a") || varies("f")) && xs.some((x) => x.p > 0);
        if (live) pts += 0.5;
        notes.push(`inspect ${live ? "live" : "static/invalid"} (aperture ${Math.min(...xs.map((x) => x.a)).toFixed(1)}–${Math.max(...xs.map((x) => x.a)).toFixed(1)} mm, idle ${Number(insp.idle?.a).toFixed(1)})`);
      }
      add("A15 internals", pts, 2, notes.join("; "));
    }

    // ---------- A10 UI ----------
    {
      let pts = 0; const notes: string[] = [];
      const controls = await page.evaluate(() => {
        const els = [...document.querySelectorAll('input,select,button,textarea,[role="slider"],[role="button"],[tabindex]:not([tabindex="-1"])')];
        return els.filter((e) => { const r = (e as HTMLElement).getBoundingClientRect(); return r.width > 0 && r.height > 0; }).length;
      });
      if (controls >= 7) pts += 1; notes.push(`${controls} controls`);
      writeFileSync(join(out, "shots", "desktop.png"), await page.screenshot());
      const loud = presetResults.find((e) => e._f && e.category !== "sbd" && e.category !== "note" && e._f.rmsDb > -30) ?? presetResults[0];
      if (loud) {
        const d = await shotDiffDuringPlay(page, { preset: loud.id });
        writeFileSync(join(out, "shots", "desktop-playing.png"), d.shot);
        if (d.changed) pts += 1;
        notes.push(`play '${loud.id}' Δ${(d.playDiff * 100).toFixed(1)}% (idle Δ${(d.idleDiff * 100).toFixed(1)}%)${d.err ? " err " + d.err : ""}`);
      }
      const sbd = presetResults.find((e) => e.category === "sbd");
      if (sbd) {
        const d = await shotDiffDuringPlay(page, { preset: sbd.id });
        writeFileSync(join(out, "shots", "desktop-sbd.png"), d.shot);
        if (d.changed) pts += 1;
        notes.push(`sbd Δ${(d.playDiff * 100).toFixed(1)}%`);
      } else notes.push("no sbd preset");
      const m = await ctx.newPage();
      await m.setViewportSize({ width: 390, height: 844 });
      m.on("pageerror", (e) => pageErrors.add("[mobile] " + String(e.message).slice(0, 200)));
      try {
        await m.goto(fileUrl, { waitUntil: "load", timeout: 15000 });
        await m.waitForTimeout(800);
        const { sw, iw } = await m.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
        if (sw <= iw + 1) pts += 1; notes.push(`mobile scrollWidth ${sw}/${iw}`);
        writeFileSync(join(out, "shots", "mobile.png"), await m.screenshot());
        writeFileSync(join(out, "shots", "mobile-full.png"), await m.screenshot({ fullPage: true }));
      } catch (e: any) { notes.push("mobile load failed"); }
      await m.close();
      add("A10 ui", pts, 4, notes.join("; "));
    }
    screenshots = Object.fromEntries(readdirSync(join(out, "shots")).map((f) => [f.replace(/\.png$/, ""), join("shots", f)]));
  }

  // A1 + A2 (need runtime info, so computed last but listed first)
  add("A2 hygiene", (net.length ? 0 : 0.5) + (size < 1_000_000 ? 0.5 : 0) + (sig || usesDecode ? 0 : 0.5), 1.5,
    `${net.length} network attempts${net.length ? " (" + net.slice(0, 3).join(", ") + ")" : ""}; ${(size / 1024).toFixed(0)} KB${usesDecode ? "; decodeAudioData" : ""}`);
  add("A1 load", ok ? 1.5 - 0.5 * pageErrors.size : 0, 1.5, `${pageErrors.size} page errors${pageErrors.size ? ": " + [...pageErrors].slice(0, 3).join(" | ") : ""}`);
  checks.sort((a, b) => Number(a.id.split(" ")[0].slice(1)) - Number(b.id.split(" ")[0].slice(1)));
  await ctx.close();

  const score = dq.length ? 0 : r2(checks.reduce((s, c) => s + c.pts, 0));
  const report = {
    id, file: htmlPath, evaluatedAt: new Date().toISOString(), dq: dq.length > 0, dqReasons: dq, flags,
    score, max: 45, checks, consoleErrors: consoleErrors.slice(0, 20),
    params: meta.params, presets: presetResults.map(({ _f, _x, ...e }) => e), screenshots,
  };
  writeFileSync(join(out, "auto.json"), JSON.stringify(report, null, 2));
  return report;
}

export function printReport(r: Awaited<ReturnType<typeof evaluateSubmission>>) {
  console.log(`\n━━ ${r.id} ━━ ${r.dq ? "DQ: " + r.dqReasons.join("; ") : `${r.score}/45`}`);
  for (const c of r.checks) console.log(`  ${c.pts === c.max ? "✔" : c.pts > 0 ? "◐" : "✘"} ${c.id.padEnd(24)} ${String(c.pts).padStart(5)}/${c.max}  ${c.detail}`);
  for (const f of r.flags) console.log(`  ⚑ ${f}`);
}

// ---------- CLI ----------
if (import.meta.main) {
  const args = process.argv.slice(2);
  const outIdx = args.indexOf("--out");
  const outRoot = outIdx >= 0 ? args.splice(outIdx, 2)[1] : "results";
  let targets = args.filter((a) => !a.startsWith("--"));
  if (args.includes("--all")) targets = existsSync("runs") ? readdirSync("runs").map((d) => join("runs", d)).filter((d) => existsSync(join(d, "index.html"))) : [];
  if (!targets.length) { console.error("usage: bun harness/evaluate.ts <file.html|dir> ... | --all [--out results]"); process.exit(2); }
  const browser = await launch();
  try {
    for (const t of targets) {
      const html = t.endsWith(".html") ? t : join(t, "index.html");
      const id = t.endsWith(".html") ? (basename(t) === "index.html" ? basename(dirname(resolve(t))) : basename(t, ".html")) : basename(resolve(t));
      try { printReport(await evaluateSubmission(browser, html, id, outRoot)); }
      catch (e: any) { console.error(`✘ ${id}: harness error: ${e?.stack ?? e}`); process.exitCode = 1; }
    }
  } finally { await browser.close(); }
}
