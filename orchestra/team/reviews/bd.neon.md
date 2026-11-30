APPROVE

Reviewer: neon. P1–P5 positions are in `form.neon.md`. Checked `orchestra/parts/bd.json` (127 notes) against `drums.wav`, `other.wav`, `bass.wav`, and our low brass (`tba`, `tbn`) and woodwinds (`bsn`).

- **Integrity & P3:** `range` `null` matches `roster.json` (`0` overlaps, all GM 36). Exact `+172.500 s` repeat (`36/36` notes). Properly silent in the Outro (matching Chorus 1).
- **Cross-check vs brass & woodwinds:** Cleanly separated from `tba`, `tbn`, `bsn`, and `cb`: `0` notes in `Veni/Gloriosa/Sephiroth` (`201.75–241.71 s` + reprise, where `tba`/`cb`/`pno` own the low D1/D2 layer and `28–66 Hz` in `drums.wav` drops `10–13 dB`), and `0` notes in `181.25–189.75 s` (Soto p. 15, bars 100–104). The rebuilt `28–66 Hz` sub-template rule (`r ≥ 0.85`, `≥ −22 dBFS`) cleanly removes the round-1 broadband shout triggers (`81.26/97.26 s`) and isolates genuine march/Sors/Battle-march kicks (`55` pre-chorus, `36` per pass) without duplicating low-brass lines.
