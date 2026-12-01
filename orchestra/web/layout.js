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
    return [id, { x: row.r * Math.sin(a), y: TIERS[row.tier].h, z: ARC_Z - row.r * Math.cos(a), scale: row.scale, face: -a }];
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
  return id === "cant-flush-this"
    ? { seating: FLUSH_SEATING, bath: ["cb"], camera: "band", guestSeats: FLUSH_GUEST_SEATS }
    : { seating: SEATING, bath: BATH, camera: "orchestra" };
}
