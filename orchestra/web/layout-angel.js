import { angelHit, createAngelStage } from "./stage-angel.js";
import { createAngelInstrument } from "./rig/angel.js";

const SHOTS = {
  arena: { label: "CATHEDRAL · WIDE", pos: [-0.6, 6.8, 15.8], look: [0, 4.5, -4.3], fov: 44 },
  strings: { label: "STRINGS", pos: [-2.5, 2.15, 7.0], look: [-0.8, 1.1, 1.9], fov: 43 },
  winds: { label: "WOODWINDS", pos: [1.4, 3.65, 5.7], look: [0.7, 1.8, -0.6], fov: 39 },
  drums: { label: "PERCUSSION", pos: [-6.6, 4.65, 1.1], look: [-3.2, 2.2, -2.6], fov: 44 },
  brass: { label: "BRASS", pos: [6.8, 4.55, 2.2], look: [4.0, 2.35, -2.15], fov: 40 },
  choir: { label: "CHOIR LOFT", pos: [0.8, 5.75, 1.65], look: [0, 4.18, -7.55], fov: 39 },
  cantor: { label: "CHIMERA · CHOIR", pos: [-2.55, 4.65, -1.15], look: [-2.75, 4.1, -6.75], fov: 40 },
};
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
const mix = (a, b, u) => a.map((x, i) => x + (b[i] - x) * u);


function angelCameraScore(meta) {
  return { hold: 4 * 240 / meta.bpm, hits: meta.sephirothHits ?? [] };
}

function angelCamera(t, section, { hold, hits }, phone, reducedMotion) {
  const { name, start, end } = section;
  let sequence = ["arena"];
  if (/^Intro march/.test(name)) sequence = ["drums", "strings", "brass", "drums", "winds"];
  if (/^Prelude/.test(name)) sequence = ["strings", "winds"];
  if (/^Battle/.test(name)) sequence = ["brass", "drums", "strings", "winds", "arena"];
  if (/^Chorus|^Outro/.test(name)) sequence = ["choir", "arena"];
  if (/^Sors|^Veni|^Gloriosa/.test(name)) sequence = ["cantor", "choir"];
  // Spread the holds evenly so an incomplete block at the end cannot turn into a short cut.
  const count = Math.max(1, Math.floor((end - start + 0.001) / hold));
  const into = clamp01((t - start) / (end - start)) * count;
  const block = Math.min(count - 1, Math.floor(into));
  const shot = SHOTS[sequence[block % sequence.length]];
  const drift = reducedMotion ? 0 : smooth(into - block);
  const surge = reducedMotion ? 0 : angelHit(t, hits, 0.46, 2.15);
  const [x, y, z] = shot.pos;
  // Wide shots still pull back on the chant. Stay below the upper masonry so that the stage remains readable.
  const pos = mix([x + 0.72 * drift, y + 0.18 * drift, z - 0.4 * drift], [0, 7.5, 19.0], surge);
  return {
    pos,
    look: mix(shot.look, [0, 4.35, -4.2], surge),
    fov: shot.fov + (45 - shot.fov) * surge + (phone ? 10 : 0),
    label: shot.label,
  };
}

export function angelLayout(seating, guestSeats) {
  return {
    seating, guestSeats, bath: [], performers: true, camera: "band",
    shot: angelCamera, cameraScore: angelCameraScore,
    scenery: createAngelStage, instrument: createAngelInstrument,
  };
}
