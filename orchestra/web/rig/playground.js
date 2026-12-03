// The rig playground at /rig.html: the orchestra's players on the body rig, each wearing its fart valve, driven by a song's
// recorded traces (performer.js) or posed by hand.
//
// After CHIMERA's rig playground (src/rig/playground.ts, commit 1061b98, MIT, Copyright (c) 2026 Jameson Hodge; notice in
// ../../tools/chimera-heads/CHIMERA-LICENSE): its stage and joint panels, pose tween, framing, picking, H and ?shot. Ours:
// the song, the transport, the performers, the valve's looks and the fixed-time URL.
//
// URL: ?song=thunderstruck&member=riff,rhythm (or all)&t=50&fixed=1&shot&view=body|front|side|back|torso|valve&az=deg&el=deg
//      &zoom=1.2&pose=<preset>&look=<name>&reduced=1&role=<role>&solo=1 (no valve)
// With fixed=1 nothing runs: the page draws the instant t and sets document.documentElement.dataset.ready = "1", and
// window.__rig.draw(t) draws another. The picture is a pure function of the URL and t.

const THREE_URL = "https://cdnjs.cloudflare.com/ajax/libs/three.js/0.160.0/three.module.min.js";
const el = (id) => document.getElementById(id);
const query = new URLSearchParams(location.search);
const FIXED = query.get("fixed") === "1" || query.get("fixed") === "";

function message(title, lines, side = false) {
  const m = el("message");
  m.replaceChildren(Object.assign(document.createElement("h1"), { textContent: title }), ...lines.map((l) => Object.assign(document.createElement("p"), { textContent: l })));
  m.classList.toggle("side", side);
  m.hidden = false;
}
async function bring(name, url) {
  try { return { name, mod: await import(url) }; } catch (e) { return { name, error: String(e?.message ?? e) }; }
}

const got = Object.fromEntries((await Promise.all([
  bring("three", THREE_URL), bring("songs", "../songs.js"), bring("layout", "../layout.js"), bring("performer", "./performer.js"),
  bring("body", "./body.js"), bring("pose", "./pose.js"), bring("view", "./view.js"), bring("wear", "./wear.js"), bring("valve3d", "./valve3d.js"), bring("tub", "./tub.js"),
])).map((m) => [m.name, m]));
const label = (m) => `${m.name === "three" ? "three.js (cdnjs)" : m.name === "songs" || m.name === "layout" ? `${m.name}.js` : `rig/${m.name}.js`}: ${m.error}`;
const needed = ["three", "songs", "layout", "performer", "body", "pose", "view"].map((n) => got[n]).filter((m) => m.error);
const missing = ["wear", "valve3d"].map((n) => got[n]).filter((m) => m.error);
if (needed.length) {
  document.body.classList.add("shot");
  message("The rig can’t be shown: part of it didn’t load", needed.map(label));
  document.documentElement.dataset.ready = "error";
} else {
  try { await main(); } catch (e) {
    console.error(e);
    document.body.classList.add("shot");
    message("The rig stopped while starting", [String(e?.message ?? e)]);
    document.documentElement.dataset.ready = "error";
  }
}

async function main() {
  const THREE = got.three.mod, { SONGS, getSong } = got.songs.mod, { getLayout } = got.layout.mod;
  const { FLOOR, ROLES, beatAt, createProps, createSampler, performerPose, performerScore, roleOf } = got.performer.mod;
  const { Rig } = got.body.mod, { neutral, pose, PRESETS, RANGE, serializePose } = got.pose.mod, { RigView } = got.view.mod;
  const wearValve = got.wear.mod?.wearValve, createValve3D = query.get("solo") === "1" ? null : got.valve3d.mod?.createValve3D;
  const createTub = got.tub.mod?.createTub;
  if (missing.length) message("Showing the bodies without their valves", missing.map(label), true);

  const COLOURS = { choir: "#ff8fc8", strings: "#ffb35c", brass: "#ffd36b", woodwinds: "#9be35a", keys: "#b9a3ff", percussion: "#5fd0ff" };
  const LOOKS = {
    performance: { inner: 1, bone: 1, shell: 1, gas: 1, body: 1 },
    "x-ray": { inner: 1.3, bone: 1.6, shell: 0.5, gas: 1, body: 0.4 },
    "valve only": { inner: 1.2, bone: 1, shell: 1, gas: 1.2, body: 0 },
    outside: { inner: 0.2, bone: 0.2, shell: 0.4, gas: 1, body: 1.3 },
    gas: { inner: 0.6, bone: 0.2, shell: 0.3, gas: 2, body: 0.6 },
  };
  const SEATED = new Set(["seated"]);
  const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, smooth = (u) => u * u * (3 - 2 * u);
  const num = (key, or) => { const v = parseFloat(query.get(key)); return Number.isFinite(v) ? v : or; };

  // ---------------------------------------------------------------- the scene
  const canvas = el("view");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: FIXED });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;      // the rig's and valve's colours are display values
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color().setStyle("#05090d", THREE.LinearSRGBColorSpace);
  const camera = new THREE.PerspectiveCamera(32, 1, 5, 6000);
  const floor = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: new THREE.Color(0.07, 0.13, 0.17), transparent: true, opacity: 0.7, depthWrite: false }));
  scene.add(floor);
  function drawFloor(half) {
    const pts = [], step = 40, n = Math.ceil(half / step);
    for (let i = -n; i <= n; i++) pts.push(-160, FLOOR, i * step, 200, FLOOR, i * step);
    for (let x = -160; x <= 200; x += step) pts.push(x, FLOOR, -n * step, x, FLOOR, n * step);
    floor.geometry.dispose();
    floor.geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  }

  // a small orbit: drag turns, right-drag, shift-drag or two fingers pan, wheel or pinch zooms
  const orbit = { target: new THREE.Vector3(0, 0, 0), az: 32, el: 10, dist: 420 };
  function aim() {
    const a = orbit.az * Math.PI / 180, e = orbit.el * Math.PI / 180;
    camera.position.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).multiplyScalar(orbit.dist).add(orbit.target);
    camera.lookAt(orbit.target);
    camera.updateMatrixWorld();
  }

  // ---------------------------------------------------------------- the song
  let song, meta, sampler, layout, traces, loading = 0;
  async function loadSong(id) {
    const mine = ++loading, s = getSong(id);
    const json = (p) => fetch(`${s.media}/${p}`).then((r) => { if (!r.ok) throw new Error(`${s.media}/${p}: ${r.status}`); return r.json(); });
    const bytes = fetch(`${s.media}/traces.bin`).then(async (r) => {
      if (r.ok) return new Uint8Array(await r.arrayBuffer());
      const b = await fetch(`${s.media}/traces.b64.txt`);
      if (!b.ok) throw new Error(`${s.media}/traces: ${b.status}`);
      return Uint8Array.from(atob((await b.text()).trim()), (c) => c.charCodeAt(0));
    });
    const [m, tm, bin] = await Promise.all([json("score-meta.json"), json("traces.json"), bytes]);
    if (mine !== loading) return false;
    song = { id, ...s }; meta = m; traces = tm; sampler = createSampler(m, tm, bin); layout = getLayout(id);
    return true;
  }

  // ---------------------------------------------------------------- the figures
  const rigUrl = new URL("./body.rig.bin", import.meta.url).href;
  const base = await Rig.load(rigUrl);
  const groups = (p) => [
    { label: "body", angles: p.body, ranges: RANGE.body }, { label: "spine", angles: p.spine, ranges: RANGE.spine }, { label: "neck", angles: p.neck, ranges: RANGE.neck },
    { label: "right arm", angles: p.arms.R, ranges: RANGE.arm, mirror: p.arms.L }, { label: "left arm", angles: p.arms.L, ranges: RANGE.arm, mirror: p.arms.R },
    { label: "right leg", angles: p.legs.R, ranges: RANGE.leg, mirror: p.legs.L }, { label: "left leg", angles: p.legs.L, ranges: RANGE.leg, mirror: p.legs.R },
  ];
  class Figure {
    constructor(member, crowd) {
      this.member = member;
      this.role = roleOf(song.id, member, layout.bath);
      this.accent = COLOURS[member.section] ?? COLOURS.percussion;
      this.rig = base.clone();
      this.view = new RigView(THREE, this.rig, { accent: this.accent });
      this.group = new THREE.Group();                          // where it stands in the line
      this.root = new THREE.Group();                           // performer's root offset and turn
      this.group.add(this.root); this.root.add(this.view.group);
      this.props = createProps(THREE, { accent: this.accent });
      this.root.add(this.props.group);
      if (createValve3D && wearValve) {
        this.valve = createValve3D(THREE, { accent: this.accent, surface: member.surface ?? 0, bath: layout.bath.includes(member.id), detail: crowd ? "lite" : "full", seed: hashOf(member.id) });
        this.valve.fixed = FIXED;
        this.worn = wearValve(THREE, this.rig, this.view, this.valve);
        if (!this.worn.mount.parent) this.root.add(this.worn.mount);
      }
      if (this.role === "bath" && createTub) {
        this.tub = createTub(THREE, { accent: this.accent });
        this.root.add(this.tub.group);
      }
      this.hold = null;                                        // a pose set by hand; null: performing
      this.tween = null;
      this.rescore();
      this.look();
      this.resize();
    }
    rescore() { this.score = performerScore(meta, this.member.id, { reduced: el("reduced").checked }); }
    look() {
      this.valve?.setLook({ inner: knobs.inner, bone: knobs.bone, shell: knobs.shell, gas: knobs.gas });
      this.view.setLook({ line: knobs.body, edge: knobs.body, gain: knobs.body > 0 ? 1 : 0, alpha: knobs.body > 0 ? 0.92 : 0 });
      this.bodyOn = knobs.body > 0;
    }
    resize() { this.valve?.resize(innerWidth, innerHeight); }
    performed(t) { return performerPose(this.role, t, sampler.state(this.member.id, t), this.score); }
    update(t, dt) {
      const state = sampler.state(this.member.id, t);
      let p;
      if (this.hold) {
        p = this.hold;
        if (this.tween) {
          const u = clamp((performance.now() - this.tween.start) / 500, 0, 1), a = groups(this.tween.from), b = groups(this.hold);
          p = neutral();
          groups(p).forEach(({ angles }, i) => { for (const k of Object.keys(angles)) angles[k] = lerp(a[i].angles[k], b[i].angles[k], smooth(u)); });
          if (u === 1) this.tween = null;
        }
        this.root.position.set(0, 0, 0); this.root.rotation.y = 0;
        this.props.update(null);
      } else {
        const q = performerPose(this.role, t, state, this.score);
        this.root.position.set(q.root.x, q.root.y, q.root.z); this.root.rotation.y = q.root.turn * Math.PI / 180;
        this.props.update(q);
        p = pose(q);
      }
      if (this.tub) { this.tub.group.visible = !this.hold; this.tub.update(t, state.level, this.score); }
      this.now = p;
      this.rig.pose(p);
      this.rig.skin(this.view.posed);
      this.group.updateMatrixWorld(true);
      if (this.worn) this.worn.update(camera, state, dt, t);
      this.view.update();
      for (const m of [this.view.back, this.view.front]) if (m && !this.bodyOn) m.visible = false; else if (m) m.visible = true;
    }
    /** joints in the world, for framing and picking */
    points() {
      this.group.updateMatrixWorld(true);
      const { rig, root } = this, T = rig.bones.flatMap((b, i) => (b.helper ? [] : [rig.P[i].clone(), new THREE.Vector3().fromArray(b.tail).sub(rig.H[i]).applyQuaternion(rig.S[i]).add(rig.P[i])]));
      return T.map((v) => v.applyMatrix4(root.matrixWorld));
    }
    dispose() { this.tub?.dispose(); this.worn?.dispose(); this.valve?.dispose(); this.props.dispose(); this.view.dispose(); this.group.removeFromParent(); }
  }
  function hashOf(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }

  let figures = [], selected = 0;
  const current = () => figures[selected];
  const knobs = { ...LOOKS[query.get("look")] ?? LOOKS.performance };
  function place() {
    const gap = figures.length > 1 ? 160 : 0;
    figures.forEach((f, i) => { f.group.position.z = (i - (figures.length - 1) / 2) * gap; scene.add(f.group); });
    drawFloor(Math.max(160, figures.length * gap / 2 + 80));
  }
  const memberOf = (id) => meta.roster.find((m) => m.id === id);
  function cast(ids) {
    for (const f of figures) f.dispose();
    figures = ids.map(memberOf).filter(Boolean).map((m, _, all) => new Figure(m, all.length > 4));
    if (!figures.length) figures = [new Figure(meta.roster[0])];
    selected = 0;
    place();
  }

  // ---------------------------------------------------------------- the clock and the mix
  let clock = num("t", 0), playing = false, last = performance.now(), audio = null, muted = true;
  function track() {                                           // made on the first Play, muted until the person says otherwise
    if (audio?.dataset.song === song.id) return audio;
    audio?.pause();
    audio = document.createElement("audio");
    audio.dataset.song = song.id; audio.muted = muted; audio.preload = "auto";
    for (const [ext, type] of [["ogg", "audio/ogg"], ["mp3", "audio/mpeg"]]) audio.append(Object.assign(document.createElement("source"), { src: `${song.media}/mix.${ext}`, type }));
    return audio;
  }
  function seek(t) { clock = clamp(t, 0, meta.duration); if (audio) audio.currentTime = clock; }
  function play(on) {
    playing = on && !FIXED;
    if (playing) { if (clock >= meta.duration - 0.05) clock = 0; const a = track(); a.currentTime = clock; a.play().catch(() => {}); last = performance.now(); } else audio?.pause();
    el("play").textContent = playing ? "❚❚ Pause" : "▶ Play";
  }

  // ---------------------------------------------------------------- framing
  const VIEWS = { body: [32, 9], front: [0, 5], side: [90, 4], back: [148, 8], torso: [25, 8], valve: [112, 6] };
  function frame(which) {
    const [az, elv] = VIEWS[which] ?? VIEWS.body;
    orbit.az = num("az", az); orbit.el = num("el", elv);
    for (const f of figures) f.update(clock, 0);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    const tanY = Math.tan(camera.fov * Math.PI / 360), tanX = tanY * camera.aspect;
    if (which === "torso" || which === "valve") {
      const f = current(), { rig, root } = f;
      orbit.target.copy(rig.P[rig.bone("hips")]);
      if (which === "torso") orbit.target.lerp(rig.P[rig.bone("neck")], 0.55); else orbit.target.y += 8;
      orbit.target.applyMatrix4(root.matrixWorld);
      if (which === "valve") orbit.az -= root.rotation.y * 180 / Math.PI;
      orbit.dist = (which === "torso" ? 62 : 36) / Math.min(tanX, tanY);
    } else {
      const pts = figures.flatMap((f) => [...f.points(), ...(SEATED.has(f.role) && !f.hold ? [new THREE.Vector3(80, FLOOR, 0).applyMatrix4(f.root.matrixWorld)] : [])]);
      new THREE.Box3().setFromPoints(pts).getCenter(orbit.target);
      const a = orbit.az * Math.PI / 180, e = orbit.el * Math.PI / 180;
      const back = new THREE.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
      const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), back).normalize(), up = new THREE.Vector3().crossVectors(back, right);
      const shot = document.body.classList.contains("shot"), free = shot ? 0.94 : innerWidth <= 640 ? 0.6 : 0.78;
      orbit.dist = Math.max(...pts.map((p) => { const d = p.clone().sub(orbit.target); return d.dot(back) + Math.max((Math.abs(d.dot(right)) + 20) / tanX, (Math.abs(d.dot(up)) + 16) / (tanY * free)); }));
      if (!shot) orbit.target.y -= orbit.dist * tanY * (1 - free) * 0.8;   // clear of the stage panel
    }
    orbit.dist /= num("zoom", 1);
    follow = null;
    aim();
  }
  let follow = null;
  function followHips() {
    const f = current();
    if (!el("follow").checked || !f) { follow = null; return; }
    const p = f.root.localToWorld(f.rig.P[0].clone());
    if (follow) orbit.target.add(p.clone().sub(follow));
    follow = p;
  }

  // ---------------------------------------------------------------- the panels
  const option = (text, value = text) => new Option(text, value);
  el("song").append(...Object.entries(SONGS).map(([id, s]) => option(s.title, id)));
  el("role").append(...ROLES.map((r) => option(r)));
  el("preset").append(option("performing", "perform"), option("custom", "custom"), ...Object.keys(PRESETS).map((k) => option(k)));
  el("look").append(...Object.keys(LOOKS).map((k) => option(k)), option("custom"));
  el("reduced").checked = query.get("reduced") === "1" || (!query.has("reduced") && !FIXED && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const sliders = [];
  const touch = () => { if (FIXED || !playing) dirty = true; };
  let dirty = true;

  groups(neutral()).forEach(({ label: name, ranges }, index) => {
    const box = document.createElement("details");
    box.append(Object.assign(document.createElement("summary"), { textContent: name }));
    for (const [key, [min, max]] of Object.entries(ranges)) {
      const row = document.createElement("label"), input = document.createElement("input"), out = document.createElement("output");
      row.className = "joint";
      Object.assign(input, { type: "range", min, max, step: 1 });
      input.setAttribute("aria-label", `${name} ${key}`);
      const unit = name === "body" && "xyz".includes(key) ? " cm" : "°";
      sliders.push((g) => { const v = g[index].angles[key]; input.value = String(v); out.value = `${Math.round(v)}${unit}`; });
      input.oninput = () => {
        const f = current(), p = pose(f.hold ?? f.now ?? {}), g = groups(p)[index];
        g.angles[key] = Number(input.value);
        if (g.mirror && el("mirror").checked) g.mirror[key] = g.angles[key];   // the rig reflects anatomical angles itself
        f.hold = p; f.tween = null;
        el("preset").value = "custom";
        touch();
      };
      row.append(key, input, out); box.append(row);
    }
    el("joint-box").append(box);
  });
  function preset(name) {
    const f = current();
    if (name === "perform") { f.hold = f.tween = null; } else {
      f.tween = FIXED ? null : { from: f.now ?? neutral(), start: performance.now() };
      f.hold = pose(PRESETS[name]);
    }
    el("preset").value = name;
    touch();
  }
  el("preset").onchange = () => { if (el("preset").value === "custom") { current().hold = pose(current().now); touch(); } else preset(el("preset").value); };
  el("neutral").onclick = () => preset("neutral");
  el("perform").onclick = () => preset("perform");
  el("copy").onclick = async () => {
    const round = (o) => JSON.parse(JSON.stringify(o), (k, v) => (typeof v === "number" ? Math.round(v * 10) / 10 + 0 : v));
    const code = serializePose(pose(round(current().hold ?? current().now)));
    try { await navigator.clipboard.writeText(code); el("notice").value = "Pose copied"; } catch { el("notice").value = "Clipboard unavailable: pose is in the console"; console.log(code); }
  };
  el("role").onchange = () => { current().role = el("role").value; touch(); };
  el("reduced").onchange = () => { for (const f of figures) f.rescore(); touch(); };
  const knobIds = ["inner", "bone", "shell", "gas", "body"];
  function showKnobs() { for (const k of knobIds) el(`k-${k}`).value = String(knobs[k]); el("look").value = Object.keys(LOOKS).find((n) => knobIds.every((k) => LOOKS[n][k] === knobs[k])) ?? "custom"; }
  for (const k of knobIds) el(`k-${k}`).oninput = () => { knobs[k] = Number(el(`k-${k}`).value); for (const f of figures) f.look(); showKnobs(); touch(); };
  el("look").onchange = () => { if (LOOKS[el("look").value]) Object.assign(knobs, LOOKS[el("look").value]); for (const f of figures) f.look(); showKnobs(); touch(); };

  function choose(i) { selected = i; follow = null; refresh(); touch(); }
  function refresh() {
    el("chips").replaceChildren(...figures.map((f, i) => {
      const b = Object.assign(document.createElement("button"), { textContent: f.member.name });
      b.setAttribute("aria-pressed", String(i === selected));
      b.onclick = () => choose(i);
      return b;
    }));
    const off = meta.roster.filter((m) => !figures.some((f) => f.member.id === m.id));
    el("member").replaceChildren(...off.map((m) => option(m.name, m.id)));
    el("member").hidden = el("add").disabled = el("band").disabled = !off.length;
    el("member").hidden = !off.length;
    el("remove").disabled = figures.length < 2;
    el("role").value = current().role;
    el("preset").value = current().hold ? Object.keys(PRESETS).find((k) => serializePose(PRESETS[k]) === serializePose(current().hold)) ?? "custom" : "perform";
    el("notice").value = "";
    showKnobs();
  }
  function songChanged() {
    el("song").value = song.id;
    el("seek").max = String(meta.duration);
    el("section").replaceChildren(...meta.sections.map((s) => option(s.name, String(s.start))));
  }
  el("add").onclick = () => { const m = memberOf(el("member").value); if (!m) return; figures.push(new Figure(m, figures.length > 3)); selected = figures.length - 1; place(); frame("body"); refresh(); touch(); };
  el("band").onclick = () => { for (const m of meta.roster) if (!figures.some((f) => f.member.id === m.id)) figures.push(new Figure(m, true)); place(); frame("front"); refresh(); touch(); };
  el("remove").onclick = () => { if (figures.length < 2) return; figures.splice(selected, 1)[0].dispose(); selected = Math.min(selected, figures.length - 1); place(); frame("body"); refresh(); touch(); };
  el("song").onchange = async () => {
    const id = el("song").value;
    play(false);
    el("notice").value = "loading…";
    try {
      if (!await loadSong(id)) return;
    } catch (e) { el("notice").value = String(e.message); el("song").value = song.id; return; }
    seek(0); songChanged(); cast([meta.roster[0].id]); frame("body"); refresh(); touch();
  };
  el("play").onclick = () => play(!playing);
  el("mute").onclick = () => { muted = !muted; if (audio) audio.muted = muted; el("mute").setAttribute("aria-pressed", String(muted)); el("mute").textContent = muted ? "muted" : "sound on"; };
  el("seek").oninput = () => { seek(Number(el("seek").value)); touch(); };
  el("section").onchange = () => { seek(Number(el("section").value)); touch(); };
  for (const b of document.querySelectorAll("[data-view]")) b.onclick = () => { frame(b.dataset.view); touch(); };

  // ---------------------------------------------------------------- the mouse and keys
  const pointers = new Map();
  let press = null, pinch = null;
  function pan(dx, dy) {
    const k = 2 * orbit.dist * Math.tan(camera.fov * Math.PI / 360) / innerHeight;
    orbit.target.addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), -dx * k).addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1), dy * k);
  }
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    press = pointers.size === 1 && e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
    pinch = null;
  });
  canvas.addEventListener("pointermove", (e) => {
    const was = pointers.get(e.pointerId);
    if (!was) return;
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 5) press = null;
    const dx = e.clientX - was[0], dy = e.clientY - was[1];
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) orbit.dist = clamp(orbit.dist * pinch / Math.max(1, d), 25, 4000);
      pinch = d;
      pan(dx / 2, dy / 2);
    } else if (e.shiftKey || e.buttons === 2) pan(dx, dy);
    else { orbit.az += dx * 0.4; orbit.el = clamp(orbit.el + dy * 0.3, -85, 85); }
    touch();
  });
  const lift = (e) => { pointers.delete(e.pointerId); pinch = null; };
  canvas.addEventListener("pointercancel", lift);
  canvas.addEventListener("pointerup", (e) => { if (press && pointers.size === 1) pick(press.x, press.y); press = null; lift(e); });
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); orbit.dist = clamp(orbit.dist * Math.exp(e.deltaY * 0.001), 25, 4000); touch(); }, { passive: false });
  function pick(x, y) {
    let best = 24, found = -1;
    const at = (p) => { const q = p.project(camera); return new THREE.Vector3((q.x + 1) * innerWidth / 2, (1 - q.y) * innerHeight / 2, q.z); };
    figures.forEach((f, i) => {
      const pts = f.points();
      for (let j = 0; j < pts.length; j += 2) {
        const a = at(pts[j]), b = at(pts[j + 1]);
        if (Math.abs(a.z) > 1 || Math.abs(b.z) > 1) continue;
        const ux = b.x - a.x, uy = b.y - a.y, u = clamp(((x - a.x) * ux + (y - a.y) * uy) / (ux * ux + uy * uy || 1), 0, 1);
        const d = Math.hypot(a.x + u * ux - x, a.y + u * uy - y);
        if (d < best) { best = d; found = i; }
      }
    });
    if (found >= 0) choose(found);
  }
  document.addEventListener("click", (e) => { if (e.detail > 0 && e.target instanceof Element) e.target.closest("button, summary")?.blur(); });
  addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat && e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const t = e.target instanceof Element ? e.target : null;
    if (e.key.toLowerCase() === "h" && !t?.matches("select")) document.body.classList.toggle("shot");
    else if (e.code === "Space" && !t?.matches("button, select, input, summary")) { e.preventDefault(); play(!playing); }
    else if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && !t?.matches("input, select")) { seek(clock + (e.key === "ArrowRight" ? 1 : -1) * (e.shiftKey ? 5 : 1)); touch(); }
  });
  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    for (const f of figures) f.resize();
    touch();
  }
  addEventListener("resize", resize);

  // ---------------------------------------------------------------- start
  const songId = Object.hasOwn(SONGS, query.get("song") ?? "") ? query.get("song") : "thunderstruck";
  await loadSong(songId);
  clock = clamp(clock, 0, meta.duration);
  songChanged();
  const want = query.get("member") ?? (song.id === "thunderstruck" ? "riff" : meta.roster[0].id);
  resize();
  cast(want === "all" ? meta.roster.map((m) => m.id) : want.split(","));
  if (ROLES.includes(query.get("role"))) for (const f of figures) f.role = query.get("role");
  if (Object.hasOwn(PRESETS, query.get("pose") ?? "")) for (const f of figures) f.hold = pose(PRESETS[query.get("pose")]);
  resize();
  frame(VIEWS[query.get("view")] ? query.get("view") : figures.length > 2 ? "front" : "body");
  refresh();
  if (innerWidth > 640) el("joint-box").open = true;
  el("stage").inert = el("joints").inert = false;

  const mmss = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;
  function readout() {
    el("seek").value = String(clock);
    el("time").value = `${mmss(clock)} / ${mmss(meta.duration)}`;
    const s = meta.sections.find((q) => clock >= q.start && clock < q.end) ?? meta.sections[meta.sections.length - 1];
    if (document.activeElement !== el("section")) el("section").value = String(s.start);
    const b = beatAt(current().score, clock), st = sampler.state(current().member.id, clock);
    el("where").value = `bar ${Math.max(0, Math.floor(b / 4)) + 1}.${((Math.floor(b) % 4) + 4) % 4 + 1} · ${st.playing ? `${st.pressure.toFixed(1)} kPa · ${st.f0 ? `${Math.round(st.f0)} Hz` : "unpitched"}` : "at rest"}`;
    if (el("joint-box").open && current().now && !document.activeElement?.matches("#joints input")) { const g = groups(current().now); for (const r of sliders) r(g); }
  }
  function draw(t, dt) {
    clock = t;
    followHips();
    aim();
    for (const f of figures) f.update(t, dt);
    renderer.render(scene, camera);
  }
  window.__rig = {
    draw: (t) => { draw(t, 1 / 60); readout(); }, view: (name) => frame(name), orbit,
    get figures() { return figures; }, get meta() { return meta; }, get sampler() { return sampler; },
    aim(o) { Object.assign(orbit, o); aim(); },
  };
  let error = false;
  function loop(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (playing) {
      clock += dt;
      if (audio && !audio.paused && audio.readyState > 2) { const off = audio.currentTime - clock; clock = Math.abs(off) > 0.08 ? audio.currentTime : clock + 0.1 * off; }
      if (clock >= meta.duration) { clock = meta.duration; play(false); }
    }
    const busy = playing || figures.some((f) => f.tween);
    if (busy || dirty || figures.some((f) => f.valve && !f.hold)) {
      dirty = false;
      try { draw(clock, dt); readout(); } catch (e) { if (!error) { error = true; console.error(e); message("A figure stopped drawing", [String(e?.message ?? e)], true); } }
    }
    requestAnimationFrame(loop);
  }
  if (FIXED) {
    const once = () => { draw(clock, 1 / 60); readout(); };
    once();
    (function watch() { if (dirty) { dirty = false; once(); } requestAnimationFrame(watch); })();
  } else requestAnimationFrame(loop);
  document.documentElement.dataset.ready = "1";
}
