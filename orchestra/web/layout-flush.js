import { FLUSH_DANCERS, flushDanceAt, flushDancePose, flushBridgePose } from "./rig/flush-dance.js";
import { performerScore, lastAt, ramp } from "./rig/performer.js";
import { createFlushStage } from "./stage-flush.js";
import { createAngelInstrument } from "./rig/angel.js";

const seat = (x, y, z, face = 0, scale = 1) => ({ x, y, z, face, scale });
const SEATS = {
  pno: seat(-3.85, 0.34, -0.55, 0.36),
  rap: seat(3.3, 0.34, -0.55, -0.14),
  cb: seat(5.25, 0.34, -1.65, -0.3),
  cym: seat(-4.25, 0.76, -2.65, 0.25),
  bd: seat(-2.55, 0.76, -2.65),
  snare: seat(-0.95, 0.76, -2.65),
  alto: seat(2.25, 0.76, -2.65, -0.2),
  sop: seat(3.9, 0.76, -2.65, -0.3),
};
const BRIDGE = seat(0, 1.43, -4.25, 0, 1.1);
const SHOTS = {
  wide: { label: "FULL BAND", pos: [0, 4.25, 11.7], look: [0, 1.65, -0.7], fov: 42 },
  keys: { label: "SYNTH RIFF", pos: [-5.7, 2.6, 4.55], look: [-3.55, 1.2, -0.95], fov: 38 },
  lead: { label: "RAP LEAD", pos: [0, 2.25, 7.65], look: [0, 1.05, 2.35], fov: 37 },
  calls: { label: "CALL AND RESPONSE", pos: [-2.4, 2.8, 8.7], look: [0, 1.1, 1.65], fov: 39 },
  bridge: { label: "ANGELIC BRIDGE", pos: [0.58, 3.45, 0.7], look: [0, 2.58, -4.3], fov: 36 },
  break: { label: "PLUMBER TIME", pos: [1.45, 2.2, 8.9], look: [0, 1.15, 1.9], fov: 40 },
};

function flushScore(meta) {
  const { duration, downbeats } = performerScore(meta, "flush-lead");
  const startOf = (name) => meta.sections.find((s) => s.name === name)?.start ?? duration;
  const bridge = meta.sections.find((s) => s.name === "Angelic Bridge");
  const breaks = [...new Set(meta.lyrics.filter((w) => /^\(?stop[.,]/i.test(w.line)).map((w) => w.phrase))]
    .flatMap((phrase) => {
      const words = meta.lyrics.filter((w) => w.phrase === phrase);
      return words.length >= 2 ? [{ start: words[0].t, cut: words[1].t }] : [];
    });
  const hold = 4 * 240 / meta.bpm;
  const shots = [
    [0, "keys"], [hold, "calls"], [startOf("Verse 1"), "lead"],
    ...meta.sections.filter((s) => s.name === "Chorus").flatMap(({ start, end }) => [
      [Math.min(start, end - hold), "wide"],
      ...(end === bridge?.start ? [] : [[end, "lead"]]),
    ]),
    [startOf("Verse 2") + 2 * hold, "calls"],
    [startOf("Angelic Bridge"), "bridge"], [breaks.at(-1)?.start ?? startOf("Plumber Time"), "break"],
    [Math.max(startOf("Verse"), (breaks.at(-1)?.start ?? startOf("Plumber Time")) + hold), "lead"],
    [startOf("Outro"), "wide"],
  ].sort(([a], [b]) => a - b).reduce((list, [at, id]) => {
    const prev = list.at(-1);
    if ((!prev || (at >= prev.at + hold - 1e-6 && prev.id !== id)) && at <= duration - hold) list.push({ at, id });
    return list;
  }, []);
  return { duration, downbeats, bridge, breaks, shots };
}

function flushCamera(t, _section, score, _phone, reduced, aspect = 16 / 9) {
  const i = Math.max(0, lastAt(score.shots.map((cue) => cue.at), t));
  const { at, id } = score.shots[i], shot = SHOTS[id];
  const drift = reduced ? 0 : ramp(at, score.shots[i + 1]?.at ?? score.duration, t);
  const lead = id === "lead" ? flushDanceAt("flush-lead", t, score, reduced).x : 0;
  const [x, y, z] = shot.pos, [lx, ly, lz] = shot.look;
  // Preserve the horizontal framing down to the narrow stage viewport.
  const fov = 2 * Math.atan(Math.tan(shot.fov * Math.PI / 360) * Math.max(1, 1.62 / aspect)) * 180 / Math.PI;
  return {
    pos: [x + lead * 0.7 + 0.65 * drift, y + 0.18 * drift, z - 0.45 * drift],
    look: [lx + lead, ly, lz], fov, label: shot.label,
  };
}

export function flushLayout() {
  return {
    seating: SEATS, guestSeats: [FLUSH_DANCERS["flush-lead"], FLUSH_DANCERS["flush-calls"], BRIDGE],
    bath: ["cb"], performers: true, camera: "band", replaceArchitecture: true,
    shot: flushCamera, cameraScore: flushScore, scenery: createFlushStage,
    instrument: (THREE, id, role, rig) => role === "keys" || role === "winds" ? createAngelInstrument(THREE, id === "sop" ? "tpt" : id, role, rig) : null,
    dancerSeats: Object.entries(FLUSH_DANCERS).slice(2),
    poseOf: (id) => id === "flush-bridge" ? flushBridgePose : Object.hasOwn(FLUSH_DANCERS, id) ? flushDancePose : null,
    gasTint: [0.68, 0.88, 0.94], gasGain: 0.68,
  };
}
