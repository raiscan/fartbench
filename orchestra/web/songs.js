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
    score: "songs/through-the-fire-and-flames",
    layout: "through-the-fire-and-flames",
    media: "media/through-the-fire-and-flames",
    scratch: "flames-render",
    splitSpeech: true,
    pitchTracks: ["ember", "frost", "pno"],
    guests: ["flame-lead", "flame-body", "flame-scream"],
    tiles: ["ember", "frost", "rhythm", "pno", "cb", "bd", "snare", "cym", "flame-body", "flame-lead", "flame-scream"],
    fixedSlots: true,
    lyricLabel: "DRAGONFORCE · CHIMERA",
    guestDb: -1.8,
    guestTrimDb: { "flame-body": -1.5, "flame-scream": -5.5 },
    pan: { ember: -0.36, frost: 0.36, cb: 0, rhythm: -0.16, pno: 0.2, bd: 0, snare: -0.09, cym: 0.28,
      "flame-lead": 0, "flame-body": -0.23, "flame-scream": 0.32 },
    hallSend: { ember: 0.22, frost: 0.22, bd: 0.18, snare: 0.24, cym: 0.22, rhythm: 0.18 },
    ceilingDb: -4.15,
  },
};

export function getSong(id) {
  const selected = id || DEFAULT_SONG;
  if (!Object.hasOwn(SONGS, selected)) throw new Error(`Unknown song: ${selected}`);
  return SONGS[selected];
}
