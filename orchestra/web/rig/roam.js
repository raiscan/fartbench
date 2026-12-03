// Moving about the stage: where a performer walks or duckwalks, and when, planned once from the song's bar lines.
// A pure function of t, like everything else on the rig, so a video frame can be drawn cold.
//
//   const plan = planRoam(meta, { home: [x, z], marks: [[x, z], …], style: "wander", sections: /Verse|Chorus/ });
//   roamAt(plan, t)  // { x, z, w, heading, phase, gait }: where it is (world metres), how far into a move (0..1 blend),
//                    // the way it goes (radians: atan2(-dz, dx), the rig's own forward convention), beats into the move
//
// Styles:
//   wander:    a singer, from mark to mark every `every` bars through the sections, home for the last one
//   excursion: a guitarist, out to a mark and back half an excursion later, inside one section, so every section ends
//              at home; the gait alternates walk and duckwalk (`gaits`)
// A move starts on a downbeat and takes a step (or a hop) a beat: `stride` metres a step walking, `hop` duckwalking.

const STRIDE = 0.6, HOP = 0.45;
const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const fract = (x) => x - Math.floor(x);
function lastAt(list, t) {
  let lo = 0, hi = list.length - 1, at = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (list[m] <= t) { at = m; lo = m + 1; } else hi = m - 1; }
  return at;
}
function hash(s) { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; }

export function planRoam(meta, cfg) {
  const d = meta.downbeats ?? [], home = cfg.home, moves = [], every = cfg.every ?? 4, seed = hash(cfg.id ?? "");
  if (d.length < 2) return { home, moves };
  const beatLen = (bar) => (d[Math.min(bar + 1, d.length - 1)] - d[Math.min(bar, d.length - 2)]) / 4;
  let cur = home, k = Math.floor(seed * 97);
  const add = (bar, to, gait) => {
    if (bar < 0 || bar + 1 >= d.length) return false;
    const dist = Math.hypot(to[0] - cur[0], to[1] - cur[1]);
    if (dist < 0.05) return true;
    const beats = clamp(Math.ceil(dist / (gait === "duck" ? HOP : STRIDE)), 2, 12), t0 = d[bar], t1 = t0 + beats * beatLen(bar);
    if (moves.length && t0 < moves[moves.length - 1].t1 + 0.05) return false;   // one move at a time
    moves.push({ t0, t1, from: cur, to, gait, beats });
    cur = to;
    return true;
  };
  const sections = (meta.sections ?? []).filter((s) => cfg.sections.test(s.name));
  for (const s of sections) {
    const first = Math.max(0, lastAt(d, s.start + 0.05)), last = lastAt(d, s.end - 0.05);
    if (cfg.style === "wander") {
      for (let bar = first + 1; bar + 1 <= last; bar += every) {
        // the next mark round, skipping where it stands
        let to = cfg.marks[k++ % cfg.marks.length];
        if (Math.hypot(to[0] - cur[0], to[1] - cur[1]) < 0.3) to = cfg.marks[k++ % cfg.marks.length];
        add(bar, to, "walk");
      }
    } else {
      for (let bar = first + 2, n = 0; bar + every <= last; bar += every, n++) {
        const to = cfg.marks[k++ % cfg.marks.length], gait = (cfg.gaits ?? ["walk", "duck"])[(n + Math.floor(seed * 2)) % (cfg.gaits ?? ["walk", "duck"]).length];
        if (add(bar, to, gait)) add(bar + every / 2, home, gait);
        if (cur !== home) add(bar + every / 2 + 1, home, "walk");   // never left out: back, a bar late if need be
      }
    }
  }
  if (cur !== home) {
    // home for the end: at the last section's start, or as soon after the last move as there is a bar
    const end = meta.sections?.at(-1), bar = Math.max(end ? lastAt(d, end.start + 0.05) : 0, lastAt(d, (moves.at(-1)?.t1 ?? 0) + 0.05) + 1);
    add(bar, home, "walk");
  }
  return { home, moves };
}

const TURN = 0.8; // beats to turn into a move and out of it
export function roamAt(plan, t) {
  const ms = plan.moves;
  let lo = 0, hi = ms.length - 1, k = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (ms[m].t0 <= t) { k = m; lo = m + 1; } else hi = m - 1; }
  const next = ms[k + 1];
  if (k < 0 || t >= ms[k].t1) {
    const at = k < 0 ? plan.home : ms[k].to;
    // turning into the next move before its first step
    let w = 0, heading = 0;
    if (next) { const beat = (next.t1 - next.t0) / next.beats, b = (t - next.t0) / beat; if (b > -TURN) { w = smooth((b + TURN) / TURN) * 0.6; heading = headingOf(next); } }
    if (k >= 0 && !w) { const m = ms[k], beat = (m.t1 - m.t0) / m.beats, b = (t - m.t1) / beat; if (b < TURN) { w = 0.6 * (1 - smooth(b / TURN)); heading = headingOf(m); } }
    return { x: at[0], z: at[1], w, heading, phase: 0, gait: w ? (next ?? ms[k]).gait : null, still: true };
  }
  const m = ms[k], beat = (m.t1 - m.t0) / m.beats, b = (t - m.t0) / beat;
  const u = (Math.floor(b) + smooth(fract(b))) / m.beats;
  const w = 0.6 + 0.4 * smooth(b / 0.5) * smooth((m.beats - b) / 0.5);
  return { x: m.from[0] + (m.to[0] - m.from[0]) * u, z: m.from[1] + (m.to[1] - m.from[1]) * u, w, heading: headingOf(m), phase: b, gait: m.gait, still: false };
}
const headingOf = (m) => Math.atan2(-(m.to[1] - m.from[1]), m.to[0] - m.from[0]);
