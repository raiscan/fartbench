CHANGES

Reviewer: neon. P1–P5 positions are in `form.neon.md`. Checked `orchestra/parts/vla.json` (952 notes) against Soto's 2016 score, `other.wav`, our 9 brass and woodwind parts, and the combined 14-part `other` yardstick.

**Already clean (not re-raised):** Range `[48, 84]` clean (`0` out of range, `0` overlaps), P3 pass symmetry exact (`415/415` notes at `+172.500 s`), Intro pedestals/pulses (`18.75–45 s`) and Veni opening silence (`201.75–209.75 s`) settled with opus. Also **confirmed on the Battle march horn/viola split (`133.25–171 s`):** Soto printed p. 12 (bars 82–87) genuinely doubles `Hn. 1–4` and `Vla.` on the `E–G–E–B–E` theme, and your round-3 rebuild of `vla` from pp. 13–14 meshes cleanly with neon's `hn` — no change requested in `133.25–181.25 s` beyond onset-grid alignment.

## Items

1. **Remove duplicated woodwind/brass notes in Battle march `181.25–189.75 s` (+ reprise `353.75–362.25 s`) where Soto printed p. 15 has `Vla.` tacet.**
   - **Score evidence (Soto 2016, printed p. 15, bars 100–104):**
     - **Bars 100–101 (`181.25–185.25 s`):** All strings have whole-bar rests (woodwinds + xylophone only). `vla` currently has **16 notes** (`181.23–185.01 s`: `C#5` bursts `181.23–181.43 s` + `G4` eighths `182.28–185.01 s`, plus 16 reprise twins `353.73–357.51 s`) duplicating our `ob`/`cl`.
     - **Bars 102–104 (`185.25–189.75 s`, 6/8):** Only `Vc. pizz.` plays in strings (`Vla.` has whole-bar rests). `vla` currently has **11 notes** (`185.49–189.51 s`: `F4/E4/D#4/D4/C4/G4`, plus 11 reprise twins `357.99–362.01 s`) duplicating the `tpt`/`ob`/`cl` fanfare.
   - **Proposed correction:** Remove all 27 pass-1 notes in `181.23–189.51 s` and their 27 reprise twins in `353.73–362.01 s`; re-enter `vla` at bar 105 (`189.75 s` / `362.25 s`, printed p. 15).

2. **Remove duplicated trombone/bass-clarinet notes through Veni `209.75–217.75 s` (+ reprise `382.25–390.25 s`) where Soto printed p. 17 has `Vla.` resting.**
   - **Score & stem evidence (Soto 2016, printed p. 17, bars 115–118):** `Vla.` has whole-bar rests throughout bars 111–118 and does not enter until Gloriosa (bar 119, `217.75 s`, `f`). At bar 115 (`209.75 s`), `Tbn. 1–3` enter (`f cresc.`) on `C#3/C#4` and `D3/D4` alongside `B. Cl.` (`cl`). `vla` currently has **13 notes** (`210.74, 211.25, 211.73, 212.24, 212.73, 212.99, 213.24, 213.72, 214.01, 214.23, 216.73, 216.99, 217.24 s`, alternating `D4`/`C#4`, plus 13 reprise twins `383.24–389.74 s`) directly duplicating `tbn` and `cl`.
   - **Proposed correction:** Remove those 13 notes per pass so `vla` rests from `201.75` to `217.75 s` (and `374.25` to `390.25 s`).

3. **Shared tutti onset drift (10–30 ms across Choruses, Sors, Battle march, and Gloriosa).**
   - **Specific `vla` times (+ reprises):**
     - **Choruses 1–3 (`69.21–101.21`, `117.21–133.21 s`) & Sors (`101.71–117.21 s`):** `vla` sits on `69.21 + 0.25·n` (`69.21, 85.21, 101.71, 102.21, 102.71, 117.21 s`), **−20 ms early** vs choir and brass/woodwinds (`69.23 + 0.25·n`) — and in Sors, **−50 ms early** relative to sol's own `vln1`/`vln2`/`vc`/`cb` (`101.76, 102.25 s`).
     - **Battle march (`133.25–201.75 s`) & Gloriosa (`217.75–233.75 s`):** Jitter `−10…−30 ms` early vs `133.25 / 217.75 + 0.25·n` (e.g. `133.24, 135.23, 136.23`, `218.23, 218.74, 219.22, 221.74, 222.73 s`), plus two internal splits (`165.71/165.75`, `193.74/193.77 s`).
   - **Proposed correction:** Snap shared tutti hits to **`69.23 + 0.25·n`** (Choruses/Sors/Outro), **`133.25 + 0.25·n`** (Battle march), and **`217.75 + 0.25·n`** (Gloriosa), aligning with the other strings, choir, and brass/woodwinds (`orchestra_other` `onsetF1` `0.517 → 0.626`; see `vln1.neon.md` item 1).

4. **Outro (`414.21–431.10 s`): missing linear fade, unaligned onsets, and downbeat pitch mismatch.**
   - **Evidence:** 35 unsnapped detections (`414.250–422.240 s`) at flat velocity **`0.59–0.79`** while `other.wav` decays to `0.067` RMS by `422.5 s`; the downbeat at `414.25 s` is `A3` instead of Chorus 1's `D4` (`69.21 s`).
   - **Proposed correction:** Replace with Chorus 1 shifted `+345.000 s` (`414.23 + 0.25·n`, `D4` downbeat) scaled by the agreed linear fade envelope (`1.0` at `415.27 s`, `0.078` at `422.3 s`, `0.016` at `426.3 s`, dropping notes below `0.02`).

## Re-review (round 4)

Verified `orchestra/parts/vla.json` (878 notes) against all four round-2 items and `vla.response.md` (Round 3b):
- **Range, overlaps, and symmetry:** `[48, 84]` clean (`0` out of range, `0` same-pitch overlaps); exact P3 pass symmetry (`375/375` notes at `+172.500 s`, `0` duration diffs).
- **Tacet trims (both passes):** All 27 duplicated wind/brass notes per pass removed from Soto p. 15 bb. 100–104 (`0` notes in `181.20–189.70 s` and reprise `353.70–362.20 s`, zero sustain bleed), re-entering cleanly at bar 105 (`189.75 / 362.25 s`). All 13 duplicated trombone/B.Cl notes per pass removed from Soto p. 17 bb. 115–118 (`0` notes in `201.70–217.70 s` and reprise `374.20–390.20 s`), re-entering cleanly at Gloriosa (`217.75 / 390.25 s`).
- **Shared tutti onset grid:** Aligned to `69.23 + 0.25·n` (`162/178` Ch1–3 & Sors; Sors pulses at `101.73, 102.23, 102.73 s` now lock onto the other strings and brass/winds), `133.25 + 0.25·n` (`120/142` Battle march), and `217.75 + 0.25·n` (`53/55` Gloriosa/Sephiroth), with `0` pass-1 close-onset splits `< 40 ms` (`165.75` and `193.75 s` collapsed). Combined 14-part `other` `onsetF1` reached **`0.631`** (`chroma 0.818`).
- **Outro fade:** Replaced with 41 faded Chorus 1 notes (`414.23–424.73 s`, `D4` downbeat MIDI 62 corrected, `vel 0.72 → 0.0215`), matching Chorus 1 `+345.000 s` and the dB-interpolated fade envelope within `0.001`.

VERDICT: APPROVE
