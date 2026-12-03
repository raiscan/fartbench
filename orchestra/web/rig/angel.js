// Concert blacks and choir robes assembled from the shared wardrobe cuts.
const blacks = {
  cloth: [["shirt", "shirt", { sleeve: 51, neck: "crew" }], ["blazer", "black"], ["lapels", "black"],
    ["collar", "shirt"], ["tie", "tieRed"], ["trousers", "black"]],
  shoes: { upper: "black", sole: "black" },
};
const robes = {
  cloth: [["shirt", "maroon", { sleeve: 51, neck: "crew" }], ["collar", "shirt"],
    ["waistcoat", "red", { open: 1.2 }], ["trousers", "maroon"]],
  shoes: { upper: "black", sole: "black" },
  outer: createChoirRobe,
};

export const ANGEL_OUTFITS = Object.fromEntries([
  ...["vln1", "vln2", "vla", "vc", "cb", "fl", "picc", "ob", "cl", "bsn",
    "pno", "bells", "cym", "snare", "timp", "bd", "hn", "tpt", "tbn", "tba"].map((id) => [id, blacks]),
  ...["sop", "alto", "ten", "bass_ch"].map((id) => [id, robes]),
]);

export function angelRole(section) {
  return {
    strings: "strings", woodwinds: "winds", brass: "winds", keys: "keys",
    percussion: "orchestral-percussion", choir: "chorister",
  }[section] ?? "seated";
}

// Stage props use the same centimetre coordinate system as the rig (x forward, z to the player's right).
export function createAngelInstrument(THREE, id, role, rig) {
  if (role === "chorister") return null;
  const group = new THREE.Group();
  const lacquer = new THREE.MeshStandardMaterial({ color: 0x6c2017, roughness: 0.38 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd4924d, metalness: 0.45, roughness: 0.32 });
  const hide = new THREE.MeshStandardMaterial({ color: 0xd0a987, roughness: 0.75 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x30232b, roughness: 0.72 });
  const add = (geo, mat, p, parent = group) => {
    const mesh = new THREE.Mesh(geo, mat); mesh.position.set(...p); parent.add(mesh); return mesh;
  };
  const cylinder = (r, b, h, mat, p, parent) => add(new THREE.CylinderGeometry(r, b, h, 12), mat, p, parent);
  const box = (w, h, d, mat, p) => add(new THREE.BoxGeometry(w, h, d), mat, p);
  cylinder(16, 16, 5, iron, [-5, -45, 0]);
  for (const x of [-15, 5]) for (const z of [-10, 10]) cylinder(1.25, 1.25, 35, iron, [x, -64, z]);

  // Batons/bows follow the posed hand. A two-sided part needs just one shared geometry.
  const held = [];
  const grip = (side, mesh) => {
    const bone = rig.bone("hand." + side);
    held.push({ mesh, bone, local: mesh.position.clone(), turn: mesh.quaternion.clone() });
  };
  if (role === "orchestral-percussion") {
    const cymbal = id === "cym", bells = id === "bells";
    const r = { timp: 24, bd: 23, snare: 17, cym: 21 }[id];
    cylinder(2, 3, 61, iron, [66, -52, 0]);
    cylinder(12, 13, 2, iron, [66, -80, 0]);
    if (bells) {
      for (let i = -3; i <= 3; i++) cylinder(1.8, 1.4, 23 + i * 2, gold, [62, -8 - i, i * 4.5]);
      box(3, 2, 34, iron, [62, 6, 0]);
    } else {
      cylinder(r, cymbal ? r : r * 0.73, cymbal ? 2 : 17, cymbal ? gold : lacquer, [62, cymbal ? -7 : -16, 0]);
      cylinder(r + 0.5, r + 0.5, 1.1, cymbal ? gold : hide, [62, -7, 0]);
    }
    for (const side of ["R", "L"]) {
      const stick = cylinder(0.85, 0.85, 27, hide, [9, 0, 0]);
      stick.rotation.z = -Math.PI / 2;
      grip(side, stick);
    }
  } else if (role === "strings") {
    const low = id === "vc" || id === "cb", size = low ? 1.75 : id === "vla" ? 1.12 : 1;
    const wood = add(new THREE.SphereGeometry(7, 10, 8), lacquer, low ? [37, -37, -8] : [13, 0, 0]);
    wood.scale.set(0.48, size * 1.65, size);
    if (low) {
      cylinder(1.4, 2.2, 27, iron, [37, -10, -8]);
      cylinder(0.7, 0.7, 25, gold, [37, -69, -8]);
    } else {
      wood.rotation.z = -0.7;
      grip("L", wood);
    }
    const bow = cylinder(0.68, 0.68, 38 * size, hide, [15, 0, 0]);
    bow.rotation.z = -1.05;
    grip("R", bow);
  } else if (role === "winds") {
    const brass = ["hn", "tpt", "tbn", "tba"].includes(id);
    const transverse = ["picc", "fl"].includes(id);
    const tube = cylinder(1.25, 1.65, transverse ? 35 : 25, brass || transverse ? gold : iron, [12, 0, 0]);
    tube.rotation.z = -1.05;
    grip("R", tube);
    if (brass) {
      const bell = cylinder(2, id === "tba" ? 12 : 6, 13, gold, [24, 4, 0]);
      bell.rotation.z = 1.9;
      grip("R", bell);
    }
  } else if (role === "keys") {
    box(18, 6, 69, iron, [54, -1, 0]);
    for (let i = -9; i <= 9; i++) box(10, 1, 2.6, hide, [52, 2.3, i * 3]);
    for (const z of [-28, 28]) cylinder(2, 2, 77, iron, [56, -42, z]);
  }
  const turn = new THREE.Quaternion();
  return {
    group,
    update() {
      for (const { mesh, bone, local, turn: rest } of held) {
        turn.copy(rig.S[bone]);
        mesh.position.copy(local).applyQuaternion(turn).add(rig.P[bone]);
        mesh.quaternion.copy(turn).multiply(rest);
      }
    },
    dispose() {
      group.traverse((mesh) => mesh.geometry?.dispose());
      for (const mat of [lacquer, gold, hide, iron]) mat.dispose();
      group.removeFromParent();
    },
  };
}

// The long outer cloth hangs from the hips. Its rear opening leaves the valve and hose exposed.
function createChoirRobe(THREE, rig) {
  const geo = new THREE.CylinderGeometry(20, 31, 78, 20, 3, true, Math.PI * 1.71, Math.PI * 1.58);
  const v = geo.attributes.position;
  for (let i = 0; i < v.count; i++) {
    const x = v.getX(i), y = v.getY(i), z = v.getZ(i);
    const angle = Math.atan2(z, x);
    const fold = 1 + (0.045 + 0.075 * (39 - y) / 78) * Math.cos(9 * angle);
    v.setXYZ(i, 0.76 * x * fold, y, z * fold);
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: 0x71223d, roughness: 0.9, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  const hips = rig.bone("hips");
  const offset = new THREE.Vector3(1, -33, 0);
  return {
    mesh,
    update() {
      mesh.quaternion.copy(rig.S[hips]);
      mesh.position.copy(offset).applyQuaternion(mesh.quaternion).add(rig.P[hips]);
    },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}
