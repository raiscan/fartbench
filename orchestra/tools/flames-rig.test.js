// Exercise the same skeleton, skinning and instrument update as the stage.
// FLAMES_ALL_FRAMES=1 also checks every frame of the 60 fps concert.
import { expect, test } from "bun:test";
import { plugin } from "bun";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dragon } from "../web/flames/dragon.js";
import { keep } from "../web/flames/keep.js";
import { disposeTree } from "../web/flames/geometry.js";
import { flamesLayout, flamesScore, showAt } from "../web/layout-flames.js";
import { instrument, memberPose } from "../web/flames/band.js";
import { guitars, stringX } from "../web/flames/fingering.js";
import { createSampler, performerScore, roleOf } from "../web/rig/performer.js";

// Use the same pinned copy as rig-body.test.js.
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
const { Rig } = await import("../web/rig/body.js");
const { pose } = await import("../web/rig/pose.js");
const web = join(import.meta.dir, "../web");
const song = "through-the-fire-and-flames";
const media = (name) => readFileSync(join(web, "media", song, name));
const meta = JSON.parse(media("score-meta.json"));
const sampler = createSampler(meta, JSON.parse(media("traces.json")), media("traces.bin"));
const show = flamesScore(meta);
const rig = new Rig(await Bun.file(join(web, "rig/body.rig.bin")).arrayBuffer());
const skin = new Float32Array(3 * rig.n);
const arms = [];
for (let i = 0; i < rig.n; i++) {
  if (/^(forearm|hand)/.test(rig.bones[rig.skinIndex[i * rig.INF]].name)) arms.push(i * 3);
}

function player(id) {
  const role = roleOf(
    song,
    meta.roster.find((m) => m.id === id),
  );
  const prop = instrument(T, id, role, rig);
  const scores = [false, true].map((reduced) => performerScore(meta, id, { reduced }));
  return {
    prop,
    at(t, reduced = false) {
      const state = sampler.state(id, t);
      const q = memberPose(id, t, state, scores[+reduced], show);
      rig.pose(pose(q));
      rig.skin(skin);
      prop.update(q, state, t, skin);
      return q;
    },
  };
}

// Conservative bounds in the instrument frame. Fill the V's cutout and
// include the bevel, binding, frets, pickups and the raised string plane.
function clearance(x, y, z, length) {
  return Math.min(
    Math.max(x - 4.31, -x - 2.15, Math.abs(y) - 3.46, z + 6, -z - length - 2),
    Math.max(Math.abs(x) - 2.18, Math.abs(y - 1.4) - 5.6, z + length - 5),
    Math.max(x - 3.85, -x - 2.96, (Math.abs(y) - ((z + 17) * 21) / 44) * 0.902 - 1.18, z - 28.2),
    Math.max(x - 4.3, -x, Math.abs(y) - 3.94, z - 10, -z - 9.33),
  );
}

const full = process.env.FLAMES_ALL_FRAMES === "1";
test(
  "the wrists and arms clear the Flying V while the finger pads and pick reach the strings",
  () => {
    const frames = Math.ceil(meta.duration * 60);
    for (const [id, { length }] of Object.entries(guitars)) {
      const { prop, at } = player(id);
      const mesh = (name) => prop.group.getObjectByName(name);
      const pick = mesh("Pick guard").geometry.attributes.position;
      // The guard translates only along Y. Its innermost point is the pick.
      let tip = Infinity;
      for (let i = 0; i < pick.count; i++) tip = Math.min(tip, pick.getX(i) - stringX(length, pick.getZ(i)));
      expect(tip).toBeCloseTo(0.105, 2);
      const fingers = mesh("Fretting fingers").instanceMatrix.array;
      const guards = ["L", "R"].map((s) => mesh("Wrist guard " + s));
      let nearest = Infinity;
      const check = (t, reduced = false) => {
        const {
          guitar: { angle, pivot, fret, fingers: stops },
        } = at(t, reduced);
        const c = Math.cos(angle),
          s = Math.sin(angle);
        for (const i of arms) {
          const x = skin[i] - pivot[0],
            y = skin[i + 1] - pivot[1],
            z = skin[i + 2] - pivot[2];
          nearest = Math.min(nearest, clearance(x, y * c + z * s, z * c - y * s, length));
        }
        for (const guard of guards) {
          guard.updateMatrix();
          const m = guard.matrix.elements,
            vertices = guard.children[0].geometry.attributes.position.array;
          for (let j = 0; j < vertices.length; j += 3) {
            const x = vertices[j],
              y = vertices[j + 1],
              z = vertices[j + 2];
            const d = clearance(
              x * m[0] + y * m[4] + z * m[8] + m[12],
              x * m[1] + y * m[5] + z * m[9] + m[13],
              x * m[2] + y * m[6] + z * m[10] + m[14],
              length,
            );
            if (!(d > 0)) throw new Error(`${id} cuff at ${t}`);
          }
        }
        // Each instance is an ellipsoid. Project its radius onto both
        // axes to catch a curled knuckle as well as a misplaced fingertip.
        for (let i = 0; i < fingers.length; i += 16) {
          const a = fingers;
          const x = a[i + 12] - Math.hypot(a[i], a[i + 4], a[i + 8]);
          const top = a[i + 13] + Math.hypot(a[i + 1], a[i + 5], a[i + 9]);
          const gap = x - stringX(length, a[i + 14] - fret);
          if (!(top < -3.46 || gap >= 0.1049)) throw new Error(`${id} finger at ${t}`);
          if ((i / 16) % 8 === 7 && stops[Math.floor(i / 128)].press === 1 && gap > 0.106)
            throw new Error(`${id} missed string at ${t}`);
        }
      };
      for (let k = 0; k < frames; k += full ? 1 : 137) check(k / 60);
      for (const t of [5, 251, 274.4, 310.9, 345.42, 346.51, 431.42, 0]) {
        check(t);
        check(t, true);
      }
      expect(nearest, id).toBeGreaterThan(1);
      prop.dispose();
    }
  },
  full ? 120000 : 10000,
);

test("the keyboard players' hands stay above the keybed on every strike", () => {
  for (const id of ["pno", "glass", "organ"]) {
    const { prop, at } = player(id);
    let nearest = Infinity;
    for (const t of performerScore(meta, id).onsets) {
      at(t);
      for (const i of arms) {
        if (skin[i] >= 44) nearest = Math.min(nearest, skin[i + 1] - (skin[i] >= 52 ? 4.865 : 3.135));
      }
    }
    expect(nearest).toBeGreaterThanOrEqual(0);
    expect(nearest).toBeLessThan(0.5);
    prop.dispose();
  }
});

test(
  "the dragon meshes clear the pipes, eclipse, camera and each other, even after a seek",
  () => {
    const world = new T.Group();
    keep(T, world, null);
    const bounds = new T.Box3();
    const top = Math.max(
      ...["Floating citadel", "Sun inlay"].map((name) => bounds.setFromObject(world.getObjectByName(name), true).max.y),
    );
    const layout = flamesLayout(),
      camera = new T.Vector3();
    for (const side of [-1, 1]) {
      const animate = dragon(T, world, side, null);
      const model = world.getObjectByName(side < 0 ? "Ember" : "Frost");
      function check(t, reduced = false) {
        const frame = showAt(t, show, reduced);
        frame.whistles = ["shriek", "howl"].map((id) => (reduced ? { l: 0, f: 0 } : sampler.state(id, t).drive));
        const mouth = animate(frame);
        if (frame.arrival === 0) {
          expect(model.visible).toBe(false);
          expect(mouth).toBeNull();
          return;
        }
        expect(model.visible).toBe(true);
        // Measure the transformed vertices, including tail barbs, claws
        // and the wing membranes at the bottom of the downstroke.
        model.updateMatrixWorld(true);
        bounds.setFromObject(model, true);
        const inner = side < 0 ? -bounds.max.x : bounds.min.x;
        camera.fromArray(layout.shot(t, null, show, false, reduced).pos);
        if (bounds.min.y < top + 0.1 || bounds.min.z < -10.5 || inner < 0.4 || bounds.distanceToPoint(camera) < 0.5)
          throw new Error(model.name + " lost clearance at " + t);
      }
      for (let i = Math.floor(show.flyIn * 60); i < Math.ceil(meta.duration * 60); i += full ? 1 : 23) check(i / 60);
      for (const t of [418.85, 387.6, 0, 415, 319.6, show.flyIn, show.flyIn + 1, 439, 2]) {
        check(t);
        check(t, true);
      }
    }
    disposeTree(world);
  },
  full ? 60000 : 10000,
);
