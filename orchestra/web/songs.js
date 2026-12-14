// One catalog shared by the performance page, scheduler, renderer and recorder.
export const DEFAULT_SONG = "one-winged-angel";

export const SONGS = {
  [DEFAULT_SONG]: {
    title: "One-Winged Angel",
    v2: true,
    score: "",
    media: "media",
    guests: ["sop", "alto", "ten", "bass_ch"],
    lyricLabel: "CARMINA BURANA · CHOIR",
    energyPeak: 412,
  },
  "cant-flush-this": {
    v2: true,
    title: "Can't Flush This",
    score: "songs/cant-flush-this",
    layout: "cant-flush-this",
    media: "media/cant-flush-this",
    guests: ["flush-lead", "flush-calls", "flush-bridge"],
    guestDb: 3.5,
    guestTrimDb: { "flush-bridge": -9 }, // the sustained "Ahhh" sat ~6.5 dB above the verses; the original keeps them level
    pan: { pno: -0.24, cb: 0.2 },
    hallSend: { pno: 0.18 },
    fixedSlots: true,
    lyricLabel: "CAN’T FLUSH THIS",
  },
  thunderstruck: {
    title: "Thunderstruck",
    score: "songs/thunderstruck",
    layout: "thunderstruck",
    media: "media/thunderstruck",
    scratch: "render", // CHIMERA renders and the mix live in $ORCH_W/render
    guests: ["thunder-lead", "thunder-gang", "thunder-aside", "thunder-body", "thunder-scream", "thunder-gang2", "thunder-gang3", "thunder-gang4", "thunder-gang5"],
    // the eleven edge tiles (the vocal valves and the Asides play on stage without one)
    tiles: ["riff", "rhythm", "solo", "cb", "bd", "snare", "cym", "thunder-body", "thunder-lead", "thunder-scream", "thunder-gang"],
    // Chorus 3 after the "ah" calls: the lead and band sat 3.5 and 2 dB under the record's level there (section-levels).
    rides: { guests: [[221.3, 236.2, 3.5]], band: [[220.5, 236.2, 2]] },
    guestDb: -1.2, // the guests sit ~6 LU further forward against the band than the record's vocals (section-levels.py)
    guestTrimDb: { "thunder-gang": 3.2, "thunder-aside": 1.4, "thunder-scream": -4, "thunder-gang2": -1.5, "thunder-gang3": -2.5, "thunder-gang4": -1, "thunder-gang5": -7.5 }, // section balance against the record (section-levels.py); the gang +1.5 dB for its softer, unpressed source
    pan: { riff2: -0.85, riff3: 0.85 },
    ceilingDb: -3,
    fixedSlots: true,
    lyricLabel: "THUNDERSTRUCK",
  },
  "through-the-fire-and-flames": {
    title: "Through the Fire and Flames",
    stageView: true,
    score: "songs/through-the-fire-and-flames",
    layout: "through-the-fire-and-flames",
    media: "media/through-the-fire-and-flames",
    scratch: "flames-render",
    splitSpeech: true,
    pitchTracks: ["ember", "frost", "rhythm", "cb", "brand", "rime", "pno"],
    guests: ["flame-lead", "flame-body", "flame-scream", "flame-crown", "flame-root", "flame-west", "flame-east"],
    tiles: ["ember", "frost", "rhythm", "pno", "cb", "bd", "snare", "cym", "flame-body", "flame-lead", "flame-scream"],
    fixedSlots: true,
    lyricLabel: "DRAGONFORCE · CHIMERA",
    guestDb: 0.5,
    guestTrimDb: { "flame-lead": 1.25, "flame-body": -2, "flame-scream": -3.1, "flame-crown": -4,
      "flame-root": -4.2, "flame-west": -6.2, "flame-east": -5.5 },
    pan: { ember: -0.42, frost: 0.42, cb: 0, rhythm: -0.84, rime: 0.84, brand: -0.61, pno: 0.13,
      bd: 0, snare: -0.06, cym: 0.31, horn: -0.48, clarion: 0.51, organ: 0.38, glass: -0.38,
      shriek: -0.28, howl: 0.43,
      "flame-lead": 0, "flame-body": -0.16, "flame-scream": 0.43, "flame-crown": -0.48,
      "flame-root": 0.13, "flame-west": -0.85, "flame-east": 0.85 },
    hallSend: { ember: 0.23, frost: 0.23, bd: 0.14, snare: 0.24, cym: 0.22, rhythm: 0.15, rime: 0.15,
      brand: 0.3, horn: 0.42, clarion: 0.38, glass: 0.48, organ: 0.43, shriek: 0.19, howl: 0.235 },
    // A lift for the exposed guitar solos, with space either side of the choir entrances.
    rides: {
      band: [[2.4, 12, -2], [21.6, 30.9, 1.8], [69.5, 78.5, -1.6], [156, 165, -1.6],
        [243.65, 254.6, 3.2], [255.15, 288.45, 1.75], [300.9, 319.6, 1.45],
        [320.2, 348.45, 2.35], [348.97, 366.8, 1.05], [367.6, 381.4, -3]],
      guests: [[69.7, 97, -1.2], [155.8, 183.6, -1.2], [222.7, 242.6, -1.75], [367, 381.4, -2.6]],
    },
    ceilingDb: -4.15,
  },
  "yodelay-ram-ee-oo": {
    title: "Yo-de-lay-ee-RAM-ee-oo!",
    stageView: true,
    score: "songs/yodelay-ram-ee-oo",
    layout: "yodelay-ram-ee-oo",
    media: "media/yodelay-ram-ee-oo",
    scratch: "yodel-render",
    pitchTracks: ["yodel"],
    guests: ["yodel-lead", "yodel-santa", "yodel-grandma", "yodel-choir1", "yodel-choir2", "yodel-choir3"],
    tiles: ["yodel", "reese", "sub", "bd", "snare", "cym", "sop", "yodel-lead", "yodel-santa", "yodel-grandma", "yodel-choir1"],
    fixedSlots: true,
    lyricLabel: "YO-DE-LAY-EE-RAM-EE-OO!",
    overlapLabel: "CALL & RESPONSE",
    guestDb: 1,
    guestTrimDb: { "yodel-lead": 1.3, "yodel-santa": 1.4, "yodel-grandma": 1.8,
      "yodel-choir1": -1.8, "yodel-choir2": -1.6, "yodel-choir3": -1.5 },
    hallSend: { bd: 0.12, snare: 0.15, cym: 0.14, sub: 0.12, reese: 0.16, yodel: 0.24, sop: 0.34, alto: 0.34, ten: 0.34 },
    pan: { yodel: 0, reese: -0.2, sub: 0, bd: 0, snare: 0.18, cym: -0.28, sop: -0.48, alto: 0.48, ten: 0.25,
      "yodel-lead": 0, "yodel-santa": 0.18, "yodel-grandma": -0.2, "yodel-choir1": -0.46, "yodel-choir2": 0.45, "yodel-choir3": -0.12 },
    // Leave room for the whispered opening and Santa's deadpan reply.
    // Bring the vocal break and the last two bass drops back up.
    rides: {
      guests: [[0, 9.74, -3.4], [14.62, 17.84, -1], [40.99, 51.19, -1.4],
        [76.17, 79.9, 1.8], [83.49, 88.24, 2.6], [91.66, 93.95, 2.4], [119.6, 132.99, -1.9],
        [155.82, 161.92, -3.7], [204.56, 210.2, -2.6]],
      band: [[40.96, 51.21, -2.7], [119.6, 133, -2.7], [133.61, 155.24, 1.7],
        [177.17, 200.74, 2], [201.27, 202.79, 4], [210.97, 212.8, 3.7]],
    },
    ceilingDb: -3.6,
  },
};

export function getSong(id) {
  const selected = id || DEFAULT_SONG;
  if (!Object.hasOwn(SONGS, selected)) throw new Error(`Unknown song: ${selected}`);
  return SONGS[selected];
}
