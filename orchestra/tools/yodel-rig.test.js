// Exercise the concert's actual frustum culling, skin, clothing and voice tracks.
// A camera cut, a resize and a cold seek all have to produce the same performance.
import { expect, test } from "bun:test";
import { plugin } from "bun";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CHIMERA_WASM_URL } from "../web/chimera-wasm.js";
import { disposeTree } from "../web/flames/geometry.js";
import { yodelLayout, yodelScore, shot } from "../web/layout-yodel.js";
import { flyingRam } from "../web/yodel/ram.js";
import { blockAt, playAt } from "../web/yodel/play.js";
import { memberPose, outfitOf, poseOf } from "../web/stage-yodel.js";
import { SONGS } from "../web/songs.js";

const url = "https://cdnjs.cloudflare.com/ajax/libs/three.js/0.160.0/three.module.min.js";
const copy = process.env.THREE_MODULE ?? join(tmpdir(), "three-0.160.0.module.min.js");
if (!(await Bun.file(copy).exists())) await Bun.write(copy, await (await fetch(url)).text());
const T = await import(copy);
plugin({
  name: "three from its URL",
  setup(b) {
    b.module(url, () => ({ exports: T, loader: "object" }));
  },
});
const { createBand } = await import("../web/rig/band.js");
const { dress } = await import("../web/rig/clothes.js");
const id = "yodelay-ram-ee-oo";
const file = (name) => readFileSync(join(import.meta.dir, "../web", SONGS[id].media, name));
const read = (name) => JSON.parse(file(name));
const meta = read("score-meta.json");
const score = yodelScore(meta);
const guests = SONGS[id].guests.map((g) => read("chimera-" + g + ".json"));

function frame(t, aspect, reduced) {
  const { fov, pos, look, roll } = shot(t, null, score, aspect < 1, reduced, aspect);
  const camera = new T.PerspectiveCamera(fov, aspect, 0.1, 1000);
  camera.position.set(...pos);
  camera.lookAt(...look);
  camera.rotateZ(roll);
  camera.updateMatrixWorld();
  return camera;
}

function voice(g, t) {
  const k = Math.floor(t * g.fps);
  const f = g.frames[k];
  if (!f) return null;
  const a = Object.fromEntries(g.keys.map((key, i) => [key, g.lo[i] + (f[i] / 255) * (g.hi[i] - g.lo[i])]));
  return { a, level: g.level[k] / 255, syl: g.syl.find(([start, end]) => t >= start && t < end)?.[2] ?? "" };
}

test("the player finds a moving soloist immediately after a seek and drives the carved face from the guest track", async () => {
  const scene = new T.Scene();
  const band = await createBand(T, scene, {
    ...yodelLayout(),
    song: id,
    meta,
    guests,
    traces: read("traces.json"),
    bytes: file("traces.bin"),
    colours: {},
    fixed: true,
    poseScore: score,
    dress,
    outfitOf,
    poseOf,
    memberPose,
    wasmUrl: CHIMERA_WASM_URL,
  });
  const draw = (t, aspect, reducedMotion = false) => {
    const camera = frame(t, aspect, reducedMotion);
    const frustum = new T.Frustum().setFromProjectionMatrix(
      new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    const guestStates = guests.map((g) => voice(g, t));
    band.update({ t, dt: 1 / 60, camera, frustum, reducedMotion, guestStates });
    scene.updateMatrixWorld(true);
    return camera;
  };
  const cast = Object.fromEntries(band.singers.map((g) => [g.guest.id.slice(6), g]));
  const lead = cast.lead.clothes.group.getObjectByName("Singing mouth");
  const beard = cast.santa.clothes.group.getObjectByName("Hinged beard");
  try {
    draw(53.72, 16 / 9);
    const first = lead.matrixWorld.toArray();
    draw(12.35, 9 / 16, true);
    draw(53.72, 16 / 9);
    expect(lead.matrixWorld.toArray()).toEqual(first);
    for (const [role, t] of [
      ["grandma", 113.7],
      ["santa", 33.5],
      ["lead", 52.36],
      ["choir3", 75.1],
      ["choir2", 76.85],
      ["choir1", 54.85],
      ["santa", 210.4],
    ]) {
      for (const aspect of [16 / 9, 9 / 16]) {
        const camera = draw(t, aspect);
        const { clothes, group, sphere, guest, s } = cast[role];
        const mark = blockAt(guest.id, t);
        expect(group.visible, role + " " + t).toBe(true);
        expect(sphere.center.x).toBeCloseTo(mark.x, 5);
        expect(sphere.center.z).toBeCloseTo(mark.z, 5);
        const head = clothes.group.getObjectByName("Headwear").getWorldPosition(new T.Vector3()).project(camera);
        expect(Math.max(...head.toArray().map(Math.abs)), role + " " + t).toBeLessThan(1);
        const gloves = clothes.group.getObjectsByProperty("name", "Woollen mitten");
        expect(gloves).toHaveLength(2);
        for (const [i, side] of ["L", "R"].entries()) {
          const wrist = s.rig.P[s.rig.bone("hand." + side)];
          expect(gloves[i].position.distanceTo(wrist)).toBeLessThan(1e-6);
        }
      }
    }
    const peak = (g, from, to) => {
      let best = from,
        widest = -Infinity;
      for (let t = from; t < to; t += 0.01) {
        const v = voice(g, t);
        if (v.syl && v.a.lipAp > widest) {
          widest = v.a.lipAp;
          best = t;
        }
      }
      return best;
    };
    draw(peak(guests[0], 51.8, 52.9), 16 / 9);
    expect(lead.scale.y).toBeGreaterThan(1);
    draw(peak(guests[1], 10.1, 13.4), 16 / 9);
    expect(beard.position.y).toBeLessThan(-1);
    draw(211.4, 16 / 9);
    expect(Math.abs(beard.position.y)).toBe(0);
  } finally {
    band.dispose();
  }
  expect(scene.children).toHaveLength(0);
}, 30000);

test("the ram's face stays in its tracking shots and its wings, legs and jaw rewind together", () => {
  const world = new T.Group(),
    map = new T.Texture();
  const animate = flyingRam(T, world, map);
  const ram = world.getObjectByName("Flying ram");
  const wings = ram.getObjectsByProperty("name", "Wing");
  const knees = ram.getObjectsByProperty("name", "Knee");
  const chin = ram.getObjectByName("Jaw");
  const joints = [...wings, ...knees, chin];
  expect(wings).toHaveLength(2);
  expect(knees).toHaveLength(4);
  const sample = (t, reduced = false) => {
    animate(playAt(score, t, reduced));
    world.updateMatrixWorld(true);
    return joints.flatMap((j) => j.matrixWorld.toArray());
  };
  const start = sample(59.5);
  expect(start).not.toEqual(sample(59.7));
  expect(sample(59.5)).toEqual(start);
  expect(wings[0].rotation.z).toBeCloseTo(-wings[1].rotation.z, 6);
  for (const [i, { at, id }] of score.cuts.entries()) {
    if (!["ram", "chase", "hoof", "zoom"].includes(id)) continue;
    for (let t = at; t < score.times[i + 1]; t += 0.05) {
      for (const reduced of [false, true]) {
        expect(sample(t, reduced).every(Number.isFinite)).toBe(true);
        for (const aspect of [16 / 9, 9 / 16]) {
          const p = chin.getWorldPosition(new T.Vector3()).project(frame(t, aspect, reduced));
          expect(Math.max(Math.abs(p.x), Math.abs(p.y)), id + " " + t).toBeLessThan(0.85);
          expect(Math.abs(p.z)).toBeLessThan(1);
        }
      }
    }
  }
  disposeTree(ram);
  map.dispose();
  expect(world.children).toHaveLength(0);
});
