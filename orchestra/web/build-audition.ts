// Builds orchestra/web/audition-data.js for the audition page: the roster, the section map, and for every
// member an 8-second excerpt of its own part (the busiest bar-aligned window), plus one shared tutti window.
// Members without a drafted part get a short in-range figure so their voice can still be auditioned.
// Usage: bun orchestra/web/build-audition.ts
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const roster = JSON.parse(readFileSync(join(ROOT, "data/roster.json"), "utf8")).members;
const form = existsSync(join(ROOT, "data/form.json")) ? JSON.parse(readFileSync(join(ROOT, "data/form.json"), "utf8")) : { sections: [] };
const sections = (form.sections ?? []).map((s: any) => ({ name: s.name, start: s.start, end: s.end }));
const sectionAt = (t: number) => sections.find((s: any) => t >= s.start && t < s.end)?.name ?? "";
const WIN = 8, BAR = 2.0, GRID0 = 69.21 % BAR; // 120 bpm, bar = 2 s, aligned to the chorus grid

type Note = { t: number; dur: number; midi: number | null; vel?: number; syl?: string; art?: string };
const clip = (notes: Note[], t0: number, t1: number) => notes
  .filter((n) => n.t < t1 && n.t + n.dur > t0 && n.midi != null)
  .map((n) => ({ t: +(Math.max(n.t, t0) - t0).toFixed(3), dur: +(Math.min(n.t + n.dur, t1) - Math.max(n.t, t0)).toFixed(3), midi: n.midi, vel: n.vel ?? 0.8, ...(n.syl ? { syl: n.syl } : {}), ...(n.art ? { art: n.art } : {}) }));

function busiest(notes: Note[]) {
  const end = Math.max(...notes.map((n) => n.t + n.dur));
  let best = { t0: 0, score: -1 };
  for (let t0 = GRID0 % 0.5; t0 + WIN <= end + 0.01; t0 += 0.5) { // half-bar steps: the repeat offset (172.5 s) is not a whole number of bars
    const inWin = notes.filter((n) => n.t >= t0 && n.t < t0 + WIN);
    const pcs = new Set(inWin.map((n) => n.midi));
    const score = inWin.reduce((a, n) => a + Math.min(n.dur, 1) * (n.vel ?? 0.8), 0) * (1 + 0.15 * Math.min(pcs.size, 6)) * (t0 < 241.71 ? 1.05 : 1); // prefer the first pass of the repeat
    if (score > best.score) best = { t0, score };
  }
  return best.t0;
}
function fallback(m: any): Note[] {
  if (!m.range) return Array.from({ length: 16 }, (_, i) => ({ t: i * 0.5, dur: 0.12, midi: 38, vel: i % 4 === 0 ? 0.9 : 0.55 }));
  const [lo, hi] = m.range, root = lo + Math.round((hi - lo) * 0.3), steps = [0, 3, 7, 10, 12, 10, 7, 3]; // D-minor-ish broken chord
  return steps.map((s, i) => ({ t: i, dur: 0.9, midi: Math.min(hi, root + s), vel: 0.8 }));
}

const excerpts: Record<string, any> = {};
for (const m of roster) {
  const p = join(ROOT, "parts", `${m.id}.json`);
  if (existsSync(p)) {
    const part = JSON.parse(readFileSync(p, "utf8"));
    const notes: Note[] = part.notes ?? [];
    const t0 = +busiest(notes).toFixed(2);
    excerpts[m.id] = { t0, t1: +(t0 + WIN).toFixed(2), section: sectionAt(t0 + 1), status: part.status ?? "draft", owner: part.owner, notes: clip(notes, t0, t0 + WIN) };
  } else {
    excerpts[m.id] = { t0: null, t1: null, section: "", status: "missing", owner: m.owner, notes: fallback(m) };
  }
}
// tutti: the first choral statement ("Estuans interius ... Sephiroth"), or the busiest shared window
const chorus = sections.find((s: any) => /chorus|estuans/i.test(s.name));
const tT0 = chorus ? chorus.start : 69.21, tT1 = tT0 + 12;
const tutti: Record<string, any> = {};
for (const m of roster) {
  const p = join(ROOT, "parts", `${m.id}.json`);
  tutti[m.id] = existsSync(p) ? clip(JSON.parse(readFileSync(p, "utf8")).notes ?? [], tT0, tT1) : [];
}
const lyrics = (form.lyrics ?? []).filter((l: any) => l.t >= tT0 && l.t < tT1).map((l: any) => ({ t: +(l.t - tT0).toFixed(3), text: l.text, line: l.line }));
const data = { built: new Date().toISOString(), roster, sections, excerpts, tutti: { t0: tT0, t1: tT1, section: chorus?.name ?? "", notes: tutti, lyrics } };
writeFileSync(join(import.meta.dir, "audition-data.js"), "window.ORCH=" + JSON.stringify(data) + ";\n");
const have = roster.filter((m: any) => excerpts[m.id].status !== "missing").length;
console.log(`audition-data.js: ${roster.length} members (${have} with parts), tutti ${tT0}–${tT1} s "${chorus?.name ?? ""}"`);
for (const m of roster) { const e = excerpts[m.id]; console.log(`  ${m.id.padEnd(8)} ${e.status.padEnd(8)} ${e.t0 ?? "—"}–${e.t1 ?? "—"} s  ${String(e.notes.length).padStart(3)} notes  ${e.section}`); }
