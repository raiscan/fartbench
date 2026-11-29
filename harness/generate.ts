// Generate FartBench submissions via OpenRouter.
// Usage: bun harness/generate.ts [--models a,b] [--samples 3] [--effort high] [--concurrency 3] [--force] [--dry-run]
// Writes runs/<model>--s<k>/{index.html, response.md, meta.json}.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chat, pool, slugId } from "./openrouter";

const arg = (k: string, d?: string) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : d; };
const flag = (k: string) => process.argv.includes(`--${k}`);
const cfg = JSON.parse(readFileSync("config/models.json", "utf8"));
const models: string[] = arg("models")?.split(",") ?? cfg.contestants;
const samples = Number(arg("samples", String(cfg.samples ?? 3)));
const maxTokens = Number(arg("max-tokens", String(cfg.maxTokens ?? 128000)));
const effort = arg("effort");
const prompt = readFileSync("spec/PROMPT.md", "utf8");

export function extractHtml(text: string): string | null {
  const blocks = [...text.matchAll(/```(?:html|HTML)?[^\n]*\n([\s\S]*?)```/g)].map((m) => m[1]).filter((b) => /<html|<!doctype|<script/i.test(b));
  if (blocks.length) return blocks.sort((a, b) => b.length - a.length)[0].trim() + "\n";
  // unterminated fence (ran out of tokens) or bare HTML
  const start = text.search(/<!doctype html|<html/i);
  if (start < 0) return null;
  const end = text.toLowerCase().lastIndexOf("</html>");
  return text.slice(start, end > start ? end + 7 : undefined).replace(/```\s*$/, "").trim() + "\n";
}

const jobs = models.flatMap((m) => Array.from({ length: samples }, (_, k) => ({ model: m, k: k + 1, id: `${slugId(m)}--s${k + 1}` })));
const todo = jobs.filter((j) => flag("force") || !existsSync(join("runs", j.id, "index.html")));
console.log(`FartBench generate: ${todo.length} job(s) (${jobs.length - todo.length} already done), ${models.length} model(s) × ${samples} sample(s)`);
if (flag("dry-run")) { todo.forEach((j) => console.log("  would run", j.id)); process.exit(0); }

// Each model gets min(config cap, its own max completion tokens) from OpenRouter's public catalogue.
const catalogue: Record<string, number> = {};
try {
  const j: any = await (await fetch("https://openrouter.ai/api/v1/models")).json();
  for (const m of j.data) catalogue[m.id] = m.top_provider?.max_completion_tokens ?? 0;
} catch { console.log("(could not fetch model catalogue; using config cap)"); }
const capFor = (m: string) => (catalogue[m] ? Math.min(maxTokens, catalogue[m]) : maxTokens);
const unknown = models.filter((m) => Object.keys(catalogue).length && !(m in catalogue));
if (unknown.length) { console.error(`unknown model slug(s): ${unknown.join(", ")}`); process.exit(1); }

let spent = 0;
await pool(todo, Number(arg("concurrency", "3")), async (j) => {
  const dir = join("runs", j.id); mkdirSync(dir, { recursive: true });
  const started = new Date().toISOString();
  try {
    let r;
    try { r = await chat(j.model, [{ role: "user", content: prompt }], { maxTokens: capFor(j.model), effort, provider: cfg.routing?.[j.model] }); }
    catch (e: any) { console.log(`… ${j.id} retrying after: ${String(e?.message ?? e).slice(0, 120)}`); r = await chat(j.model, [{ role: "user", content: prompt }], { maxTokens: capFor(j.model), effort, provider: cfg.routing?.[j.model] }); }
    const html = extractHtml(r.content);
    writeFileSync(join(dir, "response.md"), r.content);
    if (html) writeFileSync(join(dir, "index.html"), html);
    const meta = { model: j.model, sample: j.k, started, maxTokens: capFor(j.model), ms: r.ms, finish: r.finish, providerModel: r.providerModel, usage: r.usage, costUsd: r.costUsd, effort: effort ?? null, extracted: !!html, htmlBytes: html?.length ?? 0, truncated: r.finish === "length" };
    writeFileSync(join(dir, "meta.json"), JSON.stringify(meta, null, 2));
    spent += r.costUsd ?? 0;
    console.log(`${html ? "✔" : "✘"} ${j.id}  ${(r.ms / 1000).toFixed(0)} s  ${r.usage?.completion_tokens ?? "?"} tok  $${(r.costUsd ?? 0).toFixed(3)}${meta.truncated ? "  (TRUNCATED)" : ""}${html ? "" : "  (no HTML extracted)"}`);
  } catch (e: any) {
    writeFileSync(join(dir, "error.json"), JSON.stringify({ model: j.model, started, error: String(e?.message ?? e) }, null, 2));
    console.log(`✘ ${j.id}  ${String(e?.message ?? e).slice(0, 200)}`);
  }
});
console.log(`done. spent ≈ $${spent.toFixed(2)}`);
