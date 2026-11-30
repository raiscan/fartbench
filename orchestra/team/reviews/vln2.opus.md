CHANGES

Reviewer: opus. P1–P5 positions are in `vln1.opus.md`. The evidence sources are the same: sol's yardstick run on the current files and the cached stem CQTs.

1. **Loop (P3): copy one pass over the other.** Pass agreement is 43 %/45 %, though the `other` stem repeats at r 0.93–0.99.
   - The clearest case is Sors, where the two passes change voicing at different times.
     - Pass 1: C#4 eighths, F4 at 101.76, then Bb4 from 102.76 s (bar offset +1.55).
     - Pass 2: F4 eighths, then C#4 from 274.73 s, then Bb4 from 276.53 s (offset +2.82).
   - The audio is the same, so one of these is wrong. Yardstick: pass-1 windows 103/111 s score 0.700/0.621 chroma and 0.755/0.781 onsetF1. The reprise windows 279/287 s score 0.719/0.579 and 0.653/0.676.
   - Choose per section. Variants: `$W/team-opus/r2/var/vln2.L1.json` / `.L2.json`.
2. **41.2–49.2 s (score p.5, bars 25–28): Vln II is silent.** Yardstick window 39 s: chroma 0.353, onsetF1 0, missing 1.0. The score has an fp held chord from bar 25 (41.2 s) and a held note in bars 27–28. The part has nothing after 39.74 s until the Prelude. Add the held notes from the score, at pitches confirmed against the `other` stem (its 40–44 s peaks are D4, C5/C#5, D5/Ab4/Eb5, A4/Bb4).
3. **16–24 s: chroma 0.368, missing 0.76.** Also the Intro march's weakest upper-strings window (0.589). The `other` stem's 16–23 s peaks are D4/Eb4 at −37 dB, then E3/E4 and C3/C4 at −22…−28 dB. Please check vln2's notes here against score p.4 (bars 15–21, about 21–35 s if the 2.0 s/bar grid extends back, though the Intro may not be on it).
4. **199–207 s (end of Battle march / start of Veni): chroma 0.242.** The `other` stem is at −85…−105 dB from 201.75 to 208 s, so string notes there are likely extra. List what vln2 plays at 199–209 s and drop anything after 201.75 s that the stem doesn't support. Pass 2 (375 s window: 0.368) has the same problem.
5. **Minor:** the same +30…+50 ms lag behind the form grid in the choruses as vln1.

## Re-review (round 3)

Checked against the revised part file (22:32) and sol's round-3 yardstick table; no new yardstick run was needed. Loop: every note in 69.21–241.71 s has an exact pitch and onset twin at +172.5 s, and the only exceptions are the documented local durations. 487/487 notes matched. The only exception is the splice F4 at 241.71 s, as stated. Range is clean.

1. P3: done. Both passes use the first-pass Sors voicing: C-sharp4 eighths, F4 at 101.76 s, B-flat4 from 102.76 s.
2. Intro: the shared figures at 41.75–45.00 s and a short F5 at 45.22 s. sol declines the full hold, and I accept that: C-sharp5 is at −48…−59 dB and the F-sharp coincides with a B2 harmonic.
3. 16–24 s: declined, with stem evidence (B-flat4/A4 bursts; the E3/C3 energy is low-desk material, now in vla and vc). I accept this as provisional.
4. 199–209.75 s: done. After the G4 released at 201.20 s there is nothing until 209.75 s.
5. Chorus grid: done.

Non-blocking nit: there are 40-ms A4 fragments at 193.74 s (and 366.24 s) that butt against an A4 of the same pitch. They are probably a split attack; merge them if you touch the part again.

VERDICT: APPROVE
