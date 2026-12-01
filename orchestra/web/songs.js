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
    ceilingDb: -3.5, // CHIMERA consonants and the bright riff overshoot between samples: keeps the encodes under -1 dBTP
    guestTrimDb: { "flush-bridge": -6 }, // the sustained "Ahhh" sat ~6.5 dB above the verses; the original keeps them level
    pan: { pno: -0.24, cb: 0.2 },
    hallSend: { pno: 0.18 },
    fixedSlots: true,
    lyricLabel: "CAN’T FLUSH THIS",
  },
};

export function getSong(id) {
  const selected = id || DEFAULT_SONG;
  if (!Object.hasOwn(SONGS, selected)) throw new Error(`Unknown song: ${selected}`);
  return SONGS[selected];
}
