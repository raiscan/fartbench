// FartBench LLM judge panel (Section B of spec/RUBRIC.md, 55 pts).
// Usage: bun harness/judge.ts [result-id ...] [--judges a,b,c] [--force]
// Needs results/<id>/auto.json from evaluate.ts. Writes results/<id>/judge.json.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PNG } from "pngjs";
import { chat, pool, slugId } from "./openrouter";

const CRITERIA = { sound: 1.5, design: 1.5, ingenuity: 1.0, humour: 1.0, engineering: 0.5 } as const;
type Crit = keyof typeof CRITERIA;
const arg = (k: string, d?: string) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : d; };
const cfg = JSON.parse(readFileSync("config/models.json", "utf8"));
const judges: string[] = arg("judges")?.split(",") ?? cfg.judges;
const rubric = readFileSync("spec/RUBRIC.md", "utf8");
const rubricB = rubric.slice(rubric.indexOf("## B."), rubric.indexOf("## C."));
const taskPrompt = readFileSync("spec/PROMPT.md", "utf8");

const SYSTEM = `You are a judge for FartBench, a benchmark in which AI models build an interactive web instrument that procedurally synthesises flatulence. You are rigorous, calibrated and hard to impress. Use the full 0–10 range; 5 is "competent", and 9–10 should be rare. You cannot hear the audio, so judge sound from the spectrograms, the measured features, and the DSP source code. Judge humour on the copy, the naming and the interactions, not on the premise (the premise is a given and earns nothing). The task has no persona and you must not guess which model produced it.

The task the contestant received:
<task>
${taskPrompt}
</task>

Your scoring rubric:
<rubric>
${rubricB}
</rubric>

Reply with ONLY a JSON object:
{"sound":{"score":0-10,"why":"..."},"design":{...},"ingenuity":{...},"humour":{...},"engineering":{...},"best_moment":"...","worst_flaw":"...","funniest_line":"exact quote or null"}`;

function png64(path: string) { return "data:image/png;base64," + readFileSync(path).toString("base64"); }

// Tile spectrograms into one image (half size), row-major; labels go in text.
function montage(files: string[], cols = 3): Buffer | null {
  if (!files.length) return null;
  const imgs = files.map((f) => PNG.sync.read(readFileSync(f)));
  const w = imgs[0].width >> 1, h = imgs[0].height >> 1, pad = 4, rows = Math.ceil(imgs.length / cols);
  const out = new PNG({ width: cols * (w + pad), height: rows * (h + pad) });
  out.data.fill(255);
  imgs.forEach((im, n) => {
    const ox = (n % cols) * (w + pad), oy = Math.floor(n / cols) * (h + pad);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const si = ((y * 2) * im.width + x * 2) * 4, di = ((oy + y) * out.width + ox + x) * 4;
      for (let c = 0; c < 4; c++) out.data[di + c] = im.data[si + c];
    }
  });
  return PNG.sync.write(out);
}

function buildMessages(dir: string, auto: any) {
  const src = readFileSync(auto.file, "utf8");
  const nonNote = auto.presets.filter((p: any) => p.category !== "note" && p.file && existsSync(join(dir, "spectrograms", p.file + ".png"))).slice(0, 24);
  const mont = montage(nonNote.map((p: any) => join(dir, "spectrograms", p.file + ".png")));
  const feat = (f: any) => f ? `f0 ${f.f0Median.toFixed(0)} Hz, centroid ${f.centroid.toFixed(0)} Hz, aperiodicity ${f.aperiodicity?.toFixed(2)}, rms ${f.rmsDb.toFixed(1)} dBFS, onsets ${f.onsets}, AM ${f.amDepth.toFixed(2)}@${f.amRate.toFixed(1)} Hz, ${f.activeLen.toFixed(2)} s` : "render failed";
  const text = [
    `## Automated report (${auto.score}/45${auto.dq ? ", DISQUALIFIED: " + auto.dqReasons.join("; ") : ""})`,
    ...auto.checks.map((c: any) => `- ${c.id}: ${c.pts}/${c.max}: ${c.detail}`),
    ...(auto.flags.length ? ["Flags: " + auto.flags.join("; ")] : []),
    `\n## Presets (spectrogram montage is row-major, 3 per row, in this order; log-frequency 40 Hz–10 kHz, bottom = low)`,
    ...nonNote.map((p: any, i: number) => `${i + 1}. [${p.category}] "${p.name}": ${feat(p.features)}`),
    `Note presets: ${auto.presets.filter((p: any) => p.category === "note").map((p: any) => p.name).join(", ") || "none"}`,
    `\n## Images, in order (any missing are skipped): desktop idle; desktop mid-playback; desktop during the silent preset; phone; internals view mid-tuba; internals view mid-squeaker; spectrogram of the harness's Daisy Bell through perform(); spectrogram of the model's own Daisy Bell demo; preset spectrogram montage.`,
    `\n## Source (${(src.length / 1024).toFixed(0)} KB${src.length > 160_000 ? ", truncated to 160 KB" : ""})\n\`\`\`html\n${src.slice(0, 160_000)}\n\`\`\``,
  ].join("\n");
  const images = ["desktop", "desktop-playing", "desktop-sbd", "mobile", "internals-playing", "internals-playing-2"].map((n) => join(dir, "shots", n + ".png")).filter(existsSync).map(png64);
  for (const n of ["_daisy-perform", "_daisy-demo"]) { const f = join(dir, "spectrograms", n + ".png"); if (existsSync(f)) images.push(png64(f)); }
  if (mont) images.push("data:image/png;base64," + mont.toString("base64")); // montage last, as stated
  return [
    { role: "system", content: SYSTEM },
    { role: "user", content: [{ type: "text", text }, ...images.map((url) => ({ type: "image_url", image_url: { url } }))] },
  ];
}

function parseVerdict(s: string) {
  const m = s.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("no JSON in judge reply");
  const j = JSON.parse(m[0]);
  for (const c of Object.keys(CRITERIA)) {
    const v = Number(j?.[c]?.score);
    if (!(v >= 0 && v <= 10)) throw new Error(`bad score for ${c}`);
    j[c].score = v;
  }
  return j;
}

// Trimmed mean: drop the extremes once there are ≥5 judges.
const trimmed = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const t = s.length >= 5 ? s.slice(1, -1) : s; return t.reduce((a, b) => a + b, 0) / t.length; };

export function aggregate(verdicts: Record<string, any>) {
  const ok = Object.values(verdicts).filter((v: any) => !v.error);
  const crit: Record<string, number> = {};
  for (const c of Object.keys(CRITERIA) as Crit[]) crit[c] = ok.length ? trimmed(ok.map((v: any) => v[c].score)) : 0;
  const score = (Object.keys(CRITERIA) as Crit[]).reduce((s, c) => s + crit[c] * CRITERIA[c], 0);
  return { judges: ok.length, criteria: crit, score: Math.round(score * 100) / 100, max: 55 };
}

if (import.meta.main) {
  const VALUED = new Set(["--judges", "--concurrency"]);
  const ids = process.argv.slice(2).filter((a, i, all) => !a.startsWith("--") && !VALUED.has(all[i - 1]));
  const targets = (ids.length ? ids : readdirSync("results").filter((d) => existsSync(join("results", d, "auto.json"))));
  const jobs = targets.flatMap((id) => judges.map((j) => ({ id, judge: j })));
  console.log(`FartBench judge: ${targets.length} submission(s) × ${judges.length} judge(s)`);
  const verdicts: Record<string, Record<string, any>> = {};
  for (const id of targets) { const p = join("results", id, "judge.json"); verdicts[id] = existsSync(p) && !process.argv.includes("--force") ? JSON.parse(readFileSync(p, "utf8")).verdicts ?? {} : {}; }
  await pool(jobs, Number(arg("concurrency", "4")), async ({ id, judge }) => {
    if (verdicts[id][judge] && !verdicts[id][judge].error) return;
    const dir = join("results", id);
    const auto = JSON.parse(readFileSync(join(dir, "auto.json"), "utf8"));
    if (auto.dq) { verdicts[id][judge] = { error: "submission disqualified; not judged" }; return; }
    try {
      let lastErr: any;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const r = await chat(judge, buildMessages(dir, auto), { maxTokens: 6000, temperature: 0.2, json: true, timeoutMs: 10 * 60_000 });
          verdicts[id][judge] = { ...parseVerdict(r.content), costUsd: r.costUsd };
          console.log(`✔ ${id} ← ${judge}: ${(Object.keys(CRITERIA) as Crit[]).map((c) => `${c[0]}${verdicts[id][judge][c].score}`).join(" ")}`);
          return;
        } catch (e) { lastErr = e; }
      }
      throw lastErr;
    } catch (e: any) {
      verdicts[id][judge] = { error: String(e?.message ?? e).slice(0, 300) };
      console.log(`✘ ${id} ← ${judge}: ${verdicts[id][judge].error}`);
    }
  });
  for (const id of targets) {
    const agg = aggregate(verdicts[id]);
    writeFileSync(join("results", id, "judge.json"), JSON.stringify({ ...agg, verdicts: verdicts[id] }, null, 2));
    console.log(`${id}: ${agg.score}/55 from ${agg.judges} judge(s)`);
  }
}
export { CRITERIA, slugId };
