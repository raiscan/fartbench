// Seating for the Shrillfarttonic Orcharsetra stage, generated on the riser arcs (shared by stage.js and the clipping check).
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
export const SEATING = {};
for (const row of ROWS) {
  const n = row.ids.length;
  row.ids.forEach((id, i) => {
    const deg = row.angles ? row.angles[i] : (i - (n - 1) / 2) * row.step; // 0 = straight ahead, negative = left
    const a = (deg * Math.PI) / 180;
    SEATING[id] = { x: row.r * Math.sin(a), y: TIERS[row.tier].h + (row.tier ? 0.0 : 0), z: ARC_Z - row.r * Math.cos(a), scale: row.scale, face: -a };
  });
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
