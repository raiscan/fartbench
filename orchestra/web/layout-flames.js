// The two lead valves have a dragon each. All movement, including flight, is on
// the audio clock. No timers or simulation history are needed for a cold seek.
import { lastAt, lerp, ramp } from "./rig/performer.js";
import { fingering, guitars } from "./flames/fingering.js";

const seat = (x, y, z, face = 0, scale = 1) => ({ x, y, z, face, scale });
const SEATS = {
  ember: seat(-2.2, 0, 1.62, 0.18, 1.06),
  frost: seat(2.2, 0, 1.62, -0.18, 1.06),
  rhythm: seat(-4.16, 0, -0.18, 0.44),
  cb: seat(4.16, 0, -0.18, -0.44),
  pno: seat(-3.08, 0.59, -2.48, 0.24),
  cantus: seat(3.08, 0.59, -2.48, -0.24),
  snare: seat(-1.68, 1.18, -3.6, 0.16),
  bd: seat(0, 1.18, -3.6),
  cym: seat(1.68, 1.18, -3.6, -0.16),
  brand: seat(-6.12, 0.24, -0.21, 0.56),
  rime: seat(6.12, 0.24, -0.21, -0.56),
  horn: seat(-7.88, 0.24, -0.74, 0.52),
  clarion: seat(7.88, 0.24, -0.74, -0.52),
  glass: seat(-7.22, 1.02, -2.51, 0.41),
  organ: seat(7.22, 1.02, -2.51, -0.41),
  shriek: seat(-8.94, 1.54, -3.3, 0.52),
  howl: seat(8.94, 1.54, -3.3, -0.52),
};
const SINGERS = [
  seat(0, 0, 2.08, 0, 1.04),
  seat(-0.74, 0.59, -0.78, 0.11),
  seat(0.74, 0.59, -0.78, -0.11),
  seat(-2.21, 0.59, -0.95, 0.21),
  seat(2.21, 0.59, -0.95, -0.21),
  seat(-5.54, 1.02, -2.31, 0.36),
  seat(5.54, 1.02, -2.31, -0.36),
];
export const marks = [...Object.values(SEATS), ...SINGERS];

// Shot changes on bar lines. The first section is the two-bar count in. The
// two Grinding Scales passages are at 170 BPM, so a seconds-based edit drifts.
const CUTS = [
  "throne",
  "ember forge twin ascent",
  "chase vent",
  "frost throne",
  "voice rhythm trio aria",
  "bass voice",
  "trio flight",
  "ascent voice twin choir",
  "corona aria gallery clash",
  "twin ember sky frost",
  "aria forge",
  "rime voice",
  "trio sky",
  "voice drums",
  "ascent howl",
  "throne choir voice clash",
  "frost twin chase vent",
  "choir moon keys ascent",
  "ember strings",
  "drums ember",
  "frost strings",
  "brand frost",
  "moon ascent",
  "ember flame strings shriek",
  "frost ice",
  "ember flame twin",
  "reverse",
  "twin clash orbit corona",
  "aria choir trio arrival",
  "corona aria choir clash",
  "frostFlyby flyover emberFlyby throne",
  "snare twin",
  "strings finale",
];

export function flamesTransport({ beats }, t) {
  const i = Math.min(beats.length - 2, Math.max(0, lastAt(beats, t)));
  const dt = beats[i + 1] - beats[i];
  const beat = i + (t - beats[i]) / dt;
  return { beat, bar: 1 + beat / 4, bpm: Math.round(60 / dt) };
}

export function flamesScore(meta) {
  const cuts = [],
    starts = meta.sections.map((s) => s.start);
  const blasts = [];
  meta.sections.forEach(({ start, end }, section) => {
    const first = lastAt(meta.downbeats, start + 0.01);
    const shots = CUTS[section].split(" ");
    shots.forEach((id, j) => {
      const at = meta.downbeats[first + j * 4];
      if (at == null || at >= end) return;
      cuts.push({ at, id });
      if (["throne", "clash", "corona", "ascent", "flame", "ice", "finale"].includes(id)) {
        const side = id === "flame" ? -1 : id === "ice" ? 1 : 0;
        blasts.push({ at, end: Math.min(end, at + (id === "throne" ? 1.7 : 3.4)), side });
      }
    });
  });
  const onsets = (id) => meta.noteSpans[id].filter((_, i) => !(i % 2));
  return {
    starts,
    cuts,
    times: cuts.map((s) => s.at),
    duration: meta.duration,
    beats: meta.beats,
    blasts,
    flyIn: cuts.find((cut) => cut.id === "arrival").at,
    flybys: ["emberFlyby", "frostFlyby"].map((name) => {
      const i = cuts.findIndex((cut) => cut.id === name);
      return [cuts[i].at, cuts[i + 1].at];
    }),
    kick: onsets("bd"),
    snare: onsets("snare"),
    ember: onsets("ember"),
    frost: onsets("frost"),
    pno: onsets("pno"),
    pitches: meta.pitches,
    fretting: Object.fromEntries(Object.keys(guitars).map((id) => [id, fingering(meta, id)])),
  };
}

const windowAt = (t, a, b, fade) => ramp(a - fade, a + fade, t) * (1 - ramp(b - fade, b + fade, t));

export function showAt(t, score, reduced = false) {
  const s = score.starts,
    section = Math.max(0, lastAt(s, t));
  const span = (a, b, fade = 1) => windowAt(t, s[a], s[b] ?? score.duration + 3, fade);
  const { beat } = flamesTransport(score, t);
  const pulse = (hits) => (reduced ? 0 : Math.exp(-15 * (t - (hits[lastAt(hits, t)] ?? -10))));
  const kick = pulse(score.kick),
    snare = pulse(score.snare);
  const cold = Math.max(span(4, 6), span(12, 14), span(17, 18), span(20, 21), span(24, 25), span(28, 29));
  const eclipse = Math.max(span(9, 10), span(16, 18), span(22, 28), span(30, 32));
  const chorus = Math.max(span(8, 9), span(15, 16), span(29, 30));
  const solo = span(18, 28);
  const finale = ramp(s[31], s[32], t),
    lastHit = score.ember.at(-1);
  const impact = ramp(lastHit - 0.12, lastHit + 0.16, t) * (1 - ramp(lastHit + 0.65, lastHit + 2.75, t));
  const jets = [0, 0];
  for (const b of score.blasts) {
    if (t < b.at - 0.32 || t > b.end + 0.32) continue;
    const amount = windowAt(t, b.at, b.end, 0.32);
    if (b.side <= 0) jets[0] = amount;
    if (b.side >= 0) jets[1] = amount;
  }
  if (t < 1) jets.fill(1);
  if (impact) jets.fill(impact);
  // The organ pipes carry the early fire cues. Four bars before the final
  // chorus the camera pulls out for the dragons' first descent. A reduced
  // motion performance cuts directly to their hovering pose on the chorus.
  const arrival = reduced ? Number(t >= s[29]) : ramp(score.flyIn, s[29], t);
  const flight = reduced ? 0 : Math.max(1 - arrival, span(30, 31, 1.7));
  const rush = score.flybys.map(([a, b]) => (reduced ? 0 : windowAt(t, a + 0.4, b - 0.64, 1.02)));
  const pressure = [pulse(score.ember), pulse(score.frost)];
  const flourish = reduced ? 0 : Math.max(span(1, 3), span(9, 10), span(16, 28), span(30, 33));
  const afterburner = reduced ? 0 : span(26, 27, 0.17);
  return {
    t,
    beat,
    section,
    cold,
    eclipse,
    chorus,
    solo,
    finale,
    kick,
    snare,
    flight,
    impact,
    jets,
    crossing: [0, lerp(5.72, 8.73, arrival), -3.58],
    arrival,
    reduced,
    rush,
    pressure,
    flourish,
    afterburner,
  };
}

// Local +Z is the direction of the dragon's muzzle. Its shoulder is the pivot
// of the wing stroke. In flight the dragons bank in opposite phases.
export function dragonAt(side, show) {
  const { t, beat, reduced, jets, flight, arrival } = show;
  const index = side < 0 ? 0 : 1;
  const fire = jets[index],
    rush = show.rush[index];
  const phase = reduced ? 0.6 : t * 0.92 + side * 0.84;
  // Enter from high on the wings. Keep the toes and the low point of the
  // tail above the tallest organ pipe, even when banking on a downstroke.
  const entry = 1 - arrival;
  const bank = flight * (1 - fire);
  const x = side * (5.52 + 5.8 * entry + bank * (0.48 + 0.64 * Math.cos(phase)) - 1.32 * rush);
  const y = 7.42 + 0.18 * Math.cos(phase) + 9.1 * entry + 0.83 * bank + 0.92 * rush;
  const z = -3.06 + 0.2 * Math.sin(phase) + bank * (0.94 + 0.65 * Math.cos(phase)) + 3.1 * rush;
  const yaw = -side * (1.18 + 0.28 * fire + 0.09 * Math.cos(phase) - 0.38 * bank - 0.22 * rush);
  const roll = side * (0.055 * Math.sin(phase) + bank * 0.19 * Math.sin(phase * 0.8));
  const flap = reduced ? 0.26 : Math.sin((beat * Math.PI) / 4 + side * 0.42);
  return { pos: [x, y, z], yaw, roll, phase, flap, fire };
}

const mix = (a, b, u) => a.map((v, i) => lerp(v, b[i], u));
function shot(t, _section, score, _phone, reduced, aspect = 16 / 9) {
  const i = Math.max(0, lastAt(score.times, t)),
    { id, at } = score.cuts[i];
  const end = score.times[i + 1] ?? score.duration;
  const u = reduced ? 0.5 : ramp(at, end, t),
    arc = 2 * u - 1;
  const show = showAt(t, score, reduced);
  const side = id === "frost" || id === "ice" || id === "bass" ? 1 : -1;
  let pos,
    look,
    label,
    fov = 41,
    roll = 0;
  switch (id) {
    case "ember":
    case "frost":
    case "rhythm":
    case "brand":
    case "rime":
    case "bass": {
      const s = SEATS[id === "bass" ? "cb" : id];
      const wing = Math.abs(s.x) > 5;
      pos = [
        s.x + (wing ? Math.sign(s.x) * (0.34 - 2.74 * u) : side * (1.65 - 2.5 * u)),
        s.y + 1.38 + 0.8 * u,
        s.z + 4.55 - 0.48 * u,
      ];
      look = [s.x, s.y + 1.14, s.z];
      fov = 38;
      label = {
        ember: "EMBER · LEAD",
        frost: "FROST · LEAD",
        rhythm: "RHYTHM",
        bass: "BASS",
        brand: "BRAND · COUNTERLEAD",
        rime: "RIME · RHYTHM",
      }[id];
      break;
    }
    case "shriek":
    case "howl": {
      const s = id === "shriek" ? -1 : 1;
      pos = [s * (6.64 + 1.31 * u), 2.85 + 1.27 * u, 5.24 - 3.19 * u];
      look = [s * (7.09 + 1.91 * u), 1.96 + 1.31 * u, -1.74 - 1.47 * u];
      fov = 43;
      roll = 0.08 * s * arc;
      label = id === "shriek" ? "SHRIEK · PINCH HARMONICS" : "HOWL · WHAMMY BAR";
      break;
    }
    case "gallery":
      pos = [10.15 - 3.65 * u, 2.07 + 1.96 * u, 6.8];
      look = [5.67 + 0.95 * u, 1.79, -1.36];
      fov = 40;
      label = "FROST GALLERY";
      break;
    case "strings": {
      const sign = show.section === 20 ? 1 : -1;
      pos = [sign * (3.13 - 1.46 * u), 1.12 + 0.62 * u, 4.18 + 0.46 * u];
      look = [sign * 2.18, 1.09, 1.65];
      fov = 26;
      label = "FRET CAM";
      roll = -0.11 * arc * sign;
      break;
    }
    case "vent": {
      const s = show.section === 2 ? -1 : 1;
      pos = [s * (2.8 - 1.25 * u), 1.58 - 0.43 * u, -0.61 - 0.32 * u];
      look = [s * 2.2, 0.96, 1.62];
      fov = 40;
      label = "VALVE CAM";
      break;
    }
    case "reverse":
      pos = [-3.6 + 3.02 * u, 1.0 + 0.36 * u, 5.33 + 1.8 * u];
      look = [-2.16, 1.02, 1.65];
      fov = 37;
      label = "AFTERBURNER";
      break;
    case "aria": {
      const sign = show.section % 2 ? 1 : -1;
      pos = [sign * (1.64 - 2.35 * u), 1.79 + 0.26 * u, 5.68 - 0.44 * u];
      look = [0, 1.31, 2.09];
      fov = 25;
      label = "CHIMERA · LEAD";
      break;
    }
    case "voice":
      pos = [1.8 * arc, 1.7 + 0.52 * u, 6.92 - 0.85 * u];
      look = [0, 1.38, 2.07];
      fov = 36;
      label = "LEAD · CHIMERA";
      break;
    case "trio":
      pos = [2.3 * arc, 1.9 + 0.6 * u, 8.2 - 0.66 * u];
      look = [0, 1.67, 0.22];
      label = "THE HARMONY";
      break;
    case "choir":
      pos = [3.65 - 7.3 * u, 3.7 - 0.7 * u, 10.44];
      look = [0, 1.77, 0.28];
      if (show.arrival) {
        pos = mix([2.1, 3.34, 12.9], [0, 3.57, 15.26], u);
        look = [0, 4.41, -1.21];
        fov = 49 - 2 * u;
      }
      label = "CHIMERA · SEVEN VOICES";
      break;
    case "keys":
      pos = [-5.37 + 1.74 * u, 3.13 + 0.36 * u, 1.54];
      look = [-2.8, 1.56, -1.36];
      label = "CRYSTAL KEYS";
      break;
    case "drums":
      pos = [-1.9 + 3.8 * u, 3.69 + 0.7 * u, 1.7];
      look = [0, 2.02, -3.25];
      fov = 44;
      label = "DOUBLE KICK";
      break;
    case "snare":
      pos = [-3.7 + 2.6 * u, 3.65 + 0.8 * u, -0.46 - 0.32 * u];
      look = [-1.65, 2.07, -3.15];
      fov = 39;
      label = "SNARE ROLL";
      break;
    case "flame":
    case "ice": {
      // Looking along the neck from below keeps the picking hand, the
      // player and the matching bank of lit pipes in the same shot.
      pos = [side * (4.72 - 3.92 * u), 0.73 + 0.56 * u, 4.51 + 0.44 * u];
      look = [side * 2.22, 1.18, 1.67];
      fov = 34;
      roll = side * 0.095 * arc;
      label = side < 0 ? "EMBER · SOLO" : "FROST · SOLO";
      break;
    }
    case "chase":
    case "flight":
      pos = [-7.15 + 3.6 * u, 5.5 + 0.82 * u, 11.76];
      look = [0, 2.9, -0.62];
      fov = 47;
      roll = 0.08 * arc;
      label = "THE GALLERIES";
      break;
    case "emberFlyby":
    case "frostFlyby": {
      const s = id === "emberFlyby" ? -1 : 1;
      const [x, y, z] = dragonAt(s, show).pos;
      pos = [x - s * (1.84 + 2.71 * u), y + 0.5 + 2.05 * u, z + 7.91];
      look = [x * 0.64, y + 0.87, z + 1.45];
      fov = 46;
      roll = -s * 0.14 * arc;
      label = s < 0 ? "EMBER · ON THE WING" : "FROST · ON THE WING";
      break;
    }
    case "flyover":
      pos = [3.78 * arc, 14.6 - 1.9 * u, 13.12];
      look = [0, 3.64, -1.7];
      fov = 53;
      roll = 0.12 * arc;
      label = "RAMPAGING DRAGONS";
      break;
    case "orbit":
      pos = [10.8 * Math.sin(arc * 0.91), 3.89 + u, 10.8 * Math.cos(arc * 0.91)];
      look = [0, 1.92, 0.4];
      fov = 47;
      label = "TWIN SOLO";
      break;
    case "sky":
      pos = [3.24 * arc, 12.8 - 2.8 * u, 6.75 + 1.2 * u];
      look = [0, 0.6, -0.86];
      fov = 50;
      roll = 0.16 * arc;
      label = "SKY CAM";
      break;
    case "forge":
      pos = [5.28 + 1.38 * u, 0.91 + 1.6 * u, 7.78];
      look = [-0.36, 2.05, 0.4];
      fov = 48;
      label = "THE FORGE";
      break;
    case "twin":
    case "stage":
      pos = [1.82 * arc, show.arrival ? 3.66 - 0.9 * u : 1.25 + 0.77 * u, 9.37 - 0.77 * u];
      look = [0, 1.95, 0.72];
      fov = 43;
      label = "TWIN LEADS";
      break;
    case "moon":
      pos = [-2.3 * arc, 2.56 + u, 12.25 - 0.45 * u];
      look = [0, 3.28, -2];
      fov = 46;
      label = "ECLIPSE";
      break;
    case "arrival":
      pos = mix([0, 1.52, 9.93], [0, 4.26, 16.7], u);
      look = [0, 2.04 + 2.31 * u, -1.26];
      fov = 44 + 3 * u;
      label = "HERE WE STAND";
      break;
    case "ascent":
      pos = mix([-1.37, 1.52, 9.93], [1.45, 6.77, 16.15], u);
      look = [0, 2.12 + 0.63 * u, -0.6];
      fov = 45;
      label = "LIFTOFF";
      break;
    case "clash":
    case "corona":
    case "throne":
    case "finale": {
      const final = id === "finale",
        push = id === "clash" ? 1 - u : u;
      if (show.arrival && id === "clash") {
        pos = [2.18 * arc, 7.38 + 1.22 * u, 6.63 + 1.86 * u];
        look = [0, 8.13, -2.75];
        fov = 41;
      } else if (show.arrival) {
        pos = final ? mix([0, 2.48, 12.34], [0, 5.9, 19.1], u) : [1.82 * arc, 4.14 - 0.88 * push, 16.2 - 1.82 * push];
        look = [0, 4.37, -1.26];
        fov = 47;
      } else {
        pos = [1.82 * arc, 3.86 - 0.88 * push, 13.34 - 1.65 * push];
        look = [0, 2.54, -1.26];
        fov = 43;
      }
      label = { clash: "CROSSFIRE", corona: "THROUGH THE FIRE", throne: "DRAGONFORCE", finale: "YOU ROCK!" }[id];
      break;
    }
    default:
      throw new Error("Unknown camera cue " + id);
  }
  const stretch = Math.max(1, (aspect < 1 ? 1.34 : 1.57) / aspect);
  return {
    pos,
    look,
    fov: (360 / Math.PI) * Math.atan(Math.tan((fov * Math.PI) / 360) * stretch),
    roll: reduced ? 0 : roll,
    label,
  };
}

export function flamesLayout() {
  return {
    seating: SEATS,
    guestSeats: SINGERS,
    bath: [],
    performers: true,
    camera: "band",
    replaceArchitecture: true,
    transport: flamesTransport,
    shot,
    cameraScore: flamesScore,
    gasGain: 0.76,
    gasTint: [0.93, 0.63, 0.32],
    loadAssets: () => import("./stage-flames.js"),
  };
}
