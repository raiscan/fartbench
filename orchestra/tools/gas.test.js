// The stage's gas (orchestra/web/rig/gas.js): real mixtures, and plumes that are a function of t alone.
//   bun test orchestra/tools/gas.test.js
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createSampler } from "../web/rig/performer.js";
import { HAZE, RANGES, SPECIES, buoyantSpeed, createGas, jetOf, mixOf } from "../web/rig/gas.js";

const WEB = join(import.meta.dir, "../web");
const json = (f) => JSON.parse(readFileSync(join(WEB, f), "utf8"));
const ROSTERS = { thunderstruck: "media/thunderstruck", "cant-flush-this": "media/cant-flush-this", "one-winged-angel": "media" };
const all = Object.entries(ROSTERS).flatMap(([song, dir]) => json(`${dir}/score-meta.json`).roster.map((m) => [song, m]));

// the little of three that createGas touches
class Attr { constructor(array) { this.array = array; } setUsage() {} }
class Geo { setAttribute(n, a) { this[n] = a; } setIndex() {} dispose() {} }
class Vec { constructor(x = 0, y = 0, z = 0) { Object.assign(this, { x, y, z }); } normalize() { return this; } }
const THREE = {
  Group: class { add(m) { this.child = m; } removeFromParent() {} }, Mesh: class { constructor(g, m) { this.geometry = g; this.material = m; } }, Vector3: Vec,
  InstancedInterleavedBuffer: Attr, InterleavedBufferAttribute: Attr, Float32BufferAttribute: Attr, InstancedBufferGeometry: Geo,
  Data3DTexture: class { dispose() {} }, ShaderMaterial: class { constructor(o) { Object.assign(this, o); } dispose() {} },
};
const camera = { matrixWorldInverse: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -1, -10, 1] } };
const meta = json("media/thunderstruck/score-meta.json");
const sampler = createSampler(meta, json("media/thunderstruck/traces.json"), new Uint8Array(readFileSync(join(WEB, "media/thunderstruck/traces.bin"))));
const member = (id) => meta.roster.find((m) => m.id === id);
const pose = (t) => ({ pos: [0.2 * Math.sin(t), 0.8, 0.1 * Math.cos(2 * t)], dir: [0, -0.4, 0.9] });
const stage = (opts = {}, ids = meta.roster.map((m) => m.id)) => {
  const gas = createGas(THREE, { duration: meta.duration, ...opts });
  ids.forEach((id, i) => gas.addEmitter({ id, member: member(id), song: "thunderstruck", at: pose, flow: (t) => sampler.state(id, t).flow, level: (t) => sampler.state(id, t).level, jet: (t) => sampler.state(id, t), floorY: 0, scale: 1.08, bath: id === "cym" ? { waterY: 1.05 } : null, feet: [i - 6, -2] }));
  return gas;
};
const draw = (gas, t) => { gas.update(camera, t); return [...gas.puffs()]; };
const TIMES = [0, 3.3, 50, 130.41, 200, 281];

test("every mixture is inside the published ranges, sums to one and is the same each time", () => {
  for (const [song, m] of all) {
    const x = mixOf(m, song);
    expect(Object.values(x.fractions).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    for (const k in RANGES) { if (!(x.dry[k] >= RANGES[k][0] - 1e-12 && x.dry[k] <= RANGES[k][1] + 1e-12)) throw new Error(`${song} ${m.id} ${k} = ${x.dry[k]}`); }
    expect(Object.keys(x.fractions).sort()).toEqual(Object.keys(SPECIES).sort());
    for (const c of x.color) expect(c >= 0 && c <= 1).toBe(true);
    expect(mixOf({ ...m }, song)).toEqual(x);
  }
});

test("methane is made by some and not others", () => {
  const n = all.filter(([s, m]) => mixOf(m, s).methane).length / all.length;
  expect(n).toBeGreaterThan(0.1);
  expect(n).toBeLessThan(0.5);
});

test("carbon dioxide sinks, hydrogen and methane rise", () => {
  const kinds = {};
  for (const [song, m] of all) { const x = mixOf(m, song); (kinds[x.character] ??= []).push(x); }
  for (const x of kinds.fog) { expect(x.density).toBeGreaterThan(1); expect(buoyantSpeed(x.density)).toBeLessThan(0); }
  for (const x of [...kinds.wisp, ...kinds.amber]) { expect(x.density).toBeLessThan(0.9); expect(buoyantSpeed(x.density)).toBeGreaterThan(0); }
  // and on the stage: the same breath from the same place, two seconds on
  const height = (id) => {
    const gas = createGas(THREE);
    gas.addEmitter({ id, member: member(id), song: "thunderstruck", at: () => ({ pos: [0, 1.5, 0], dir: [0, 0, 1] }), flow: (t) => (t < 0.3 ? 2 : 0), level: () => 0.5 });
    const p = draw(gas, 1.6);
    let s = 0; for (let i = 0; i < p.length; i += gas.stride) s += p[i + 1];
    return s / (p.length / gas.stride);
  };
  expect(height("bd")).toBeLessThan(1.4);
  expect(height("riff2")).toBeGreaterThan(1.6);
});

test("a frame depends on t only: again, after seeking, and cold", () => {
  for (const quality of ["full", "lite"]) {
    const gas = stage({ quality }), first = TIMES.map((t) => draw(gas, t));
    expect(first.some((p) => p.length > 50 * gas.stride)).toBe(true);
    TIMES.forEach((t, i) => expect(draw(gas, t)).toEqual(first[i]));
    [...TIMES].reverse().forEach((t, i) => expect(draw(gas, t)).toEqual(first[TIMES.length - 1 - i]));
    expect(draw(stage({ quality }), 200)).toEqual(first[4]);
    // and after playing into it frame by frame
    const played = stage({ quality }); for (let t = 197; t < 200; t += 1 / 60) played.update(camera, t);
    expect(draw(played, 200)).toEqual(first[4]);
  }
});

test("no NaN, and back to front", () => {
  const gas = stage();
  for (const t of [...TIMES, -1, 1e4]) {
    const p = draw(gas, t);
    expect(p.every(Number.isFinite)).toBe(true);
    for (let i = gas.stride; i < p.length; i += gas.stride) expect(p[i + 2]).toBeGreaterThanOrEqual(p[i + 2 - gas.stride]);
  }
});

test("nothing before any flow, and all of it fades", () => {
  const gas = createGas(THREE);
  gas.addEmitter({ id: "cb", member: member("cb"), song: "thunderstruck", at: pose, flow: (t) => (t >= 2 && t < 2.5 ? 2 : 0), level: () => 0 });
  for (const t of [0, 1, 1.9]) expect(draw(gas, t).length).toBe(0);
  expect(draw(gas, 2.6).length).toBeGreaterThan(0);
  expect(draw(gas, 9).length).toBe(0);
});

test("in a bath: bubbles under the waterline, gas only over it", () => {
  const gas = createGas(THREE);
  gas.addEmitter({ id: "cym", member: member("cym"), song: "thunderstruck", at: () => ({ pos: [0, 0.5, 0], dir: [0, 0, 1] }), flow: () => 2, level: () => 0.5, bath: { waterY: 1 } });
  const p = draw(gas, 5);
  let bubbles = 0, puffs = 0;
  for (let i = 0; i < p.length; i += gas.stride) { if (p[i + 16]) { bubbles++; expect(p[i + 1]).toBeLessThan(1); } else { puffs++; expect(p[i + 1]).toBeGreaterThan(0.95); } }
  expect(bubbles).toBeGreaterThan(0);
  expect(puffs).toBeGreaterThan(0);
});

test("reduced motion is read each frame", () => {
  let reduced = false;
  const gas = stage({ reduced: () => reduced }), full = draw(gas, 200);
  reduced = true; expect(draw(gas, 200)).not.toEqual(full);
  reduced = false; expect(draw(gas, 200)).toEqual(full);
});

test("a note's jet follows its own pressure and aperture", () => {
  const soft = jetOf(0.6, 0.8), loud = jetOf(3.8, 0.8), pinched = jetOf(2.4, 0.15), wide = jetOf(2.4, 3.5);
  expect(loud.speed).toBeGreaterThan(soft.speed * 1.8);             // Bernoulli: twice the speed at four times the pressure
  expect(jetOf(2.4, 0.8).speed).toBeCloseTo(1, 5);
  expect(wide.cone).toBeGreaterThan(pinched.cone * 2);
  expect(wide.open).toBeGreaterThan(pinched.open);
  for (const j of [soft, loud, pinched, wide, jetOf(NaN, -1)]) for (const v of Object.values(j)) expect(Number.isFinite(v)).toBe(true);
});

// ------------------------------------------------------------------ what lingers
const hazeOf = (gas, t) => { const h = gas.haze(t); return JSON.parse(JSON.stringify(h)); };

test("the pools and the haze at t are the same cold, played into, and after seeking back", () => {
  for (const quality of ["full", "lite"]) {
    const cold = (t) => { const g = stage({ quality }); return [draw(g, t), hazeOf(g, t), g.pooled]; };
    const want = [30, 130, 255, 285].map(cold);
    expect(want[2][2]).toBeGreaterThan(0);
    const played = stage({ quality });
    for (let t = 0; t <= 285.001; t += 0.25) played.update(camera, t);
    for (const [i, t] of [285, 255, 130, 30].entries()) {
      const [p, h, n] = want[3 - i];
      expect(draw(played, t)).toEqual(p); expect(hazeOf(played, t)).toEqual(h); expect(played.pooled).toBe(n);
    }
    // the haze asked without a frame drawn first
    expect(hazeOf(stage({ quality }), 255)).toEqual(want[2][1]);
  }
});

test("the haze only thickens: from the dark fog at the start to a coloured one by the outro", () => {
  const gas = stage();
  let last = -1, lastD = 0;
  for (let t = -1; t <= meta.duration + 5; t += 0.5) {
    const h = gas.haze(t);
    expect(h.amount).toBeGreaterThanOrEqual(last); expect(h.density).toBeGreaterThanOrEqual(lastD);
    for (const c of [...h.color, ...h.tint]) expect(Number.isFinite(c)).toBe(true);
    last = h.amount; lastD = h.density;
  }
  const start = hazeOf(gas, 0), end = hazeOf(gas, meta.duration);
  expect(start.density).toBeCloseTo(HAZE.density, 6);
  start.color.forEach((c, i) => expect(c).toBeCloseTo(HAZE.base[i], 6));
  expect(end.amount).toBeGreaterThan(0.6);
  expect(end.density).toBeLessThanOrEqual(HAZE.top);
  expect(Math.max(...end.color) - Math.min(...end.color)).toBeGreaterThan(0.02);   // a colour, not grey
  // reduced motion: thinner
  let reduced = true; const calm = stage({ reduced: () => reduced }); calm.update(camera, 255);
  expect(calm.haze(255).amount).toBeLessThan(gas.haze(255).amount);
});

test("a pool grows with what its player has let out and stops growing; lite draws fewer of them", () => {
  const one = (quality, flow) => { const g = createGas(THREE, { quality, duration: 300 }); g.addEmitter({ id: "bd", member: member("bd"), song: "thunderstruck", at: pose, flow, level: () => 0, feet: [0, 0], floorY: 0.5 }); return g; };
  const steady = one("full", (t) => (t > 1 ? 1 : 0));
  const size = (t) => { const p = draw(steady, t); let r = 0; for (let i = 0; i < p.length; i += steady.stride) if (p[i + 12] < 0.7 && Math.hypot(p[i], p[i + 2]) < 0.01) r = p[i + 3]; return r; };
  expect(draw(steady, 0.5).length).toBe(0);
  expect(size(60)).toBeGreaterThan(size(10));
  expect(size(280)).toBeLessThan(1.75);                 // saturated: it never buries anyone
  expect(size(280) - size(200)).toBeLessThan(0.2 * size(280));
  // long after a burst only the pool is left: lying on the floor, low and flat
  const burst = one("full", (t) => (t > 1 && t < 20 ? 1.5 : 0)), p = draw(burst, 200);
  expect(burst.pooled).toBe(p.length / burst.stride);
  expect(burst.pooled).toBeGreaterThan(0);
  for (let i = 0; i < p.length; i += burst.stride) { expect(p[i + 1]).toBeGreaterThan(0.5); expect(p[i + 1]).toBeLessThan(0.75); expect(p[i + 12]).toBeLessThan(0.7); expect(p[i + 14]).toBe(0.5); }
  const full = stage(), lite = stage({ quality: "lite" });
  full.update(camera, 255); lite.update(camera, 255);
  expect(lite.pooled).toBeGreaterThan(0);
  expect(lite.pooled).toBeLessThan(full.pooled);
  expect(lite.count).toBeLessThan(full.count);
});
