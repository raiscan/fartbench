import { batch, group, random } from "../flames/geometry.js";
import { dimm, gold, star } from "./craft.js";
import { playAt, ramAt, span } from "./play.js";
import { bagAt } from "./heist.js";
import { lerp, ramp } from "../rig/performer.js";

const { PI, sin, cos } = Math;
const tau = PI * 2;

// Each strip is re-sampled backwards from the current audio time, including
// its width and colour. A first frame midway through a dive has a full tail.
function ribbons(T, world, score, phone) {
  const n = phone ? 24 : 48;
  const strips = [0x67ffde, 0xffda65, 0xff6aa7].map((col, j) => {
    const geometry = new T.BufferGeometry(),
      vertices = new T.BufferAttribute(new Float32Array(n * 6), 3);
    const colours = [],
      faces = [];
    const c = new T.Color(col);
    for (let i = 0; i < n; i++) {
      const l = (1 - i / n) ** 1.5;
      for (let k = 0; k < 2; k++) colours.push(c.r * l, c.g * l, c.b * l);
      const a = 2 * i;
      if (i > 0) faces.push(a - 2, a - 1, a, a, a - 1, a + 1);
    }
    geometry.setAttribute("position", vertices);
    geometry.setAttribute("color", new T.Float32BufferAttribute(colours, 3));
    geometry.setIndex(faces);
    const mesh = new T.Mesh(
      geometry,
      new T.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        side: T.DoubleSide,
        toneMapped: false,
        blending: T.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    mesh.frustumCulled = false;
    mesh.material.forceSinglePass = true;
    mesh.renderOrder = 3;
    mesh.name = "Aurora trail " + j;
    world.add(mesh);
    return { mesh, vertices };
  });
  return (show) => {
    const visible = !show.reduced && show.flight > 0.01;
    for (const { mesh } of strips) mesh.visible = visible;
    if (!visible) return;
    for (let i = 0; i < n; i++) {
      const f = i / (n - 1),
        then = playAt(score, show.t - 2.39 * f),
        r = ramAt(then);
      const x = r.x - sin(r.yaw) * r.size * 0.89,
        z = r.z - cos(r.yaw) * r.size * 0.89;
      for (let j = 0; j < 3; j++) {
        const d = (j - 1) * (0.22 + 0.65 * f);
        const y = r.y + d + sin(f * 14 + show.t * 3 + j * 0.71) * f * 0.25;
        const width = (1 - f) * (0.082 + then.voice * 0.074 + then.high * then.yodel * 0.07);
        const { vertices } = strips[j];
        vertices.setXYZ(i * 2, x, y - width, z);
        vertices.setXYZ(i * 2 + 1, x, y + width, z);
      }
    }
    for (const { mesh, vertices } of strips) {
      mesh.material.opacity = 0.69 * show.flight;
      vertices.needsUpdate = true;
    }
  };
}

// Gold and emerald comets for the chorus. Previous explosions stay on the
// score as scheduled events, so only a short list needs drawing each frame.
function fireworks(T, world, score, phone) {
  const n = phone ? 440 : 910,
    max = 4;
  const rng = random(9001);
  const locations = [];
  for (const [j, at] of score.ram.entries()) {
    if (at < 50 || at > 201) continue;
    const side = j % 2 ? 1 : -1;
    for (const s of at >= 170 ? [-1, 1] : [side])
      locations.push({
        at,
        x: s * (5.15 + 3.32 * rng()),
        y: 5.53 + rng() * 3,
        z: -4.5 - rng() * 4,
        radius: 2.4 + 1.55 * rng(),
        col: [0xffc543, 0x53ffdf, 0xff76a4, 0x99eeff][(j + s + 4) % 4],
      });
  }
  for (const at of [
    52.18, 68.43, 134.1, 149.89, 169.99, 175.38, 177.19, 179.94, 184.63, 191.8, 196.12, 199.72, 201.16,
  ]) {
    for (const s of [-1, 1])
      locations.push({ at, x: 7.7 * s, y: 6.7 + rng() * 2.3, z: -6.1, radius: 4.17, col: s > 0 ? 0xff6b53 : 0xffce70 });
  }
  const geometry = new T.BufferGeometry(),
    velocity = [],
    bits = [];
  for (let i = 0; i < n; i++) {
    const a = tau * rng(),
      y = rng() * 2 - 1,
      d = Math.sqrt(1 - y * y);
    velocity.push(d * cos(a), y, d * sin(a));
    bits.push(rng(), rng());
  }
  geometry.setAttribute("position", new T.Float32BufferAttribute(velocity, 3));
  geometry.setAttribute("seed", new T.Float32BufferAttribute(bits, 2));
  const bursts = Array.from({ length: max }, () => {
    const m = new T.Points(
      geometry,
      new T.ShaderMaterial({
        uniforms: { age: { value: 0 }, res: { value: 800 }, ink: { value: new T.Color() } },
        vertexShader: `
        uniform float age,res;
        attribute vec2 seed;
        varying vec3 glow;
        uniform vec3 ink;
        void main(){
          float a=max(0.,age-.13*seed.x);
          float l=(1.-exp(-a*3.7))*(.43+.61*seed.y);
          vec3 p=position*l;
          p.y-=.378*a*a;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
          float light=smoothstep(.0,.089,a)*(1.-smoothstep(.49,1.68,a+.37*seed.y));
          glow=mix(ink,vec3(1.,.99,.72),.31*seed.x)*light*(.89+.36*sin(a*20.+seed.x*47.));
          gl_PointSize=max(1.,(.043+.149*seed.x)*res/max(.01,gl_Position.w));
        }`,
        fragmentShader: `
        varying vec3 glow;
        void main(){vec2 p=gl_PointCoord-.5;gl_FragColor=vec4(glow*exp(-13.*dot(p,p)),1.);}
      `,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    m.frustumCulled = false;
    m.name = "Chorus fireworks";
    m.renderOrder = 3;
    world.add(m);
    return m;
  });
  locations.sort((a, b) => b.at - a.at);
  return (show, res) => {
    let k = 0;
    if (!show.reduced)
      for (const b of locations) {
        const age = show.t - b.at;
        if (age < 0 || age > 1.68) continue;
        const m = bursts[k++];
        m.visible = true;
        m.position.set(b.x, b.y, b.z);
        m.scale.setScalar(b.radius);
        m.rotation.y = b.at;
        const u = m.material.uniforms;
        u.age.value = age;
        u.res.value = res;
        u.ink.value.set(b.col);
        if (k === max) break;
      }
    for (; k < max; k++) bursts[k].visible = false;
  };
}

// Two showers of foil stars flank the final chorus. The points of
// emission sit just outside the risers and the launch repeats on "RAM".
function confetti(T, world, score, phone) {
  const rng = random(903),
    n = phone ? 98 : 248;
  const pack = batch(T, world, "Gilt confetti", { metalness: 0.52, roughness: 0.27 });
  star(T, pack, [0, 0, 0], 0.109, gold);
  const form = pack.build(),
    flecks = new T.InstancedMesh(form.geometry, form.material, n);
  form.removeFromParent();
  world.add(flecks);
  flecks.name = "Paper stars";
  flecks.frustumCulled = false;
  const notes = [176.89, ...score.ram.filter((t) => t > 178 && t < 200), 199.54];
  const stars = Array.from({ length: n }, (_, i) => {
    const s = i % 2 ? 1 : -1;
    return {
      s,
      v: 9.9 + 3.36 * rng(),
      dx: -3.68 + 6.09 * rng(),
      z: 2.5 * rng() - 1.18,
      delay: rng() * 0.49,
      phase: tau * rng(),
      spin: rng() * 11 - 5,
      scale: 0.43 + 0.58 * rng(),
    };
  });
  const dummy = new T.Object3D();
  return (show) => {
    flecks.visible = !show.reduced && show.t >= notes[0] && show.t <= 203.85;
    if (!flecks.visible) return;
    let count = 0;
    for (const [i, f] of stars.entries()) {
      // Stagger three independent volleys to let older stars finish falling.
      let time;
      for (let j = i % 3; j < notes.length; j += 3) if (notes[j] + f.delay <= show.t) time = notes[j] + f.delay;
      if (time === undefined) continue;
      const dt = show.t - time,
        y = 0.12 + f.v * dt - 4.905 * dt * dt;
      if (y <= 0) continue;
      const w = 1 - Math.exp(-dt * 0.94);
      dummy.position.set(f.s * (5.42 + f.dx * w), y, f.z + 0.46 * sin(dt + f.phase));
      dummy.rotation.set(f.spin * dt, f.phase + dt * 4.1, f.phase + dt * 2.6);
      dummy.scale.setScalar(f.scale * ramp(0, 0.49, y));
      dummy.updateMatrix();
      flecks.setMatrixAt(count++, dummy.matrix);
    }
    flecks.count = count;
    flecks.instanceMatrix.needsUpdate = true;
  };
}

// A spiral during "make room", then an inverted sackful of chips. Every
// stick travels from the sack to the tower on its own ballistic arc.
function cascade(T, world, score, phone) {
  const rng = random(325),
    n = phone ? 29 : 53;
  const g = group(T, world, "RAM fountain");
  const template = dimm(T, g);
  const meshes = template.children.map((part) => {
    const m = new T.InstancedMesh(part.geometry, part.material, n);
    m.frustumCulled = false;
    g.add(m);
    return m;
  });
  template.visible = false;
  const dummy = new T.Object3D();
  const paths = Array.from({ length: n }, (_, i) => {
    const f = i / (n - 1),
      start = 169.8 + f * 4.78;
    const length = 1.74 + 0.513 * rng();
    const bag = bagAt(playAt(score, start));
    return { start, length, bag, dx: 8.71 * rng() - 6.92, dz: 3.4 * rng() - 3.05, h: 2.75 + rng() * 3.4, a: tau * f };
  });
  return (show) => {
    const spiral = span(show.t, 86.49, 95.97, 0.81);
    g.visible = !show.reduced && (spiral > 0 || (show.t >= 169.8 && show.t < 176.95));
    if (!g.visible) return;
    let k = 0;
    for (const { start, length, bag, dx, dz, h, a } of paths) {
      let scale;
      if (spiral > 0) {
        const turn = a + show.t * 1.83,
          z = (a / PI - 1) * 3;
        dummy.position.set(cos(turn) * 5.39, 4.51 + sin(turn) * 2.87, z - 0.82);
        dummy.rotation.set(0.28 * sin(turn), a + show.t * 2.24, turn);
        scale = (0.71 + 0.19 * sin(a * 11)) * spiral;
      } else {
        const u = (show.t - start) / length;
        if (u < 0 || u > 1) continue;
        const arc = 4 * u * (1 - u);
        dummy.position.set(
          lerp(bag.x, 3.42, u) + dx * arc,
          lerp(bag.y, 1.35, u) + h * arc,
          lerp(bag.z, 1.48, u) + dz * arc,
        );
        dummy.rotation.set(0.64 * sin(u * tau + a), 0.86 * sin(a + u * tau), u * tau * 1.64 + a);
        scale = (0.91 + sin(a * 7) * 0.21) * ramp(0, 0.13, u) * (1 - ramp(0.85, 1, u));
      }
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      for (const m of meshes) m.setMatrixAt(k, dummy.matrix);
      k++;
    }
    for (const m of meshes) {
      m.count = k;
      m.instanceMatrix.needsUpdate = true;
    }
  };
}

export function festival(T, world, score, phone) {
  const stars = confetti(T, world, score, phone);
  const sparks = fireworks(T, world, score, phone),
    chips = cascade(T, world, score, phone),
    tail = ribbons(T, world, score, phone);
  return (show, res) => {
    stars(show);
    sparks(show, res);
    chips(show);
    tail(show);
  };
}
