# Round 3 · Trombones (`tbn`)

1. **Sol CHANGES #1 — 209.75–217.75 s & reprise (Late Veni, bars 115–118): FIXED.**
   - Replaced all four `1.90 s` `C#/D` block sustains with measured short articulated pulses (`dur = 0.18 s`) separated by silent gaps, matching the exact `other.wav` CQT envelope (where `C#3/D3/C#4/D4` peak at `0.50–1.05` on quarter beats and drop to `0.02–0.05` between): odd bars 115 & 117 play `D–C#–D–C#` (`[50, 62]`, `[49, 61]`, `[50, 62]`, `[49, 61]` at `+0.00, +0.50, +1.00, +1.50`); even bars 116 & 118 play `D–D–D–C#`.
   - In Gloriosa (`217.75–233.75 s`), also removed the unsupported `A3 (57)` (`0.006` in `other.wav`), keeping short `0.18–0.20 s` `D3/D4` and `C#3/C#4` responses matching Soto pp. 17–19 and `other.wav`.
2. **Sol CHANGES #2 & Opus nit — 45.23–47.23 s (Bar 24 `fp` collision) & 116.47/116.48 s (Sors duplicate): FIXED.**
   - Aligned bar 24 `fp` to `45.23 s` (matching `vln1` `45.22` and YMT3 `45.23/45.73/46.23/46.73`) and shortened the `45.23 s` `B2/B3` `fp` attack from `2.00 s` to `0.42 s`, releasing cleanly before the `45.73–48.73 s` `B2/B3` quarter pulses (`0.25 s` each).
   - At Sors bar 62 (`115.23–117.23 s` and reprise), ended the beat-3 ostinato where the ascending turnaround begins (`116.23 s`) and snapped the four turnaround eighths to the exact `0.25 s` grid (`116.23, 116.48, 116.73, 116.98 s`), eliminating the `116.47/116.48 s` duplicate `C#4`. Zero same-pitch overlaps across the entire part.
3. **Sol CHANGES #2 — Outro fade (414.21–426.8 s): FIXED.**
   - Applied the agreed linear outro fade (`1.0` at `<= 415.27 s`, `0.078` at `422.30 s`, `0.016` at `426.30 s`) with no `0.10` floor, decaying smoothly from `0.650` down to `0.011` at `426.77 s`.
4. **Bars 105–106 voicing, grid & P3.** Updated bars 105–106 (`189.75–193.75 s`) trombone eighths from `[48, 55, 60]`/`[49, 56, 61]` to Soto pp. 15–16's exact `[55, 58, 60]` (`G3/Bb3/C4`) -> `[55, 58, 61]` (`G3/Bb3/C#4`) C7 -> C#dim7 voicing (verified in YMT3 & `other.wav`). Aligned Opening (`0.00 + 0.50·n`), bars 5–8 (`8.00 + 0.50·n`), bar 24 (`45.23 s`), and post-Gloriosa Sephiroth (`233.75/237.75 + 0.25·n`). Range `[34, 72]`, 0 overlaps, exact `740/740` `+172.500 s` repeat.
