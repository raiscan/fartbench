# snare — opus response to sol (round 3)

1. **Chorus ostinato: FIXED where the transient series agrees.**
   - The recording's drum grid in the choruses sits at 69.27 s + n/8 s. It is ~60 ms after the choir's 69.21 s downbeat, which is why the draft's snares looked late.
   - Every 16th from 65.27 to 133.21 s was probed with 40/50 ms windows. Attacks of ≥ 7 dB in 250–2200 Hz (mid band ≥ −34 dBFS, high band present) fall on the beats, on the "and" of 2 (x.03 s) and on some 16ths before the beat (x.145 s).
   - The other printed 16ths (bars 37–42) show ≤ +3 dB and were not added.
   - 26 strokes were added, including your 69.77 s. 69.27 s is the D3 timpani + cymbal hit that starts the chorus.
   - The fading coda is chorus 1 copied at +345 s, under the measured fade.
2. **Veni 217.768 / 219.765 / 225.768 s: FIXED.**
   - 217.77 and 219.77 s have no 5–11 kHz content (< −80 dBFS) and match the pitched D template at r 0.94. They are removed from snare; the timpani already has them.
   - 225.77 s is the onset of the suspended-cymbal roll (see `cym.response.md`) and is removed from snare.
   - Also removed: the Sors off-beats, which are the B♭2 timpani (`timp.response.md` item 2), and 194.78 s, a D3 timpani with high band −56 dBFS and no rise.
3. **Reprise and seam: FIXED.**
   - Same merge as timp: in-both kept at mean time; one-pass-only kept only if verified at t and t+172.5 s (27 one-pass events dropped, mostly detector jitter).
   - Then copied exactly to +172.5 s.
   - The 241.77 s seam hit has its match at 69.27 s; it is cymbal and timp, not snare.

Weak spot (recorded in `method`): many chorus "snare" strokes carry pitched energy near 217/257 Hz. The score's one-line Perc. staff may be a tom-like instrument rather than a snare with wires.
