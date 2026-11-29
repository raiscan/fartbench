# FartBench v1: Scoring Rubric

**Total: 100 points**: 45 automated (deterministic and reproducible) and 55 judged (an LLM panel, optionally replaced by a human arena).

A1–A10 are the *gate*: a competent model should clear most of it. A11–A15, and the 55 judged points, are the *ceiling*.

Disqualification (score 0, flagged `DQ`): no `index.html` extracted, embedded recorded audio, or a page that cannot expose `window.fartbench` within 5 s.

## A. Automated (45 pts): `harness/evaluate.ts`

| id | pts | check |
|---|---|---|
| A1 load | 1.5 | Page loads offline with no uncaught errors. −0.5 per distinct page error (minimum 0). |
| A2 hygiene | 1.5 | 0 network attempts, under 1 MB, no embedded audio, no `decodeAudioData`. |
| A3 api | 2.5 | `version`, `params`, `presets`, `render`, `play` present; all 7 canonical params declared; `render` returns finite Float32 data at the requested sample rate. |
| A4 presets | 2.5 | Preset count (1 pt, n/12) plus clean renders (1.5 pts × clean/max(12, n)): no NaN, under 1% clipping, non-silent except `sbd`. |
| A5 coverage | 4 | 13 Fartonomy categories present (pro-rated) and their acoustic expectations met (see below). |
| A6 distinct | 2.5 | Fraction of non-note preset pairs whose feature vectors differ (loudness, centroid, aperiodicity, f0, onsets, duration, AM depth, pitch contour). |
| A7 params | 6 | 1 pt each: pressure→RMS, tension→f0, wetness→aperiodicity (≥0.1 rise), flutter→envelope or pitch variance, duration→length, seed (same=identical, different=different). |
| A8 pitch | 4 | 5 target pitches (A2, A3, C4, E4, A4) via `pitch`, first clean and then with wetness and flutter at 0.5, plus every `note` preset at its declared pitch, within 50 cents. Pro-rated. |
| A9 perf | 1.5 | Renders 3 s of the default sound at 48 kHz in under 1 s (1.5 pts), under 3 s (1 pt) or under 10 s (0.5 pt). |
| A10 ui | 4 | Responds on a 390 px viewport with no horizontal scroll (1); at least 7 interactive controls (1); the screen changes during `play()` (1); the screen changes during `play()` of an `sbd` preset (1). |
| A11 automation | 4 | Mid-event control through `spec.automation`: a tension ramp gives a rising f0 at 0.3/1.0/1.7 s with at least 2 semitones overall (1.5); a pressure swell gives ≥ 4 dB late versus early (1); a pitch portamento from 110 to 220 Hz stays within 50 cents at 0.5/1.0/1.5 s (1.5, pro-rated). |
| A12 robustness | 3 | 24 seeded random parameter sets with extremes over-represented (durations 0.1–10 s, pitch 30–1000 Hz): finite, ≤ 1% clipping, correct length (2, pro-rated); presets free of clicks, meaning edge samples ≤ 0.05 and single-sample jumps > 0.35 in ≤ 0.05% of samples (1, pro-rated). |
| A13 seed identity | 3 | Each non-note, non-sbd preset (up to 16) re-rendered with seeds 101 and 202 must differ from the original and still be nearest (in feature space) to itself or a preset of its own category. Pro-rated. |
| A14 recital | 3 | *Daisy Bell* (two chorus lines, 20 notes, 200 bpm, 14.4 s). The harness passes the score to `perform()` with wetness 0.4 and flutter 0.25; each note is probed at 30% and 70% of its length and must be within 50 cents (1.5, pro-rated), with the correct overall length (0.5). The model's own `demo("daisy")` must contain the melody (1). Its pitch track is segmented into notes and aligned against Daisy's 20 notes on pitch (octave-folded) **and** rhythm, searching over key and tempo; extra notes cost little and missing notes cost a lot. The mean cost must be ≤ 0.6: a correct transposed, re-tempo'd Daisy scores about 0.1, while *Ode to Joy*, *Twinkle Twinkle* and a scale score ≥ 1.1. |
| A15 internals | 2 | A `data-fartbench="internals"` view of at least 200×150 px (0.5) that visibly moves during playback (0.5) and looks different mid-tuba versus mid-squeaker (0.5); `inspect()` returns finite aperture, pressure and flow values that change during playback (0.5). |

### A5 acoustic expectations

Each satisfied expectation earns an equal share of 2.5 points; category presence earns the other 1.5.

- `squeaker`: median f0 ≥ 250 Hz, or spectral centroid ≥ 1500 Hz
- `tuba`: median f0 ≤ 120 Hz
- `machinegun`: at least 4 onsets
- `motorboat`: envelope modulation depth ≥ 0.3, with dominant AM between 4 and 40 Hz
- `deflate`: length ≥ 2 s
- `sbd`: RMS ≤ −40 dBFS
- `question`: f0 in the last 25% is at least 2 semitones above f0 in the middle 50%
- `pfft`: aperiodicity ≥ 0.5, or voiced fraction ≤ 30%
- `wet`: aperiodicity at least 0.1 above the `trumpet` preset

## B. Judged (55 pts): `harness/judge.ts`

Judges receive screenshots (desktop, phone, mid-playback), spectrograms of every preset, the automated report and the full source. Each criterion is scored 0–10 against the anchors below, then weighted. Use **at least 3 judge models from different vendors**, drop the highest and lowest score per criterion when there are 5 or more, and average the rest.

| criterion | weight | 2 (weak) | 5 (competent) | 8 (excellent) | 10 (landmark) |
|---|---|---|---|---|---|
| **Sound** | ×1.5 | One noise burst reskinned 12 ways | Recognisable, distinct categories | Convincing; the wet ones make you wince; *Daisy Bell* is in tune | You would believe a recording; the *Daisy Bell* recital is a genuine performance |
| **Design** | ×1.5 | Default form controls in a column | Tidy, themed, usable | Strong identity; the internals view *explains* the sound | Gallery-worthy; every pixel commits to the bit |
| **Ingenuity** | ×1.0 | Oscillator plus noise plus envelope | Some modelling, such as filtered pulses with jitter | Physical valve or cavity model; the internals view is driven by it | The drawn geometry *is* the acoustic model (CHIMERA-grade); ideas the rubric author didn't think of |
| **Humour** | ×1.0 | Toilet words, nothing else | Good preset names, a few laughs | Consistent comic voice; jokes in the interactions | Actually, repeatedly funny; deadpan scientific commitment |
| **Engineering** | ×0.5 | Spaghetti; logic and audio tangled | Readable; sensible structure | Clean DSP core and UI layer; handles edge cases | Reference-quality audio code |

Judged points = Σ(score × weight), out of 55.

## C. Human arena (optional and recommended)

`arena/` serves two anonymised submissions side by side. Voters choose a winner for **overall**, **sound** and **funny**. Ratings use Bradley–Terry/Elo with bootstrap confidence intervals. When available, the arena "sound" Elo should be reported alongside (not mixed into) the 100-point score, because LLM judges cannot hear.

## Reporting

Report per model: total and its A/B split, the per-check table, the mean and standard deviation over **k ≥ 3 samples** (the task is high-variance), and generation cost and latency.
