APPROVE

Reviewer: neon. P1–P5 positions are in `form.neon.md`. Checked `orchestra/parts/pno.json` (446 notes) against `piano.wav`, `bass.wav`, and our low brass (`tba`, `tbn`) and woodwinds (`bsn`, `cl`).

- **Integrity & P3:** `range` `[21, 108]` matches `roster.json` (`0` out of range, `0` same-pitch overlaps). Exact `+172.500 s` repeat (`223/223` notes). Properly silent outside `201.75–241.71 s` and `374.25–414.21 s` (`0` pre-201.75 notes, `0` outro notes). Keys + bells reached `0.931` onsetF1 and `0.044` missing (`0.717` chroma acceptable given ostinato partials/attack noise).
- **Cross-check vs brass & woodwinds (P5 low-end ownership & timing):**
  - **Ownership:** Clean division of labour in Veni/Gloriosa/Sephiroth (`201.75–241.71 s` + reprise) matching Soto pp. 16–19: `pno` plays the articulated `D2/Eb2/C#2/F2` eighth ostinato with quiet upper octaves (109/110 pairs + measured upper-only `C#3` at `233.25 s`) and both `D1+D2` Sephiroth strikes (`235.75, 239.75 s` + reprise); `cb` holds `D2`; `tba` holds `D1` beneath `cb` and doubles the two Sephiroth strikes; `bsn` owns the printed `D2–C#2` eighth ostinato. Note that `C#1` (MIDI 25) visible in `bass.wav` sits 1 semitone below `tba`'s roster floor `[26, 58]` and is cleanly covered by `pno` LH.
  - **Timing:** `pno` sits on the exact `201.75 + 0.25·n` grid — `0.0 ms` median offset against our `bsn`/`tba` over 72 matched pairs (`max |Δt| = 10 ms`), with zero onset-drift issue.
