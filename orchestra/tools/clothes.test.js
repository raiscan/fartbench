/**
 * The band's clothes (orchestra/web/rig/clothes.js), without a GPU.
 * Run: bun test ./orchestra/tools/clothes.test.js   (three as in rig-body.test.js)
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { plugin } from "bun";
import { tmpdir } from "node:os";
import { join } from "node:path";

const URL_OF_THREE = "https://cdnjs.cloudflare.com/ajax/libs/three.js/0.160.0/three.module.min.js";
const copy = process.env.THREE_MODULE ?? join(tmpdir(), "three-0.160.0.module.min.js");
if (!(await Bun.file(copy).exists())) await Bun.write(copy, await (await fetch(URL_OF_THREE)).text());
plugin({
  name: "three from its URL",
  setup(build) {
    build.module(URL_OF_THREE, async () => ({ exports: await import(copy), loader: "object" }));
  },
});

const WEB = new URL("../web/rig/", import.meta.url);
let THREE, body, posing, viewing, wear, C, base, songs, meta;
beforeAll(async () => {
  [THREE, body, posing, viewing, wear, C, songs] = await Promise.all([import(URL_OF_THREE), ...["body", "pose", "view", "wear", "clothes", "../songs"].map((m) => import(new URL(`${m}.js`, WEB).pathname))]);
  base = new body.Rig(await Bun.file(new URL("body.rig.bin", WEB).pathname).arrayBuffer());
  meta = await Bun.file(new URL("../media/thunderstruck/score-meta.json", WEB).pathname).json();
});
/** a figure wearing a valve of no drawing */
function figure() {
  const rig = base.clone(), view = new viewing.RigView(THREE, rig);
  wear.wearValve(THREE, rig, view, { group: new THREE.Group(), outlet: new THREE.Vector3(-9, -4, 0), update() {} });
  return { rig, view };
}
const outfits = () => Object.entries(C.OUTFITS.thunderstruck);

describe("the wardrobe", () => {
  test("every Thunderstruck player and guest has an outfit, with null for unknown outfits", () => {
    for (const id of [...meta.roster.map((m) => m.id), ...songs.SONGS.thunderstruck.guests]) expect([id, !!C.outfitOf("thunderstruck", id)]).toEqual([id, true]);
    expect(C.outfitOf("cant-flush-this", "riff")).toBe(null);
    expect(C.outfitOf("thunderstruck", "toString")).toBe(null);
    expect(C.dress(THREE, null, null, null)).toBe(null);
  });

  test("the singer wears a flat cap, the lead guitarist a school cap, the drummers no hat but the bather's", () => {
    const kind = (id) => C.outfitOf("thunderstruck", id).hat?.kind ?? null;
    expect(["thunder-lead", "thunder-body", "thunder-scream"].map(kind)).toEqual(["flat", "flat", "flat"]);
    expect(["riff", "riff2", "riff3", "solo"].map(kind)).toEqual(["school", "school", "school", "school"]);
    expect(["bd", "snare", "cym"].map(kind)).toEqual([null, null, "shower"]);
  });
});

describe("the cloth", () => {
  test("every garment of every outfit covers something", () => {
    const { rig, view } = figure();
    for (const [id, o] of outfits()) for (const r of C.cutCloth(rig, view.thin, o).regions) expect([id, r.kind, r.quads > 0]).toEqual([id, r.kind, true]);
  });

  test("none of it in the window over the valve, and its hem is there", () => {
    const { rig, view } = figure();
    for (const [, o] of outfits()) {
      const c = C.cutCloth(rig, view.thin, o);
      let across = 0;
      for (let f = 0; f < c.vid.length; f += 4) {
        const win = [0, 1, 2, 3].map((k) => c.win[f + k]);
        // what's drawn is where the (linear) window distance is positive: skin no more translucent than WINDOW
        [0, 1, 2, 3].forEach((k) => expect(win[k] > 0).toBe(view.thin[c.vid[f + k]] < C.WINDOW));
        expect(Math.max(...win)).toBeGreaterThan(0);
        if (Math.min(...win) < 0) across++;
      }
      expect(across).toBeGreaterThan(20);
    }
  });

  test("nothing carried hangs in the window", () => {
    const { rig } = figure();
    for (const [, o] of outfits()) {
      const c = C.makeCarried(rig, o);
      for (let i = 0; c && i < c.mat.length; i++) if (c.slot[3 * i] > 0) expect(c.pos[3 * i + 1] < -68 || c.pos[3 * i + 1] > 34).toBe(true);
    }
  });

  test("with no valve worn there's no window", () => {
    const { rig } = figure();
    const c = C.cutCloth(rig, new Float32Array(rig.n), C.outfitOf("thunderstruck", "thunder-lead"));
    expect(Math.min(...c.win)).toBeGreaterThan(0);
  });
});

describe("dressed", () => {
  const matrices = (clothes) => clothes.group.children[0].material.uniforms.uSlots.value.map((m) => [...m.elements]);

  test("a pure function of the pose, whatever came before", () => {
    const { rig, view } = figure(), clothes = C.dress(THREE, rig, view, C.outfitOf("thunderstruck", "riff"));
    const at = (p) => { rig.pose(p); rig.skin(view.posed); clothes.update(); return matrices(clothes); };
    const a = at(posing.PRESETS.run), b = at(posing.PRESETS.squat);
    expect(b).not.toEqual(a);
    expect(at(posing.PRESETS.run)).toEqual(a);
  });

  test("no hat floats off: it's on the head's box, for either head", () => {
    const { rig, view } = figure(), box = { center: [2, 9, 0], size: [26, 30, 21] };
    const clothes = C.dress(THREE, rig, view, C.outfitOf("thunderstruck", "thunder-lead"), { head: "chimera", headBox: box });
    rig.pose(posing.PRESETS["twist & look"]); rig.skin(view.posed); clothes.update();
    const m = clothes.group.children[0].material.uniforms.uSlots.value[0], h = rig.bone("head");
    const crown = new THREE.Vector3(0, 1, 0).applyMatrix4(m), want = new THREE.Vector3(2, 24, 0).applyQuaternion(rig.S[h]).add(rig.P[h]);
    expect(crown.distanceTo(want)).toBeLessThan(1e-4);
  });

  test("figures in the same cut share its geometry, whatever the colours", () => {
    const geo = (id) => { const { rig, view } = figure(); return C.dress(THREE, rig, view, C.outfitOf("thunderstruck", id)).group.children.map((m) => m.geometry); };
    const [a, b] = [geo("alto"), geo("sop")];
    expect(a[0]).toBe(b[0]);
    expect(a[1]).toBe(b[1]);
    expect(geo("riff2")[0]).toBe(geo("riff3")[0]);
  });

  test("taking them off leaves the figure as it was", () => {
    const { rig, view } = figure(), n = view.group.children.length, clothes = C.dress(THREE, rig, view, C.outfitOf("thunderstruck", "bd"));
    expect(view.group.children.length).toBe(n + 1);
    clothes.dispose();
    clothes.dispose();
    expect(view.group.children.length).toBe(n);
  });

  test("an update costs far less than 0.3 ms", () => {
    const { rig, view } = figure(), clothes = C.dress(THREE, rig, view, C.outfitOf("thunderstruck", "riff"));
    const t = performance.now();
    for (let i = 0; i < 1000; i++) clothes.update();
    expect((performance.now() - t) / 1000).toBeLessThan(0.1);
  });
});
