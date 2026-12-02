/**
 * The fart valve worn by the body rig, as CHIMERA's body wears its head (src/rig/head.ts's
 * wearHead): the valve's own 3D anatomy (valve3d.js), drawn live, carried by the rig's hips bone
 * and sized to the body's pelvis. The skin round the pelvis is translucent so the valve reads
 * through it, and the buttocks' and upper thighs' skin ripples with the valve's vibration.
 *
 * After CHIMERA (https://github.com/jamesondh/chimera-vocal-synth, commit 1061b98, MIT, Copyright (c) 2026
 * Jameson Hodge; notice in orchestra/tools/chimera-heads/CHIMERA-LICENSE); the code is ours.
 *
 * Use:
 *   const rig = await Rig.load("rig/body.rig.bin"), view = new RigView(THREE, rig, { accent });
 *   const valve = createValve3D(THREE, { accent, detail: "lite" });
 *   const worn = wearValve(THREE, rig, view, valve);      // it puts itself in view.group
 *   scene.add(view.group);                                // a body cm is a unit: scale the group
 *   // each frame, in this order
 *   rig.pose(p); rig.skin(view.posed); worn.update(camera, state, dt, t); view.update();
 *
 * A frame is a pure function of the pose, the state and t: no history is kept (the ripple is put
 * on the skinned mesh afresh; a mesh not skinned again since isn't rippled twice).
 *
 * The frames: the valve's is cm, x forward, y up, z to the right, its origin midway between the
 * hip joints, at life size; the body's is the same way round, its pelvis a little smaller.
 */

/** the hip joints: the valve's origin is midway between them */
const JOINTS = ["thigh.R", "thigh.L"];
/** the crest's height over the joints and the bone's half width there at life size, and the flesh over it (cm) */
const CREST = { up: 8, half: 14, flesh: 1.6 };
/** the valve's depth against its width and height: this body is shallower front to back than the plate's anatomy
 *  (sacrum to pubis), whose sacrum would stand out of its back */
const DEPTH = 0.87;
/** and tipped forward (degrees), so its lumbar spine lies along the hollow of the body's back */
const TILT = 6;
/** the skin ripples this much more than the valve says, to read at a figure's size through its coarse mesh */
const RIPPLE = 4;
/** where the gas leaves the body at rest: the middle of the seat, at the skin (x, y) */
const SEAT = { x: -2.6, y: 3.2 };
/** how far the valve may be moved from the hip joints to bring its outlet there (cm) */
const SHIFT = 4;

const smooth = (x) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

/**
 * Wear `valve` on `rig`, drawn by `view`.
 * opts: scale (of the valve: a number, or [x, y, z]; default the body's pelvis over life size), offset ([x, y, z] cm of
 * the valve's origin from midway between the hip joints; default brings the outlet to the skin),
 * shell (how bright the valve's own skin shows: 0, the body has one), tilt (degrees it's tipped
 * forward: 6), thin (how translucent the skin over the pelvis is, 0–1: 1), ripple (how much of the
 * ripple: 4), depthTest (whether what's in front hides the valve: true; the translucent skin never does).
 */
export function wearValve(THREE, rig, view, valve, opts = {}) {
  const hips = rig.bone("hips"), head = rig.bone("head"), rest = rig.rest, nb = rig.bodyVertices;
  const origin = new THREE.Vector3();
  for (const j of JOINTS) origin.addScaledVector(rig.H[rig.bone(j)], 1 / JOINTS.length);

  // the pelvis's width on this body, at the crest
  let half = 0;
  for (let i = 0; i < nb; i++) {
    const y = rest[3 * i + 1] - origin.y, z = Math.abs(rest[3 * i + 2]);
    if (Math.abs(y - CREST.up) < 1.5 && z < 22) half = Math.max(half, z);
  }
  const fit = (half - CREST.flesh) / CREST.half;
  const scale = new THREE.Vector3(DEPTH * fit, fit, fit);
  if (Array.isArray(opts.scale)) scale.fromArray(opts.scale);
  else if (opts.scale) scale.setScalar(opts.scale);
  const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (-(opts.tilt ?? TILT) * Math.PI) / 180);
  const untilt = tilt.clone().invert();
  const offset = new THREE.Vector3();
  if (opts.offset) offset.fromArray(opts.offset);
  else if (valve.outlet) {
    offset.set(SEAT.x, SEAT.y, 0).sub(origin).sub(valve.outlet.clone().multiply(scale).applyQuaternion(tilt)).setZ(0);
    offset.clampLength(0, SHIFT);
  }
  const at = origin.clone().add(offset);

  // what carries the valve, and a head (a guest's, or nothing)
  const mount = new THREE.Object3D(), headMount = new THREE.Object3D();
  mount.name = "valveMount";
  headMount.name = "headMount";
  mount.add(valve.group);
  valve.setLook?.({ shell: opts.shell ?? 0 });
  // the rest of the body hides the valve (an arm in front of it, another figure)
  if (valve.material) valve.material.depthTest = opts.depthTest ?? true;
  mount.scale.copy(scale);
  view.group.add(mount, headMount);

  // where the skin is translucent: a band round the pelvis, the arms aside (they hang past it, but
  // aren't of it), wholly over the valve and gone by the ribs and the lower thighs
  const trunk = trunkShare(rig);
  const amount = opts.thin ?? 1;
  for (let i = 0; i < nb; i++) {
    const y = rest[3 * i + 1] - origin.y;
    const fall = smooth((y + 19) / 12) * (1 - smooth((y - 12) / 10));
    view.thin[i] = Math.min(1, amount * trunk[i] * fall);
  }
  view.thinChanged();

  // what ripples: the skin at the back and sides of the hips and upper thighs, each point in the
  // valve's frame at rest (the buttocks move with the hips; the thighs' share fades down them)
  const d = new THREE.Vector3();
  const ids = [], where = [], weight = [];
  for (let i = 0; i < nb; i++) {
    const x = rest[3 * i] - origin.x, y = rest[3 * i + 1] - origin.y;
    const w = trunk[i] * smooth((y + 22) / 14) * (1 - smooth((y - 5) / 8)) * (1 - smooth(x / 5));
    if (w < 0.01) continue;
    ids.push(i);
    weight.push(w * (opts.ripple ?? RIPPLE));
    d.fromArray(rest, 3 * i).sub(at).applyQuaternion(untilt).divide(scale);
    where.push(d.x, d.y, d.z);
  }
  const region = Uint32Array.from(ids), share = Float32Array.from(weight), place = Float32Array.from(where);
  // the skinned places before the ripple, and as rippled: a mesh that hasn't been skinned again
  // since still holds the rippled ones, and the ripple goes on what was under them
  const base = new Float32Array(3 * region.length), put = new Float32Array(3 * region.length).fill(NaN);

  function carry() {
    mount.quaternion.copy(rig.S[hips]).multiply(tilt);
    mount.position.copy(at).sub(rig.H[hips]).applyQuaternion(rig.S[hips]).add(rig.P[hips]);
    headMount.quaternion.copy(rig.S[head]);
    headMount.position.copy(rig.P[head]);
  }

  function rippleSkin() {
    const P = view.posed;
    const turn = mount.quaternion;
    for (let k = 0; k < region.length; k++) {
      const v = 3 * region[k], o = 3 * k;
      const stale = P[v] === put[o] && P[v + 1] === put[o + 1] && P[v + 2] === put[o + 2];
      if (!stale) {
        base[o] = P[v];
        base[o + 1] = P[v + 1];
        base[o + 2] = P[v + 2];
      }
      d.set(0, 0, 0);
      if (valve.ripple) valve.ripple(place[o], place[o + 1], place[o + 2], d);
      d.multiplyScalar(share[k]).multiply(scale).applyQuaternion(turn);
      put[o] = P[v] = base[o] + d.x;
      put[o + 1] = P[v + 1] = base[o + 1] + d.y;
      put[o + 2] = P[v + 2] = base[o + 2] + d.z;
    }
  }

  carry();
  return {
    /** carries valve.group on the hips bone (in view.group) */
    mount,
    /** on the head bone, at the neck's top, x forward, y up, body cm: for a guest's head (view.setLook({ head: false }) hides the blank one) */
    headMount,
    scale,
    valve,
    /** Place and draw the valve for this frame and ripple the skin: after rig.pose and rig.skin(view.posed), before view.update() */
    update(camera, state, dt, t) {
      carry();
      mount.updateWorldMatrix(true, true);
      valve.update(camera, state, dt, t);
      rippleSkin();
    },
    /** where the gas leaves now, and which way, in the world */
    outletWorld(outPos, outDir) {
      mount.updateWorldMatrix(true, false);
      outPos.copy(valve.outlet).applyMatrix4(mount.matrixWorld);
      if (outDir) outDir.copy(valve.outDir).transformDirection(mount.matrixWorld);
      return outPos;
    },
    /** take the valve off: the skin whole again. The valve itself is the caller's to dispose of. */
    dispose() {
      mount.remove(valve.group);
      mount.removeFromParent();
      headMount.removeFromParent();
      view.thin.fill(0);
      view.thinChanged();
    },
  };
}

/** how much of each body vertex is the trunk's and legs' (the arms, hands and head none) */
function trunkShare(rig) {
  const of = new Float32Array(rig.n);
  const own = rig.bones.map((b) => /^(hips|spine|pelvis|thigh|shin|hip|chest)/.test(b.name));
  for (let i = 0; i < rig.n; i++) {
    for (let j = 0; j < rig.INF; j++) if (own[rig.skinIndex[rig.INF * i + j]]) of[i] += rig.skinWeight[rig.INF * i + j];
  }
  return of;
}
