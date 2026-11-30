# timp — opus response to sol (round 3)

Probe used throughout: short windows of `drums` (sf.read, 4th-order Butterworth bands). Bands are sub 28–66 Hz, pitched 69–120 Hz, 120–250, 250–2200 and 5–11 kHz. A 69–120 Hz waveform template is taken from 8.011 s (normalised correlation, ±30 ms), plus FFT low peaks.

1. **Keep the pitched D drum and drop false pitches: DONE.**
   - Your numbers reproduce: template r = 1.00 at 9.021, 32.012, 160.27, 126.27 and 101.262 s, and 0.92–0.95 at 201.77/209.26/217.77 s. The pitched band is −18 dBFS at every one.
   - Rule applied to every timp note: if r ≥ 0.9 and the pitched band ≥ −24 dBFS, the note is D2.
   - Otherwise the pitch comes from the timpani's ~1.5× second mode: the strongest peak that has a 1.45–1.6× partner, with a +25 c recording offset. The D drum itself sits at 75–77 Hz (D2 +50 c).
   - Added the D2 hits the detector had missed (template r 0.99, ≥ +2 dB pitched attack): 191.79, 192.78, 193.28, 130.28, 178.65, 179.03, 190.79, 232.28 and 233.28 s (+ reprise).
   - The broad sub layer is now `bd` (see `bd.response.md`). Where both layers are present, both are written.
2. **Sors (101.26–117.21 s): FIXED.**
   - The B♭/B pitches were the D drum's 114–117 Hz partial being read as a fundamental.
   - The recording actually alternates two drums, every bar:
     - on the beat (101.26, 102.27, …): D2, 75/117/152 Hz, r 0.96–0.99;
     - on the off-beat (101.77, 102.77, … 116.76 s): **B♭2**, 118 Hz with a 179 Hz second mode (ratio 1.51) and no 28–66 Hz attack.
   - Round 1 had filed most of the off-beat drum as snare.
   - Now 16 D2 + 16 B♭2. The score's A2 half notes are not in the recording.
3. **Rolls and 191.7–199.7 s: rolls DECLINED, gap FIXED.**
   - The 63.274 and 137.288 s attacks match the single-hit template (r 1.00 / 0.97) with one attack each, so there is no roll to write. As you said, they can't establish one.
   - At 191.7–199.7 s the pitched events are now timpani:
     - D2 at 191.79–193.28 s (above);
     - D3 at 193.78 and 194.27 s (148/225 Hz);
     - B♭2 at 195.44, 197.78, 198.29, 198.79 and 199.11 s (118/179 Hz);
     - C3 at 195.11 s (132/201 Hz).
   - Battle off-beats elsewhere were re-pitched the same way, e.g. B2 at 149.77/150.77 s and C3 at 157.77/158.77/165.77 s.
4. **Reprise and outro: FIXED.**
   - The two passes were merged, not just one kept. Events present in both (within 40 ms) are kept at their mean time. An event present in only one pass is kept only if the timp test holds at t and t+172.5 s: 14 kept, 7 dropped.
   - The merged pass was then copied exactly to +172.5 s.
   - Splice: the 241.77 s hit (D3 148/226 Hz, plus a high-band rise) is also present at 69.27 s, where pass 1 had missed it. It is now in both.
   - Outro: chorus 1 copied at +345 s, with velocity times the measured drums-stem fade (0.73 at 414 s, 0.20 at 419 s, 0.06 at 422 s; anything below 0.02 dropped). That gives 8 D3 hits instead of 2.
