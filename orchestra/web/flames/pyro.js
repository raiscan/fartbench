import { lastAt, ramp } from "../rig/performer.js";
import { plume } from "./effects.js";
import { random } from "./geometry.js";

// In an offline render, a seek can land in the middle of a shower of sparks.
// The life of a fragment is computed from the chart clock, including its wake.
function particles(T, parent, xyz, params, vertex, uniforms) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  geometry.setAttribute("params", new T.Float32BufferAttribute(params, 4));
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    toneMapped: false,
    uniforms,
    vertexShader: `
      attribute vec4 params;
      varying vec3 tint;
      varying float intensity;
      uniform float time,beat,gain,px;
      void main(){
        vec3 world=position;
        float radius=0.;
        ${vertex}
        vec4 view=modelViewMatrix*vec4(world,1.);
        gl_Position=projectionMatrix*view;
        gl_PointSize=clamp(px*radius/max(1.,-view.z),1.,22.);
        intensity*=gain*smoothstep(1.,3.,-view.z);
      }`,
    fragmentShader: `
      varying vec3 tint;
      varying float intensity;
      void main() {
        float d=distance(gl_PointCoord,vec2(.5))*2.;
        float halo=1.-smoothstep(0.,1.,d);
        float core=1.-smoothstep(.05,.48,d);
        gl_FragColor=vec4(mix(tint,vec3(1.),.5*core),intensity*(.4*halo+.6*core));
      }`,
  });
  const points = new T.Points(geometry, mat);
  points.frustumCulled = false;
  points.renderOrder = 6;
  parent.add(points);
  return points;
}

const uniforms = () => ({ time: { value: 0 }, beat: { value: 0 }, gain: { value: 0 }, px: { value: 0 } });
function update(points, show, gain, px) {
  points.visible = !show.reduced && gain > 0.005;
  const u = points.material.uniforms;
  u.time.value = show.t;
  u.beat.value = show.beat;
  u.gain.value = gain;
  u.px.value = px;
}

// Each note leaves a bead of light behind the performer. The two leads arc
// in from the wings, and the synth takes over both trails for Synth Death.
function runs(T, world, score, phone) {
  return [-1, 1].map((side) => {
    const xyz = [],
      params = [],
      trail = phone ? 4 : 8;
    // At most 32 attacks per second in a 1.6 second window.
    for (let i = 0; i < 52; i++)
      for (let j = 0; j < trail; j++) {
        xyz.push(j / trail, 0, 0);
        params.push(0, 0, 0, 0);
      }
    const points = particles(
      T,
      world,
      xyz,
      params,
      `
      float delay=position.x;
      float v=clamp(params.x-delay*.039,0.,1.);
      float pitch=params.y, signX=params.z;
      float phase=params.w+v*9.42;
      float arch=sin(3.14159*v);
      world.x=signX*(2.22-1.55*v+arch*(4.05+pitch*.74)+.29*sin(phase));
      world.y=.25+v*5.25+arch*(.27+pitch*.92+.27*cos(phase));
      world.z=1.58-v*8.0+arch*(pitch-.2)*1.4;
      vec3 warm=mix(vec3(1.,.108,.012),vec3(1.,.87,.12),pitch);
      vec3 cold=mix(vec3(.04,.21,1.),vec3(.09,1.,1.),pitch);
      tint=signX<0.?warm:cold;
      radius=(.119+.053*pitch)*(1.-.66*delay);
      intensity=(1.-delay)*smoothstep(.0,.13,v)*(1.-smoothstep(.75,1.,v));
    `,
      uniforms(),
    );
    const data = points.geometry.attributes.params;
    data.setUsage(T.DynamicDrawUsage);
    return (show, px) => {
      const id = show.section === 17 ? "pno" : side < 0 ? "ember" : "frost";
      update(points, show, show.flourish, px);
      if (!points.visible) return;
      const notes = score[id],
        pitches = score.pitches[id];
      let n = 0;
      for (let i = lastAt(notes, show.t); i >= 0 && n < data.count; i--) {
        const age = (show.t - notes[i]) / 1.6;
        if (age > 1.05) break;
        if (id === "pno" && (i % 2 === 0) !== side < 0) continue;
        const hue = ramp(45, 86, pitches[i]);
        for (let j = 0; j < trail; j++) data.setXYZW(n++, age, hue, side, i % 2 ? 0 : Math.PI);
      }
      points.geometry.setDrawRange(0, n);
      data.needsUpdate = true;
    };
  });
}

function salvos(T, world, phone) {
  const rand = random(2059),
    xyz = [],
    params = [];
  for (let bank = 0; bank < 6; bank++)
    for (let j = 0; j < (phone ? 44 : 85); j++) {
      const v = rand() * 2 - 1,
        angle = rand() * Math.PI * 2;
      const w = Math.sqrt(1 - v * v),
        speed = 1.6 + 1.4 * rand();
      const direction = [w * Math.cos(angle) * speed, v * speed, w * Math.sin(angle) * speed];
      const colour = rand();
      for (let k = 0; k < (phone ? 4 : 8); k++) {
        xyz.push(...direction);
        params.push(bank, colour, k / 8, rand());
      }
    }
  const fireworks = particles(
    T,
    world,
    xyz,
    params,
    `
    float n=params.x, left=mod(n,2.), delay=params.z;
    float pair=floor(n*.5);
    float t=mod(beat+8.-pair*2.-left*.35,8.)*.30-.17*delay;
    vec3 origin=vec3((left*2.-1.)*(4.67+pair*2.87),8.9-pair*.86,-8.85+pair*.4);
    float speed=(1.-exp(-1.72*max(0.,t)))*1.42;
    world=origin+position*speed;
    world.y-=1.63*t*t;
    vec3 fire=mix(vec3(1.,.13,.035),vec3(1.,.81,.32),params.y);
    vec3 ice=mix(vec3(.14,.3,1.),vec3(.48,1.,1.),params.y);
    tint=mix(fire,ice,left);
    radius=(.156+params.w*.1)*(1.-.5*delay);
    intensity=step(0.,t)*(1.-smoothstep(.24,1.76,t))*(1.-delay)*.91;
  `,
    uniforms(),
  );
  return (show, px) => update(fireworks, show, Math.max(show.chorus * 0.76, show.finale, show.impact), px);
}

function sparks(T, world, phone) {
  const rand = random(2389),
    xyz = [],
    params = [];
  for (let i = 0; i < (phone ? 110 : 270); i++) {
    const a = rand() * Math.PI * 2,
      r = 1 + rand() * 3.9;
    xyz.push(Math.cos(a) * r, Math.sin(a) * r, (rand() - 0.5) * 4.4);
    params.push(rand(), rand(), rand(), rand());
  }
  const collision = particles(
    T,
    world,
    xyz,
    params,
    `
    float age=fract(params.x+time*(1.+params.y));
    world=position*age;
    world.y-=age*age*2.9;
    tint=mix(vec3(1.,.57,.12),vec3(.23,.77,1.),step(.5,params.z));
    radius=.045+params.y*.112;
    intensity=(1.-age)*1.24;
  `,
    uniforms(),
  );
  return (show, px) => {
    collision.position.fromArray(show.crossing);
    update(collision, show, Math.min(...show.jets), px);
  };
}

// The short reverse salute uses the live valve's position, even mid-turn.
function backfire(T, world, id) {
  const jet = plume(T, world, ["frost", "rime", "cb"].includes(id));
  const from = new T.Vector3(),
    to = new T.Vector3(),
    dir = new T.Vector3();
  return (show, band) => {
    const f = band?.byId.get(id);
    const amount = f?.group.visible ? show.afterburner : 0;
    if (amount > 0) {
      f.worn.outletWorld(from, dir);
      dir.y = Math.max(-0.49, dir.y);
      to.copy(from).addScaledVector(dir.normalize(), 1.22 + 0.53 * show.kick);
    }
    jet(from, to, 0.63 + 0.23 * show.snare, amount, show.t);
  };
}

// A rising squeal drives a longer tongue of fire. The waves follow the
// moving brass bell, including when a seek lands in the middle of a dive.
function whistle(T, world, id) {
  const cold = id === "howl",
    jet = plume(T, world, cold);
  const normal = new T.Vector3(0, 0, 1);
  const from = new T.Vector3(),
    to = new T.Vector3(),
    axis = new T.Vector3();
  const geo = new T.TorusGeometry(1, 0.034, 5, 36);
  const rings = Array.from({ length: 4 }, () => {
    const mesh = new T.Mesh(
      geo,
      new T.MeshBasicMaterial({
        color: cold ? 0x7cfaff : 0xffc54d,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    world.add(mesh);
    return mesh;
  });
  return (show, band) => {
    const f = band?.byId.get(id);
    const power = !show.reduced && f?.group.visible ? Math.min(1, show.whistles[cold ? 1 : 0].l * 1.45) : 0;
    if (power > 0.01) {
      const mouth = f.instrument.mouth;
      mouth.getWorldPosition(from);
      axis.set(0, 1, 0).transformDirection(mouth.matrixWorld);
      const pitch = show.whistles[cold ? 1 : 0].f;
      to.copy(from).addScaledVector(axis, (0.56 + 2.03 * pitch) * power);
      for (const [k, ring] of rings.entries()) {
        const phase = (show.t * 1.7 + k / rings.length) % 1;
        ring.position.lerpVectors(from, to, phase);
        ring.quaternion.setFromUnitVectors(normal, axis);
        ring.scale.setScalar(0.28 + phase * (0.54 + 0.25 * pitch));
        ring.material.opacity = power * (1 - phase) * 0.77;
      }
    }
    for (const ring of rings) ring.visible = power > 0.01;
    jet(from, to, 1.05, power, show.t);
  };
}

export function pyro(T, parent, score, phone) {
  const showers = [...runs(T, parent, score, phone), salvos(T, parent, phone), sparks(T, parent, phone)];
  const valves = ["ember", "rhythm", "frost", "cb", "brand", "rime"].map((id) => backfire(T, parent, id));
  for (const id of ["shriek", "howl"]) valves.push(whistle(T, parent, id));
  return (show, px, band) => {
    for (const draw of showers) draw(show, px);
    for (const draw of valves) draw(show, band);
  };
}
