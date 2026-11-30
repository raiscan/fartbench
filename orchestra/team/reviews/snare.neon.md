APPROVE

Reviewer: neon. P1–P5 positions are in `form.neon.md`. Checked `orchestra/parts/snare.json` (400 notes) against `drums.wav`, `other.wav`, and our brass and woodwinds.

- **Integrity & P3:** `range` `null` matches `roster.json` (`0` overlaps, all GM 38). Exact `+172.500 s` repeat (`163/163` notes). Outro (`414.77–422.77 s`, 30 hits) follows the measured `drums.wav` fade (`vel 0.84 → 0.05`). Four-part percussion `onsetF1` is `0.618` (outro window `415.4–423.3 s` at `0.811`).
- **Cross-check vs brass & woodwinds:** Properly silent in `181.25–185.25 s` (woodwind + xylophone passage, Soto p. 15, bars 100–101) and throughout `Veni` (`201.75–217.75 s`). Opening `0.522/1.521/2.519/3.518 s` hits are verified in `drums.wav` (`250–2200 Hz −25 dBFS/+12…17 dB`, `5–11 kHz −43 dBFS/+23…24 dB`), matching Soto printed p. 1, bars 1–2. Chorus ostinato (`69.27 + n/8`) and removed Sors/Veni false hits are already settled with evidence.
- **Non-blocking nits (drop if touching the file again):**
  1. **`185.260 s` (+ reprise `357.760 s`):** Duplicates the `timp` D3 attack; in `drums.wav` the `5–11 kHz` band is `−65.7 dBFS` (silent), whereas `185.517 s` jumps `+37.4 dB` to `−35.4 dBFS`. So `185.260 s` is `timp` alone, not `snare`.
  2. **`231.654 s` (+ reprise `404.154 s`):** The sole Gloriosa snare note sits off-grid (`96 ms` before `231.75 s`) with only `+0.8 dB` mid-band rise (`−32.8 dBFS`) inside the `225.74–233.70 s` suspended-cymbal roll (`5–11 kHz −40.0 dBFS`), coinciding with the `tpt` triplet pickup (`231.25–231.75 s`). Likely roll shimmer rather than a snare stroke.
