import { blockAt, cast, compilePlay, playAt, ramAt, seat, transport } from "./yodel/play.js";
import { lastAt, lerp, ramp } from "./rig/performer.js";

export const seating = {
  yodel: seat(5.77, 0.45, -0.2, -0.49, 1.03),
  reese: seat(6.95, 1, -1.58, -0.71),
  sub: seat(6.08, 1.44, -3.03, -0.43),
  bd: seat(0, 2.62, -3.29),
  snare: seat(-1.32, 2.62, -3.36, 0.17),
  cym: seat(1.32, 2.62, -3.36, -0.17),
  sop: seat(-5.77, 0.45, -0.2, 0.49),
  alto: seat(-6.95, 1, -1.58, 0.71),
  ten: seat(-6.08, 1.44, -3.03, 0.43),
};

// Each numbered cue is the first word of a phrase. A few cuts fall on a
// particular attack or reaction inside it. The reply often overlaps the lead.
const edit = [
  [0, "overture"],
  [2.32, "choir"],
  [1, "lead"],
  [6.34, "chimney"],
  [2, "landing"],
  [3, "santa"],
  [13.41, "puzzled"],
  [4, "choir"],
  [16.58, "clock"],
  [5, "lead"],
  [6, "sack"],
  [7, "gifts"],
  [8, "heist"],
  [9, "dimm"],
  [10, "santa"],
  [11, "table"],
  [38.72, "receipt"],
  [13, "scale"],
  [14, "post"],
  [15, "desktop"],
  [16, "plea"],
  [17, "crescendo"],
  [52.94, "launch"],
  [54.32, "choir"],
  [18, "duo"],
  [19, "ram"],
  [20, "solo"],
  [21, "box"],
  [22, "sack"],
  [23, "sweep"],
  [24, "valve"],
  [25, "bass"],
  [26, "beatbox"],
  [27, "drums"],
  [29, "call"],
  [31, "valves"],
  [32, "hoof"],
  [33, "chase"],
  [34, "drums"],
  [35, "arc"],
  [36, "raid"],
  [37, "santa"],
  [38, "raid"],
  [39, "chair"],
  [40, "flue"],
  [41, "gran"],
  [42, "offer"],
  [43, "gran"],
  [44, "organ"],
  [45, "racks"],
  [46, "prayer"],
  [47, "browser"],
  [130.21, "rise"],
  [48, "reprise"],
  [49, "standoff"],
  [50, "solo"],
  [51, "ram"],
  [52, "box"],
  [53, "choir"],
  [54, "flyby"],
  [55, "valve"],
  [56, "snow"],
  [57, "queue"],
  [58, "counter"],
  [59, "gran"],
  [60, "fountain"],
  [62, "deluge"],
  [63, "zoom"],
  [175.352, "restore"],
  [64, "triumph"],
  [65, "gran"],
  [66, "duet"],
  [67, "desktop"],
  [187.27, "choir"],
  [68, "box"],
  [69, "ram"],
  [70, "victory"],
  [71, "sock"],
  [199.57, "curtain"],
  [72, "bass"],
  [203.45, "ring"],
  [207.49, "phone"],
  [210.11, "puzzled"],
];

export function yodelScore(meta) {
  const score = compilePlay(meta);
  score.cuts = edit.map(([cue, id]) => ({ id, at: cue === 0 ? 0 : Number.isInteger(cue) ? score.phrases[cue] : cue }));
  score.times = score.cuts.map((c) => c.at);
  return score;
}

const mix = (a, b, f) => a.map((x, i) => lerp(x, b[i], f));
const plus = (a, b) => a.map((x, i) => x + b[i]);

export function shot(t, section, score, _phone, reduced, aspect = 16 / 9) {
  const i = Math.max(0, lastAt(score.times, t)),
    { id, at } = score.cuts[i];
  const u = reduced ? 0.5 : ramp(at, score.times[i + 1] ?? score.duration, t),
    a = 2 * u - 1;
  const show = playAt(score, t, reduced),
    ram = ramAt(show);
  const side = i % 2 ? 1 : -1;
  let pos,
    look,
    roll = 0,
    fov = 36,
    label;
  function dolly(caption, focus, start, end, angle = 36, tilt = 0) {
    label = caption;
    look = focus;
    pos = mix(start, end, u);
    fov = angle;
    roll = tilt;
  }
  function follow(actor, caption, h, dist, arc, angle = 33, offset = 0, tilt = 0) {
    const b = blockAt("yodel-" + actor, t);
    const bearing = offset + a * arc,
      d = dist * (1 - 0.111 * u);
    const from = [b.x + Math.sin(bearing) * d, h + b.y + 0.22 - 0.37 * u, b.z + Math.cos(bearing) * d];
    dolly(caption, [b.x, b.y + h, b.z], from, from, angle, tilt);
  }
  switch (id) {
    case "overture":
      dolly("CHRISTMAS EVE", [0, 2.7 + u * 0.32, -1.4], [-4.1, 6.9, 19.7], [0.34, 3.45, 14.1], 41, -0.035 * (1 - u));
      break;
    case "clock":
      dolly("THE MUSIC BOX", [0, 5.99, -4.44], [1.8, 5.2, 0.34], [-0.37, 6.3, -1.73], 34);
      break;
    case "choir":
    case "snow":
    case "prayer":
      dolly(
        id === "snow" ? "DEAR SANTA" : id === "prayer" ? "SILENT NIGHT" : "THE CAROLLERS",
        [-2.66, 1.91, -1.26],
        [-2.58 + side * 0.54, 2.13, 1.07],
        [-2.76 - side * 0.43, 1.85, 0.94],
        49,
      );
      break;
    case "chimney":
    case "landing":
    case "flue":
      dolly(
        id === "flue" ? "HALFWAY UP" : "DOWN THE FLUE",
        [0, id === "chimney" ? 1.21 : 1.18, id === "chimney" ? -2.63 : -1.72],
        id === "flue" ? [1.38, 1.37, 2.38] : [0.85, 1.32, 1.22],
        id === "chimney" ? [0.16, 1.31, 1.86] : [0.81, 1.44, 3.19],
        49,
        0.024 * a,
      );
      break;
    case "crescendo":
      follow("lead", "YO-DE-LAY-EE", 1.79, 2.18, 0.35, 37, -0.07, 0.054 * a);
      break;
    case "lead":
    case "post":
    case "plea":
    case "solo":
      follow(
        "lead",
        id === "post" ? "BY MAIL" : id === "plea" ? "BRING IT BACK" : "ALPINE SOLO",
        1.56,
        3.4,
        side * 0.43,
        33,
        id === "lead" ? 0.35 : 0,
      );
      break;
    case "santa":
    case "sack":
    case "puzzled":
    case "ring":
      follow(
        "santa",
        id === "sack" ? "COMPUTE" : "CLOCKWORK SANTA",
        id === "puzzled" ? 1.88 : 1.64,
        id === "puzzled" ? 2.16 : id === "sack" ? 3.22 : 3.62,
        side * 0.34,
        32,
        id === "sack" ? 0.36 : at > 32 && at < 35 ? 0.19 : -0.18,
      );
      break;
    case "scale":
      follow("santa", "GOTTA SCALE", 1.34, 4.68 - 0.99 * u, 0.58, 35, -0.23, 0.06 * a);
      break;
    case "gifts":
      dolly("LEFT THE PRESENTS", [-3.31, 0.78, -0.19], [-1.38, 0.93, 1.73], [-2.32, 1.11, 1.33], 36);
      break;
    case "heist":
    case "dimm":
      dolly(
        "DIMM BY DIMM",
        [id === "heist" ? 3.42 : 3.52, 1.48, 1.78],
        id === "heist" ? [4.78, 2.27, 5.69] : [4.14, 1.91, 4.49],
        id === "heist" ? [3.41, 1.84, 5.31] : [3.32, 1.52, 4.73],
        id === "heist" ? 41 : 37,
        0.04 * a,
      );
      break;
    case "restore":
      dolly("RAM RESTORED", [3.65, 1.51, 1.48], [2.28, 2.29, 4.23], [3.14, 1.68, 3.11], 38, -0.066 * (1 - u));
      break;
    case "table":
      dolly("MILK & COOKIES", [2.29, 1.29, 2.74], [3.11, 2.11, 5.72], [0.97, 1.51, 5.27], 43);
      break;
    case "receipt":
      dolly("PLEASE UPGRADE", [2.89, 1.1, 3.29], [3.34, 2.5, 4.92], [2.82, 1.63, 4.21], 32);
      break;
    case "desktop":
    case "browser":
      dolly(
        id === "browser" ? "ONE TAB" : "GAMING RIG",
        [4.49, 1.45, 1.46],
        [3.06, 1.55, 4.34],
        [3.89, 1.73, 3.17],
        34,
      );
      break;
    case "duo":
    case "call":
    case "standoff":
    case "duet":
    case "sock":
      dolly(
        id === "call" ? "WHO’S GOT RAM?" : id === "sock" ? "TAKE A SOCK" : "CALL & RESPONSE",
        [id === "call" ? -0.64 : id === "sock" ? 0.55 : 0, 1.42, 1.48],
        [2.23 * side, 2.16, 8.72],
        [-2.12 * side, 1.33, 7.85],
        37,
        0.036 * a,
      );
      break;
    case "launch":
    case "reprise":
    case "triumph":
      dolly(
        id === "triumph" ? "GRANDMA’S CHRISTMAS" : "YO-DE-LAY-EE",
        [0, 3.11 + 0.52 * u, 0.51],
        [side * 1.49, 1.79, 10.4],
        [-side * 2.32, 3.81, 14.63],
        48,
        0.036 * a,
      );
      break;
    case "sweep":
    case "flyby":
    case "victory":
    case "arc": {
      const phi = a * (id === "arc" ? 0.94 : 0.76) * side;
      dolly(
        "FALSETTO",
        [0, 3.43, -0.27],
        [13.47 * Math.sin(phi), 3.35 + 1.27 * a, 13.47 * Math.cos(phi)],
        [13.47 * Math.sin(phi), 3.35 + 1.27 * a, 13.47 * Math.cos(phi)],
        46,
        0.056 * a * side,
      );
      break;
    }
    case "ram":
    case "hoof":
    case "chase":
    case "zoom": {
      const d = id === "hoof" ? 6.69 : id === "chase" ? 8.8 : 7.77;
      look = [ram.x, ram.y + 0.28, ram.z + 0.55];
      const ang = 0.51 * ram.yaw + side * (0.91 - 0.82 * u);
      pos = plus(look, [d * Math.sin(ang), id === "chase" ? 1.4 + u : -0.9 + 1.76 * u, d * Math.cos(ang)]);
      fov = id === "hoof" ? 43 : 45;
      roll = -ram.roll * 0.43;
      label = id === "zoom" ? "RAM-EE-ZOOM!" : "THE FLYING RAM";
      break;
    }
    case "valve":
    case "valves": {
      const s = id === "valve" ? 1 : -1;
      dolly(
        s > 0 ? "YODEL VALVE" : "THREE-PART HARMONY",
        [6.01 * s, 1.84, -0.78],
        [6.78 * s, 2.11, 2.91],
        [5.42 * s, 2.46, 2.46],
        44,
      );
      break;
    }
    case "drums":
      dolly("AMEN BREAK", [0, 3.77, -3.28], [-1.49, 3.3, 0.83], [1.45, 4.64, 0.59], 40, 0.059 * a);
      break;
    case "beatbox":
    case "bass":
      follow(
        id === "bass" ? "choir3" : "choir2",
        id === "bass" ? "VOCAL BASS" : "MOUTH PERCUSSION",
        1.52,
        2.45,
        0.25,
        31,
        0.24,
      );
      break;
    case "box":
    case "curtain":
    case "organ":
    case "fountain":
      dolly(
        { box: "RAM! RAM!", curtain: "MERRY CHRISTMAS", organ: "DATA CENTRE", fountain: "OPEN THE SACK" }[id],
        [0, 3.37, -1.06],
        [-1.51, 3.12, 15.64],
        [1.61, 4.41, 14.18],
        43,
        0.017 * a,
      );
      break;
    case "raid":
      dolly("EVERY BYTE", [3.09, 1.43, -1.52], [3.64, 1.83, 0.45], [3.02, 1.51, 0.62], 56);
      break;
    case "chair":
      follow("grandma", "MY HEARING AID", 1.36, 3.31, 0.21, 34, 0.23);
      break;
    case "gran":
      follow("grandma", "GRANDMA", 1.44, 2.61, side * 0.24, 31, 0.22, 0.023 * a);
      break;
    case "offer":
    case "counter":
      dolly(
        id === "offer" ? "CLOUD CREDITS" : "COUNTEROFFER",
        [0.21, 1.47, 1.12],
        [-1.06, 1.22, 5.27],
        [1.71, 1.83, 5.3],
        37,
      );
      break;
    case "racks":
      dolly("SILENT NIGHT", [0.3, 3.5, -3.37], [5.1, 2.37, 7.36], [-3.58, 5.31, 7.81], 44, 0.057 * a);
      break;
    case "rise":
      dolly("BOXING DAY", [0, 1.77, 0.42], [0.93, 9.41, 6.25], [-0.6, 3.85, 10.22], 50, -0.09 * (1 - u));
      break;
    case "queue":
      follow("santa", "DEMAND IS HIGH", 1.59, 3.37, -0.25, 34, -0.13);
      break;
    case "deluge":
      dolly("RAM FOUNTAIN", [0.96, 3.14, 0.89], [5.41, 5.11, 10.78], [-2.85, 2.68, 11.47], 47, 0.07 * a);
      break;
    case "phone":
      dolly("MISSED CALLS", [-0.19, 1.83, 2.81], [-0.49, 1.96, 4.32], [-0.18, 1.86, 3.92], 32);
      break;
    default:
      throw Error("No shot for " + id);
  }
  const fit = Math.max(1, Math.min(1.99, 1.52 / aspect));
  return {
    pos,
    look,
    label,
    roll: reduced ? 0 : roll,
    fov: (360 / Math.PI) * Math.atan(fit * Math.tan((fov * Math.PI) / 360)),
  };
}

export function yodelLayout() {
  return {
    seating,
    guestSeats: Object.values(cast),
    bath: [],
    performers: true,
    camera: "band",
    replaceArchitecture: true,
    shot,
    transport,
    cameraScore: yodelScore,
    gasGain: 0.78,
    gasTint: [0.35, 0.88, 0.79],
    loadAssets: () => import("./stage-yodel.js"),
  };
}
