// One catalog shared by the performance page, scheduler, renderer and recorder.
export const DEFAULT_SONG = "one-winged-angel";

export const SONGS = {
  [DEFAULT_SONG]: {
    title: "One-Winged Angel",
    score: "",
    media: "media",
    guests: ["sop", "alto", "ten", "bass_ch"],
    lyricLabel: "CARMINA BURANA · CHOIR",
    energyPeak: 412,
  },
  "cant-flush-this": {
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
    guests: ["thunder-lead", "thunder-gang", "thunder-aside"],
    // the eleven edge tiles (the backing alto and high valves play on stage without one)
    tiles: ["riff", "rhythm", "solo", "cb", "bd", "snare", "cym", "ten", "thunder-lead", "thunder-gang", "thunder-aside"],
    guestDb: -4.2, // the guests sit ~3 LU further forward against the band than the record's vocals (section-levels.py)
    guestTrimDb: { "thunder-gang": -2.5 }, // the "Thunder!" chants measured 2.7 LU above the record's section balance
    ceilingDb: -3,
    fixedSlots: true,
    lyricLabel: "THUNDERSTRUCK",
  },
};

export function getSong(id) {
  const selected = id || DEFAULT_SONG;
  if (!Object.hasOwn(SONGS, selected)) throw new Error(`Unknown song: ${selected}`);
  return SONGS[selected];
}
