// Moving about the stage (orchestra/web/rig/roam.js): Thunderstruck's movers keep apart, come home, and are a function of t.
//   bun test orchestra/tools/roam.test.js
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { planRoam, roamAt } from "../web/rig/roam.js";
import { getLayout } from "../web/layout.js";

const meta = JSON.parse(readFileSync(join(import.meta.dir, "../web/media/thunderstruck/score-meta.json"), "utf8"));
const layout = getLayout("thunderstruck");
const homeOf = (id) => (layout.seating[id] ? [layout.seating[id].x, layout.seating[id].z] : [layout.guestSeats[0].x, layout.guestSeats[0].z]);
const plans = Object.fromEntries(Object.entries(layout.roam).map(([id, cfg]) => [id, planRoam(meta, { id, home: homeOf(id), ...cfg })]));

test("each mover moves, one move at a time, and ends the song at home", () => {
  for (const [id, p] of Object.entries(plans)) {
    expect(p.moves.length).toBeGreaterThan(id === "thunder-lead" ? 15 : 6);
    for (let i = 1; i < p.moves.length; i++) expect(p.moves[i].t0).toBeGreaterThanOrEqual(p.moves[i - 1].t1);
    const end = roamAt(p, meta.duration);
    expect(Math.hypot(end.x - p.home[0], end.z - p.home[1])).toBeLessThan(1e-6);
  }
});

test("the guitarists are home for the solo's duckwalk", () => {
  const solo = meta.sections.find((s) => s.name === "Guitar Solo");
  for (const id of ["riff", "solo"]) for (let t = solo.start; t < solo.end; t += 0.1) {
    const r = roamAt(plans[id], t);
    expect(Math.hypot(r.x - plans[id].home[0], r.z - plans[id].home[1])).toBeLessThan(1e-6);
  }
});

test("nobody walks into anybody", () => {
  const fixed = Object.entries(layout.seating).filter(([id, s]) => !plans[id] && s.y < 0.1).map(([, s]) => [s.x, s.z]);
  let least = 9;
  for (let t = 0; t < meta.duration; t += 0.05) {
    const at = Object.values(plans).map((p) => roamAt(p, t)).map((r) => [r.x, r.z]);
    for (let i = 0; i < at.length; i++) {
      for (let j = i + 1; j < at.length; j++) least = Math.min(least, Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1]));
      for (const f of fixed) least = Math.min(least, Math.hypot(at[i][0] - f[0], at[i][1] - f[1]));
    }
  }
  expect(least).toBeGreaterThan(0.7);
});

test("a function of t: cold and in order agree", () => {
  for (const p of Object.values(plans)) {
    const cold = [37.3, 120.9, 250.2].map((t) => roamAt(p, t));
    for (let t = 0; t < 260; t += 0.37) roamAt(p, t);
    expect([37.3, 120.9, 250.2].map((t) => roamAt(p, t))).toEqual(cold);
  }
});
