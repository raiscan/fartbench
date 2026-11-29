// Build the public results site: site/index.html (leaderboard + gallery), site/s/<id>.html (each submission, playable),
// site/thumbs/<id>.jpg. Usage: bun harness/site.ts
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch } from "./evaluate";

const OUT = "site";
rmSync(OUT, { recursive: true, force: true });
for (const d of ["s", "thumbs"]) mkdirSync(join(OUT, d), { recursive: true });

const VENDOR: Record<string, string> = { anthropic: "Anthropic", openai: "OpenAI", google: "Google", "x-ai": "xAI", moonshotai: "Moonshot", deepseek: "DeepSeek", qwen: "Qwen", "z-ai": "Zhipu" };
function pretty(slug: string) {
  const [v, m] = slug.split("/");
  const name = m.replace(/^claude-/, "Claude ").replace(/^gpt-/, "GPT-").replace(/^gemini-/, "Gemini ").replace(/^grok-/, "Grok ").replace(/^kimi-/, "Kimi ").replace(/^deepseek-/, "DeepSeek ").replace(/^qwen/, "Qwen").replace(/^glm-/, "GLM-")
    .replace(/-/g, " ").replace(/\b([a-z])/g, (c) => c.toUpperCase()).replace(/ (\d)/g, " $1");
  return { vendor: VENDOR[v] ?? v, name };
}

const ids = readdirSync("results").filter((d) => existsSync(join("results", d, "auto.json")) && !["minimal", "cheater"].includes(d));
const samples = ids.map((id) => {
  const auto = JSON.parse(readFileSync(join("results", id, "auto.json"), "utf8"));
  const jp = join("results", id, "judge.json"), mp = join("runs", id, "meta.json");
  const judge = existsSync(jp) ? JSON.parse(readFileSync(jp, "utf8")) : null;
  const meta = existsSync(mp) ? JSON.parse(readFileSync(mp, "utf8")) : null;
  const isRef = id === "reference";
  const model = isRef ? "reference/hand-built" : id.replace(/--s\d+$/, "").replace(/__/g, "/");
  const A = auto.dq ? 0 : auto.score;
  const nJudged = Object.values(judge?.verdicts ?? {}).filter((v: any) => !v.error).length;
  const pending = !auto.dq && nJudged < 3; // a partial panel isn't comparable (one judge may favour its own vendor)
  const B = auto.dq ? 0 : pending ? null : judge?.score ?? null;
  const verdicts = Object.entries(judge?.verdicts ?? {}).filter(([, v]: any) => !v.error).map(([j, v]: any) => ({
    judge: pretty(j).vendor, scores: Object.fromEntries(["sound", "design", "ingenuity", "humour", "engineering"].map((c) => [c, v[c]?.score])),
    best: v.best_moment ?? null, worst: v.worst_flaw ?? null, funniest: v.funniest_line ?? null,
  }));
  return {
    id, model, sample: isRef ? 1 : Number(id.match(/--s(\d+)$/)?.[1] ?? 1), isRef,
    dq: auto.dq, dqReasons: auto.dqReasons, pending, truncated: !!meta?.truncated,
    A, B, total: B === null ? null : Math.round((A + B) * 10) / 10, criteria: pending ? null : judge?.criteria ?? null,
    checks: auto.checks.map((c: any) => ({ id: c.id, pts: c.pts, max: c.max, detail: c.detail })),
    verdicts, cost: meta?.costUsd ?? null, via: meta?.via ?? null, secs: meta ? Math.round(meta.ms / 1000) : null,
    kb: existsSync(auto.file) ? Math.round(readFileSync(auto.file).length / 1024) : null,
    hasPage: existsSync(auto.file), file: auto.file,
  };
});

// copy submission pages (served as standalone pages, so each needs its own doctype)
for (const s of samples) if (s.hasPage) {
  let html = readFileSync(s.file, "utf8");
  if (!/^\s*<!doctype/i.test(html)) html = "<!doctype html>\n" + html;
  writeFileSync(join(OUT, "s", `${s.id}.html`), html);
}
// thumbnails: each page freshly loaded at the top (network blocked), 1280×800 → 640 px JPEG
const browser = await launch();
for (const s of samples) {
  if (!s.hasPage) continue;
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 0.5 });
  const url = "file://" + join(process.cwd(), OUT, "s", `${s.id}.html`);
  await ctx.route("**/*", (r) => (r.request().url() === url || /^(data|blob):/.test(r.request().url()) ? r.continue() : r.abort()));
  const page = await ctx.newPage();
  try {
    await page.goto(url, { waitUntil: "load", timeout: 15000 });
    await page.waitForTimeout(1500);
    writeFileSync(join(OUT, "thumbs", `${s.id}.jpg`), await page.screenshot({ type: "jpeg", quality: 72 }));
    (s as any).thumb = true;
  } catch (e: any) { console.log(`thumb failed for ${s.id}: ${String(e?.message ?? e).split("\n")[0]}`); }
  await ctx.close();
}
await browser.close();

// aggregate per model
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const sd = (xs: number[]) => (xs.length < 2 ? 0 : Math.sqrt(xs.reduce((a, b) => a + (b - mean(xs)) ** 2, 0) / (xs.length - 1)));
const models = [...new Set(samples.map((s) => s.model))].map((model) => {
  const ss = samples.filter((s) => s.model === model).sort((a, b) => a.sample - b.sample);
  const tot = ss.map((s) => s.total).filter((x) => x !== null) as number[];
  const crit = (k: string) => { const xs = ss.map((s) => s.criteria?.[k]).filter((x) => typeof x === "number"); return xs.length ? mean(xs) : null; };
  const daisy = ss.map((s) => s.checks.find((c: any) => c.id === "A14 recital")).filter(Boolean);
  const daisyTune = daisy.filter((c: any) => /demo: Daisy match cost (\d+\.\d+)/.test(c.detail) && Number(c.detail.match(/demo: Daisy match cost (\d+\.\d+)/)[1]) <= 0.6).length;
  const costs = ss.map((s) => s.cost).filter((x) => typeof x === "number") as number[];
  return {
    model, ...(model === "reference/hand-built" ? { vendor: "FartBench", name: "Reference (hand-built)" } : pretty(model)), isRef: model === "reference/hand-built",
    n: ss.length, total: tot.length ? mean(tot) : null, sd: sd(tot), best: tot.length ? Math.max(...tot) : null,
    A: mean(ss.map((s) => s.A)), pending: ss.filter((s) => s.pending).length, B: ss.some((s) => s.B !== null) ? mean(ss.filter((s) => s.B !== null).map((s) => s.B!)) : null,
    sound: crit("sound"), design: crit("design"), ingenuity: crit("ingenuity"), humour: crit("humour"), engineering: crit("engineering"),
    daisyTune, dq: ss.filter((s) => s.dq).length, via: ss.some((s) => s.via) ? "Antigravity" : null, cost: costs.length ? mean(costs) : null,
    samples: ss.map((s) => s.id),
  };
}).sort((a, b) => (b.total ?? -1) - (a.total ?? -1));

const data = { generated: new Date().toISOString().slice(0, 10), models, samples: samples.map(({ file, ...s }) => s) };
const prompt = readFileSync("spec/PROMPT.md", "utf8");
const tpl = readFileSync("harness/site-template.html", "utf8");
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
writeFileSync(join(OUT, "index.html"), tpl
  .replace("/*__DATA__*/null", JSON.stringify(data).replace(/</g, "\\u003c"))
  .replace("<!--__PROMPT__-->", esc(prompt)));
console.log(`site/: ${models.length} models, ${samples.length} samples, ${samples.filter((s) => s.hasPage).length} pages`);
