import { batch, group } from "./geometry.js";
import { stringX } from "./fingering.js";
import { ramp } from "../rig/performer.js";

const glove = 0x221c31,
  gold = 0xf6bd66,
  steel = 0x564560;

// Read the single hand bone in anatomical zero once, preserving the
// skinned wrist where it blends into the forearm.
export function handPoints(T, rig, hand) {
  const points = [],
    v = new T.Vector3();
  for (let i = 0; i < rig.n; i++) {
    if (rig.skinIndex[rig.INF * i] !== hand) continue;
    v.fromArray(rig.rest, 3 * i)
      .sub(rig.H[hand])
      .applyQuaternion(rig.N[hand]);
    const blend = ramp(-0.45, 2.7, -v.y);
    if (blend) points.push({ i: 3 * i, blend, x: v.x, reach: -v.y, z: v.z });
  }
  return points;
}

// Curl the rig's straight mitten into the palm inside the glove. Blend
// from the solved joint to the knuckles in the instrument frame.
function palm(T, rig, side, guitar) {
  const hand = rig.bone("hand." + side),
    left = side === "L";
  const axis = new T.Vector3(1, 0, 0);
  const up = new T.Vector3(0, 1, 0);
  const cuff = group(T, guitar, "Wrist guard " + side);
  const plates = batch(T, cuff, "Articulated cuff");
  plates.oval([0, 0, 0], [3.09, 0.37, 3.09], glove);
  plates.rod([0, 0, 0], [0, 0.81, 0], 3.04, 2.42, glove, 12);
  for (let i = 0; i < 3; i++) {
    const y = 0.095 + 0.19 * i,
      r = 3.16 - 0.17 * i;
    plates.rod([0, y, 0], [0, y + 0.17, 0], r, r + 0.12, steel, 12);
    plates.rod([0, y + 0.14, 0], [0, y + 0.17, 0], r + 0.13, r + 0.16, gold, 12);
  }
  plates.build();
  const v = new T.Vector3(),
    wrist = new T.Vector3(),
    end = new T.Vector3();
  const points = handPoints(T, rig, hand).map(({ i, blend, x, reach, z }) => ({
    i,
    blend,
    u: Math.min(1, Math.max(0, reach / 12)),
    across: -0.63 * x,
    depth: 1.55 * Math.tanh(z / 3),
  }));
  return (grip, posed) => {
    wrist.copy(rig.P[hand]).sub(guitar.position).applyAxisAngle(axis, -grip.angle);
    if (left) end.set(1.55, -7.38, -grip.fret);
    else end.set(10.5, 4.75 + grip.pick, 0.41);
    cuff.position.copy(wrist);
    v.subVectors(end, wrist);
    cuff.scale.y = v.length();
    cuff.quaternion.setFromUnitVectors(up, v.normalize());
    for (const { i, blend, u, across, depth } of points) {
      v.lerpVectors(wrist, end, u);
      if (left) v.y += depth;
      else v.x += depth;
      v.z += across;
      v.applyQuaternion(guitar.quaternion).add(guitar.position);
      posed[i] += (v.x - posed[i]) * blend;
      posed[i + 1] += (v.y - posed[i + 1]) * blend;
      posed[i + 2] += (v.z - posed[i + 2]) * blend;
    }
  };
}

function pickHand(T, parent, length, accent) {
  const hand = group(T, parent, "Picking hand");
  const plates = batch(T, hand, "Pick guard", { metalness: 0.48, roughness: 0.35 });
  plates.oval([10.86, 7.5, 0.38], [2.08, 5.64, 4.77], glove, [0, 0, -0.14]);
  plates.oval([12.49, 7.72, 0.38], [0.88, 3.82, 4.32], steel, [0, 0, -0.14]);
  plates.oval([13.19, 8.7, 0.32], [0.42, 2.1, 2.34], gold, undefined, 0);
  plates.oval([13.55, 8.7, 0.32], [0.42, 1.44, 1.47], accent, undefined, 0);
  for (let k = 0; k < 4; k++) {
    const z = -2.85 + 2.12 * k,
      lift = k * 0.44;
    const a = [10.86, 4.12 + lift, z],
      b = [10.03, -0.03 + lift, z],
      c = [7.98, -0.86 + lift, z],
      d = [6.56, -0.16 + lift, z];
    plates.sweep([a, b, c, d], [1.1, 1, 0.91, 0.8], glove, 8);
    plates.oval(a, [1.37, 1.7, 1.01], gold);
    plates.oval([11.81, 4.31 + lift, z], [0.64, 1.1, 0.74], steel);
    plates.oval([10.74, 1.25 + lift, z], [1, 1.51, 0.93], steel, [0, 0, -0.23]);
    plates.oval(c, [1.08, 0.91, 0.89], gold);
    plates.oval(d, [0.91, 0.78, 0.82], glove);
  }
  // The thumb and hooked index finger pinch a bevelled gold plectrum.
  plates.sweep(
    [
      [10.5, 7.72, -2.3],
      [8.37, 5.54, -4.5],
      [7.26, 3.31, -4.92],
      [6.77, 1.71, -3.04],
    ],
    [2.1, 1.6, 1.36, 1.13],
    glove,
  );
  plates.oval([7.54, 3.67, -5.05], [1.43, 1.79, 1.22], gold, [0.14, 0, -0.39]);
  plates.oval([6.76, 1.91, -3.04], [1.48, 1.06, 1.19], glove);
  const tip = stringX(length, -2.85) + 0.16;
  const pick = new T.Shape();
  pick.moveTo(0, 0);
  pick.lineTo(3.51, -1.86);
  pick.quadraticCurveTo(4.46, 0, 3.51, 1.86);
  pick.closePath();
  plates.add(
    new T.ExtrudeGeometry(pick, { depth: 0.19, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 }),
    gold,
    [tip, 0.07, -2.85],
    [1, 1, 1],
    [Math.PI / 2, 0.33, 0],
  );
  plates.build();
  return (grip) => {
    hand.position.y = grip.pick;
  };
}

function fretHand(T, guitar, accent, length) {
  const hand = group(T, guitar, "Fretting hand");
  const palm = batch(T, hand, "Thumb and palm", { metalness: 0.43 });
  palm.oval([-0.59, -7.77, 0], [6.95, 2.12, 4.73], glove, [0, 0, 0.1]);
  palm.oval([-0.8, -9.34, 0], [5.84, 0.86, 4.55], steel, [0, 0, 0.1]);
  palm.sweep(
    [
      [-4.43, -7.1, -1.52],
      [-5.1, -4.78, -2.5],
      [-4.6, -1.61, -2.28],
      [-3.42, 1.43, -1.56],
    ],
    [2.09, 1.86, 1.35, 1.21],
    glove,
  );
  palm.oval([-3.46, 1.11, -1.65], [1.24, 1.74, 1.29], glove, [0, 0, -0.08]);
  palm.oval([-4.99, -2.99, -2.61], [1.57, 1.56, 1.6], gold);
  palm.build();

  // Equal length phalanges: use the outward intersection of the two
  // circles for the knuckle. A lifted finger bends out away from the
  // strings. The active pad rests on the sloping plane of the strings.
  const pieces = new T.InstancedMesh(
    new T.SphereGeometry(1, 10, 7),
    new T.MeshStandardMaterial({ metalness: 0.4, roughness: 0.4 }),
    4 * 8,
  );
  pieces.name = "Fretting fingers";
  pieces.frustumCulled = false;
  pieces.instanceMatrix.setUsage(T.DynamicDrawUsage);
  hand.add(pieces);
  const colours = [glove, gold, glove, steel, gold, glove, steel, glove];
  for (let i = 0; i < pieces.count; i++) pieces.setColorAt(i, new T.Color(colours[i % 8]));
  const matrix = new T.Matrix4(),
    colour = new T.Color(),
    lit = new T.Color(accent);
  const root = new T.Vector3(),
    joint = new T.Vector3(),
    direction = new T.Vector3();
  const up = new T.Vector3(0, 1, 0),
    turn = new T.Quaternion(),
    size = new T.Vector3();
  let n;
  function piece(x, y, z, rx, ry, rz, a = 0) {
    const c = Math.cos(a),
      s = Math.sin(a);
    matrix.set(c * rx, -s * ry, 0, x, s * rx, c * ry, 0, y, 0, 0, rz, z, 0, 0, 0, 1);
    pieces.setMatrixAt(n++, matrix);
  }
  return (grip) => {
    hand.position.z = -grip.fret;
    n = 0;
    for (const [i, { z, y, press }] of grip.fingers.entries()) {
      const dz = z + grip.fret;
      const ax = 4.96,
        ay = -5.91;
      const x = stringX(length, z) + 0.945 + 1.72 * (1 - press);
      const dx = x - ax,
        dy = y - ay;
      const bow = Math.sqrt(4.08 ** 2 / (dx * dx + dy * dy) - 0.25);
      const kx = (x + ax) / 2 + dy * bow,
        ky = (y + ay) / 2 - dx * bow;
      const a = Math.atan2(ax - kx, ky - ay),
        b = Math.atan2(kx - x, y - ky);
      // Splay the fingers towards the wider frets at the nut. Their
      // metacarpals stay anchored in the palm whatever the stretch.
      root.set(0.94, -7.64, (i - 1.5) * 1.96);
      joint.set(ax, ay, dz);
      direction.subVectors(joint, root);
      size.set(1.16, direction.length() / 2 + 0.74, 0.91);
      turn.setFromUnitVectors(up, direction.normalize());
      pieces.setMatrixAt(n++, matrix.compose(root.lerp(joint, 0.5), turn, size));
      piece(ax, ay, dz, 1.24, 1.16, 0.97);
      piece((ax + kx) / 2, (ay + ky) / 2, dz, 0.96, 2.68, 0.86, a);
      piece((ax + kx) / 2 + 0.42, (ay + ky) / 2, dz, 0.88, 1.67, 0.84, a);
      pieces.setColorAt(n, colour.set(gold).lerp(lit, press));
      piece(kx, ky, dz, 1.12, 1, 0.92);
      piece((x + kx) / 2, (y + ky) / 2, dz, 0.85, 2.48, 0.81, b);
      piece((x + kx) / 2 + 0.39, (y + ky) / 2, dz, 0.75, 1.71, 0.78, b);
      piece(x, y, dz, 0.84, 0.87, 0.8);
    }
    pieces.instanceMatrix.needsUpdate = true;
    pieces.instanceColor.needsUpdate = true;
  };
}

export function gauntlets(T, guitar, rig, length, accent) {
  const left = palm(T, rig, "L", guitar),
    right = palm(T, rig, "R", guitar);
  const fret = fretHand(T, guitar, accent, length),
    pick = pickHand(T, guitar, length, accent);
  return (grip, posed) => {
    left(grip, posed);
    right(grip, posed);
    fret(grip);
    pick(grip);
  };
}
