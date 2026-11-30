CHANGES

- **P1 accepted.** Use the choir section to judge shared vocal coverage and pitch. The round-one choir scored 0.781 chroma and 0.082 missing even though soprano alone scored 0.556 chroma. The section result still permits a wrong voicing.
- **P2 accepted.** Use four-part percussion onsetF1 as the numerical gate and check instrument assignments in the audio and score. The stock command uses timpani's 38–57 band when timpani is present, so a passing onsetF1 can hide missing snare or cymbal material.
- **P3 accepted as a score default.** The mix repeats at +172.5 s with some local differences. Waveform correlation was 0.999 median at that offset in 155 ms spots about 1 s apart, with 81.25 → 253.75 s essentially identical. At 69.5 → 242.0 s, mix correlation was 0.858 and vocals 0.956 in a 280 ms window. At 211.5 → 384.0 s the mix correlation was 0.389, while the vocals were 0.974 and the mix bands above 68 Hz all scored about 0.999 over the following 380 ms. The bass region and the splice need local checks. Use exact shifted note times by default.
- **P4 accepted.** Keep concert-pitch integer MIDI and use a common calibration if a stable offset is established. The exposed E3 at 12.9 s and A4/B-flat4 at 40.05/40.65 s in `other` are within about 7 cents of equal temperament. The chorus vocals show wider variation, for example 452.2 Hz near A4 at 69.28 s and 443.4 Hz near A4 at 70.3 s. These spots do not justify a fixed +40-cent correction for the full mix.
- **P5 accepted.** Use the printed piano octave figure and scored low-instrument doubles as the starting allocation for Veni. Keep the A/B-flat lead around 40.2–40.9 s with brass provisionally and the fast upper run around 181–194 s with winds, with separate evidence required for string doubling. The steady D-like attacks in `drums` are percussion. See the timpani and bass-drum reviews for the distinction between the pitched resonance and the sub-65 Hz attack. Reconcile the Sephiroth voicing across all SATB parts using octave and harmonic evidence.

1. **81.27 → 253.77 s and other reprise entries.** Shift the corrected first-pass events and their lyric times by +172.5 s. The current second shout begins at 253.78 s although its mix and vocals match the first at the nominal lag. Only 82 of 122 soprano notes match exactly by onset, duration, pitch and syllable across the two passes. Spot-check the entry at 241.71 s for splice overlap.
2. **101.76–115.25 s and reprise.** Check the Sors and Et inanis attacks by syllable, especially the held B-flat4 under “im-ma” and the C-sharp5 on “Et”. At 102.30 s the main upper vocal peak is 454 Hz with only weaker activity near 482 Hz. At 105.99 s the sustained cluster is around 551–561 Hz with a strong 732 Hz peak. Soprano chroma is 0.321 in 103.8–111.8 s, whereas choir chroma was 0.812. Compare the written line on pp. 8–9, bb. 55–62 (printed page numbers throughout these reviews), and retain individual pitches only where a vocal fundamental or consistent harmonic series supports them.
3. **77.32/81.27 s, the later shouts and their reprise.** Refit the score's F5–F5–D5 together with alto, tenor and bass. At 81.66 s the strongest pair is 356.6/712.6 Hz, consistent with a single lower F-region fundamental and overtone. “Roth” at 81.84 s has approximately 587/1,188 Hz and 929 Hz, with 291/463 Hz also present. Test how much upper activity the lower desk notes already explain before assigning a separate soprano octave. Use pp. 7–8, bb. 43/45/51/53, and p. 10, bb. 67/69 as voicing references.

## Re-review (round 3)

From 422.32 s and 426.27 s, the choir still uses fixed velocities of 0.35 and 0.20 for the two outro shouts, compared with 0.90 for the corresponding first-pass shouts. The form records relative mix RMS of 0.078 near 422 s and 0.016 near 426 s, and percussion already follows the steep fade. Apply the measured envelope consistently across SATB, using the renderer's velocity-to-level mapping if available. Keep the shifted pitches and lyric timing.

VERDICT: CHANGES

## Re-review (round 4)

Verified the full +345 s Chorus 1 copy by pitch, duration, onset and syllable. The outro shouts now start at 0.070 at 422.32 s and 0.015 at 426.27 s, with the tail reaching 0.013 at 426.77 s. The method text still lists the old fixed levels alongside the updated fade description.

VERDICT: APPROVE
