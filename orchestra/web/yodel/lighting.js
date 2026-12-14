import { batch, group, random } from "../flames/geometry.js";
import { seating } from "../layout-yodel.js";
import { blockAt, cast, ramAt } from "./play.js";
import { gold, midnight } from "./craft.js";
import { lights } from "./sky.js";

const { sin, cos, PI } = Math;

function shadows(T, world, map) {
  const actors = Object.keys(cast);
  const fixed = [
    ...Object.values(seating).map(({ x, y, z }) => [x, y + 0.024, z, 1.66, 0.96]),
    [-3.66, 0.03, 1.43, 3.04, 2.27],
    [4.01, 0.029, 1.52, 4, 2.19],
    [2.89, 0.03, 3.26, 1.54, 1],
    [2.87, 0.031, -1.42, 4, 1.68],
    [-4.79, 0.03, -2.39, 3.1, 3.7],
    [4.74, 0.03, -2.77, 3.64, 3.41],
    [0, 0.032, -2.38, 6, 2],
    [-2.61, 0.031, -0.67, 5, 1.68],
    [-3.27, 0.03, -0.06, 1.33, 0.93],
    [-2.22, 0.03, -0.26, 0.92, 0.77],
    [-4.34, 0.03, -0.23, 1.3, 0.89],
  ];
  const plane = new T.PlaneGeometry().rotateX(-PI / 2);
  const mat = new T.MeshBasicMaterial({ map, color: 0x14051b, depthWrite: false, transparent: true, opacity: 0.82 });
  const mesh = new T.InstancedMesh(plane, mat, fixed.length + actors.length + 1);
  mesh.name = "Contact shadows";
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  world.add(mesh);
  const m = new T.Matrix4();
  const put = (i, x, y, z, w, d) => mesh.setMatrixAt(i, m.makeScale(w, 1, d).setPosition(x, y, z));
  fixed.forEach((a, i) => put(i, ...a));
  return (show) => {
    for (let j = 0; j < actors.length; j++) {
      const id = actors[j],
        { x, z } = blockAt(id, show.t);
      const y = cast[id].y;
      put(j + fixed.length, x, y + 0.03, z, 1.58, 0.91);
    }
    const r = ramAt(show);
    put(mesh.count - 1, r.x, 0.024, r.z, 3.5 * show.flight, 2.08 * show.flight);
    mesh.instanceMatrix.needsUpdate = true;
  };
}

// The racks rise as banks of organ pipes. The LEDs and the moving bars
// on the fronts use the same snare and vowel attacks as the rest of the set.
function organ(T, world) {
  const towers = group(T, world, "Data centre");
  const casing = batch(T, towers, "Racks", { metalness: 0.65, roughness: 0.3 });
  const lamps = batch(T, towers, "Network", { lit: false });
  const rng = random(424712);
  const buds = [];
  for (const s of [-1, 1])
    for (let i = 0; i < 8; i++) {
      const x = s * (2.51 + i * 1.21),
        z = -5.11 - i * 0.08 + i * i * 0.079,
        top = 6.92 + 3.5 * Math.sin((i * PI) / 7);
      const col = i % 2 ? 0x53ffe6 : 0x5eb3ff;
      casing.box([x, top / 2, z], [1.093, top, 0.92], midnight);
      for (const q of [-1, 1]) {
        lamps.box([x + 0.521 * q, top / 2, z + 0.471], [0.045, top, 0.042], col);
        casing.rod([x + 0.39 * q, top, z], [x + 0.39 * q, top + 1.32, z], 0.176, 0.134, gold, 8);
        casing.rod([x + 0.39 * q, top + 1.32, z], [x + 0.39 * q, top + 1.59, z], 0.134, 0, gold, 8);
      }
      for (let j = 0; j < top / 0.365; j++) {
        const y = j * 0.365 + 0.155;
        casing.box([x, y, z + 0.469], [0.951, 0.315, 0.092], j % 2 ? 0x103b56 : 0x213054);
        lamps.box([x - 0.15, y + 0.043, z + 0.521], [0.568, 0.018, 0.01], 0x45b6c8);
        for (let k = 0; k < 3; k++) {
          const pin = [x + 0.216 + k * 0.083, y + 0.027, z + 0.537];
          lamps.box(pin, [0.037, 0.073, 0.01], rng() < 0.78 ? col : 0xfdb867);
          if (k === 2) buds.push([pin, col, 0.27, rng() * 99]);
        }
      }
      const peak = [x, top + 0.89, z + 0.47];
      lamps.rod([x - 0.5, top, z + 0.47], peak, 0.036, 0.03, col);
      lamps.rod([x + 0.5, top, z + 0.47], peak, 0.036, 0.03, col);
      buds.push([peak, col, 1.82, i]);
    }
  casing.build();
  lamps.build();
  const grid = lights(T, towers, "Rack activity", buds);
  return (show, res) => {
    towers.visible = show.servers > 0.001;
    if (!towers.visible) return;
    towers.position.y = -12.63 * (1 - show.servers);
    grid(show.clock, res, 0.93 + show.voice * 2.5 + show.snare);
  };
}

function beams(T, world) {
  const uniforms = { time: { value: 0 }, energy: { value: 0 }, tint: { value: new T.Color() } };
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms,
    vertexShader: `
      varying vec2 tex;
      void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader: `
      uniform vec3 tint;
      uniform float time,energy;
      varying vec2 tex;
      void main(){
        float x=tex.x*6.283;
        float a=(.82+.11*sin(x*5.+time)+.07*sin(x*17.-time))*pow(1.-tex.y,1.6);
        gl_FragColor=vec4(tint,a*energy);
      }
    `,
  });
  const cone = new T.CylinderGeometry(1.63, 0.11, 11, 28, 1, true).translate(0, 5.5, 0);
  const rigs = [];
  for (const s of [-1, 1])
    for (let j = 0; j < 5; j++) {
      const m = new T.Mesh(cone, material);
      m.position.set(s * (1.08 + j * 1.46), 0.1, -3.81 + 0.26 * j);
      m.name = "Footlight";
      m.renderOrder = 2;
      world.add(m);
      rigs.push({ s, j, m });
    }
  return (show) => {
    const intensity = 0.012 + 0.139 * show.chorus + 0.05 * show.drop + 0.11 * show.servers + 0.09 * show.fountain;
    uniforms.energy.value = intensity * (0.92 + 0.33 * show.kick + 0.33 * show.accent);
    uniforms.tint.value.set(
      show.servers > 0.5 ? 0x32e6ff : show.drop > 0.5 ? 0x72ffdc : show.finale > 0.5 ? 0xffc15f : 0xff9877,
    );
    uniforms.time.value = show.clock;
    rigs.forEach(({ s, j, m }) => {
      m.rotation.set(
        0.16 * sin(show.clock * 0.75 + j * 0.5),
        0,
        s * ((2 - j) * 0.24 + 0.334 * cos(show.clock * 0.71 + 0.82 * j)),
      );
    });
  };
}

function curtain(T, world) {
  const mat = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    transparent: true,
    uniforms: { amount: { value: 0 } },
    vertexShader: "varying vec2 p; void main(){p=position.xy;gl_Position=vec4(p,0.,1.);}",
    fragmentShader: `varying vec2 p; uniform float amount;
     void main(){
       float r=dot(p,p);
       gl_FragColor=vec4(.008,.005,.041,mix(.29*smoothstep(.55,2.1,r),1.,amount));
     }`,
  });
  const iris = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
  iris.frustumCulled = false;
  iris.renderOrder = 1000;
  iris.name = "Curtain";
  world.add(iris);
  return (show) => {
    mat.uniforms.amount.value = show.dark;
  };
}

export function lighting(T, scene, world, map, { hemi, keyLight, rimLight, flareLights }) {
  const shade = shadows(T, world, map),
    racks = organ(T, world),
    spots = beams(T, world),
    fade = curtain(T, world);
  const [fire, spot] = flareLights;
  const amber = new T.Color(0xffc48c),
    moon = new T.Color(0x7acaff),
    violet = new T.Color(0xb461fa),
    copper = new T.Color(0xff542d),
    ice = new T.Color(0x37f2ff),
    steel = new T.Color(0x253a65);
  scene.fog.density = 0.028;
  keyLight.position.set(-3, 8, 5);
  rimLight.position.set(5.2, 7, -8);
  return (show, res) => {
    shade(show);
    racks(show, res);
    spots(show);
    fade(show);
    const { clock, servers, wrath, drop, quiet, finale, chorus, accent, kick, flue } = show;
    scene.fog.color
      .copy(steel)
      .lerp(violet, drop * 0.24)
      .lerp(copper, wrath * 0.24)
      .lerp(ice, servers * 0.18);
    hemi.color.set(0xffdfda).lerp(moon, Math.max(quiet, 0.84 * servers));
    hemi.groundColor.set(0x612843).lerp(steel, servers);
    hemi.intensity = 1.11 - 0.41 * quiet - 0.23 * servers + 0.21 * chorus;
    keyLight.color
      .set(0xffebce)
      .lerp(moon, 0.52 * quiet)
      .lerp(ice, 0.64 * servers)
      .lerp(copper, 0.31 * wrath);
    keyLight.intensity = 2.03 - 0.51 * quiet - 0.74 * servers + 0.49 * chorus + 0.44 * accent;
    rimLight.color.copy(moon).lerp(ice, servers).lerp(violet, drop).lerp(copper, wrath).lerp(amber, finale);
    rimLight.intensity = 2.77 + 0.65 * chorus + 1.36 * servers + 0.6 * accent;
    fire.position.set(0.12, 1.19, -1.91);
    fire.color.set(0xff6824).lerp(ice, servers);
    fire.intensity = (5.32 + sin(9 * clock) * 0.8 + kick * 0.46) * (1 - 0.81 * flue);
    spot.position.set(0.35, 3.76, 4.35);
    spot.color
      .copy(amber)
      .lerp(ice, drop)
      .lerp(copper, 0.64 * wrath)
      .lerp(moon, servers);
    spot.intensity = 7.64 + accent * 3 + chorus * 3.65 - 0.94 * quiet;
  };
}
