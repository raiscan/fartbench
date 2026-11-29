// FartBench blind listening arena.
// Usage: bun arena/server.ts [--port 7357] [--host 127.0.0.1]
// Serves non-DQ submissions from results/*/auto.json behind opaque tokens, sandboxed and network-blocked by CSP.
import { appendFileSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createHash, randomInt } from "node:crypto";
import { ratingsWithCI, type Vote } from "../harness/ratings";

const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : d; };
const VOTES = "results/arena-votes.jsonl";
const salt = createHash("sha256").update(String(Date.now()) + Math.random()).digest("hex").slice(0, 8);
const token = (id: string) => createHash("sha256").update(salt + id).digest("hex").slice(0, 12);

function pool() {
  if (!existsSync("results")) return new Map<string, string>();
  const m = new Map<string, string>();
  for (const d of readdirSync("results")) {
    const p = join("results", d, "auto.json");
    if (!existsSync(p)) continue;
    const a = JSON.parse(readFileSync(p, "utf8"));
    if (!a.dq && existsSync(a.file)) m.set(token(d), d);
  }
  return m;
}
function readVotes(): (Vote & { axis: string })[] {
  if (!existsSync(VOTES)) return [];
  return readFileSync(VOTES, "utf8").split("\n").filter(Boolean).flatMap((l) => {
    const v = JSON.parse(l);
    return (["overall", "sound", "funny"] as const).filter((ax) => v[ax]).map((ax) => ({ a: v.a, b: v.b, winner: v[ax], axis: ax }));
  });
}
// Submissions run with no network and no same-origin access to the arena.
const CSP = "default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; worker-src blob:; connect-src 'none'";

const server = Bun.serve({
  port: Number(arg("port", "7357")), hostname: arg("host", "127.0.0.1"),
  async fetch(req) {
    const url = new URL(req.url);
    const subs = pool();
    if (url.pathname === "/") return new Response(Bun.file("arena/index.html"));
    if (url.pathname === "/api/pair") {
      const ts = [...subs.keys()];
      if (ts.length < 2) return Response.json({ error: "need at least 2 evaluated, non-DQ submissions in results/" }, { status: 409 });
      // favour the least-voted submissions so coverage stays even
      const counts = new Map(ts.map((t) => [t, 0]));
      for (const v of readVotes()) for (const id of [v.a, v.b]) { const t = token(id); if (counts.has(t)) counts.set(t, counts.get(t)! + 1); }
      const sorted = ts.sort((x, y) => counts.get(x)! - counts.get(y)! || Math.random() - 0.5);
      const a = sorted[0];
      let b = sorted[1 + randomInt(Math.max(1, Math.min(4, sorted.length - 1)))] ?? sorted[1];
      if (b === a) b = sorted[1];
      return Response.json(randomInt(2) ? { a, b } : { a: b, b: a });
    }
    if (url.pathname === "/api/vote" && req.method === "POST") {
      const v = await req.json();
      const a = subs.get(v.a), b = subs.get(v.b);
      const ok = (x: any) => x === undefined || ["a", "b", "tie"].includes(x);
      if (!a || !b || !ok(v.overall) || !ok(v.sound) || !ok(v.funny)) return Response.json({ error: "bad vote" }, { status: 400 });
      appendFileSync(VOTES, JSON.stringify({ t: new Date().toISOString(), a, b, overall: v.overall, sound: v.sound, funny: v.funny }) + "\n");
      return Response.json({ ok: true, reveal: { a, b } });
    }
    if (url.pathname === "/api/standings") {
      const votes = readVotes();
      return Response.json(Object.fromEntries(["overall", "sound", "funny"].map((ax) => [ax, ratingsWithCI(votes.filter((v) => v.axis === ax), 100)])));
    }
    const m = url.pathname.match(/^\/sub\/([0-9a-f]{12})\/?$/);
    if (m && subs.has(m[1])) {
      const a = JSON.parse(readFileSync(join("results", subs.get(m[1])!, "auto.json"), "utf8"));
      return new Response(Bun.file(a.file), { headers: { "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": CSP } });
    }
    return new Response("not found", { status: 404 });
  },
});
console.log(`FartBench arena on http://${server.hostname}:${server.port} (${pool().size} submissions)`);
