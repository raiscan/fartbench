import { batch, glow, group, random } from "./geometry.js";
import { plume } from "./effects.js";
import { marks } from "../layout-flames.js";

const PI = Math.PI,
  TAU = PI * 2;
const brass = 0xd99047,
  gold = 0xffcf79,
  obsidian = 0x191629,
  steel = 0x413850;
const flat = [-PI / 2, 0, 0];

function horizon(T, parent) {
  const rand = random(1604);
  // Successive rings of rock have their own silhouette and parallax. Split
  // faces from the ridge down alternate between the sunlit and shaded sides.
  const ridges = batch(T, parent, "The caldera", { facets: true, metalness: 0.07, roughness: 1 });
  const lights = batch(T, parent, "Keep windows", { lit: false });
  for (let layer = 0; layer < 3; layer++) {
    const radius = 40 - 8.8 * layer,
      n = 280;
    const rock = [0x47385e, 0x292343, 0x17142b][layer];
    const snowy = [0xbda2cb, 0x69678b, 0x3c3456][layer];
    const ridge = [];
    for (let i = 0; i < n; i++) {
      const a = (TAU * i) / n,
        r = radius + 2 * rand();
      const peak = 0.36 + 0.19 * Math.sin(a * 13 + 2 * layer) + 0.15 * Math.cos(a * 27) + 0.3 * rand();
      const h = 1.72 + (12.4 - 2.9 * layer) * peak ** 1.6 - 1.86 * layer;
      const off = rand() * 0.059;
      // Follow a spur from its peak, through the snow line, into the lava.
      ridge.push(
        [
          [0, 0, h],
          [0.14, 0.62, h * 0.78 - 0.72 * rand()],
          [0.68, 3.1, h * 0.34 - 1],
          [1, 4.55, -7.2],
        ].map(([u, drop, y]) => [Math.cos(a + u * off) * (r - drop), y, Math.sin(a + u * off) * (r - drop)]),
      );
    }
    const tri = (a, b, c, colour) => {
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute([...a, ...b, ...c], 3));
      g.computeVertexNormals();
      ridges.add(g, colour);
    };
    ridge.forEach((a, i) => {
      const b = ridge[(i + 1) % n];
      for (let j = 0; j < 3; j++) {
        const snow = j === 0 && a[0][1] > 5.8 - 1.9 * layer;
        tri(a[j], b[j], b[j + 1], snow ? snowy : rock);
        tri(b[j + 1], a[j + 1], a[j], snow && b[0][1] > a[0][1] - 2 ? snowy : rock);
      }
    });
  }

  for (const side of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const x = side * (10 + i * 6),
        z = -22 + i * 12;
      for (let j = -3; j <= 3; j++) {
        const px = x + j * 1.05,
          pz = z + 0.25 * j * j;
        const h = 7.1 - Math.abs(j) * 1.43 + 1.5 * rand() - (i === 2 ? 2 : 0);
        const r = j ? 0.58 : 0.95;
        ridges.rod([px, -8, pz], [px, h, pz], 1.24 * r, r, 0x211d38);
        ridges.rod([px, h - 0.4, pz], [px, h, pz], 1.16 * r, 1.3 * r, steel);
        ridges.rod([px, h, pz], [px, h + 4.5 * r, pz], 1.3 * r, 0.03, 0x352443);
        lights.oval([px, h + 4.5 * r, pz], [0.06, 0.18, 0.06], gold, undefined, 0);
        for (let k = 0; k < 8; k++) {
          const a = (k * PI) / 4;
          const stone = (dr, y) => [px + Math.cos(a) * r * dr, y, pz + Math.sin(a) * r * dr];
          ridges.box(stone(1.17, h - 0.36), [0.27, 0.61, 0.23], steel, [0, -a, 0]);
          ridges.rod(stone(1.16, -7), stone(1, h - 0.7), 0.092, 0.056, 0x47334c, 5);
          for (let row = 0; row < 6; row++) {
            if (row && rand() < 0.49) continue;
            const x = px + Math.cos(a + PI / 8) * r * (0.96 + 0.027 * row);
            const z = pz + Math.sin(a + PI / 8) * r * (0.96 + 0.027 * row);
            lights.box([x, h - 1.37 - 1.4 * row, z], [0.115, 0.5, 0.115], i === 1 ? 0x7ae8ff : 0xffac40);
          }
        }
      }
    }
  ridges.build();
  lights.build();
}

// Seven crystal stops around the eclipse in choir order. The envelope
// uses the recorded CHIMERA levels on both sides of t, so a jump straight
// into a word opens the same amount of the rose window as continuous play.
function rose(T, parent) {
  const colours = [0xffda54, 0xff472b, 0x38edff, 0xff5eab, 0x637bff, 0xff8840, 0x55cfff];
  const rosette = group(T, parent, "Seven voices");
  const crystals = colours.map((colour, j) => {
    const pin = group(T, rosette, "Pivot");
    pin.rotation.z = ((j % 2 ? 1 : -1) * Math.ceil(j / 2) * TAU) / 7;
    const ray = group(T, pin, "Crystal", [0, 3.12, 0.06]);
    const gem = batch(T, ray, "Glass", { lit: false });
    const long = [0, -2.47, 0.02];
    gem.add(new T.OctahedronGeometry(), colour, [0, -0.91, 0.04], [0.47, 1.1, 0.23]);
    for (const s of [-1, 1]) {
      const edge = [s * 0.54, -0.82, 0];
      gem.rod([0, 0, 0], edge, 0.048, 0.035, gold, 5);
      gem.rod(edge, long, 0.035, 0.012, gold, 5);
      gem.rod([0, -0.26, 0.1], [s * 0.72, -1.68, 0.11], 0.14, 0.008, colour, 5);
    }
    gem.rod([0, -0.57, 0.22], long, 0.129, 0.014, 0xfff0c0, 5);
    gem.oval([0, -0.87, 0.29], [0.13, 0.29, 0.14], 0xfffefe, undefined, 0);
    return { ray, glass: gem.build() };
  });
  return (show, band) => {
    rosette.visible = !show.reduced;
    if (!rosette.visible) return;
    rosette.rotation.z = 0.026 * show.t;
    crystals.forEach(({ ray, glass }, j) => {
      const track = band?.singers[j]?.guest;
      let energy = 0;
      if (track) {
        const i = Math.round(show.t * track.fps);
        for (let k = -20; k <= 20; k += 2) {
          const sample = (track.level[i + k] ?? 0) / 255;
          energy += sample * sample * (1 - Math.abs(k) / 22);
        }
      }
      const level = Math.min(1, Math.sqrt(energy / 7));
      const power = Math.max(level, show.impact);
      ray.visible = power > 0.01;
      ray.scale.set(0.68 + 0.32 * power, 0.08 + power * (0.91 + 0.24 * show.impact), 1);
      glass.material.color.setScalar(0.28 + 0.72 * power);
    });
  };
}

// A wheel of pierced brass and two counter-rotating celestial dials. Placed
// just in front of the sky shader's eclipse, behind the moving dragons.
function astrolabe(T, parent) {
  const pivot = group(T, parent, "Solar engine", [0, 5.94, -11.5]);
  const voices = rose(T, pivot);
  const rings = [0, 1].map((i) => {
    const wheel = group(T, pivot, "Orrery");
    const metal = batch(T, wheel, "Brass tracery", { metalness: 0.55, roughness: 0.35 });
    const fire = batch(T, wheel, "Filaments", { lit: false });
    const r = 3.24 + i * 0.91;
    for (const d of [-0.13, 0.13]) metal.ring([0, 0, 0], r + d, 0.046, brass, undefined, 112);
    fire.ring([0, 0, 0.02], r, 0.014, 0xffcd62, undefined, 112);
    const count = i ? 32 : 48;
    for (let k = 0; k < count; k++) {
      const a = (k * TAU) / count,
        x = Math.cos(a),
        y = Math.sin(a),
        long = k % 4 === 0;
      const p = (v, z = 0) => [x * v, y * v, z];
      metal.rod(p(r - 0.195), p(r + 0.18), 0.068, 0.047, gold, 5);
      if (i) {
        const len = long ? 1.75 : k % 2 ? 0.47 : 0.84;
        metal.rod(p(r + 0.15), p(r + len), long ? 0.174 : 0.09, 0, brass, 4);
        fire.rod(p(r + 0.2, 0.118), p(r + len, 0.035), long ? 0.05 : 0.02, 0, 0xffaf36, 4);
        fire.oval(p(r, 0.14), [0.072, 0.072, 0.072], 0xffe08a, undefined, 0);
      } else if (k % 2 === 0) {
        const b = a + (2 * TAU) / count;
        metal.rod(p(4), [3.36 * Math.cos(b), 3.36 * Math.sin(b), 0], 0.032, 0.032, brass, 4);
      }
    }
    metal.build();
    fire.build();
    return wheel;
  });
  return (s, band) => {
    voices(s, band);
    const angle = s.reduced ? 0 : s.t * 0.044;
    rings[0].rotation.z = angle;
    rings[1].rotation.z = -angle * 0.72;
    pivot.scale.setScalar(1 + 0.045 * s.chorus + 0.04 * s.impact);
  };
}

function pipe(side, i) {
  return [side * (2.43 + i * 0.32), 2.66 + 0.118 * i + Math.sin(i * 0.78) * 0.45, -5.74 + 0.16 * i];
}

export function pipeMouth(side) {
  const [x, y, z] = pipe(side, 10);
  return [x - side * 0.21, y + 0.27, z];
}

function deck(T, parent, map) {
  const stone = batch(T, parent, "Floating citadel", { metalness: 0.4, roughness: 0.54 });
  const inlay = batch(T, parent, "Sun inlay", { lit: false });
  const plinth = (x, y, z, r, h, mat, width = 1) => {
    function disc(finish, top, base, y0, y1, colour) {
      finish.add(new T.CylinderGeometry(top, base, y1 - y0, 80), colour, [x, (y1 + y0) / 2, z], [width, 1, 1]);
    }
    disc(stone, r, r * 0.96, y - h, y, mat);
    disc(stone, r + 0.023, r + 0.015, y - 0.12, y - 0.045, brass);
    disc(inlay, r, r, y - 0.21, y - 0.18, gold);
  };
  plinth(0, 0, -0.76, 5.52, 0.9, obsidian);
  plinth(0, -0.9, -0.76, 4.91, 0.46, steel);
  stone.rod([0, -4.5, -0.76], [0, -1.36, -0.76], 1.1, 4.55, obsidian, 48);
  plinth(0, 0.59, -2.94, 3.46, 0.61, steel, 1.15);
  plinth(0, 1.18, -3.95, 2.58, 0.61, steel, 1.15);
  // The galleries climb towards a pair of great horns. Leave the apron of
  // the centre disc clear for the guitarists and the front row of jets.
  for (const s of [-1, 1]) {
    const x = s * 6.81,
      z = -1.78,
      colour = s < 0 ? 0xff6a2b : 0x42cdff;
    plinth(x, 0.24, z, 2.47, 1.14, obsidian, 1.08);
    plinth(s * 6.68, 1.02, -2.93, 1.47, 0.8, steel, 1.48);
    plinth(s * 8.94, 1.54, -3.3, 1.14, 1.92, obsidian);
    stone.rod([x, -4.35, z], [x, -0.89, z], 0.36, 2.42, steel, 20);
    stone.rod([x, -3.52, z], [s * 8.94, -0.38, -3.3], 0.21, 1.08, obsidian, 12);
    for (let i = 0; i < 22; i++) {
      const a = (i * TAU) / 22;
      const base = (r, y) => [x + Math.sin(a) * r * 1.08, y, z + Math.cos(a) * r];
      stone.rod(base(2.37, -0.85), base(2.46, 0.21), 0.106, 0.072, brass, 5);
      inlay.rod(base(2.2, -1.33), base(1.02, -3.13), 0.092, 0.01, colour, 5);
      inlay.oval(base(2.47, -0.38), [0.091, 0.16, 0.091], colour, undefined, 0);
    }
    for (let j = 0; j < 10; j++) {
      const px = s * (5.78 + j * 0.28),
        pz = -4.69 + 0.025 * j,
        top = 1.8 + 0.135 * j;
      stone.rod([px, -0.87, pz], [px, top, pz], 0.14, 0.13, brass);
      inlay.rod([px, top - 0.24, pz], [px, top - 0.16, pz], 0.145, 0.145, colour);
      stone.rod([px, top, pz], [px, top + 0.6, pz], 0.125, 0, obsidian, 6);
    }
  }
  for (const r of [1.64, 2.9, 3.04, 4.3, 5.11, 5.41]) {
    stone.ring([0, 0.008, -0.76], r, 0.034, brass, flat, 96);
    inlay.ring([0, 0.018, -0.76], r - 0.055, 0.011, 0xff9947, flat, 96);
  }
  for (let j = 0; j < 48; j++) {
    const a = (TAU * j) / 48,
      x = Math.sin(a),
      z = Math.cos(a);
    const p = (r, y) => [x * r, y, z * r - 0.76];
    const d = j % 4 === 0 ? 1.6 : j % 2 === 0 ? 0.84 : 0.45;
    stone.rod(p(5.04, 0.004), p(5.04 - d, 0.004), 0.094, 0, brass, 4);
    stone.box(p(5.48, -0.52), [0.35, 0.71, 0.18], steel, [0, a, 0]);
    inlay.oval(p(5.61, -0.46), [0.092, 0.212, 0.092], j % 4 === 0 ? 0xffdb87 : 0xf16926, undefined, 0);
    if (j % 2 === 0) stone.rod(p(4.41, -1.2), p(3.6, -1.74 - d), 0.43, 0, 0x26223e, 5);
  }
  // Choir stalls, contact shadows, and the two illuminated solo marks.
  for (const { x, y, z } of marks) {
    const colour = x < 0 ? 0xff5836 : x > 0 ? 0x50ebff : 0xffdb73;
    stone.rod([x, y + 0.019, z], [x, y + 0.037, z], 0.703, 0.686, 0x161125, 36);
    stone.ring([x, y + 0.04, z], 0.693, 0.027, brass, flat, 36);
    inlay.ring([x, y + 0.045, z], 0.646, 0.012, colour, flat, 36);
    for (let k = 0; k < 12; k++) {
      const a = (k * TAU) / 12;
      inlay.box([x + 0.56 * Math.sin(a), y + 0.041, z + 0.56 * Math.cos(a)], [0.035, 0.008, 0.078], colour, [0, a, 0]);
    }
  }
  // A pair of banks of organ pipes echo the two lead voices.
  for (const s of [-1, 1])
    for (let i = 0; i < 11; i++) {
      const [x, y, z] = pipe(s, i);
      stone.rod([x, -2, z], [x, y, z], 0.162, 0.148, i % 2 ? obsidian : steel, 9);
      stone.rod([x, y - 0.13, z], [x, y, z], 0.151, 0.184, brass, 9);
      if (i === 10) {
        const mouth = pipeMouth(s);
        stone.rod([x, y, z], mouth, 0.14, 0.29, brass);
        inlay.ring(mouth, 0.29, 0.035, s < 0 ? 0xff703a : 0x7edfff, [-PI / 2, -s * 0.66, 0], 24);
      } else stone.rod([x, y, z], [x, y + 0.59, z], 0.139, 0, steel, 7);
      inlay.box([x, y - 0.68, z + 0.16], [0.052, 0.77, 0.019], s < 0 ? 0xff703a : 0x55cdff);
    }
  stone.build();
  inlay.build();
  const nozzles = [];
  for (const side of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const x = side * [3.41, 4.83, 5.08, 4.12][i],
        z = [2.72, 1.1, -1.19, -3.59][i];
      const origin = new T.Vector3(x, 0.16, z);
      const target = new T.Vector3();
      const lens = glow(T, parent, map, side < 0 ? 0xff5d12 : 0x0f9dff, origin.toArray(), 1.36, 0.78);
      const jet = plume(T, parent, side > 0);
      nozzles.push((show) => {
        const sound = i % 2 ? show.snare : show.kick;
        const intensity = 0.14 + 0.12 * i + 0.44 * sound + 0.38 * show.chorus + 0.37 * show.solo + 0.5 * show.impact;
        const length = (0.43 + i * 0.42) * intensity + 1.88 * show.impact;
        const t = show.reduced ? 0 : show.t;
        target.set(x + side * 0.21 * length, length + 0.2, z + 0.14 * Math.cos(t * 4 + i));
        jet(origin, target, 0.385 + length * 0.38, Math.min(1, intensity + 0.12), t + i * 3);
        lens.material.opacity = intensity * 0.56;
      });
    }
  return (s) => nozzles.forEach((f) => f(s));
}

export function keep(T, parent, map) {
  horizon(T, parent);
  const floor = deck(T, parent, map),
    wheel = astrolabe(T, parent);
  const flare = glow(T, parent, map, 0xffcd81, [0, 0, 0], 3.4);
  const shock = new T.Mesh(
    new T.TorusGeometry(1, 0.009, 5, 80),
    new T.MeshBasicMaterial({
      color: 0xffe085,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  parent.add(shock);
  return (s, band) => {
    floor(s);
    wheel(s, band);
    const power = Math.min(...s.jets);
    flare.position.fromArray(s.crossing);
    shock.position.fromArray(s.crossing);
    flare.material.opacity = 0.06 + power * 0.74;
    flare.renderOrder = 5;
    flare.scale.setScalar(2.1 + power * 2.2 + s.impact * 4);
    const p = (((s.beat / 4) % 1) + 1) % 1;
    shock.visible = !s.reduced && power > 0.03;
    shock.scale.setScalar(1 + 6 * p);
    shock.material.opacity = power * 0.69 * (1 - p) ** 2;
  };
}
