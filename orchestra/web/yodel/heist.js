import { batch, glow, group } from "../flames/geometry.js";
import { lerp, ramp } from "../rig/performer.js";
import { blockAt, span } from "./play.js";
import { cherry, dimm, enamel, flat, gold, ivory, lettering, midnight } from "./craft.js";
import { stocking } from "./hearth.js";

const { sin, cos, PI } = Math;

// Small pixel landscape. These displays are painted once. Cue changes
// switch the visible face without re-uploading a texture every frame.
function monitor(T, parent, at, w, h, name, bg, ink, caption) {
  return enamel(T, parent, name, at, w, h, (c, x, y) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, x, y);
    c.fillStyle = ink;
    for (let j = 0; j < 17; j++) c.fillRect((j * 83) % x, (j * 127) % (y * 0.52), 3, 3);
    for (let j = 0; j < 64; j++) {
      const z = ((5 + Math.round(5 * Math.abs(sin(j * 0.2)) + 3 * cos(j * 0.27))) * y) / 38;
      c.fillRect((j * x) / 64, y - z, x / 64 + 0.2, z);
    }
    c.font = "bold " + Math.floor(y * 0.235) + "px monospace";
    c.textAlign = "center";
    c.fillText(caption, x * 0.5, y * 0.54, x * 0.91);
    c.strokeStyle = ink;
    c.lineWidth = 4;
    c.strokeRect(10, 10, x - 20, y - 20);
  });
}

export function rackState(t) {
  const pulls = [29.054, 29.528, 30.464, 31.164];
  const insert = [174.53, 174.82, 175.09, 175.35];
  const slots = pulls.map((at, i) => ({
    out: ramp(at, at + 0.79, t),
    back: ramp(insert[i], insert[i] + 0.67, t),
  }));
  return { slots, screen: t < pulls[0] ? 0 : t < pulls[3] + 0.12 ? 1 : t < 119.6 ? 2 : t < 176.02 ? 3 : 4 };
}

function computer(T, world, map) {
  const desk = group(T, world, "Gaming rig", [4.17, 0, 1.46]);
  desk.rotation.y = -0.35;
  const b = batch(T, desk, "Walnut desk and glass case");
  for (const s of [-1, 1]) {
    for (const z of [-0.328, 0.38]) {
      b.rod([s * 1.02, 0.02, z], [s * 1.02, 0.933, z], 0.046, 0.072, 0x713024);
      b.rod([s * 1.02, 0.02, z], [s * 1.02, 0.115, z], 0.068, 0.068, gold);
    }
    b.box([s * 1.02, 0.788, 0.022], [0.097, 0.157, 0.818], 0x723229);
  }
  b.box([0, 0.927, 0], [2.34, 0.151, 0.983], 0x773828);
  b.box([0, 0.965, 0], [2.362, 0.026, 1], gold);
  b.box([0.43, 1.077, -0.19], [0.095, 0.38, 0.142], midnight);
  b.box([0.426, 1.028, -0.176], [0.53, 0.039, 0.321], midnight);
  b.box([0.426, 1.571, -0.176], [1.38, 0.821, 0.112], 0x181325);
  b.box([0.426, 1.571, -0.119], [1.326, 0.763, 0.016], 0x4b566a);
  b.box([0.334, 1.023, 0.262], [0.843, 0.039, 0.323], midnight);
  b.oval([0.911, 1.038, 0.243], [0.095, 0.057, 0.114], midnight);
  for (let i = 0; i < 12; i++)
    for (let j = 0; j < 4; j++)
      b.box(
        [-0.04 + i * 0.068, 1.055, 0.153 + 0.071 * j],
        [0.055, 0.026, 0.054],
        [0x6ed4df, 0xac75c6, 0xf66181][i % 3],
      );
  // An open side panel shows all four sockets and the two cooling fans.
  b.box([-0.728, 1.46, -0.097], [0.665, 0.92, 0.572], midnight);
  for (const s of [-1, 1]) {
    b.box([-0.728 + 0.331 * s, 1.461, 0.243], [0.045, 0.909, 0.113], 0x454357);
    for (const r of [0.068, 0.092, 0.117])
      b.ring([-0.73 + s * 0.15, 1.758, 0.194], r, 0.013, s === 1 ? 0x0fccff : 0xf1279a, undefined, 20);
    b.box([-0.728, 1.446 + s * 0.421, 0.242], [0.705, 0.044, 0.094], 0x513b48);
  }
  for (let i = 0; i < 4; i++) b.box([-0.727, 1.58 - 0.143 * i, 0.205], [0.581, 0.101, 0.05], 0x060914);
  b.build();
  const modes = [
    ["#062d5b", "#85ffdd", "ALPINE GP"],
    ["#44182c", "#ffbc6b", "RAM LOST"],
    ["#050915", "#f9596b", "NO RAM"],
    ["#0b1c32", "#6bdcff", "1 TAB…  0%"],
    ["#0b4142", "#c6ff67", "47 TABS!"],
  ];
  const screens = modes.map(([bg, ink, caption]) =>
    monitor(T, desk, [0.426, 1.571, -0.103], 1.276, 0.719, caption, bg, ink, caption),
  );
  const led = glow(T, desk, map, 0x68ffff, [-0.73, 1.56, 0.34], 1.56, 0.43);
  const origin = Array.from({ length: 4 }, (_, i) => desk.localToWorld(new T.Vector3(-0.728, 1.58 - 0.143 * i, 0.27)));
  const chips = origin.map(() => dimm(T, world, 0.529));
  const card = group(T, world, "Loose side panel");
  const wire = batch(T, card, "Tower panel");
  for (const s of [-1, 1]) {
    wire.box([s * 0.335, 0, 0], [0.02, 0.86, 0.025], 0x918991);
    wire.box([0, s * 0.43, 0], [0.68, 0.021, 0.026], 0x918991);
  }
  wire.build();
  return (show) => {
    const { t } = show,
      { screen, slots } = rackState(t),
      bag = bagAt(show);
    screens.forEach((m, i) => (m.visible = screen === i));
    led.material.opacity = (screen === 2 ? 0.09 : 0.39) + show.kick * 0.13;
    const off = span(t, 28.73, 176.53, 0.59);
    card.position.copy(origin[1]);
    card.position.x += 0.67 * off;
    card.position.y -= 0.015 + 1.35 * off;
    card.position.z += 0.066 + off * 0.64;
    card.rotation.set(-PI * 0.5 * off, -0.35, 0.39 * off, "YXZ");
    chips.forEach((chip, i) => {
      const { out, back } = slots[i];
      const f = out - back,
        height = (out < 1 ? 0.66 : 1.84) * sin(f * PI);
      const p = origin[i];
      chip.visible = f < 1;
      chip.position.set(
        lerp(p.x, bag.x, f),
        lerp(p.y, bag.y + 0.34, f) + height,
        lerp(p.z, bag.z, f) + 0.44 * sin(f * PI),
      );
      chip.rotation.set(0.31 * sin(f * PI), -0.35 + f * 2 * PI, f * PI * 0.87);
      chip.scale.setScalar(0.525 + sin(f * PI) * 0.14);
    });
  };
}

function sideboard(T, world) {
  const shelf = group(T, world, "Household electronics", [2.994, 0, -1.53]);
  shelf.rotation.y = -0.21;
  const b = batch(T, shelf, "Television cabinet");
  b.box([0, 0.46, 0.03], [2.28, 0.824, 0.671], 0x64302c);
  b.box([0, 0.865, 0.03], [2.37, 0.063, 0.73], gold);
  for (const s of [-1, 1]) {
    b.box([s * 0.555, 0.482, 0.378], [1.033, 0.605, 0.037], 0x904231);
    b.oval([s * 0.149, 0.487, 0.411], [0.04, 0.045, 0.044], gold);
  }
  b.box([0, 1.619, -0.26], [1.798, 1.004, 0.1], midnight);
  b.box([0, 1.061, -0.26], [0.131, 0.41, 0.09], midnight);
  b.box([-0.54, 0.94, 0.26], [0.71, 0.048, 0.43], 0x26223a);
  b.box([-0.54, 1.17, 0.073], [0.71, 0.458, 0.039], midnight);
  b.box([0.524, 1.017, 0.246], [0.572, 0.223, 0.19], 0x241a2b);
  for (const s of [-1, 1]) b.box([0.524 + s * 0.25, 1.017, 0.251], [0.079, 0.241, 0.208], s > 0 ? cherry : 0x00bbb8);
  b.box([1.046, 1.77, -0.26], [0.273, 0.3, 0.11], 0x83a498);
  b.build();
  const screens = [
    [monitor(T, shelf, [-0.54, 1.17, 0.101], 0.66, 0.391, "Laptop", "#112047", "#56d7ff", "96%"), 97.64],
    [monitor(T, shelf, [0.524, 1.017, 0.347], 0.399, 0.211, "Console", "#20215e", "#f47fc8", "PLAY"), 99.04],
    [lettering(T, shelf, [1.046, 1.77, -0.202], 0.257, 0.201, "21°", "#0e312b", "#ffb955"), 102.81],
    [monitor(T, shelf, [0, 1.619, -0.199], 1.721, 0.942, "The holiday special", "#193352", "#fee098", "NOËL"), 104.6],
  ];
  return (show) => {
    screens.forEach(([m, time], i) => (m.visible = show.t < time || show.t >= 172.39 + i * 0.31));
  };
}

function cookies(T, world) {
  const tray = group(T, world, "Milk and cookies", [2.89, 0, 3.29]);
  const b = batch(T, tray, "Bedside table");
  b.rod([0, 0.018, 0], [0, 0.1, 0], 0.339, 0.246, 0x792f2a, 18);
  b.rod([0, 0.05, 0], [0, 0.819, 0], 0.118, 0.071, 0x903627, 12);
  b.rod([0, 0.775, 0], [0, 0.873, 0], 0.521, 0.53, 0x723423, 24);
  b.ring([0, 0.859, 0], 0.513, 0.026, gold, flat, 24);
  b.rod([0.071, 0.89, 0.032], [0.071, 0.926, 0.032], 0.265, 0.288, ivory, 24);
  for (let i = 0; i < 3; i++) {
    const x = 0.068 + sin(i * 2.15) * 0.118,
      z = 0.043 + cos(i * 2.15) * 0.118;
    b.rod([x, 0.927, z], [x, 0.972, z], 0.115, 0.115, 0xd67c35, 12);
    for (let j = 0; j < 5; j++)
      b.oval(
        [x + sin(j * 1.22) * 0.069, 0.974, z + cos(j * 1.22) * 0.072],
        [0.016, 0.009, 0.015],
        0x45181b,
        undefined,
        0,
      );
  }
  b.rod([-0.282, 0.878, -0.12], [-0.282, 1.219, -0.12], 0.105, 0.134, 0xc8e7f0, 16);
  b.rod([-0.282, 1.214, -0.12], [-0.282, 1.227, -0.12], 0.126, 0.126, ivory, 16);
  b.rod([-0.25, 1.21, -0.12], [-0.191, 1.36, -0.131], 0.014, 0.014, cherry);
  b.build();
  const slip = enamel(T, tray, "The receipt", [0.013, 1.139, 0.117], 0.407, 0.352, (c, w, h) => {
    c.fillStyle = "#fff6df";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#581b32";
    c.font = "bold 67px monospace";
    c.textAlign = "center";
    c.fillText("PLEASE", w / 2, h * 0.28);
    c.fillText("UPGRADE", w / 2, h * 0.48);
    c.font = "40px monospace";
    c.fillText("RAM     £0.00", w / 2, h * 0.69);
    for (let i = 0; i < 51; i++) c.fillRect(39 + i * 8.35, 0.76 * h, 2 + ((i * 7) % 6), 0.13 * h);
  });
  return (show) => {
    const t = show.t,
      u = ramp(38.39, 39.06, t);
    slip.visible = t >= 38.39;
    slip.position.y = 1.145 + (1 - u) * 0.73;
    slip.rotation.set(-0.46 * u, 0, 0.124 + (1 - u) * 0.75);
  };
}

export function bagAt(show) {
  const { x, z, face, y } = blockAt("yodel-santa", show.t);
  const a = (face * PI) / 180;
  const fullness =
    0.4 + 0.36 * ramp(28.9, 32.21, show.t) + 0.24 * ramp(97.2, 107, show.t) - 0.72 * ramp(170, 175.62, show.t);
  const tilt = span(show.t, 169.97, 175.21, 0.72);
  return {
    x: x + 0.513 * cos(a) + 0.013 * sin(a),
    z: z - 0.513 * sin(a) + 0.09,
    y: y + 0.98 - 0.188 * tilt,
    fullness,
    tilt,
    a,
  };
}

function sack(T, world) {
  const g = group(T, world, "The COMPUTE sack"),
    b = batch(T, g, "Red velvet");
  b.oval([0, 0, 0], [0.379, 0.498, 0.333], cherry, undefined, 2);
  b.rod([0, 0.29, 0], [0, 0.514, 0], 0.24, 0.324, cherry, 16);
  b.ring([0, 0.49, 0], 0.317, 0.049, ivory, flat, 18);
  b.ring([0, 0.311, 0], 0.269, 0.038, gold, flat, 18);
  b.build();
  lettering(T, g, [0, 0.029, 0.337], 0.611, 0.163, "COMPUTE", "#451324", "#ffd371", 384);
  const sticks = Array.from({ length: 4 }, (_, i) => {
    const d = dimm(T, g, 0.53);
    d.position.set((i - 1.5) * 0.126, 0.633, i % 2 ? 0.017 : -0.093);
    d.rotation.z = 1.91 - 0.27 * i;
    return d;
  });
  const shoulder = new T.Vector3(),
    from = new T.Vector3(),
    along = new T.Vector3(0, 1, 0);
  const strap = [-1, 1].map((s) => {
    const rope = batch(T, world, "Braided sling");
    rope.rod([0, 0, 0], [0, 1, 0], 0.024, 0.022, gold);
    return { s, cord: rope.build() };
  });
  return (show, santa) => {
    const { t } = show,
      p = bagAt(show);
    g.visible = t >= 8.36;
    const pop = ramp(8.36, 8.72, t);
    g.position.set(p.x, p.y, p.z);
    g.rotation.set(0.054, p.a * 0.47, -0.11 - 2.49 * p.tilt + 0.057 * sin(show.clock * 3.12));
    g.scale.setScalar(pop * (0.56 + p.fullness * 0.34));
    for (const { cord, s } of strap) {
      cord.visible = g.visible && !!santa?.group.visible;
      if (!cord.visible) continue;
      const rig = santa.s.rig;
      shoulder.copy(rig.P[rig.bone("upperarm.L")]);
      santa.root.localToWorld(shoulder);
      g.localToWorld(from.set(-0.12, 0.344, s * 0.243));
      cord.position.copy(from);
      shoulder.sub(from);
      cord.scale.y = shoulder.length();
      cord.quaternion.setFromUnitVectors(along, shoulder.normalize());
    }
    const { slots } = rackState(t);
    sticks.forEach((d, i) => (d.visible = slots[i].out === 1 && t < 170.31 + i * 0.34));
  };
}

// Track the ear and both hands from the current pose. The amplified
// earpiece takes a little trip to the sack when Grandma shouts.
function knitting(T, world, map) {
  const work = group(T, world, "Grandma’s knitting");
  const b = batch(T, work, "Fair Isle scarf");
  for (let i = 0; i < 9; i++) {
    const y = -i * 0.031,
      z = 0.043 + 0.051 * sin(i * 0.34);
    b.box([0, y, z], [0.226, 0.037, 0.05], i % 4 === 1 ? ivory : i % 4 === 2 ? 0x058476 : cherry, [
      -0.34 * cos(i * 0.34),
      0,
      0,
    ]);
    if (i % 4 === 1)
      for (const s of [-1, 0, 1]) b.box([s * 0.068, y, z + 0.027], [0.023, 0.024, 0.008], gold, [0, 0, PI / 4]);
  }
  for (const s of [-1, 1]) {
    b.rod([-0.14 * s, -0.056, 0], [0.15 * s, 0.17, 0], 0.009, 0.009, 0xba721c);
    b.oval([0.15 * s, 0.17, 0], [0.021, 0.021, 0.021], gold);
  }
  b.build();
  const device = group(T, world, "Hearing aid");
  const casing = batch(T, device, "Earpiece");
  casing.sweep(
    [
      [0.018, 0.02, -0.037],
      [0.006, 0.077, -0.022],
      [0.012, 0.062, 0.036],
      [0.011, -0.024, 0.069],
    ],
    [0.017, 0.019, 0.019, 0.011],
    0x86f7ff,
  );
  casing.oval([0.016, -0.005, -0.042], [0.052, 0.078, 0.049], 0x028c93, undefined, 2);
  casing.oval([0.01, -0.026, 0.068], [0.029, 0.024, 0.025], ivory);
  casing.ring([0.045, 0.01, -0.016], 0.027, 0.007, gold, [0, 0.73, 0], 14);
  casing.build();
  const signal = glow(T, device, map, 0x74fff1, [0.027, 0.06, 0.02], 0.269, 0.69);
  const l = new T.Vector3(),
    r = l.clone();
  return (show, gran) => {
    const t = show.t,
      posed = !!gran?.group.visible;
    const drop = span(t, 106.4, 204.53, 0.29);
    work.visible = posed || drop > 0;
    if (work.visible) {
      if (posed) {
        const rig = gran.s.rig;
        gran.root.localToWorld(l.copy(rig.P[rig.bone("hand.L")]));
        gran.root.localToWorld(r.copy(rig.P[rig.bone("hand.R")]));
        work.position.lerpVectors(l, r, 0.5);
        work.position.z += 0.092;
      }
      work.position.lerp(l.set(-3.62, 0.655, 1.71), drop);
      work.rotation.set(-0.93 * drop, 0.6, -0.24 * drop + 0.133 * sin(6 * show.clock) * (1 - drop));
    }
    const away = span(t, 106.98, 175.51, 0.76);
    device.visible = posed && away < 1;
    if (!device.visible) return;
    const { rig, headBox } = gran.s,
      h = rig.bone("head");
    l.fromArray(headBox.center);
    l.z += headBox.size[2] * 0.81;
    l.applyQuaternion(rig.S[h]).add(rig.P[h]);
    gran.root.localToWorld(l);
    const bag = bagAt(show);
    device.position.lerpVectors(l, r.set(bag.x, bag.y + 0.32, bag.z), away);
    device.position.y += 0.67 * sin(PI * away);
    device.rotation.y = (blockAt("yodel-grandma", t).face * PI) / 180 + away * PI * 4;
    device.scale.setScalar(1.12 + 2.16 * sin(PI * away));
    signal.material.opacity = 0.33 + 0.64 * sin(PI * away);
  };
}

export function heist(T, world, map) {
  const update = [computer(T, world, map), cookies(T, world), sideboard(T, world)];
  const bag = sack(T, world),
    knits = knitting(T, world, map);
  const sock = group(T, world, "A single sock");
  const b = batch(T, sock, "Stocking");
  stocking(b, 0, 0, 0, -1);
  b.build();
  const post = lettering(T, world, [0, 0, 0], 0.519, 0.292, "AIR MAIL", "#fdf1d1", "#9a2435");
  const coupon = lettering(T, world, [0, 0, 0], 0.616, 0.26, "£5  CLOUD", "#113a68", "#65ffff");
  const status = lettering(T, world, [0, 0, 0], 0.91, 0.327, "#4,294,967,295", "#102432", "#e5d679");
  const phone = group(T, world, "Missed calls");
  const mobile = batch(T, phone, "Handset");
  mobile.box([0, 0, 0], [0.264, 0.487, 0.035], midnight);
  mobile.box([0, 0, 0.013], [0.239, 0.472, 0.02], gold);
  mobile.build();
  const back = lettering(T, phone, [0, 0.014, -0.02], 0.16, 0.069, "HO HO", "#122238", "#ebaf53");
  back.rotation.y = PI;
  enamel(
    T,
    phone,
    "Incoming call",
    [0, 0, 0.029],
    0.228,
    0.445,
    (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#163546");
      g.addColorStop(1, "#312142");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#b9faf7";
      c.textAlign = "center";
      c.font = "46px sans-serif";
      c.fillText("00:01", w * 0.5, h * 0.078);
      c.font = "bold 109px sans-serif";
      c.fillText("DARIO", w * 0.5, h * 0.296);
      c.fillStyle = "#ff7176";
      c.font = "bold 161px sans-serif";
      c.fillText("47", w * 0.5, h * 0.594);
      c.fillStyle = "#fff0d1";
      c.font = "bold 47px sans-serif";
      c.fillText("MISSED CALLS", w * 0.5, h * 0.685);
      for (let i = 0; i < 2; i++) {
        c.beginPath();
        c.arc(w * (0.25 + 0.5 * i), h * 0.87, 61, 0, 2 * PI);
        c.fillStyle = i ? "#20bf92" : "#ec315d";
        c.fill();
        c.fillStyle = "#fff";
        c.font = "bold 71px sans-serif";
        c.fillText(i ? "↗" : "×", w * (0.25 + 0.5 * i), h * 0.893);
      }
    },
    384,
  );
  const halo = glow(T, phone, map, 0x58e7ff, [0, 0, 0.043], 0.77, 0.19);
  const point = new T.Vector3();
  // Stage props follow the posed wrist, including on the very first frame.
  function hand(prop, actor, visible, dy, dx = 0) {
    prop.visible = !!actor?.group.visible && visible;
    if (!prop.visible) return;
    const rig = actor.s.rig;
    point.copy(rig.P[rig.bone("hand.R")]);
    actor.root.localToWorld(point);
    prop.position.set(point.x + dx, point.y + dy, point.z + 0.147);
  }
  return (show, band) => {
    const t = show.t;
    for (const f of update) f(show);
    const guest = (id) => band?.singers.find((g) => g.guest.id === "yodel-" + id);
    const lead = guest("lead"),
      santa = guest("santa");
    bag(show, santa);
    knits(show, guest("grandma"));
    hand(post, lead, t >= 44.05 && t < 46.67, 0.051, 0.131);
    hand(sock, santa, t >= 197.86 && t < 201.08, -0.093);
    hand(coupon, santa, t >= 114.08 && t < 115.89, 0.087);
    hand(status, santa, t >= 159.06 && t < 162.03, 0.066);
    const reveal = ramp(207.71, 208.54, t);
    hand(phone, santa, t >= 203.39, 0.119 - 0.177 * ramp(209.84, 210.46, t), -0.059);
    phone.rotation.y = PI * (1 - reveal);
    halo.visible = reveal > 0.56;
    phone.rotation.z = 0.029 * sin(21 * show.clock);
    halo.material.opacity = 0.126 + 0.054 * sin(show.clock * 11);
  };
}
