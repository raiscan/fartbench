# Round 3 · Horns (`hn`)

1. **Sol CHANGES #1 — 210.75–217.65 s & reprise (Late Veni swells, bars 115–118): FIXED.**
   - Removed all four `0.90 s` `Ab4/A4` swells (`210.75, 212.75, 214.75, 216.75 s` and reprise). Soto p. 17 rests Horns 1–4 through bar 118, and our fine CQT probe confirms the brief `Ab4/A4` bursts decay within `0.15 s` alongside the trombone attacks rather than sustaining for `0.90 s`.
2. **Sol CHANGES #2 & Opus note — 217.75–233.75 s & reprise (Gloriosa, bars 119–126): FIXED.**
   - Removed the unsupported continuous `A3 (57)` octave completely (`other.wav` `A3` mean is `0.006` in bars 119–122 and `0.009` in bars 123–126, ~−35 dB below `A4`).
   - Recast Gloriosa horns from whole-bar sustains into articulated responses with rests following Soto pp. 17–19 and `other.wav`'s measured `A4` gaps (`A4` drops to `0.03–0.07` at `218.00` and `222.00 s` where `F4/G4` appear, before surging to `1.5–1.8` at `+0.50`): odd bars enter at `+0.25` (`F4/G4`, `0.20 s`) -> `+0.50` (`Ab4/A4`, `0.44 s`) with bar-specific rests (`+1.50` in bars 119/123) or beat 3.5–4 pickups (bars 121/125); even bars enter at `+0.25/+0.50` (`A4/Ab4`) with rests on beats 3–4 (bars 120/124) or responses at `+1.25/+1.50` (bars 122/126), leaving the continuous quarter-note core to E.Hn (`ob`).
3. **Sol CHANGES #3 & Opus nit — 115.73/116.23/116.47 s & reprise (Sors turnaround overlaps): FIXED.**
   - Shortened the `115.73 s` (`288.23 s`) `[Bb3, C#4, Bb4]` chord duration from `1.00 s` to `0.46 s` (releasing at `116.19 s`, cleanly before the `116.23 s` turnaround re-attack) and snapped the ascending turnaround to the exact `0.25 s` grid (`116.23, 116.48, 116.73, 116.98 s`). Zero same-pitch overlaps across the entire part.
4. **Sol CHANGES #3 — Outro fade (414.21–426.8 s): FIXED.**
   - Replaced the `0.10`-floored exponential fade with the agreed linear-in-level fade convention (`1.0` at `<= 415.27 s`, `0.078` at `422.30 s`, `0.016` at `426.30 s`, log-linear in dB between anchors), reaching `0.011` at `426.77 s` (matching SATB and percussion).
5. **Grid & P3.** Aligned Opening (`0.00 + 0.50·n`), bars 5–6 (`8.00 + 0.50·n`), bar 24 `fp` (`45.23 s`), and post-Gloriosa Sephiroth (`233.75/237.75 + 0.25·n`) to the shared tutti grid. Kept the Battle march horn theme (`133.25–157.25 s`) intact alongside `vla`. Range `[41, 77]`, 0 overlaps, exact `524/524` `+172.500 s` repeat.
