/**
 * The body rig (orchestra/web/rig/): posing, skinning, the blank head and the worn valve, without a
 * GPU. After CHIMERA's tests/rig.test.ts (MIT, Copyright (c) 2026 Jameson Hodge; notice in
 * chimera-heads/CHIMERA-LICENSE), and held to numbers from its rig.ts (rig-reference.json).
 * Run: bun test orchestra/tools/rig-body.test.js   (three r160 comes from cdnjs, as on the page;
 * THREE_MODULE=/path/to/three.module.min.js uses a copy instead)
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { plugin } from "bun";
import { tmpdir } from "node:os";
import { join } from "node:path";

const URL_OF_THREE = "https://cdnjs.cloudflare.com/ajax/libs/three.js/0.160.0/three.module.min.js";
// bun doesn't import from URLs: the page's import is answered with a local copy of the same file
const copy = process.env.THREE_MODULE ?? join(tmpdir(), "three-0.160.0.module.min.js");
if (!(await Bun.file(copy).exists())) await Bun.write(copy, await (await fetch(URL_OF_THREE)).text());
plugin({
  name: "three from its URL",
  setup(build) {
    build.module(URL_OF_THREE, async () => ({ exports: await import(copy), loader: "object" }));
  },
});

const WEB = new URL("../web/rig/", import.meta.url);
let THREE, body, posing, view, wear, file;
beforeAll(async () => {
  [THREE, body, posing, view, wear] = await Promise.all([import(URL_OF_THREE), ...["body", "pose", "view", "wear"].map((m) => import(new URL(`${m}.js`, WEB).pathname))]);
  file = await Bun.file(new URL("body.rig.bin", WEB).pathname).arrayBuffer();
});
const bare = () => new body.Rig(file, { head: "none" });

/** the mesh's edges that only one quad has, as vertex pairs */
function openEdges(rig) {
  const count = new Map();
  for (let f = 0; f < rig.nq; f++) {
    for (let j = 0; j < 4; j++) {
      const a = rig.quads[4 * f + j], b = rig.quads[4 * f + ((j + 1) % 4)], k = Math.min(a, b) * 1048576 + Math.max(a, b);
      count.set(k, (count.get(k) ?? 0) + 1);
    }
  }
  return [...count].filter(([, c]) => c === 1).map(([k]) => [Math.floor(k / 1048576), k % 1048576]);
}

describe("poses", () => {
  test("copy pose round-trips the presets", () => {
    const { pose, PRESETS, serializePose, neutral } = posing;
    for (const p of Object.values(PRESETS)) expect(new Function("pose", `return ${serializePose(p)}`)(pose)).toEqual(p);
    expect(serializePose(neutral())).toBe("pose({})");
    expect(serializePose(PRESETS["T pose"])).toBe("pose({bothArms: {raise: 90}})");
  });

  test("every preset's mesh is the TypeScript original's", async () => {
    const ref = await Bun.file(new URL("rig-reference.json", import.meta.url).pathname).json();
    const rig = bare(), out = new Float32Array(3 * rig.n);
    expect(Object.keys(ref.presets)).toEqual(Object.keys(posing.PRESETS));
    for (const [name, want] of Object.entries(ref.presets)) {
      rig.pose(posing.PRESETS[name]);
      for (const mode of ["cor", "lbs"]) {
        rig.skin(out, mode);
        ref.vertices.forEach((v, k) => {
          for (let c = 0; c < 3; c++) expect(Math.abs(out[3 * v + c] - want[mode][3 * k + c])).toBeLessThan(2e-3);
        });
      }
    }
  });

  test("the pose is a function of its angles: nothing is left from the last one", () => {
    const rig = bare(), a = new Float32Array(3 * rig.n), b = new Float32Array(3 * rig.n);
    rig.pose(posing.PRESETS.squat);
    rig.skin(a);
    for (const p of Object.values(posing.PRESETS)) rig.pose(p);
    rig.pose(posing.PRESETS.squat);
    rig.skin(b);
    expect(b).toEqual(a);
  });
});

describe("the body", () => {
  test("without a head its only open edges are the neck's rim; the blank head closes it, facing out", () => {
    const rig = bare(), open = openEdges(rig), rim = new Set(rig.rim);
    expect(open.length).toBe(rig.rim.length);
    expect(open.every(([a, b]) => rim.has(a) && rim.has(b))).toBe(true);
    const whole = new body.Rig(file);
    expect(openEdges(whole).length).toBe(0);
    // each edge runs opposite ways in its two quads: all the quads face the same way
    const dir = new Set();
    for (let f = 0; f < whole.nq; f++) for (let j = 0; j < 4; j++) {
      const k = whole.quads[4 * f + j] * 1048576 + whole.quads[4 * f + ((j + 1) % 4)];
      expect(dir.has(k)).toBe(false);
      dir.add(k);
    }
    const N = body.vertexNormals(whole, whole.rest);
    let top = 0;
    for (let i = 0; i < whole.n; i++) if (whole.rest[3 * i + 1] > whole.rest[3 * top + 1]) top = i;
    expect(N[3 * top + 1]).toBeGreaterThan(0.9);
  });

  test("unposed, both skinnings give the rest mesh back", () => {
    const rig = new body.Rig(file), out = new Float32Array(3 * rig.n);
    for (const mode of ["cor", "lbs"]) {
      rig.skin(out, mode);
      for (let i = 0; i < out.length; i++) expect(Math.abs(out[i] - rig.rest[i])).toBeLessThan(1e-3);
    }
  });

  test("at anatomical zero the arms hang straight down and the legs stand under the hips", () => {
    const rig = bare();
    rig.pose(posing.neutral());
    const down = (from, to) => rig.P[rig.bone(to)].clone().sub(rig.P[rig.bone(from)]).normalize().y;
    for (const s of ["R", "L"]) {
      expect(down(`upperarm.${s}`, `forearm.${s}`)).toBeLessThan(-0.999);
      expect(down(`forearm.${s}`, `hand.${s}`)).toBeLessThan(-0.999);
      expect(Math.abs(rig.P[rig.bone(`foot.${s}`)].z - rig.P[rig.bone(`thigh.${s}`)].z)).toBeLessThan(0.05);
    }
  });

  test("every point's weights sum to 1", () => {
    const rig = new body.Rig(file);
    for (let i = 0; i < rig.n; i++) {
      let sum = 0;
      for (let j = 0; j < rig.INF; j++) sum += rig.skinWeight[rig.INF * i + j];
      expect(Math.abs(sum - 1)).toBeLessThan(1e-4);
    }
  });

  test("the head follows its bone: turned and bent, its size holds, and the chest stays", () => {
    const rig = new body.Rig(file), a = new Float32Array(3 * rig.n), b = new Float32Array(3 * rig.n);
    rig.pose(posing.neutral());
    rig.skin(a);
    rig.pose(posing.pose({ neck: { twist: 60, flex: 30 } }));
    rig.skin(b);
    const d = (P, i, j) => Math.hypot(P[3 * i] - P[3 * j], P[3 * i + 1] - P[3 * j + 1], P[3 * i + 2] - P[3 * j + 2]);
    const last = rig.n - 1;
    for (let i = rig.n - 64; i < last; i++) expect(Math.abs(d(a, i, last) - d(b, i, last))).toBeLessThan(1e-3);
    for (let i = 0; i < rig.bodyVertices; i++) if (rig.rest[3 * i + 1] < 45) expect(d(a, i, i)).toBeLessThan(1e-9), expect(Math.hypot(a[3 * i] - b[3 * i], a[3 * i + 1] - b[3 * i + 1])).toBeLessThan(1e-4);
  });

  test("figures from one file share their mesh and are posed apart", async () => {
    const url = `data:application/octet-stream;base64,${Buffer.from(file).toString("base64")}`;
    const [p, q] = await Promise.all([body.Rig.load(url), body.Rig.load(url)]);
    expect(p).not.toBe(q);
    expect(p.rest).toBe(q.rest);
    expect(p.cor()).toBe(q.cor());
    p.pose(posing.PRESETS.sit);
    q.pose(posing.PRESETS["T pose"]);
    expect(p.S[p.bone("hips")].equals(q.S[q.bone("hips")])).toBe(false);
  });
});

describe("the worn valve", () => {
  /** a valve that only knows its place, and ripples the skin by a constant */
  const stub = () => ({
    group: new THREE.Group(), outlet: new THREE.Vector3(-5, -8, 0), outDir: new THREE.Vector3(-0.4, -0.9, 0).normalize(), level: 0, calls: 0,
    update(camera, state) { this.level = state?.level ?? 0; this.calls++; },
    ripple(x, y, z, out) { return out.set(-this.level, 0, 0); },
  });
  const wearOne = () => {
    const rig = new body.Rig(file), v = new view.RigView(THREE, rig, { accent: "#ff8fc8" }), valve = stub();
    return { rig, v, valve, worn: wear.wearValve(THREE, rig, v, valve) };
  };
  const frame = ({ rig, v, worn }, p, state, skin = true) => {
    rig.pose(p);
    if (skin) rig.skin(v.posed);
    worn.update(null, state, 1 / 60, 0);
    v.update();
    return v.posed.slice();
  };

  test("it's carried by the hips, and its outlet with the figure in the world", () => {
    const w = wearOne(), pos = new THREE.Vector3(), dir = new THREE.Vector3();
    frame(w, posing.neutral(), null);
    w.worn.outletWorld(pos, dir);
    expect(pos.x).toBeCloseTo(-2.6, 0);
    expect(pos.y).toBeCloseTo(3.2, 0);
    expect(dir.x).toBeLessThan(0);
    w.v.group.rotation.y = Math.PI;
    w.v.group.scale.setScalar(0.5);
    const was = pos.clone();
    w.worn.outletWorld(pos, dir);
    expect(pos.x).toBeCloseTo(-0.5 * was.x, 4);
    expect(dir.x).toBeGreaterThan(0);
    expect(dir.length()).toBeCloseTo(1, 6);
    w.v.group.rotation.y = 0;
    frame(w, posing.pose({ body: { turn: 90, y: -20 } }), null);
    w.worn.outletWorld(pos, dir);
    expect(pos.y).toBeLessThan(0);
    expect(Math.abs(dir.x)).toBeLessThan(1e-6);
  });

  test("the ripple moves the seat's skin only, goes when it stops, and isn't put on twice", () => {
    const w = wearOne(), p = posing.PRESETS.run;
    const still = frame(w, p, null), loud = frame(w, p, { level: 1 }), again = frame(w, p, { level: 1 }, false);
    expect(again).toEqual(loud);
    let moved = 0;
    for (let i = 0; i < w.rig.n; i++) {
      const d = Math.hypot(loud[3 * i] - still[3 * i], loud[3 * i + 1] - still[3 * i + 1], loud[3 * i + 2] - still[3 * i + 2]);
      if (d > 1e-4) moved++;
      const y = w.rig.rest[3 * i + 1];
      if (y > 26 || y < -16 || Math.abs(w.rig.rest[3 * i + 2]) > 24) expect(d).toBe(0);
    }
    expect(moved).toBeGreaterThan(150);
    expect(moved).toBeLessThan(900);
    expect(frame(w, p, null, false)).toEqual(still);
  });

  test("the skin is translucent round the pelvis, and whole again without the valve", () => {
    const w = wearOne(), { rig, v } = w;
    for (let i = 0; i < rig.n; i++) {
      const y = rig.rest[3 * i + 1], z = Math.abs(rig.rest[3 * i + 2]);
      expect(v.thin[i]).toBeLessThanOrEqual(1);
      if (y > 35 || y < -12 || z > 26) expect(v.thin[i]).toBeLessThan(0.02);
      else if (y > 6 && y < 18 && z < 12) expect(v.thin[i]).toBeGreaterThan(0.6);
    }
    expect(v.sheer.visible).toBe(true);
    w.worn.dispose();
    expect(v.sheer.visible).toBe(false);
    expect(v.group.children).not.toContain(w.worn.mount);
  });
});
