# sop — opus response to sol (round 3)

Method for all choir probes: vocals-stem CQT (3 bins/semitone, grouped into semitones centred on each note) per syllable, medians over the 8 Sephiroth shouts or the 6–7 occurrences of each Estuans syllable; FFT peak frequencies where exact Hz matter. Levels are dB re the stem's CQT maximum.

1. **Reprise from the corrected first pass (81.27 → 253.77 s etc.): FIXED.** The choir is now generated once for 69.21–241.71 s and copied exactly to +172.5 s; the outro (414.21–431.1 s) is chorus 1 copied at +345 s with fading velocity. Each phrase's alignment is now fitted against the onset envelope of **both** passes at once, so the shared timing doesn't favour either pass. All four voices and the form lyrics pass a set-equality check (pass 2 − 172.5 s = pass 1, by onset, duration, pitch and syllable). Splice at 241.71 s: no choir note precedes 69.21 s, so nothing crosses it.
2. **Sors / Et inanis upper line (101.76–115.25 s): KEPT, evidence below.**
   - "Sors/im-/ma-": B♭4 −12…−14 dB at 101.96–102.71 s (tied with A4 because the choir sits sharp), with its second harmonic B♭5 at −17 dB at 102.71 s. That supports a B♭4 fundamental.
   - "Et/in-/a-": C♯5 −12…−15 dB (105.96, 106.46 s), the strongest in the 66–82 band.
   - "nis" (second Et phrase): C5/B♭4 −17…−20 dB. This is weak but present; the score's C5 is kept.
   - Your 454 Hz at 102.30 s is that B♭4/A4 pair. The 551–561/732 Hz you saw at 105.99 s lie between C♯5 and F5, and are the C♯5 plus the alto/tenor's upper partials.
   - Low soprano chroma here comes from the loud alto line in the same band, F4–E4–E4–F♯4 at −5…−12 dB (P1).
   - Remaining weak spot, recorded in `method`: on "nis" of Sors, B♭4 drops 9–17 dB under the alto's F♯4 after 102.96 s.
3. **Sephiroth voicing refit with SATB: CHANGED (tenor), soprano KEPT.**

   | Chord tone | "Se" | "phi" | "roth" |
   |---|---|---|---|
   | soprano | F5 −18, with F6 −16 | F5 −15 | D5 −14 |
   | alto | C5 −11 | B♭4 −12 | A4 −14 |
   | tenor | F4 −20, **C4 −34 (absent)** | **E4 −25 / C♯4 −40 (absent)**, F4 −10 | F4 −24 / D4 −20 |
   | bass | F3 −18 | E♭3 −20 | D3 −21 |

   - Tenor is now "Se" F4 only, and "phi" F4 + B♭3 (B♭3 −20, at the level of the other real chord tones).
   - Soprano: the F6 at −16 dB on "Se" (vowel /e/) needs an independent F5. On "phi" (/i/), the F5 cannot be separated from the tenor F4's second harmonic (your 356.6/712.6 Hz). On "roth", D5 sits 6 dB above D4, which an /o/ vowel can produce from D4 alone. In both of those cases the spectrum allows the score's soprano but doesn't prove it, so I kept the prior.

## Round 3 re-review item (applied by the coordinator)

sol: the two outro shouts at 422.32 s and 426.27 s used fixed velocities 0.35 and 0.20. Fixed: every outro choir note (from 414.21 s) now takes its first-pass velocity times the measured fade (1.0 at 415.27 s, 0.078 at 422.3 s, 0.016 at 426.3 s, interpolated in dB), matching the percussion. Pitches and lyric timing unchanged.
