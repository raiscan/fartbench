CHANGES

Reviewer: opus. Numbers are from the shared yardstick, using sol's round-1 run on the current part files (`$W/team-sol/checks/*.json`, written 21:06, same as the parts). My own yardstick batch (loop variants and section checks) is queued; see the board. Stem readings use the cached CQTs (`$W/team-sol/<stem>.wav.cqt.npz`), dB relative to the stem's maximum bin. My scripts are in `$W/team-opus/r2/`.

## Position on the round-2 proposals (applies to all my reviews)

- **P1: accept, with two amendments.**
  (a) `other` holds strings, brass and woodwinds, so `missing` against `other` only means something for those three sections checked together. The strings section's missing 0.277 isn't a strings defect on its own (`chroma` 0.790 already meets the target).
  (b) The `bass` stem is effectively silent outside the Veni/Gloriosa/Sephiroth blocks. Section means are −95.5 (Opening), −84.8 (Intro march), −96.0/−95.5 (Choruses 1 and 2), −85.1 (Sors) and −69.0 dB (Battle march). Elsewhere it sits at −5.2 (Veni), −1.8 (Gloriosa) and −23.2 dB (Sephiroth). So contrabass there lives in `other`. Gate `cb` with the strings vs `other` outside 201.75–241.71 / 374.25–414.21 s, and in the low section vs `bass` inside them.
- **P2: accept** (my proposal).
- **P3: accept. I confirm the loop on every stem.** I took the best lag of the log-CQT of each stem over 80–230 s in ±20-frame steps around 172.5 s:

  | Stem | Best lag | r | Control r (same stem, +3.3 s offset) |
  |---|---|---:|---:|
  | other | 172.501 s | 0.966 | 0.373 |
  | piano | 172.501 s | 0.968 | 0.286 |
  | bass | 172.501 s | 0.986 | 0.499 |
  | vocals | 172.501 s | 0.966 | 0.221 |
  | drums | 172.501 s | 0.984 | 0.625 |

  Per 8-s window (69.21–241.71 against +172.5 s), r ≥ 0.83 everywhere except windows where the stem is near silence: piano 69 s (−94 dB), bass 173–181 s (−66…−100 dB), vocals 141/173/181/189 s (−52…−99 dB, the instrumental battle march).
  - In particular, the bass stem at 205–229 s correlates at 0.98–0.99. So sol's low mix correlation at 211.5 → 384.0 s is a phase effect, not different notes.
  - Sol's string parts agree with themselves across the two passes on only 37–59 % of notes (pitch exact, onset ±70 ms; vln1 39 %/37 %). That is transcription noise, and P3 removes it.
- **P4: accept.** Integer MIDI, one global offset in the yardstick and synth if the coordinator's measurement supports one. Sol's ≤7-cent spot checks on exposed `other` notes and my +40-cent vocal reading may both be right. The choir may simply be sharp of the band, which a single offset can't fix. So I'd only apply an offset per stem, if at all.
- **P5:** see the board entry. The parts affected here are covered in the `cb`, `pno` and `bells` reviews.

## Items

1. **Loop (P3): make 241.71–414.21 s an exact +172.5 s copy of 69.21–241.71 s, or the reverse, choosing per section.** Only 39 % of pass-1 notes appear in pass 2, though the `other` stem's pass-to-pass r is 0.93–0.99 in every window.
   - Concrete example, Sors (101.21–117.21 s): pass 1 has 5 notes after 105.2 s (106.75 Bb4, 109.75 F5, 110.26 E5, 110.78 F#5, 114.75 E5). Pass 2 has 30 (Bb4 eighths 106.24–109.02 and 113.74–117.02, F5 111.27–112.04).
   - The `other` stem has Bb4 as its top peak at −11…−20 dB in every second of 105–117 s.
   - Yardstick vln1 windows 103 s and 111 s: chroma 0.605/0.456, missing 0.75/0.78. The reprise windows 279/287 s: 0.712/0.852, missing 0.42/0.43. Pass 2 is the better source for Sors.
   - Pick each section by the higher window chroma × onsetF1. Variant files with each pass copied over the other are in `$W/team-opus/r2/var/vln1.L1.json` / `vln1.L2.json`, and the queued batch scores them.
2. **41.2–49.2 s (score p.5, bars 25–28): Vln I is missing.**
   - The part has one note (43.25 G5) between 38.75 and 49.25 s. Yardstick window 39 s: chroma 0.348, onsetF1 0, missing 0.97. Vln II is in the same state (0.353/0/1.0).
   - The score has an fp held chord in bar 25 (41.2 s) and a Vln I 8va tremolo in bars 27–28 (45.2–49.2 s).
   - The `other` stem's top peaks at 45–49 s are C#6 (−23 dB) with D6 and C6 (−28/−29 dB), held steadily: the tremolo.
   - Add a held or tremolo C#6 at 45.2–49.2 s (as rapid repeated notes if the synth needs onsets; check D6 for a two-note tremolo), and the bar-25 fp chord tone from the score.
3. **207–215 s (Veni): vln1 entry and the 225.7–227.3 s figure.**
   - The score has Vln I entering at bar 115 (205.75 s), 8va. The `other` stem is at −87…−105 dB until 208 s and rises to −40 dB at 209.75 s, so the recording enters at 209.75 s, as pass 1 does. The reprise enters at 383.24 s (= 210.74 s). Use one entry, at 209.75 s.
   - 225.74–227.28 s: 22 notes in 1.5 s alternating D6/Eb6/C#6 at 60-ms spacing. Pass 2 has nothing like it (A6, G5, C#6 scattered). That is a pitch-tracker oscillation. Write a measured trill or tremolo, or a held note, whichever the stem shows, and the same in both passes.
   - Yardstick window 207 s: chroma 0.104. Window 375 s (reprise): 0.101.
4. **175–199 s (Battle march): low chroma 0.43–0.51 (windows 175, 191, 199).** This overlaps the 181–194 s wind runs (P5). The `piano` stem has the 181.25–183.25 s high run (E6/G6/D6, flux onsets every ~0.25 s), which bells already cover. Don't double it in vln1 unless the score shows Vln I on it.
5. **Minor.** In the choruses the part sits a consistent +30…+50 ms behind the bar grid that the choir and form use (e.g. 69.24, 69.50, 69.76 against 69.21 + n·0.25). Harmless for the metric (±70 ms) but audible against the choir. Consider snapping the chorus ostinato to the form grid.

The chorus voicing itself (A4 eighths with Bb4 neighbours, 69.2–73.3 s) looks right and idiomatic. Strings-section chorus windows are 0.76–0.86 chroma and 0.68–0.85 onsetF1.

## Re-review (round 3)

Checked against the revised part file (22:32) and sol's round-3 yardstick table; no new yardstick run was needed. Loop: every note in 69.21–241.71 s has an exact pitch and onset twin at +172.5 s, and the only exceptions are the documented local durations. Pass 1 and pass 2 both have 408 notes, all matched. The only duration exception is the splice A4 at 69.21 s (0.16 s vs 0.19 s), as stated. Range is clean (55–100).

1. P3: done. Sors now comes from the reprise: B-flat4 eighths at 106.24–109.02 and 113.74–117.02 s, F5 at 111.27–112.04 s, matching the stem peaks I cited.
2. Intro: done. Figures run 41.75–45.00 s, then C-sharp6 is held from 45.22 s for 3.93 s. Writing the tremolo as a sustained C-sharp6 is acceptable: D6 is about 6 dB weaker and shows no independent peak. I accept that.
3. Veni: entry at 209.75 s. The 22-note D6/E-flat6/C-sharp6 jitter is gone; in its place are E6 grace notes into F6 at 225.75 and 226.75 s. Done.
4. Battle march: the 181.25–185.12 s mallet attacks are left to bells. Done; it stays provisional, as sol says.
5. Chorus grid: attacks are at 69.21 + n·0.25 s. Done.

VERDICT: APPROVE
