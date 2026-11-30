CHANGES

Reviewer: neon. P1–P5 positions are in `form.neon.md`. Checked `orchestra/parts/vln2.json` (1199 notes) against Soto's 2016 score, `other.wav`, our 9 brass and woodwind parts, and the combined 14-part `other` yardstick.

**Already clean (not re-raised):** Range `[55, 93]` clean (`0` out of range, `0` overlaps), P3 pass symmetry exact (`487/487` notes at `+172.500 s`), Intro `16–24 s` and `45.22 s` settled with opus.

## Items

1. **Remove duplicated woodwind/brass notes in Battle march `181.25–189.75 s` (+ reprise `353.75–362.25 s`) where Soto printed p. 15 has `Vln. II` tacet.**
   - **Score evidence (Soto 2016, printed p. 15, bars 100–104):**
     - **Bars 100–101 (`181.25–185.25 s`):** All five string staves have whole-bar rests. The passage is scored strictly for woodwinds (`Picc.`, `Fl. 1–2`, `Ob. 1–2`, `E. Hn.`, `Bb Cl. 1–2`, `B. Cl.`, `Bsn. 1–2`) plus `Xyl.` (`bells`). `vln2` currently carries **17 notes** (`181.23–185.01 s`: `E5` bursts `181.23–181.53 s` + `A#4` eighths `182.28–185.01 s`, plus 17 reprise twins `353.73–357.51 s`) duplicating our `ob`/`cl` accompaniment.
     - **Bars 102–104 (`185.25–189.75 s`, 6/8):** `Vln. I`, `Vln. II`, `Vla.`, and `Cb.` all have whole-bar rests; only `Vc. pizz.` plays in the strings alongside `Bb Tpt. 1–3`, `E. Hn.`, `Bb Cl. 1–2`, `B. Cl.`, and `Bsn. 1–2`. `vln2` currently carries **14 notes** (`185.49–189.51 s`: `A4/F4/G4/E4/D#4/G#4`, plus 14 reprise twins `357.99–362.01 s`) duplicating the `tpt`/`ob`/`cl` fanfare.
   - **Proposed correction:** Remove all 31 pass-1 notes in `181.23–189.51 s` and their 31 reprise twins in `353.73–362.01 s`; re-enter `vln2` at bar 105 (`189.75 s` / `362.25 s`, printed p. 15, rightmost bar).

2. **Remove duplicated brass/wind notes through Veni `209.75–217.75 s` (+ reprise `382.25–390.25 s`) where Soto printed p. 17 has `Vln. II` resting.**
   - **Score & stem evidence (Soto 2016, printed p. 17, bars 115–118):** `Vln. II` has whole-bar rests throughout bars 111–118 and does not enter until Gloriosa (bar 119, `217.75 s`, `f`). Between `209.75` and `217.75 s`, `other.wav` carries `Tbn. 1–3` (`C#3/C#4, D3/D4`), `B. Cl.`/`Bsn.`, `Vln. I` (`8va`), and quiet `Hn.` cues. `vln2` currently has **12 notes** (`210.74, 211.25, 211.73, 212.24, 212.73, 212.99, 213.24, 214.01, 214.23, 216.73, 216.99, 217.24 s`, repeated `A5`s, plus 12 reprise twins `383.24–389.74 s`) tracking brass/upper-string partials.
   - **Proposed correction:** Remove those 12 notes per pass so `vln2` rests until Gloriosa (`217.75 s` / `390.25 s`).

3. **Shared tutti onset drift (10–30 ms across Choruses, Sors, Battle march, and Gloriosa).**
   - **Specific `vln2` times (+ reprises):**
     - **Choruses 1–3 (`69.21–101.21`, `117.21–133.21 s`):** `69.21, 70.21, 71.46, 85.21, 117.21 s` sit **−20 ms early** vs choir and brass/woodwinds (`69.23 + 0.25·n`) and **−26…−44 ms early** vs `other.wav` attacks.
     - **Sors (`101.21–117.21 s`):** Unsnapped `101.25, 101.51, 101.76, 102.02, 102.25, 102.54 s` sit median **+30 ms late** vs brass/woodwinds (`101.23 + 0.25·n`) and **+50 ms late** vs `vla` (`101.71, 102.21, 102.71 s`).
     - **Battle march (`133.25–201.75 s`) & Gloriosa (`217.75–233.75 s`):** Jitter `−10…−20 ms` early vs `133.25 / 217.75 + 0.25·n` (e.g. `133.24, 134.24, 135.23, 136.23`, `218.24, 218.74, 219.73, 220.73 s`), contributing to the drop in combined `other` `onsetF1` (`0.610 → 0.517`, recoverable to `0.626`; see `vln1.neon.md` item 1).
   - **Proposed correction:** Snap shared tutti hits to **`69.23 + 0.25·n`** (Choruses/Sors/Outro), **`133.25 + 0.25·n`** (Battle march), and **`217.75 + 0.25·n`** (Gloriosa), and merge opus's noted 30-ms `A4` split at `193.74/193.77 s` (+ reprise `366.24/366.27 s`).

4. **Outro (`414.21–431.10 s`): missing linear fade and unaligned detections.**
   - **Evidence:** 32 unsnapped detections (`414.250–423.770 s`) at flat velocity **`0.64–0.79`** while `other.wav` decays to `0.044` RMS (`−27 dB`) by `423.5 s`.
   - **Proposed correction:** Replace with Chorus 1 shifted `+345.000 s` (`414.23 + 0.25·n`) scaled by the measured linear fade envelope (`1.0` at `415.27 s`, `0.078` at `422.3 s`, `0.016` at `426.3 s`, dropping notes below `0.02`).

## Re-review (round 4)

Verified `orchestra/parts/vln2.json` (1120 notes) against all four round-2 items and `vln2.response.md` (Round 3b):
- **Range, overlaps, and symmetry:** `[55, 93]` clean (`0` out of range, `0` same-pitch overlaps); exact P3 pass symmetry (`443/443` notes at `+172.500 s`, keeping only the documented `69.23/241.73 s` splice lengths `0.12/0.19 s`).
- **Tacet trims (both passes):** All 31 duplicated wind/brass notes per pass removed from Soto p. 15 bb. 100–104 (`0` notes in `181.20–189.70 s` and reprise `353.70–362.20 s`, zero sustain bleed), re-entering cleanly at bar 105 (`189.75 / 362.25 s`). All 12 duplicated notes per pass removed from Soto p. 17 bb. 115–118 (`0` notes in `201.70–217.70 s` and reprise `374.20–390.20 s`), re-entering cleanly at Gloriosa (`217.75 / 390.25 s`).
- **Shared tutti onset grid:** Aligned to `69.23 + 0.25·n` (`207/224` Ch1–3 & Sors), `133.25 + 0.25·n` (`126/157` Battle march), and `217.75 + 0.25·n` (`60/62` Gloriosa/Sephiroth), with `0` pass-1 close-onset splits `< 40 ms` and the `193.74/193.77 s` A4 split merged to `193.75 / 366.25 s`. Combined 14-part `other` `onsetF1` reached **`0.631`** (`chroma 0.818`).
- **Outro fade:** Replaced with 41 faded Chorus 1 notes (`414.23–424.73 s`, `vel 0.61 → 0.0215`), matching Chorus 1 `+345.000 s` and the dB-interpolated fade envelope within `0.001`.

VERDICT: APPROVE
