// Seating for the Shrillfarttonic Orchasstra stage, generated on the riser arcs (shared by stage.js and the clipping check).
// The risers are arcs about (0, 4.6) in x–z: floor r < 4.2; tier 1 r 4.2–7.2, 0.7 high; tier 2 r 7.2–10.6,
// 1.6 high; tier 3 (choir loft) r 10.8–13.6, 2.82 high. Each row sits at its tier's height on one radius, cards
// face the arc centre (so a card stays inside its tier), and neighbours are spaced so cards never overlap.
export const ARC_Z = 4.6;
export const TIERS = [
  { r0: 0, r1: 4.2, h: 0 },
  { r0: 4.2, r1: 7.2, h: 0.7 },
  { r0: 7.2, r1: 10.6, h: 1.6 },
  { r0: 10.8, r1: 13.6, h: 2.82 },
];
export const CARD_W = 1.76;
// rows: tier, radius, scale, members left → right, angular step (degrees)
const ROWS = [
  { tier: 0, r: 3.05, scale: 0.98, step: 34, ids: ["vln1", "vln2", "vla", "vc", "cb"] },
  { tier: 1, r: 5.75, scale: 1.0, step: 20, ids: ["pno", "fl", "picc", "ob", "cl", "bsn"] },
  { tier: 2, r: 8.95, scale: 1.04, step: 13.2, ids: ["bells", "cym", "snare", "timp", "bd", "hn", "tpt", "tbn", "tba"] },
  { tier: 3, r: 12.6, scale: 1.24, angles: [-21.5, -7.15, 7.15, 21.5], ids: ["sop", "alto", "ten", "bass_ch"] },
];
function seatRows(rows) {
  return Object.fromEntries(rows.flatMap((row) => row.ids.map((id, i) => {
    const deg = row.angles ? row.angles[i] : (i - (row.ids.length - 1) / 2) * row.step;
    const a = deg * Math.PI / 180;
    return [id, { x: row.r * Math.sin(a), y: TIERS[row.tier].h, z: ARC_Z - row.r * Math.cos(a), scale: row.scale, face: -a * (row.turn ?? 1) }]; // turn: how far round to the arc's centre
  })));
}
export const SEATING = seatRows(ROWS);
const FLUSH_SEATING = seatRows([
  { tier: 0, r: 3.12, scale: 1.13, step: 45, ids: ["pno", "rap", "cb"] },
  { tier: 1, r: 5.75, scale: 1.20, step: 26, ids: ["cym", "bd", "snare"] },
  { tier: 2, r: 8.7, scale: 1.25, angles: [-16, 16], ids: ["alto", "sop"] },
]);
const FLUSH_GUEST_SEATS = [
  { x: -1.2, y: 0, z: 2.35, face: 0.07 },
  { x: 1.2, y: 0, z: 2.35, face: -0.07 },
  { x: 0, y: 1.6, z: -4.1, face: 0 },
];

const FLUSH_SHOTS = {
  band: { label: "FULL BAND", pos: [0, 4.7, 10], look: [0, 1.6, -0.65], fov: 43 },
  keys: { label: "SYNTH RIFF", pos: [-3.6, 2.8, 6.8], look: [-1.8, 1.05, 1.0], fov: 34 },
  lead: { label: "RAP LEAD", pos: [-2.2, 2.2, 6.4], look: [-1.2, 1.0, 2.35], fov: 34 },
  hook: { label: "HOOK", pos: [0, 3.7, 8.9], look: [0, 1.35, 0], fov: 41 },
  bridge: { label: "ANGELIC BRIDGE", pos: [0, 3.85, 2.45], look: [0, 2.5, -4.1], fov: 38 },
  stop: { label: "STOP", pos: [3.1, 2.15, 6.7], look: [1.2, 1.04, 2.35], fov: 32 },
  plumber: { label: "PLUMBER TIME", pos: [1.0, 1.85, 5.2], look: [1.2, 1.0, 2.35], fov: 44 },
  outro: { label: "CURTAIN CALL", pos: [0, 3.6, 8.8], look: [0, 1.55, -0.6], fov: 44 },
};

export function flushCamera(t, section, score, phone, reducedMotion) {
  const bar = 240 / score.bpm;
  const elapsed = Math.max(0, t - section.start);
  const nextDownbeat = score.barOrigin + Math.ceil((section.start - score.barOrigin) / bar) * bar;
  const count = t < nextDownbeat ? 0 : Math.floor((t - nextDownbeat) / bar) + 1;
  const cue = score.breaks.find(({ start, end }) => t >= start && t < end);
  const name = section.name;
  let id = "band";
  if (cue) id = t < cue.cut ? "stop" : "plumber";
  else if (name === "Angelic Bridge") id = "bridge";
  else if (name === "Chorus") id = count % 4 === 3 ? "band" : "hook";
  else if (name.startsWith("Verse")) id = count % 4 === 3 ? "keys" : "lead";
  else if (name === "Outro") id = count < 4 ? "hook" : "outro";
  else if (count % 4 >= 2) id = "keys";

  const shot = FLUSH_SHOTS[id];
  const intoBar = ((t - score.barOrigin) % bar + bar) % bar / bar;
  const drift = reducedMotion ? 0 : (id === "outro" ? Math.min(elapsed / 18, 1) : intoBar);
  const [x, y, z] = shot.pos;
  const broad = id === "band" || id === "hook" || id === "outro" || id === "bridge";
  return {
    pos: [x + (id === "outro" ? -2.7 * drift : 0), y + (id === "outro" ? drift : 0), z + (id === "outro" ? 2 * drift : -0.35 * drift)],
    look: shot.look,
    fov: shot.fov + (phone && broad ? 10 : 0),
    label: shot.label,
  };
}
// Flush's camera cues: each "Stop." break holds on Calls, then cuts to the plumber shot.
function flushCameraScore(meta) {
  return {
    bpm: meta.bpm,
    barOrigin: meta.barOrigin.time,
    breaks: [...new Set(meta.lyrics.filter((w) => /^\(?stop[.,]/i.test(w.line)).map((w) => w.phrase))]
      .map((phrase) => {
        const words = meta.lyrics.filter((w) => w.phrase === phrase);
        return { start: words[0].t, cut: words[1].t, end: words[1].t + words[1].dur + 0.16 };
      }),
  };
}

// ---------- Thunderstruck: guitars and bass across the floor, drums on the first riser,
// the vocal valves behind them; CHIMERA's three lead singers side by side downstage, the Gang up in the loft above
// the valves and the Asides on the left riser. The whole band sits a size up from the orchestra.
const THUNDER_SCALE = 1.08;
const THUNDER_SEATING = seatRows([
  { tier: 0, r: 3.12, scale: 1.0 * THUNDER_SCALE, turn: 0.35, angles: [-78, -42, 42, 78], ids: ["rhythm", "riff", "solo", "cb"] },
  { tier: 1, r: 5.75, scale: 1.1 * THUNDER_SCALE, turn: 0.5, angles: [-70, -26, 0, 26, 70], ids: ["riff2", "cym", "bd", "snare", "riff3"] },
  { tier: 2, r: 8.7, scale: 1.12 * THUNDER_SCALE, angles: [-30, -10, 10, 30], ids: ["alto", "ten", "rasp", "sop"] },
]);
const THUNDER_GUEST_SEATS = [
  { x: 0, y: 0, z: 4.5, face: 0 },         // Lead (the rasp)
  { x: 0, y: 2.82, z: -6.7, face: 0 },       // Gang, on the loft
  { x: -5.6, y: 1.6, z: -0.2, face: 0.86 },  // Asides, on the left of the second riser
  { x: -1.15, y: 0, z: 4.15, face: 0.1 },   // Body
  { x: 1.15, y: 0, z: 4.15, face: -0.1 },   // Scream
  // the gang's other four, either side of it along the loft
  ...[-11.5, 11.5, -23, 23].map((deg) => { const a = (deg * Math.PI) / 180, r = 11.3; return { x: r * Math.sin(a), y: 2.82, z: 4.6 - r * Math.cos(a), face: -a }; }),
];
const at = (id, dy = 0.95) => { const s = THUNDER_SEATING[id]; return [s.x, s.y + dy, s.z]; };
const LEAD = [0, 0.78, 4.1], GANG = [0, 3.6, -6.7], ASIDE = [-5.6, 2.3, -0.2];
const THUNDER_SHOTS = {
  wide: { label: "FULL BAND", pos: [0, 4.9, 10.6], look: [0, 1.5, -0.9], fov: 45 },
  riff: { label: "RIFF GUITAR", pos: [-0.6, 2.5, 4.9], look: at("riff"), fov: 36 },
  lead: { label: "LEAD VOCALS · CHIMERA", pos: [0.2, 1.7, 9.5], look: LEAD, fov: 36 },
  rhythm: { label: "RHYTHM GUITAR", pos: [-4.6, 2.0, 6.6], look: at("rhythm"), fov: 34 },
  bass: { label: "BASS", pos: [4.6, 2.0, 6.6], look: at("cb"), fov: 34 },
  drums: { label: "DRUMS", pos: [0, 3.0, 5.9], look: at("bd", 1.2), fov: 44 },
  gang: { label: "THUNDER! · GANG", pos: [0, 4.7, 0.6], look: GANG, fov: 52 }, // over the drums to the loft
  aside: { label: "ASIDES · CHIMERA", pos: [-1.6, 2.8, 3.3], look: ASIDE, fov: 36 },
  crane: { label: "THUNDERSTRUCK", pos: [0, 7.6, 9.6], look: [0, 1.4, -1.6], fov: 50 },
  pods: { label: "FROM THE PODS", pos: [8.6, 7.4, 11.6], look: [0, 1.5, -1.4], fov: 44 },
  neck: { label: "SEAT CAM" },
  stick: { label: "SNARE CAM" },
  floor: { label: "GLASS FLOOR" },
  fly: { label: "FLY ON THE CHEEK" },
  solo: { label: "GUITAR SOLO", pos: [2.6, 1.6, 5.2], look: at("solo"), fov: 34 },
  outro: { label: "CURTAIN CALL", pos: [0, 4.2, 9.4], look: [0, 1.6, -0.9], fov: 46 },
};
// Bar lines from the drum stem's downbeats (the studio tempo drifts), else the form's tempo.
function barAt(t, score) {
  const d = score.downbeats;
  if (!d?.length) return Math.floor((t - score.barOrigin) / (240 / score.bpm));
  let lo = 0, hi = d.length - 1;
  if (t < d[0]) return -1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (d[mid] <= t) lo = mid; else hi = mid - 1; }
  return lo;
}
function barStart(k, score) {
  const d = score.downbeats;
  return d?.length ? d[Math.max(0, Math.min(d.length - 1, k))] : score.barOrigin + k * 240 / score.bpm;
}
function thunderCameraScore(meta) {
  // The asides come in clusters: one held shot for each cluster, at least two bars long, so the camera never flicks.
  const two = 480 / meta.bpm, asides = [];
  for (const w of meta.lyrics.filter((w) => w.voice === "thunder-aside")) {
    const start = w.t - 0.05, end = Math.max(w.t + Math.max(w.dur, 0.5) + 0.25, start + two), last = asides.at(-1);
    if (last && start - last.end < two) last.end = Math.max(last.end, end);
    else asides.push({ start, end });
  }
  return { bpm: meta.bpm, barOrigin: meta.barOrigin.time, downbeats: meta.downbeats, asides };
}
// Camera set-ups of the record's video (David Mallet, Brixton Academy, 1990): a camera on the guitar's headstock,
// so heavy that the neck drooped, one on a drumstick, and a see-through floor with the duckwalk above it.
// `card` gives a point beside a member's card: along its face, up from its centre, and out in front of it.
const card = (id, along, up, out) => {
  const { x, y, z, face = 0, scale = 1 } = THUNDER_SEATING[id], c = Math.cos(face), s = Math.sin(face);
  return [x + along * c + out * s, y + 0.54 + 0.495 * scale + up, z - along * s + out * c];
};
function mountedShot(id, guitar, into, bars, still) {
  const beat = still ? 0.5 : (into * 4) % 1, sway = still ? 0 : Math.sin((bars + into) * Math.PI);
  if (id === "neck") // down the neck, sagging through each bar and jerked up on its first beat
    return { pos: card(guitar, 1.75, 0.5 - 0.22 * (still ? 0 : into), 0.85), look: card(guitar, -0.35, -0.12, 0), fov: 62, roll: still ? 0 : 0.2 + 0.16 * into + 0.05 * sway };
  if (id === "stick") { // swings down at the snare on every beat and lifts away from it
    const lift = still ? 0.6 : Math.sin(Math.PI * Math.min(1, beat * 1.05)) ** 0.8;
    return { pos: card("snare", 0.5 - 0.2 * lift, 0.55 + 0.75 * lift, 1.5 + 0.55 * lift), look: card("snare", -0.1, -0.15, 0), fov: 60, roll: still ? 0 : -0.1 - 0.16 * lift };
  }
  if (id === "fly") { // sitting on the glass: the screen is the ground. It scuttles between beats and stops on them.
    const { face = 0, scale = 1 } = THUNDER_SEATING[guitar], n = [Math.sin(face), 0, Math.cos(face)];
    const u = (bars % 4 + (still ? 0 : (Math.floor(into * 4) + ease(Math.max(0, beat * 2.5 - 1.5))) / 4)) / 4;
    const twitch = still ? 0 : 0.012 * Math.sin(into * 4 * 2 * Math.PI * 3) * (beat < 0.6 ? 1 : 0);
    // up the plate from below the outlet, the spine rising ahead like a road
    const along = (-0.3 + 0.34 * u + twitch) * scale, up = (-0.86 + 0.22 * u) * scale;
    return { pos: card(guitar, along, up, (0.36 - 0.06 * u) * scale), look: card(guitar, along * 0.4 - 0.02 + 0.05 * sway, up + 0.72 * scale, 0), fov: 66, up: n };
  }
  // the glass floor: from under the stage, shuffling sideways with a hop on each beat
  const hop = still ? 0 : 0.1 * Math.abs(Math.sin(Math.PI * (into * 4)));
  return { pos: card(guitar, 0.45 * sway, -1.55 + hop, 1.15), look: card(guitar, 0.2 * sway, 0.05, 0), fov: 58, roll: 0.09 * sway };
}
const ease = (x) => x * x * (3 - 2 * x);
const mix = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
function thunderCamera(t, section, score, phone, reducedMotion) {
  const bar = barAt(t, score), first = barAt(section.start + 0.05, score), count = bar - first;
  const into = Math.max(0, Math.min(1, (t - barStart(bar, score)) / Math.max(0.5, barStart(bar + 1, score) - barStart(bar, score))));
  const elapsed = Math.max(0, t - section.start), length = Math.max(1, section.end - section.start);
  const inside = (list) => list.some(({ start, end }) => t >= start && t < end);
  const name = section.name;
  // Each shot holds four bars (about seven seconds) and its move runs across the whole hold.
  const HOLD = 4, k = Math.floor(count / HOLD), held = reducedMotion ? 0.5 : ((count % HOLD) + into) / HOLD;
  const pick = (list) => list[k % list.length];
  let id = "wide", pos, look, fov, drift = reducedMotion ? 0 : held;
  if (inside(score.asides)) id = "aside";
  else if (name === "Intro") id = count < 4 ? "neck" : count < 8 ? "riff" : count < 12 ? "floor" : ["fly", "wide", "riff"][Math.floor((count - 12) / HOLD) % 3];
  else if (name === "Thunder!") id = pick(["gang", "stick", "gang", "neck", "gang", "fly", "gang", "floor"]);
  else if (name.startsWith("Verse")) id = pick(["lead", "rhythm", "lead", "neck", "lead", "fly"]);
  else if (name === "Bridge") id = "lead";
  else if (name === "Guitar Solo") id = pick(["solo", "fly", "neck"]);
  else if (name === "It's Alright") id = pick(["stick", "pods", "bass", "rhythm"]);
  else if (name === "Outro") id = "outro";
  else id = pick(["crane", "lead", "floor", "lead", "pods", "lead", "stick", "lead"]); // the choruses
  const shot = THUNDER_SHOTS[id];
  if (id === "neck" || id === "stick" || id === "floor" || id === "fly") {
    const mounted = mountedShot(id, name === "Guitar Solo" ? "solo" : "riff", into, count % HOLD, reducedMotion);
    return { ...mounted, fov: mounted.fov + (phone ? 8 : 0), label: shot.label };
  }
  [pos, look, fov] = [shot.pos, shot.look, shot.fov];
  if (id === "riff" && name === "Intro") {
    // One continuous push from the room to Angus's part across the riff intro.
    const u = reducedMotion ? 1 : ease(Math.min(1, elapsed / length));
    pos = mix([-5.2, 3.6, 11.5], [-0.7, 1.9, 4.0], u); // ends in front of the lead singers
    fov = 40 - 6 * u;
  } else if (id === "solo") {
    // The solo sweeps round the front of the lead guitar's card, from the stage's centre line out to
    // its right, rising and falling once over the section.
    const u = reducedMotion ? 0.5 : elapsed / length, a = -0.5 + 1.3 * u, [cx, , cz] = at("solo");
    pos = [cx + 3.4 * Math.sin(a), 2.1 + 0.6 * Math.sin(Math.PI * u), cz + 3.4 * Math.cos(a)];
  } else if (id === "crane") {
    const u = ease(held);
    pos = [-4 + 8 * u, 7.6 - 0.8 * u, 9.6];
    drift = 0;
  } else if (id === "outro") {
    const u = reducedMotion ? 1 : ease(Math.min(1, elapsed / length));
    pos = [pos[0], pos[1] + 2.4 * u, pos[2] + 4 * u];
    drift = 0;
  }
  const push = id === "gang" || id === "lead" || id === "aside" ? 0.45 : 0.3;
  const broad = id === "wide" || id === "pods" || id === "crane" || id === "outro" || id === "gang" || id === "drums" || id === "lead";
  return {
    pos: [pos[0], pos[1], pos[2] - push * drift],
    look,
    fov: fov + (phone && broad ? 10 : 0),
    label: shot.label,
  };
}

// the CHIMERA guests: on the loft's front lip, a step in front of the fart choir and in its gaps
export const GUEST_SEATS = [-28.7, -14.3, 14.3, 28.7].map((deg) => { const a = (deg * Math.PI) / 180, r = 11.35; return { x: r * Math.sin(a), y: 2.82, z: ARC_Z - r * Math.cos(a), face: -a }; });
export function riserHeight(x, z) {
  const r = Math.hypot(x, ARC_Z - z), ang = Math.atan2(ARC_Z - z, x);
  if (ang < 0.08 * Math.PI || ang > 0.92 * Math.PI) return 0;
  for (const t of TIERS) if (t.h && r >= t.r0 - 0.03 && r <= t.r1 + 0.03) return t.h + 0.03;
  return 0;
}

// the bubbly members sit in a bathtub (the clarinet's voice is set on bathwater; the others are the wettest voices)
export const BATH = ["cl", "cym", "vc", "vla", "picc"];


export function getLayout(id) {
  if (id === "cant-flush-this") return { seating: FLUSH_SEATING, bath: ["cb"], camera: "band", guestSeats: FLUSH_GUEST_SEATS, shot: flushCamera, cameraScore: flushCameraScore };
  if (id === "thunderstruck") return { seating: THUNDER_SEATING, bath: ["cym"], performers: true, camera: "band", guestSeats: THUNDER_GUEST_SEATS, shot: thunderCamera, cameraScore: thunderCameraScore };
  return { seating: SEATING, bath: BATH, camera: "orchestra" };
}
