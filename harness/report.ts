// FartBench leaderboard: merges auto.json + judge.json per run, aggregates samples per model, adds arena ratings.
// Usage: bun harness/report.ts  → prints a table and writes results/leaderboard.{md,json}
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ratingsWithCI } from "./ratings";

const runs = existsSync("results") ? readdirSync("results").filter((d) => existsSync(join("results", d, "auto.json"))) : [];
const rows = runs.map((id) => {
  const auto = JSON.parse(readFileSync(join("results", id, "auto.json"), "utf8"));
  const jp = join("results", id, "judge.json");
  const judge = existsSync(jp) ? JSON.parse(readFileSync(jp, "utf8")) : null;
  const mp = join("runs", id, "meta.json");
  const meta = existsSync(mp) ? JSON.parse(readFileSync(mp, "utf8")) : null;
  const model = id.replace(/--s\d+$/, "").replace(/__/g, "/");
  const A = auto.dq ? 0 : auto.score, B = auto.dq ? 0 : judge?.score ?? null;
  return { id, model, dq: auto.dq, A, B, total: B === null ? null : A + B, criteria: judge?.criteria, cost: meta?.costUsd ?? null, secs: meta ? meta.ms / 1000 : null, truncated: !!meta?.truncated };
});

const by = new Map<string, typeof rows>();
for (const r of rows) by.set(r.model, [...(by.get(r.model) ?? []), r]);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const sd = (xs: number[]) => xs.length < 2 ? 0 : Math.sqrt(xs.reduce((a, b) => a + (b - mean(xs)) ** 2, 0) / (xs.length - 1));
const f1 = (x: number | null | undefined) => (x === null || x === undefined || Number.isNaN(x) ? "–" : x.toFixed(1));

const votes = existsSync("results/arena-votes.jsonl")
  ? readFileSync("results/arena-votes.jsonl", "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l))
  : [];
// arena ratings at model level (samples pooled)
const toModel = (id: string) => id.replace(/--s\d+$/, "").replace(/__/g, "/");
const arena = (axis: string) => Object.fromEntries(ratingsWithCI(votes.filter((v) => v[axis]).map((v) => ({ a: toModel(v.a), b: toModel(v.b), winner: v[axis] })), 200).map((r) => [r.id, r]));
const arenaOverall = arena("overall"), arenaSound = arena("sound"), arenaFunny = arena("funny");

const board = [...by.entries()].map(([model, rs]) => {
  const totals = rs.filter((r) => r.total !== null).map((r) => r.total!);
  const crit = (k: string) => { const xs = rs.map((r) => r.criteria?.[k]).filter((x) => x !== undefined); return xs.length ? mean(xs) : null; };
  return {
    model, n: rs.length, dq: rs.filter((r) => r.dq).length, trunc: rs.filter((r) => r.truncated).length,
    total: totals.length ? mean(totals) : null, totalSd: sd(totals),
    A: mean(rs.map((r) => r.A)), B: rs.some((r) => r.B !== null) ? mean(rs.filter((r) => r.B !== null).map((r) => r.B!)) : null,
    best: totals.length ? Math.max(...totals) : null,
    sound: crit("sound"), design: crit("design"), ingenuity: crit("ingenuity"), humour: crit("humour"), engineering: crit("engineering"),
    arena: arenaOverall[model]?.rating ?? null, arenaSound: arenaSound[model]?.rating ?? null, arenaFunny: arenaFunny[model]?.rating ?? null,
    cost: rs.some((r) => r.cost !== null) ? mean(rs.filter((r) => r.cost !== null).map((r) => r.cost!)) : null,
  };
}).sort((x, y) => (y.total ?? y.A) - (x.total ?? x.A));

const md = [
  `# FartBench v1 leaderboard`, ``, `_${new Date().toISOString().slice(0, 10)} · ${rows.length} runs · ${votes.length} arena votes_`, ``,
  `| # | model | total /100 | ±sd | best | auto /45 | judged /55 | sound | design | ingen. | humour | eng. | arena | arena sound | arena funny | DQ | truncated | $/run |`,
  `|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|`,
  ...board.map((b, i) => `| ${i + 1} | ${b.model} | **${f1(b.total)}** | ${f1(b.totalSd)} | ${f1(b.best)} | ${f1(b.A)} | ${f1(b.B)} | ${f1(b.sound)} | ${f1(b.design)} | ${f1(b.ingenuity)} | ${f1(b.humour)} | ${f1(b.engineering)} | ${b.arena ?? "–"} | ${b.arenaSound ?? "–"} | ${b.arenaFunny ?? "–"} | ${b.dq}/${b.n} | ${b.trunc}/${b.n} | ${b.cost === null ? "–" : b.cost.toFixed(2)} |`),
  ``, `Criteria are judge means on 0–10. Arena ratings are Bradley–Terry on the Elo scale (1000 = average).`,
].join("\n");
writeFileSync("results/leaderboard.md", md + "\n");
writeFileSync("results/leaderboard.json", JSON.stringify({ board, runs: rows }, null, 2));
console.log(md);
