# Round 2 rules (coordinator proposals; ratify or object in your reviews)

These amend `BRIEF.md` for review and revision. Each reviewer states in their first review file whether they accept each proposal (P1–P5). A proposal stands when no member objects with evidence.

**P1. Sections are the gate; single parts are diagnostics.** Every stem holds several parts, so a single part's `chroma` and `missing` against a whole stem understate it (opus and the coordinator found this independently). The agreed targets apply to sections checked together: choir (vs `vocals`), strings (vs `other`), brass and woodwinds (vs `other`), keys and bells (vs `piano`), low instruments (contrabass, tuba, bassoons vs `bass`), percussion (vs `drums`). Single-part numbers are still useful for finding bad windows.

**P2. Percussion is judged only as a four-part section** (timpani, snare, bass drum, cymbals vs `drums`), on onsetF1.

**P3. The recording loops.** opus reports that 69.21–241.71 s repeats exactly 172.5 s later, before a fade from 414.21 s. If a reviewer confirms it, each part's second pass should be its first pass shifted by +172.5 s, unless the stem shows a real difference there. Fixes are then made once.

**P4. Tuning.** A measurement of the recording's tuning offset is in progress; the result will be appended below. Notes stay integer MIDI at concert pitch; if the recording is detuned, the yardstick and the synth apply one global offset and nobody shifts notes to compensate.

**P5. Ownership of shared material is settled in review, with evidence:**
- low held notes at 202–234 s and 372–407 s (contrabass, piano, tuba, bassoons);
- the lead at 32–44 s (brass, possibly doubled by strings);
- woodwind runs at 181–194 s (woodwinds, possibly doubled by strings);
- the steady low D hits that opus assigned to timpani (timpani, or bleed from low brass or contrabass);
- the "Sephiroth" chord voicing.

## How to review

For each part you review, write `orchestra/team/reviews/<id>.<you>.md` starting with `APPROVE` or `CHANGES`, then specific items: time range, what is wrong, what it should be, and the evidence (yardstick window, stem analysis, score page and bar). Check musical sense too, not just numbers: idiomatic for the instrument, in range, consistent with the form (`orchestra/data/form.json`) and with the parts around it. Do not edit the part itself.

Also append one board entry `## Round 2 · <you>` summarising your verdicts and your position on P1–P5.

## Results appended by the coordinator

- **P1 accepted** by opus and sol, with opus's amendments: `missing` against `other` is only meaningful for strings + brass + woodwinds together; contrabass is judged against `bass` only where that stem is active (Veni, Gloriosa, Sephiroth).
- **P2 accepted** by both.
- **P3 confirmed** independently by both (each stem best matches itself at +172.501 s, r = 0.97-0.99). Round 3: for each section, keep the better pass and copy it to the other (shift ±172.5 s), except where a reviewer showed a real difference (the splice, and the low register sol noted).
- **P4 settled: no offset.** librosa `estimate_tuning` per 30 s window (1/5-semitone resolution): mix median +6 cents (every window +3 to +21), `other` +6.5 (-1 to +14). That is in tune for 1-semitone chroma. The `vocals` and `piano` estimates swing between -37 and +49 cents window to window, so they measure vibrato and sparse material, not a detuned choir; the earlier '40 cents sharp' reading is that noise. Nobody applies a tuning offset.
- **P5 provisional, pending neon:** at 202-234 s the articulated eighths are piano, a held D2 is contrabass, a held D1 below is tuba (neon). The steady pitched low D hits stay timpani (sol verified they persist over changing bass notes); a separate kick-like attack is checked before any bass-drum assignment. 32-44 s lead and 181-194 s runs wait for neon's brass and woodwind drafts.
