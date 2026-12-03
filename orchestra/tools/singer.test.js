// The CHIMERA singers (orchestra/web/rig/singer.js): poses pure, in range and continuous over Thunderstruck, the gang's
// fists up on its shouts, and the worn head the same whatever was drawn before it.
//   bun test orchestra/tools/singer.test.js   (three as in rig-body.test.js)
import { beforeAll, expect, test } from "bun:test";
import { plugin } from "bun";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CHIMERA_WASM_URL } from "../web/chimera-wasm.js";

const URL_OF_THREE = "https://cdnjs.cloudflare.com/ajax/libs/three.js/0.160.0/three.module.min.js";
const copy = process.env.THREE_MODULE ?? join(tmpdir(), "three-0.160.0.module.min.js");
if (!(await Bun.file(copy).exists())) await Bun.write(copy, await (await fetch(URL_OF_THREE)).text());
plugin({ name: "three from its URL", setup(build) { build.module(URL_OF_THREE, async () => ({ exports: await import(copy), loader: "object" })); } });

const WEB = join(import.meta.dir, "../web"), json = (f) => JSON.parse(readFileSync(join(WEB, "media/thunderstruck", f), "utf8"));
const meta = json("score-meta.json");
const CAST = { "thunder-lead": "lead", "thunder-body": "body", "thunder-scream": "scream", "thunder-aside": "aside", "thunder-gang": "gang", "thunder-gang2": "gang", "thunder-gang3": "gang", "thunder-gang4": "gang", "thunder-gang5": "gang" };
const guest = (id) => {
  const g = json(`chimera-${id}.json`);
  return (t) => {
    const f = Math.floor(t * g.fps);
    if (f < 0 || f >= g.frames.length) return null;
    return { a: Object.fromEntries(g.keys.map((k, i) => [k, g.lo[i] + (g.frames[f][i] / 255) * (g.hi[i] - g.lo[i])])), level: g.level[f] / 255, syl: "" };
  };
};
let THREE, S, RANGE, rig, pose;
beforeAll(async () => {
  THREE = await import(URL_OF_THREE);
  S = await import("../web/rig/singer.js");
  ({ RANGE, pose } = await import("../web/rig/pose.js"));
  const { Rig } = await import("../web/rig/body.js");
  rig = new Rig(await Bun.file(join(WEB, "rig/body.rig.bin")).arrayBuffer());
});

/** where the bones' joints are in a pose (cm) */
const joints = (p, names) => { rig.pose(pose(p)); return names.map((n) => rig.P[rig.bone(n)].clone()); };
const ARMS = ["forearm.R", "hand.R", "forearm.L", "hand.L", "foot.R", "foot.L"];

test("joints stay in range, and nothing jumps between 60 fps frames, over the song", () => {
  for (const [id, kind] of Object.entries(CAST)) {
    const score = S.singerScore(meta, id), state = guest(id);
    let last = null;
    for (let t = 0; t < meta.duration; t += 1 / 60) {
      const p = S.singerPose(kind, t, score, state(t)), now = {};
      const look = (name, part, range) => {
        for (const k in range) {
          if (!(part[k] >= range[k][0] - 1e-6 && part[k] <= range[k][1] + 1e-6)) throw new Error(`${id} ${t.toFixed(2)} ${name}.${k} = ${part[k]}`);
          now[`${name}.${k}`] = part[k];
        }
      };
      for (const s of ["R", "L"]) { look(`arm.${s}`, p.arms[s], RANGE.arm); look(`leg.${s}`, p.legs[s], RANGE.leg); }
      look("spine", p.spine, RANGE.spine); look("neck", p.neck, RANGE.neck); look("body", p.body, RANGE.body);
      if (last) for (const k in now) {
        // the shoulder's two turns trade off near hanging and near straight up: the arm is checked by where it is, below
        const most = /plane|arm\.\w\.rotate/.test(k) ? 360 : 16;
        if (Math.abs(now[k] - last[k]) > most) throw new Error(`${id} ${t.toFixed(3)} ${k} jumps ${last[k].toFixed(1)} → ${now[k].toFixed(1)}`);
      }
      const at = joints(p, ARMS);
      if (last) at.forEach((v, i) => { if (v.distanceTo(last.at[i]) > 14) throw new Error(`${id} ${t.toFixed(3)} ${ARMS[i]} jumps ${v.distanceTo(last.at[i]).toFixed(1)} cm`); });
      last = Object.assign(now, { at });
    }
  }
}, 120000);

test("a pose depends on its inputs only, and faces the audience", () => {
  for (const [id, kind] of Object.entries(CAST)) {
    const state = guest(id), at = (t) => JSON.stringify(S.singerPose(kind, t, S.singerScore(meta, id), state(t)));
    const times = [0, 9.1, 33, 111.6, 162.2, 239.2, 280], first = times.map(at);
    expect([...times].reverse().map(at)).toEqual([...first].reverse());
    for (const t of times) expect(Math.abs(S.singerPose(kind, t, S.singerScore(meta, id), null).root.turn)).toBeLessThan(45);
  }
});

test("the gang's fists are up on every Thunder and ah, and down between lines", () => {
  for (const id of Object.keys(CAST).filter((k) => CAST[k] === "gang")) {
    const score = S.singerScore(meta, id), arm = S.gangArm(score);
    /** the fist's height over the top of the neck */
    const fist = (t) => { const [h, n] = joints(S.singerPose("gang", t, score, null), [`hand.${arm}`, "head"]); return h.y - n.y; };
    const shouts = meta.lyrics.filter((w) => (w.voice === id || w.with?.includes(id)) && /thunder|^\W*ah/i.test(w.text)).flatMap((w) => w.starts ?? [w.t]);
    expect(shouts.length).toBeGreaterThan(100);
    for (const t of shouts) expect(fist(t)).toBeGreaterThan(18);
    for (const t of [2, 150, 260]) expect(fist(t)).toBeLessThan(-20);
    // down by a forearm between two ahs
    expect(fist(9.075 + 0.27)).toBeLessThan(fist(9.075) - 12);
  }
});

test("the lead stamps on the beat and throws the head back on the long notes", () => {
  const score = S.singerScore(meta, "thunder-lead"), d = score.downbeats, k = d.findIndex((t) => t > 121), beat = (d[k + 1] - d[k]) / 4;
  const foot = (t) => S.singerPose("lead", t, score, null).legs.R.flex;
  expect(foot(d[k] - 0.3 * beat)).toBeGreaterThan(foot(d[k]) + 4);
  const long = meta.lyrics.filter((w) => w.voice === "thunder-lead" && w.dur > 1.3);
  expect(long.length).toBeGreaterThan(8);
  for (const w of long) expect(S.singerPose("lead", w.t + 0.6, score, null).neck.flex).toBeLessThan(-25);
});

test("the worn head: one mesh for a body's singers, a hat's box, and lines that depend on the frame alone", async () => {
  const make = await S.loadSingers(CHIMERA_WASM_URL);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 1000);
  cam.position.set(150, 90, 60);
  cam.lookAt(0, 80, 0);
  cam.updateMatrixWorld();
  const a = await make(THREE, { body: "male", fixed: true, seed: 2 }), b = await make(THREE, { body: "male", fixed: true, seed: 2 });
  expect(a.rig.quads).toBe(b.rig.quads);
  expect(a.rig.n).toBeGreaterThan(a.rig.bodyVertices);
  const state = guest("thunder-body"), score = S.singerScore(meta, "thunder-body");
  const draw = (s, t) => s.update(cam, state(t), null, S.singerPose("body", t, score, state(t)), t, 1 / 60);
  for (const t of [20, 100, 121.2]) draw(a, t);
  draw(b, 121.2);
  const lines = (s) => Array.from(s.worn.head.beams.data.subarray(0, 10 * s.worn.head.beams.segments));
  expect(a.worn.head.beams.segments).toBeGreaterThan(1500);
  expect(lines(a)).toEqual(lines(b));
  expect(Array.from(a.view.posed)).toEqual(Array.from(b.view.posed));
  for (const v of a.view.posed) if (!Number.isFinite(v)) throw new Error("not a number in the mesh");

  const { center, size, hair } = a.headBox;
  expect(size[0]).toBeGreaterThan(15);
  expect(size[1]).toBeGreaterThan(15);
  expect(hair.length).toBe(144);
  // the hairline is inside the box, and higher in front than behind
  for (let i = 0; i < 48; i++) for (let c = 0; c < 3; c++) expect(Math.abs(hair[3 * i + c] - center[c])).toBeLessThan(size[c] / 2 + 1.5);
  expect(hair[3 * 24 + 1]).toBeGreaterThan(hair[1] + 5);
  expect(hair[3 * 24]).toBeGreaterThan(hair[0]);
  // the file's own mesh, which the valve players share, is untouched
  const { Rig } = await import("../web/rig/body.js");
  const plain = new Rig(await Bun.file(join(WEB, "rig/body.rig.bin")).arrayBuffer(), { head: "none" });
  expect(plain.n).toBe(a.rig.bodyVertices);
  // the lite head is lighter
  const l = await make(THREE, { body: "male", detail: "lite", fixed: true });
  draw(l, 121.2);
  expect(l.worn.head.beams.segments).toBeLessThan(0.65 * a.worn.head.beams.segments);
  for (const s of [a, b, l]) s.dispose();
});
