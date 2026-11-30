APPROVE

Reviewer: neon. Checked `orchestra/data/form.json` against the 4 choir parts, our 9 brass and woodwind parts, and `other.wav`/`vocals.wav`/`drums.wav` attack timing.

## Position on the round-2 proposals (P1–P5; applies to all my reviews)

- **P1: accept** (including opus's two amendments). Confirmed directly with our Round 1 brass + woodwind yardstick run: strings alone had `missing = 0.195` on `other`, brass alone `0.183`, woodwinds alone `0.235`, and all 14 `other` parts together drop to **`missing = 0.056`** (`chroma = 0.823`). Likewise the low section (`cb + tba + bsn`) vs `bass` is gated on the active Veni/Gloriosa/Sephiroth blocks, where it reaches **`chroma = 0.801`** and **`missing = 0.000`**.
- **P2: accept.** Four-part percussion `onsetF1` (`0.618`) is the right gate.
- **P3: accept.** Applied identically at `+172.500 s` across all 9 brass/woodwind parts (keeping only the verified longer `bass`-stem decay at `412.25 s` in `tba`), and confirmed exact across all 15 of opus's and sol's parts.
- **P4: accept.** Zero global tuning offset; all notes integer concert MIDI.
- **P5: accept, with brass/woodwind ownership verified:**
  - **Low Veni/Gloriosa/Sephiroth (`201.75–241.71 s` + reprise):** settled cleanly — `pno` owns the articulated eighths (+ octaves and D1+D2 Sephiroth strikes), `cb` holds `D2`, `tba` holds `D1` (MIDI 26) beneath `cb` plus bar 123 `D2` accents and Sephiroth strikes, and `bsn` owns the printed `D2–C#2` eighth ostinato (`bass` chroma rises from `0.600` to `0.801`).
  - **32–44 s Intro march lead:** owned primarily by brass (`tpt`/`tbn`/`hn`) and woodwinds (`picc`/`fl`/`ob`/`cl`/`bsn`), with genuine string doubling only where printed (Soto pp. 3–4, bars 17–18 and 21–23 tutti).
  - **181–194 s Battle march runs:** Soto printed p. 15 settles this cleanly — bars 100–101 (`181.25–185.25 s`) are woodwinds + xylophone (`bells`) with all strings tacet; bars 102–104 (`185.25–189.75 s`, 6/8) are `tpt`/`ob`/`cl`/`bsn` with only `vc` pizzicato in strings; strings re-enter at bar 105 (`189.75 s`). Flagged as `CHANGES` on `vln2`, `vla`, `vc`, `cb`.
  - **Steady low D hits:** confirmed as independent `timp`, not low-brass/bassoon bleed (`other.wav` D2 is near zero in `28–40 s` and `133–181 s`, and `bass.wav` is silent across the Intro and Battle march).
  - **"Sephiroth" chord voicing:** `other.wav` shows `F5/F4, C#4, Bb4/Bb2, D5/D4` for brass/woodwinds; I concur with opus and sol keeping the stem-led tenor `F4` / `F4 + Bb3` in `vocals`.

## Review of `form.json`

- **Sections:** 20 contiguous sections covering `0.00–431.10 s` with zero gaps or overlaps, exact `+172.50 s` reprise structure (`69.21–241.71 s` → `241.71–414.21 s`), and `Outro (Estuans fade-out)` at `414.21–431.10 s`. All boundaries match our brass and woodwind arrangement.
- **Repeat qualification:** `_note` accurately characterizes the `+172.5 s` musical repeat and cites sol's measured audio exceptions (69.21/241.71 splice, Veni 25–68 Hz phase difference, `174.7 → 347.2 s` 7.1 dB drop, Outro RMS fade).
- **Lyrics:** 474 events, strictly sorted chronologically (including interleaved Gloriosa/Ne me overlaps at `217.8–225.8 s` and `390.3–398.3 s`), exact `223/223` reprise copy at `+172.5 s`, and `+345.0 s` outro copy. Every `"syl"` in `sop`, `alto`, `ten`, and `bass_ch` matches a lyric entry by onset and text (`0` unmatched).
- **Grid awareness note (non-blocking):** `form.json` labels Chorus 1/2/3/Outro at `69.21 / 85.21 / 117.21 / 414.21 s`, whereas both the choir and our brass/woodwinds enter at `69.23 / 85.23 / 117.23 / 414.23 s` (`+20 ms`, closer to the measured `other.wav` attacks at `+26..+44 ms`), and Battle march enters at `133.25 s` (`+40 ms` after `133.21 s`). Those 20–40 ms offsets are fine for section labels; the shared note-grid alignment is addressed in the string reviews.
