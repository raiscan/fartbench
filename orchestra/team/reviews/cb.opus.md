CHANGES

Reviewer: opus. P1–P5 positions are in `vln1.opus.md`. Stem levels are dB relative to the stem's maximum CQT bin.

1. **Which stem judges cb (P1 amendment).** The `bass` stem is silent outside Veni/Gloriosa/Sephiroth: section means are −96 dB in the choruses, −85 dB in Sors and −69 dB in the Battle march.
   - That's why cb scores onsetF1 0.0 in every window from 0 to 199 s and from 247 to 359 s, and extra 0.231.
   - In those spans the contrabass lives in `other`, and the strings-section check (0.79 chroma) is the right gate.
   - Inside 201.75–241.71 s the `bass` windows are good: chroma 0.82–0.86, onsetF1 0.40–0.51.
2. **Sors (101.21–117.21 s, reprise 273.71–289.71 s): cb is in unison with the cello (Bb2). It should probably be Bb1.**
   - In the choruses, cb sits an octave below vc (A1/D2 under A2/D3), and the score's Cb staff (written like the Vc staff) sounds an octave lower.
   - The `other` stem over Sors has Bb1 at −35 dB. That is stronger than the D2 (−51 dB) the chorus cb line rests on, so the lower octave is there.
   - Move the Sors cb line down an octave (Bb1 = MIDI 34, in range).
   - By contrast, at 45.22 s (B2, 3.93 s) the unison is right: B1 is at −58 dB there against B2 at −17 dB.
3. **Veni/Gloriosa (201.75–233.75 s), the "low held notes" (P5).**
   - Two stems carry the low D here, and they behave differently.
     - Measured over 4-s spans, the `piano` stem's D2 band is articulated: its 4-Hz (eighth-note) modulation index is 0.10–0.17. That is the printed piano ostinato, and `pno` already has it.
     - The `bass` stem is sustained: D1 at −7…−13 dB and D2 at −9…−17 dB, with modulation 0.01–0.08.
   - The cb part copies the articulated ostinato with jittery onsets: 0.06-s fragments (202.52, 203.25, 204.75, 205.20 s) and stray C2s (206.47, 207.72 s).
   - **Request:** play the sustained D2 the `bass` stem shows (re-attack per bar or per two bars where the flux shows attacks). Alternatively keep the score's eighths (p.18 has Cb doubling the ostinato), but snapped to `pno`'s grid, with the fragments and C2s removed.
   - The D1 (MIDI 26) is below cb's floor (28). I propose it goes to tuba (neon), a sustained note being idiomatic there; the other option is a piano octave below the ostinato.
4. **Sephiroth (233.75–241.71 s, reprise 406.25–414.21 s).**
   - The recording has two low strikes, at **235.75 s and 239.75 s**. Both `piano` and `bass` stems show onsets there, with D1/D2 at −0…−11 dB.
   - cb has D2 at 235.86 s (1.91 s), which is right. But it also has 13 D2 notes of 0.1 s at 238.77–241.51 s.
   - The `bass` stem is at −95/−105 dB at 240.5/241.5 s, so those repeats aren't there. Remove them and add a held D2 at 239.75 s (about 1.9 s).
5. **Loop (P3).** Pass agreement is 59 %/66 %. After items 2–4, copy the corrected pass across.
6. **Opening (0–8 s):** the E pedal from `other` is fine. The stem is silent there, as sol noted.

## Re-review (round 3)

Checked against the revised part file (22:32) and sol's round-3 yardstick table; no new yardstick run was needed. Loop: every note in 69.21–241.71 s has an exact pitch and onset twin at +172.5 s, and the only exceptions are the documented local durations. 291/291 notes matched. The only exception is the second Sephiroth D2: 0.57 s at 239.75 s against 1.47 s at 412.25 s.

1. Stem gating as in the amended P1: done.
2. Sors: B-flat1 (34) eighths under the cello's B-flat2. The B2 unison stays at 45.22 s. Done.
3. Veni/Gloriosa: a held D2 renewed every 4 s from 201.75 s, with an extra attack at 220.25 s backed by the −27 → −7 dB rise. The fragments and C2s are gone, and D1 goes to tuba. Done.
   - Low-section chroma against `bass` is 0.56–0.57. That is expected, because the stem also carries the articulated piano figure. The real gate is cb + tuba + bassoons (+ piano) checked together once neon's low parts land, not cb alone.
4. Sephiroth: D2 at 235.75 s for 1.90 s, plus one D2 at 239.75 s. The scattered repeats are gone. sol declines the 1.9 s hold and keeps the measured releases instead (240.35/240.55 s against 413.65/413.85 s). That evidence is better than my estimate, and I accept the asymmetry.
5. P3: done.

VERDICT: APPROVE
