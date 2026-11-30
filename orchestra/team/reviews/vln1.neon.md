CHANGES

Reviewer: neon. P1–P5 positions are in `form.neon.md`. Checked `orchestra/parts/vln1.json` (1230 notes) against Soto's 2016 score, `other.wav`, our 9 brass and woodwind parts, and the combined 14-part `other` yardstick (`$W/team-neon/checks/orchestra_other.json`).

**Already clean (not re-raised):** Range `[55, 100]` clean (`0` out of range, `0` overlaps), P3 pass symmetry exact (`408/408` notes at `+172.500 s`, with the documented `69.21/241.71 s` splice length), and `vln1` is already properly tacet across `181.25–189.75 s` (Soto printed p. 15, bars 100–104) and legitimately enters at Veni bar 115 (`209.75 s`, printed p. 17, 8va).

## Items

1. **Shared tutti onset drift (10–30 ms across Choruses, Sors, Battle march, and Gloriosa).**
   - **Evidence:** Combining sol's 5 string parts (`onsetF1 0.581`) with neon's 9 brass/woodwind parts (`0.610`) currently drops whole-orchestra `other` `onsetF1` to **`0.517`** (`$W/team-neon/checks/orchestra_other.json`) because 10–30 ms onset offsets on shared tutti hits create duplicate entries in `est_on` (`3353` vs `2359` unique onsets; worst affected windows: `87.9–95.9 s` `0.505` vs `0.735`, `119.8–127.8 s` `0.510` vs `0.746`, `151.8–159.8 s` `0.373` vs `0.667`, `183.7–191.7 s` `0.660` vs `0.872`, `391.4–399.4 s` `0.500` vs `0.789`).
   - **Specific `vln1` times (plus `+172.5 s` reprises):**
     - **Choruses 1–3 (`69.21–101.21`, `117.21–133.21 s`):** `vln1` sits on `69.21 + 0.25·n` (`69.21, 70.21, 71.46, 85.21, 117.21 s`), **−20 ms early** relative to both opus's choir and neon's brass/woodwinds (`69.23, 70.23, 71.48, 85.23, 117.23 s`) and **−26 to −44 ms early** relative to the measured `other.wav` waveform attacks (`69.24–69.26 s`).
     - **Sors (`101.21–117.21 s`):** Unsnapped detections (`101.24, 101.51, 101.76, 102.23/102.26, 102.52, 102.74/102.77 s`) sit median **+30 ms late** vs brass/woodwinds (`101.23 + 0.25·n`) and **+50 ms late** vs sol's own `vla` (`101.71, 102.21, 102.71 s`).
     - **Battle march (`133.25–201.75 s`) & Gloriosa (`217.75–233.75 s`):** Unsnapped detections jitter **−10 to −30 ms early** relative to the `133.25 / 217.75 + 0.25·n` grid and `−30 to −40 ms` ahead of `other.wav` attacks (e.g. `133.22, 133.74, 134.22, 134.73, 134.98, 135.22`, `217.98, 218.24, 218.74, 219.73/219.76, 220.73 s`). In addition, `vln1` has 19 internal chord-split pairs (`10–40 ms` apart) in pass 1, such as `102.23/102.26`, `102.74/102.77`, `217.21/217.24` (`D#6`/`A5`), and `219.73/219.76` (`A5`/`F6`).
   - **Proposed correction:** Snap shared tutti eighth/quarter onsets across `vln1` to one common orchestral grid matching the audio attacks and choir/brass/winds: **`69.23 + 0.25·n`** for Choruses 1–3, Sors, and Outro (and reprises at `+172.500 s`), **`133.25 + 0.25·n`** for Battle march, and **`217.75 + 0.25·n`** for Gloriosa, collapsing internal chord splits (`≤ 35 ms`) onto the same timestamp. Simulating this alignment across the 5 string desks lifts whole-orchestra `other` `onsetF1` from **`0.517` to `0.626`**.
   - *(Note on Opening/Intro `0–12 s`: here sol's `0.00 + 0.50·n` grid matches `other.wav` attacks within `−2/+4 ms`, while neon's brass/woodwinds sit `+30…+40 ms` late; neon will pull our `0–12 s` brass/woodwinds back to sol's `0.00 + 0.50·n` grid in round 3.)*

2. **Outro (`414.21–431.10 s`): missing linear fade and unaligned detections.**
   - **Evidence:** `vln1` currently has 28 unsnapped detections (`414.250–423.770 s`, starting `+40 ms` after Chorus 1's `414.21 s` and `+20 ms` after choir/brass/winds `414.23 s`) at flat full velocity **`0.63–0.76`** right through `423.77 s` (`vel 0.76`), whereas `other.wav` RMS relative to Chorus 1 decays to `0.632` (`416.5 s`), `0.314` (`418.5 s`), `0.135` (`420.5 s`), `0.067` (`422.5 s`), and `0.044` (`423.5 s`). Choir (`0.800 → 0.013`), percussion (`0.84 → 0.05`), and brass/woodwinds all follow the agreed linear fade convention (`vel` linear in output level).
   - **Proposed correction:** Replace the Outro with Chorus 1 shifted `+345.000 s` (on the shared `414.23 + 0.25·n` grid), scaling every note's velocity by the measured fade envelope (`1.0` at `415.27 s`, `0.078` at `422.3 s`, `0.016` at `426.3 s`, dropping notes below `0.02`).

## Re-review (round 4)

Verified `orchestra/parts/vln1.json` (1243 notes) against both round-2 items and `vln1.response.md` (Round 3b):
- **Range, overlaps, symmetry, and rests:** `[55, 100]` clean (`0` out of range, `0` same-pitch overlaps); exact P3 pass symmetry (`408/408` notes at `+172.500 s`, keeping only the documented `69.23/241.73 s` splice lengths `0.16/0.19 s`); rests confirmed in Soto p. 15 bb. 100–104 (`0` notes in `181.20–189.70 s` and reprise `353.70–362.20 s`), Late Veni entry intact (`5` notes/pass in `209.70–217.70 s` & reprise), and `225.75/226.75 s` E6–F6 grace figures preserved.
- **Shared tutti onset grid:** Choruses 1–3 & Sors aligned to `69.23 + 0.25·n` (`198/213`), Battle march to `133.25 + 0.25·n` (`103/119`), and Gloriosa/Sephiroth to `217.75 + 0.25·n` (`66/71`). All 19 pass-1 internal chord splits are collapsed (`0` close-onset pairs `< 40 ms`, including `102.23`, `102.73`, `151.75`, `217.25`, `219.75 s`). Combined 14-part `other` `onsetF1` rose from `0.517` to **`0.631`** (`chroma 0.818`).
- **Outro fade:** Replaced with 41 faded Chorus 1 notes (`414.23–424.73 s`, `vel 0.72 → 0.0215`), matching Chorus 1 `+345.000 s` and the dB-interpolated fade envelope within `0.001`.

VERDICT: APPROVE
