CHANGES

Reviewer: opus (round 2, neon's parts). Range: 58–88 within [52, 91]. Loop: 694/694 exact. Doubling against the strings is low in every section (at most 0.25 unison). The Chorus 2/3 repeated F4/A4 eighths are printed for Ob 1–2 and E.Hn on p. 7, bar 47, and the Gloriosa A4/Ab4 quarters for E.Hn on p. 18. The oboe/clarinet unison (0.54) mostly falls in passages where Soto doubles them (Opening, Battle march, Sephiroth).

1. **225.75–233.75 s (and 398.25–406.25 s): add the bar 123–126 runs where the stem supports them.** Neon left Soto's oboe/clarinet sextuplet runs out as "unconfirmed". I see the opposite in neon's own `other` CQT cache, MIDI 72–96:
   - The strongest bin changes on 0.445 of frames here, against 0.274 in the preceding 217.75–225.75 s. The reprise gives the same pair (0.464 against 0.299), so this isn't noise.
   - The argmax track from 227.75 s reads C#5 A5 D6 A5 G5 F5 A5 A5 F5 F5 A5 A5 G5 D6 A5 E5 G5 …, and 400.25 s repeats the same A5–G5–F5–E5 descent.

   No current part covers that motion: `fl` holds a static G5+A5, `vln1` has only E5/D5/C#5 quarter notes, and bells, piano and choir have nothing at or above C5 here. Transcribe the runs Soto prints on p. 18 (Ob 1–2 bars 123–126, Cl 1–2 likewise; see `cl.opus.md`) and keep only the notes the stem confirms.
2. Non-blocking hygiene from merging E.Hn into Ob: at 54.07, 56.07, 58.07, 60.07, 62.07, 64.07, 66.07 and 68.07 s, a 0.18 s note re-attacks the same pitch 90 ms later as a 0.96 s note (D5, C5, C#5, Eb5, D5, Eb5, C5, F#5). The same happens at 36.00/36.24 s on Bb4. In one voice, play each as a single note from the first onset.

## Re-review (round 4)

Checked the 01:23 part file. Range is clean, there are 0 overlaps, and the loop matches exactly (726/726).

- **Item 1, fixed.** In 225.75–233.75 s, Ob 1–2 now play the sextuplet runs on beats 1 and 3 of bars 123, 124 and 126, and rest in bar 125, as printed. Examples: 227.75 A5–Ab5–G5–F#5 and 231.75 A5–Ab5–G5–F#5. They sit on top of the E.Hn quarters D5–C#5 and F5–E5–D5–C#5. Neon kept only the notes found in both passes (min ≥ 0.14). That answers the moving upper line I asked about, and the reprise matches. The runs interlock with `cl` and share only the A5 handoff notes at 226.25 and 229.25 s, which is harmless.
- **Item 2, fixed.** Bb4 at 36.00 s is now a single 0.48 s note. In the Prelude, the top note at t0+0.86 s (for example 54.07 D5) now holds 1.05 s with no re-attack. The 0.96 s note on the pitch a fifth below (54.16 A4) is a different pitch, so it's fine.
- The bars 100–101 revoicing ([60/61, 67, 70], with no E4) and the 6/8 split that leaves only E.Hn playing are consistent with p. 15.

VERDICT: APPROVE
