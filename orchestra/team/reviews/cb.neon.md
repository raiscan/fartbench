CHANGES

Reviewer: neon. P1–P5 positions are in `form.neon.md`. Checked `orchestra/parts/cb.json` (643 notes) against Soto's 2016 score, `other.wav`, `bass.wav`, our low brass/woodwinds (`tba`, `bsn`, `tbn`, `cl`), and the combined `low_bass` and `orchestra_other` yardsticks.

**Already clean (not re-raised):** Range `[28, 55]` clean (`0` out of range, `0` overlaps), P3 pass symmetry exact (`291/291` notes at `+172.500 s`, with the verified `239.75/412.25 s` release lengths), Sors `Bb1`, and bars 100–101 (`181.25–185.25 s`, `0` notes).
**P5 Veni/Gloriosa/Sephiroth low-section check (`201.75–241.71 s` + reprise) — Confirmed!** Combining `cb` (held `D2` with renewals + Sephiroth strikes) with neon's `tba` (held `D1` pedal beneath `cb` + bar 123 `D2` accents + Sephiroth) and `bsn` (`D2–C#2` eighth ostinato) raised active-block `bass` chroma from `0.600` (`cb` alone) to **`0.801`** (`missing 0.000`, `$W/team-neon/checks/low_bass_blocks.json`), and `cb`'s Veni/Gloriosa/Sephiroth onsets (`201.75, 205.75, 209.75, …, 235.75, 239.75 s`) align to `0 ms` with `tba`, `bsn`, and `pno`.

## Items

1. **Remove duplicated bass notes in Battle march bars 102–104 (`185.25–189.75 s` + reprise `357.75–362.25 s`) where Soto printed p. 15 has `Cb.` tacet.**
   - **Score evidence (Soto 2016, printed p. 15, bars 102–104, 6/8):** `Cb.` has whole-bar rests across all three 6/8 bars (only `Vc. pizz.` plays in strings, alongside `B. Cl.` and `Bsn. 1–2`), re-entering `f` at bar 105 (`189.75 s`). `cb` currently carries **7 notes** (`185.22, 185.98, 186.73, 187.48, 188.23, 188.48, 188.74 s`: `D2, C2, D#2, D2, C2, D2, D#2`, plus 7 reprise twins `357.72–361.24 s`) duplicating `vc` pizzicato and `cl` (B.Cl).
   - **Proposed correction:** Remove those 7 notes per pass, keeping the bar 105 re-entry at `189.75 s` (`362.25 s`).

2. **Shared tutti onset drift (10–30 ms across Choruses, Sors, and Battle march).**
   - **Specific `cb` times (+ reprises):**
     - **Choruses 1–3 (`69.21–101.21`, `117.21–133.21 s`):** `69.21, 71.46, 71.71, 85.21, 117.21 s` sit **−20 ms early** vs choir and brass/woodwinds (`69.23 + 0.25·n`) and **−26…−44 ms early** vs `other.wav` attacks.
     - **Sors (`101.21–117.21 s`):** Unsnapped `101.25, 101.51, 101.76, 102.02, 102.25, 102.54 s` sit median **+30 ms late** vs brass/woodwinds (`101.23 + 0.25·n`) and **+50 ms late** vs `vla` (`101.71, 102.21, 102.71 s`).
     - **Battle march (`133.25–201.75 s`):** Unsnapped detections jitter `−10…−30 ms` around `133.25 + 0.25·n` (e.g. `139.73, 140.23, 141.22, 145.23, 189.73 s`).
   - **Proposed correction:** Snap shared tutti hits to **`69.23 + 0.25·n`** (Choruses/Sors/Outro) and **`133.25 + 0.25·n`** (Battle march), leaving `cb`'s already-exact `201.75 + 0.25·n` Veni/Gloriosa/Sephiroth entries untouched (`orchestra_other` `onsetF1` `0.517 → 0.626`; see `vln1.neon.md` item 1).

3. **Outro (`414.21–431.10 s`): missing linear fade, unaligned onsets, and downbeat octave slip.**
   - **Evidence:** 35 unsnapped detections (`414.250–423.770 s`) at flat velocity **`0.61–0.68`** while `other.wav` decays to `0.044` RMS (`−27 dB`) by `423.5 s`. In addition, the downbeat at `414.25 s` is `A2` (MIDI 45) instead of Chorus 1's `A1` (MIDI 33, `69.21 s`).
   - **Proposed correction:** Replace with Chorus 1 shifted `+345.000 s` (`414.23 + 0.25·n`, `A1` downbeat) scaled by the agreed linear fade envelope (`1.0` at `415.27 s`, `0.078` at `422.3 s`, `0.016` at `426.3 s`, dropping notes below `0.02`).

## Re-review (round 4)

Verified `orchestra/parts/cb.json` (631 notes) against all three round-2 items and `cb.response.md` (Round 3b):
- **Range, overlaps, and symmetry:** `[28, 55]` clean (`0` out of range, `0` same-pitch overlaps); exact P3 pass symmetry (`284/284` notes at `+172.500 s`, keeping only the verified second-Sephiroth release difference `239.75 s: 0.57 s` vs `412.25 s: 1.47 s`).
- **Tacet trim (both passes):** Existing bb. 100–101 rest confirmed (`0` notes) and all 7 duplicated bass notes per pass removed from Soto p. 15 bb. 102–104 (`0` notes in `185.20–189.70 s` and reprise `357.70–362.20 s`, zero sustain bleed), re-entering cleanly at bar 105 (`189.75 / 362.25 s`).
- **Shared tutti onset grid & low section:** Aligned to `69.23 + 0.25·n` (`196/216` Ch1–3 & Sors) and `133.25 + 0.25·n` (`51/57` Battle march) with `0` pass-1 close-onset splits `< 40 ms`. Veni/Gloriosa/Sephiroth held `D2` pedal and strikes (`201.75 + 0.25·n`, `7/7` on grid in Gloriosa/Sephiroth) stay intact and aligned to `0 ms` with `tba`, `bsn`, and `pno` (`tba+bsn+cb` vs `bass` active blocks: `chroma 0.802`, `missing 0.000`; combined 14-part `other` `onsetF1 0.631`, `chroma 0.818`).
- **Outro fade:** Replaced with 37 faded Chorus 1 notes (`414.23–424.73 s`, `A1` downbeat MIDI 33 corrected, `vel 0.72 → 0.0215`), matching Chorus 1 `+345.000 s` and the dB-interpolated fade envelope within `0.001`.

VERDICT: APPROVE
