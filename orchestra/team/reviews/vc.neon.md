CHANGES

Reviewer: neon. P1–P5 positions are in `form.neon.md`. Checked `orchestra/parts/vc.json` (870 notes) against Soto's 2016 score, `other.wav`, our 9 brass and woodwind parts, and the combined 14-part `other` yardstick.

**Already clean (not re-raised):** Range `[36, 76]` clean (`0` out of range, `0` overlaps), P3 pass symmetry exact (`379/379` notes at `+172.500 s`), Intro pedals (`18.75–44.5 s`), Sors `Bb2`, and Veni/Gloriosa rest (`0` notes in `201.75–233.75 s`) settled with opus. Also **keep bars 102–104 (`185.23–188.74 s`, 7 notes `D3, C3, D#3, D3, C3, D3, D#3` + reprise):** Soto printed p. 15 explicitly scores `Vc. pizz.` (`mf`) here — `vc` is the only string desk that plays in bars 102–104.

## Items

1. **Remove duplicated woodwind notes in Battle march bars 100–101 (`181.25–185.25 s` + reprise `353.75–357.75 s`) where Soto printed p. 15 has all strings tacet.**
   - **Score evidence (Soto 2016, printed p. 15, bars 100–101):** All five string staves have whole-bar rests (`Vc.` re-enters `pizz.` at bar 102, `185.25 s`, and `arco` at bar 105, `189.75 s`). Bars 100–101 belong strictly to woodwinds (`picc`, `fl`, `ob`, `cl`, `bsn`) and `bells` (xylophone). `vc` currently carries **16 notes** (`181.23–185.01 s`: `A4` bursts `181.23–181.43 s` + `C4/C#4` eighths `182.28–185.01 s`, plus 16 reprise twins `353.73–357.51 s`) duplicating our `ob`/`cl`/`bsn` accompaniment.
   - **Proposed correction:** Remove the 16 pass-1 notes in `181.23–185.01 s` and their 16 reprise twins in `353.73–357.51 s`, keeping the 7 pizzicato notes in `185.23–188.74 s` (reprise `357.73–361.24 s`).

2. **Shared tutti onset drift (10–30 ms across Choruses, Sors, Battle march, and Sephiroth).**
   - **Specific `vc` times (+ reprises):**
     - **Choruses 1–3 (`69.21–101.21`, `117.21–133.21 s`):** `69.21, 70.21, 71.46, 85.21, 117.21 s` sit **−20 ms early** vs choir and brass/woodwinds (`69.23 + 0.25·n`) and **−26…−44 ms early** vs `other.wav` attacks.
     - **Sors (`101.21–117.21 s`):** Unsnapped `101.25, 101.51, 101.76, 102.02, 102.25, 102.54 s` sit median **+30 ms late** vs brass/woodwinds (`101.23 + 0.25·n`) and **+50 ms late** vs `vla` (`101.71, 102.21, 102.71 s`).
     - **Battle march (`133.25–201.75 s`) & Sephiroth (`233.75–241.71 s`):** Jitter `−10…−20 ms` in Battle march (`133.24, 134.24, 135.74, 136.23, 136.74 s`) and `+10…+20 ms` in Sephiroth (`234.77, 235.27, 236.01 s`), plus short internal splits (`193.74/193.77`, `194.25/194.28 s` and opus's noted `41.72/41.75 s` `A2` double attack).
   - **Proposed correction:** Snap shared tutti hits to **`69.23 + 0.25·n`** (Choruses/Sors/Outro), **`133.25 + 0.25·n`** (Battle march), and **`233.75 + 0.25·n`** (Sephiroth), merging the 30-ms split attacks (`orchestra_other` `onsetF1` `0.517 → 0.626`; see `vln1.neon.md` item 1).

3. **Outro (`414.21–431.10 s`): missing linear fade and unaligned detections.**
   - **Evidence:** 35 unsnapped detections (`414.250–423.770 s`) at flat velocity **`0.64–0.77`** while `other.wav` decays to `0.044` RMS (`−27 dB`) by `423.5 s`.
   - **Proposed correction:** Replace with Chorus 1 shifted `+345.000 s` (`414.23 + 0.25·n`) scaled by the agreed linear fade envelope (`1.0` at `415.27 s`, `0.078` at `422.3 s`, `0.016` at `426.3 s`, dropping notes below `0.02`).

## Re-review (round 4)

Verified `orchestra/parts/vc.json` (841 notes) against all three round-2 items and `vc.response.md` (Round 3b):
- **Range, overlaps, and symmetry:** `[36, 76]` clean (`0` out of range, `0` same-pitch overlaps); exact P3 pass symmetry (`363/363` notes at `+172.500 s`, `0` duration diffs).
- **Tacet trim & pizzicato retention (both passes):** All 16 duplicated wind notes per pass removed from Soto p. 15 bb. 100–101 (`0` notes in `181.20–185.20 s` and reprise `353.70–357.70 s`, zero sustain bleed). All 7 printed `pizz.` attacks per pass retained in bb. 102–104 (`185.25, 186.00, 186.75, 187.50, 188.25, 188.50, 188.75 s`: `D3, C3, D#3, D3, C3, D3, D#3`, + reprise `357.75–361.25 s`) snapped to the `133.25 + 0.25·n` grid, with `arco` re-entry at `189.75 / 362.25 s` and Veni/Gloriosa rest intact (`0` notes in `201.70–217.70 s` & reprise).
- **Shared tutti onset grid:** Aligned to `69.23 + 0.25·n` (`204/223` Ch1–3 & Sors), `133.25 + 0.25·n` (`96/109` Battle march), and `217.75 + 0.25·n` (`29/31` Sephiroth); `0` pass-1 close-onset splits `< 40 ms` (`193.75` and `194.25 s` collapsed, and Intro `A2` double merged to a single `41.75 s` attack). Combined 14-part `other` `onsetF1` reached **`0.631`** (`chroma 0.818`).
- **Outro fade:** Replaced with 39 faded Chorus 1 notes (`414.23–424.48 s`, `vel 0.65 → 0.0217`), matching Chorus 1 `+345.000 s` and the dB-interpolated fade envelope (the `424.73 s` note computes to `0.01967 < 0.02` and is correctly dropped).

VERDICT: APPROVE
