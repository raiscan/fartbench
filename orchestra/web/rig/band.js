// The band on the concert stage: every roster member a figure at its seat, wearing its valve, playing from the recorded
// traces (performer.js). A frame is a function of t. Optional parts, used when they're given: clothes (dress), gas
// (createGas) and the CHIMERA guests (guests and guestSeats, as singer.js's bodies, facing the audience).
//
// A figure's frame is body cm, x forward; at its seat it is turned so that x is the seat's front (the audience), and the
// rockers turn their backs to it themselves (performer.js, root.turn).
import { Rig } from "./body.js";
import { pose } from "./pose.js";
import { RigView } from "./view.js";
import { wearValve } from "./wear.js";
import { createValve3D } from "./valve3d.js";
import { FLOOR, createSampler, performerPose, performerScore, roleOf } from "./performer.js";
import { TUB, createTub } from "./tub.js";
import { planRoam, roamAt } from "./roam.js";

/** stage units per body cm, at a seat's scale 1 */
export const UNIT = 0.0112;
const seedOf = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/** opts: { song, meta, traces (traces.json), bytes (traces.bin), seating, bath, colours, detail, fixed, dress, outfitOf, createGas } */
export async function createBand(THREE, scene, opts) {
  const { song, meta, seating, bath, colours, fixed } = opts;
  const base = await Rig.load(new URL("./body.rig.bin", import.meta.url).href);
  const sampler = createSampler(meta, opts.traces, opts.bytes);
  const ghost = base.clone(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4();
  const placeAt = (group, seat) => { group.position.set(seat.x, seat.y - FLOOR * UNIT * (seat.scale ?? 1), seat.z); group.rotation.y = (seat.face ?? 0) - Math.PI / 2; group.scale.setScalar(UNIT * (seat.scale ?? 1)); };

  // who moves about the stage (layout.roam, keyed by member or guest id): the plan, and the frame it moves the root in
  const roamOf = (id, seat, rot, k) => {
    const cfg = opts.roam?.[id];
    return cfg ? { plan: planRoam(meta, { id, home: [seat.x, seat.z], ...cfg }), rot, k } : null;
  };
  /** keep a mover's culling sphere on it */
  const follow = (who, t) => { if (!who.roam) return; const r = roamAt(who.roam.plan, t); who.sphere.center.x = r.x; who.sphere.center.z = r.z; };
  const figures = meta.roster.map((member) => {
    const accent = colours[member.section] ?? "#5fd0ff", seat = seating[member.id], role = roleOf(song, member, bath);
    const rig = base.clone(), view = new RigView(THREE, rig, { accent }), group = new THREE.Group(), root = new THREE.Group();
    placeAt(group, seat); group.add(root); root.add(view.group); scene.add(group);
    const valve = createValve3D(THREE, { accent, surface: role === "bath" ? 4 : 0, bath: role === "bath", detail: opts.detail ?? "lite", seed: seedOf(member.id) });
    valve.fixed = fixed;
    const worn = wearValve(THREE, rig, view, valve);
    valve.setLook({ shell: 0, gas: opts.createGas ? 0.5 : 1 });
    const outfit = opts.outfitOf?.(song, member.id) ?? null, clothes = outfit && opts.dress ? opts.dress(THREE, rig, view, outfit, { head: "blank" }) : null;
    // a walk across the stage (layout.cross, world metres) in the figure's own root frame: unturned, unscaled
    const walk = opts.cross?.[member.id], r = group.rotation.y, u = UNIT * (seat.scale ?? 1);
    const local = (v) => [(v[0] * Math.cos(r) - v[1] * Math.sin(r)) / u, (v[0] * Math.sin(r) + v[1] * Math.cos(r)) / u];
    const cross = walk ? { to: local(walk.to), bow: local(walk.bow) } : null;
    const roam = roamOf(member.id, seat, group.rotation.y, u);
    const scores = [false, true].map((reduced) => performerScore(meta, member.id, { reduced, cross, roam }));
    const instrument = opts.instrument?.(THREE, member.id, role, rig);
    if (instrument) root.add(instrument.group);
    const tub = role === "bath" ? createTub(THREE, { accent }) : null;
    if (tub) root.add(tub.group);
    const k = UNIT * (seat.scale ?? 1), f = { member, seat, role, rig, view, group, root, valve, worn, clothes, scores, tub, instrument, k, roam, sphere: new THREE.Sphere(new THREE.Vector3(seat.x, seat.y + 0.85 * (seat.scale ?? 1), seat.z), 1.7 * (seat.scale ?? 1) + (walk ? Math.hypot(...walk.to) + Math.hypot(...walk.bow) : 0)), last: NaN };
    // where the gas leaves, in the hips bone's frame: constant, so a past outlet needs no skinning
    rig.pose(pose({})); worn.mount.updateMatrix();
    const hips = rig.bone("hips");
    f.hips = hips;
    f.local = valve.outlet.clone().applyMatrix4(worn.mount.matrix).sub(rig.P[hips]).applyQuaternion(rig.S[hips].clone().invert());
    f.dir = valve.outDir.clone().applyQuaternion(worn.mount.quaternion).applyQuaternion(rig.S[hips].clone().invert()).normalize();
    return f;
  });
  // the guests: lead, body and scream at full detail, the others lite
  const singers = [];
  if (opts.guests?.length) {
    const { loadSingers, singerPose, singerScore } = await import("./singer.js");
    const makeSinger = await loadSingers(opts.wasmUrl);
    for (const [j, g] of opts.guests.entries()) {
      const kind = /gang/.test(g.id) ? "gang" : g.id.split("-").pop(), seat = opts.guestSeats[j], front = kind === "lead" || kind === "body" || kind === "scream";
      const s = await makeSinger(THREE, { body: g.body, accent: opts.guestColour ?? "#c77dff", detail: front && opts.detail === "full" ? "full" : "lite", hands: kind === "aside" ? "open" : "fist", seed: seedOf(g.id) % 997, fixed });
      const k = UNIT * 1.08 * (seat.scale ?? 1) * s.scale, group = new THREE.Group(), root = new THREE.Group();
      group.position.set(seat.x, seat.y - FLOOR * k, seat.z); group.rotation.y = (seat.face ?? 0) - Math.PI / 2; group.scale.setScalar(k);
      group.add(root); root.add(s.group); scene.add(group);
      const outfit = opts.outfitOf?.(song, g.id) ?? null, clothes = outfit && opts.dress ? opts.dress(THREE, s.rig, s.view, outfit, { head: "chimera", headBox: s.headBox }) : null;
      const roam = roamOf(g.id, seat, group.rotation.y, k), featuredPose = opts.poseOf?.(g.id);
      singers.push({ guest: g, kind, s, group, root, clothes, roam, featuredPose, k, pose: singerPose, scores: [false, true].map((reduced) => singerScore(meta, g.id, { reduced, roam })), sphere: new THREE.Sphere(new THREE.Vector3(seat.x, seat.y + 1, seat.z), 1.8) });
    }
  }
  // Silent dancers use the same body mesh and choreography, with no voice model or valve to update.
  const dancers = (opts.dancerSeats ?? []).map(([id, seat]) => {
    const rig = base.clone(), view = new RigView(THREE, rig, { accent: "#f578b0" });
    const group = new THREE.Group(), root = new THREE.Group();
    placeAt(group, seat); group.add(root); root.add(view.group); scene.add(group);
    const outfit = opts.outfitOf?.(song, id), clothes = outfit && opts.dress?.(THREE, rig, view, outfit, { head: "blank" });
    return { id, k: UNIT * (seat.scale ?? 1), rig, view, group, root, clothes, dance: opts.poseOf(id),
      sphere: new THREE.Sphere(new THREE.Vector3(seat.x, seat.y + 1, seat.z), 1.65) };
  });
  const byId = new Map(figures.map((f) => [f.member.id, f]));
  // The visible body and the gas simulation must follow the same choreography, even after a seek.
  const poseAt = (f, t, state, score) => opts.memberPose?.(f.member.id, t, state, score, opts.poseScore)
    ?? performerPose(f.role, t, state, score);

  /** where f's gas leaves at time t, and which way, in the world */
  function outletAt(f, t, reduced, pos, dir) {
    const p = poseAt(f, t, sampler.state(f.member.id, t), f.scores[reduced ? 1 : 0]);
    ghost.pose(pose(p));
    P.copy(f.local).applyQuaternion(ghost.S[f.hips]).add(ghost.P[f.hips]);
    const turn = Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.root.turn * Math.PI / 180);
    pos.copy(P).applyQuaternion(turn).add(P.set(p.root.x, p.root.y, p.root.z)).multiplyScalar(f.k).applyAxisAngle(UP, f.group.rotation.y).add(f.group.position);
    dir.copy(f.dir).applyQuaternion(ghost.S[f.hips]).applyQuaternion(turn).applyAxisAngle(UP, f.group.rotation.y);
  }
  const UP = new THREE.Vector3(0, 1, 0);

  let reduced = false, gas = null;
  if (opts.createGas) {
    gas = opts.createGas(THREE, { quality: opts.gasQuality ?? "full", reduced: () => reduced, duration: meta.duration, tint: opts.gasTint });
    gas.setLook({ gain: opts.gasGain });
    scene.add(gas.group);
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    for (const f of figures) gas.addEmitter({
      id: f.member.id, member: f.member, song, scale: f.seat.scale ?? 1, floorY: f.seat.y, feet: [f.seat.x, f.seat.z],   // where what lingers pools
      at: (t) => { outletAt(f, t, reduced, a, b); return { pos: a.toArray(), dir: b.toArray() }; },
      flow: (t) => sampler.state(f.member.id, t).flow, level: (t) => sampler.state(f.member.id, t).level,
      jet: (t) => sampler.state(f.member.id, t),  // its pressure and aperture: the jet the note leaves with
      bath: f.tub ? { waterY: f.group.position.y + TUB.water * f.k } : null,
    });
  }

  const v = new THREE.Vector3();
  return {
    figures, singers, byId, gas, sampler,
    /** draw everyone in the frustum at t; `force` draws figures that are off screen too */
    update({ camera, frustum, t, dt, reducedMotion, guestStates = [] }) {
      reduced = !!reducedMotion;
      for (const f of figures) {
        follow(f, t);
        const seen = !frustum || frustum.intersectsSphere(f.sphere);
        f.group.visible = seen;
        if (!seen) continue;
        const state = sampler.state(f.member.id, t), score = f.scores[reduced ? 1 : 0], q = poseAt(f, t, state, score);
        f.root.position.set(q.root.x, q.root.y, q.root.z); f.root.rotation.y = q.root.turn * Math.PI / 180;
        f.rig.pose(pose(q)); f.rig.skin(f.view.posed);
        f.group.updateMatrixWorld(true);
        if (f.tub) {
          f.worn.outletWorld(v); const y = (f.group.position.y + TUB.water * f.k - v.y) / (f.k * f.worn.scale.y);
          const u = f.valve.material.uniforms.uWater; if (u) u.value = Math.max(2, y);
          f.root.worldToLocal(v); f.tub.update(t, state.level, score, [v.x, v.z]);
        }
        f.worn.update(camera, state, dt, t);
        f.clothes?.update();
        f.instrument?.update(q, state, t, f.view.posed);
        f.view.update();
      }
      singers.forEach((g, j) => {
        const st = guestStates[j] ?? null;
        const score = g.scores[reduced ? 1 : 0];
        const featured = g.featuredPose?.(g.guest.id, t, opts.poseScore, st, { k: g.k, reduced, score });
        // A featured singer can travel independently of the roaming plan.
        // Cull at this frame's pelvis, including on the first frame after a seek.
        if (featured) {
          const { x, y, z } = featured.root;
          g.sphere.center.set(x, y, z).multiplyScalar(g.k).applyAxisAngle(UP, g.group.rotation.y).add(g.group.position);
        } else follow(g, t);
        const seen = !frustum || frustum.intersectsSphere(g.sphere);
        g.group.visible = seen;
        if (!seen) return;
        const p = featured ?? g.pose(g.kind, t, score, st);
        g.root.position.set(p.root.x, p.root.y, p.root.z); g.root.rotation.y = p.root.turn * Math.PI / 180;
        g.group.updateMatrixWorld(true);
        g.s.update(camera, st, g.guest.rest, p, t, dt);
        g.clothes?.update(st, g.s.expr, t);
      });
      for (const d of dancers) {
        d.group.visible = !frustum || frustum.intersectsSphere(d.sphere);
        if (!d.group.visible) continue;
        const p = d.dance(d.id, t, opts.poseScore, null, { k: d.k, reduced });
        d.root.position.set(p.root.x, p.root.y, p.root.z);
        d.rig.pose(pose(p)); d.rig.skin(d.view.posed);
        d.clothes?.update(); d.view.update();
      }
      gas?.update(camera, t);
    },
    /** the members' hips in the world (the camera audit) */
    resize(w, h, dpr) { for (const f of figures) f.valve.resize(w, h); for (const g of singers) g.s.resize(w, h); gas?.resize?.(w, h, dpr); },
    dispose() { for (const f of figures) { f.clothes?.dispose(); f.worn.dispose(); f.valve.dispose(); f.view.dispose(); f.tub?.dispose(); f.instrument?.dispose(); f.group.removeFromParent(); } for (const g of singers) { g.clothes?.dispose(); g.s.dispose(); g.group.removeFromParent(); } for (const d of dancers) { d.clothes?.dispose(); d.view.dispose(); d.group.removeFromParent(); } gas?.dispose(); },
  };
}
