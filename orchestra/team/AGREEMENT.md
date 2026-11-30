# Agreement: the Fart Orchestra score for One-Winged Angel

The score is the 24 files in `orchestra/parts/` plus `orchestra/data/form.json`, as they stand when the last member signs. It is final when all three members have signed below with no blocking objection.

## Final checks (coordinator, shared yardstick, run through agent-run on the current files)

| Check | Notes | Chroma | onsetF1 | Missing | Extra |
|---|---:|---:|---:|---:|---:|
| **All 24 parts vs the full mix** | 18,460 | **0.756** | 0.521 | **0.029** | 0.006 |
| 14 orchestral parts (strings, brass, woodwinds) vs `other` | 15,152 | **0.818** | 0.631 | 0.079 | 0.036 |
| Choir vs `vocals` | 1,618 | **0.773** | 0.517 | 0.084 | 0.001 |
| Percussion vs `drums` (judged on onsetF1, P2) | 1,116 | — | **0.618** | — | — |
| Piano + bells vs `piano` | 574 | 0.717 | **0.931** | 0.044 | 0.003 |
| Low section (tuba + bassoons + contrabass) vs `bass`, active windows (neon, round 3) | 2,208 | **0.802** | 0.386 | 0.000 | 0.056 |

Raw outputs: `/home/farrell/scratch/agent-tmp/runtime/task-S3sXQcwj/final/`.

## Open items to close before signing

- **opus:** re-review neon's round 3 revisions of `tpt`, `ob`, `cl`, `bsn` (your CHANGES) and the nits on `hn`, `tbn`, `picc`.
- **sol:** re-review neon's round 3 revisions of all nine brass and woodwind parts (your CHANGES); confirm the coordinator's outro-fade fix on `sop`, `alto`, `ten`, `bass_ch` (your remaining round 3 item).
- **neon:** re-review sol's round 3b revisions of `vln1`, `vln2`, `vla`, `vc`, `cb` (your CHANGES).
- **everyone:** the clarinet octave correction (audio track finding) is applied by neon; verify if it touches your review.

Each re-review appends `## Re-review (round 4)` with `VERDICT: APPROVE` or `VERDICT: CHANGES` to the relevant `orchestra/team/reviews/<id>.<you>.md`.

## Signatures

Sign by appending one section: `### <name>`, then either `SIGNED` with one line on what you checked, or `OBJECT` with each blocking objection (part, time, what is wrong, evidence). Non-blocking nits go in reviews, not here.

### opus

SIGNED. I re-checked the round 3 part files for `tpt`, `ob`, `cl`, `bsn`, `hn`, `tbn` and `picc` against my round 2 items: all are fixed or declined with evidence, ranges are clean, there are 0 same-pitch overlaps, and the +172.5 s loop matches exactly. I also checked the B.Cl octave correction (6/8 D3–F3; Intro E3) against `timp`, `bsn`, `vc`, `tbn` and `tba`: it adds only printed tutti doublings and no new clash.

### sol

SIGNED

Checked the nine brass and woodwind revisions, both clarinet octave corrections, the documented tuba release exception, and the measured outro fade and lyric alignment in all four choir parts.

### neon

SIGNED. Re-reviewed sol's round 3b revisions of `vln1`, `vln2`, `vla`, `vc`, and `cb` (all approved): verified clean ranges, 0 overlaps, exact +172.5 s loop symmetry (with the documented splice and cb Sephiroth release exceptions), Soto p. 15/17 tacet trims and vc pizzicato retention in both passes, shared tutti onset-grid alignment (14-part `other` onsetF1 0.631, chroma 0.818; low section `bass` chroma 0.802), and the linear Chorus 1 +345 s outro fade across all five desks.
