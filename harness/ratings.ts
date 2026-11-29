// Bradley–Terry ratings (reported on the Elo scale) with bootstrap CIs, from pairwise votes.
export interface Vote { a: string; b: string; winner: "a" | "b" | "tie" }

export function bradleyTerry(votes: Vote[], iters = 200): Record<string, number> {
  const players = [...new Set(votes.flatMap((v) => [v.a, v.b]))];
  const p: Record<string, number> = Object.fromEntries(players.map((x) => [x, 1]));
  if (!votes.length) return {};
  for (let it = 0; it < iters; it++) {
    const wins: Record<string, number> = Object.fromEntries(players.map((x) => [x, 0.1])); // light prior
    const denom: Record<string, number> = Object.fromEntries(players.map((x) => [x, 0.2 / (p[x] + 1)]));
    for (const v of votes) {
      const wa = v.winner === "a" ? 1 : v.winner === "tie" ? 0.5 : 0;
      wins[v.a] += wa; wins[v.b] += 1 - wa;
      const s = 1 / (p[v.a] + p[v.b]);
      denom[v.a] += s; denom[v.b] += s;
    }
    for (const x of players) p[x] = wins[x] / denom[x];
    const g = Math.exp(players.reduce((s, x) => s + Math.log(p[x]), 0) / players.length);
    for (const x of players) p[x] /= g;
  }
  return Object.fromEntries(players.map((x) => [x, 1000 + 400 * Math.log10(p[x])]));
}

export function ratingsWithCI(votes: Vote[], boots = 200) {
  const base = bradleyTerry(votes);
  const samples: Record<string, number[]> = Object.fromEntries(Object.keys(base).map((k) => [k, []]));
  for (let b = 0; b < boots && votes.length; b++) {
    const rs = bradleyTerry(Array.from({ length: votes.length }, () => votes[Math.floor(Math.random() * votes.length)]), 60);
    for (const k of Object.keys(base)) if (k in rs) samples[k].push(rs[k]);
  }
  const q = (a: number[], f: number) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(f * (s.length - 1))] : NaN; };
  return Object.entries(base).map(([id, r]) => ({ id, rating: Math.round(r), lo: Math.round(q(samples[id], 0.025)), hi: Math.round(q(samples[id], 0.975)), n: votes.filter((v) => v.a === id || v.b === id).length }))
    .sort((a, b) => b.rating - a.rating);
}
