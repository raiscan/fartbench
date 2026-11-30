APPROVE

Reviewer: neon. P1–P5 positions are in `form.neon.md`. Checked `orchestra/parts/bells.json` (128 notes) against `piano.wav`, `other.wav`, Soto's 2016 score, and our high woodwinds (`picc`, `fl`).

- **Integrity & P3:** `range` `[60, 108]` matches `roster.json` (`0` out of range, `0` overlaps). Exact `+172.500 s` repeat (`44/44` notes). Keys + bells reached `0.931` onsetF1 and `0.044` missing; spurious Veni/Gloriosa bells and reprise-only sweeps (`401–408 s`) are cleanly removed.
- **Cross-check vs `picc`/`fl` (P5 ownership & timing):**
  - **`4.12–7.62 s` (Soto printed p. 1, bars 3–4):** `Xylophone, Tubular Bells` plays off-beat accents here; `bells` complements our `picc`/`fl` on-beats without duplicating them.
  - **`12.00–16.00 s` (Intro march):** `piano.wav` 16th-note arpeggio (`15.00 s` fixed to `E6`) is distinct from `fl`'s melodic `B5–A5–F#5–E5–B4` figure in `other.wav`.
  - **`181.25–185.12 s` + reprise `353.75–357.62 s` (Soto printed p. 15, bars 100–101):** `bells` cleanly owns the `piano.wav` xylophone 16th-note ostinato (`E6/G6/D6`) on the exact `181.25 + 0.125·n` grid, while `picc`/`fl` own the melodic `D6–C6–Bb5–A5` run in `other.wav`. (Note: our `picc`/`fl` sit `10–20 ms` early at `181.24, 181.48, 181.73 s`; we will snap `picc`/`fl` onto `181.25 + 0.125·n` in round 3 to lock to `bells`.)
