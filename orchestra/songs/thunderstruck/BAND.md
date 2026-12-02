# Thunderstruck — Band Transcription & Voice Fitting

Instrumental band score, 10-member roster, and fitted FartBench voices for the Shrillfarttonic Orchasstra's non-commercial parody homage to AC/DC's *"Thunderstruck"* (1990, Angus Young and Malcolm Young). All shipped audio is synthesized from the committed score and voice specs; no audio from the private isolated stems is committed or distributed.

## Tempo, Tuning, and Beat Grid

- **Tuning:** Standard E–A–D–G–B–E (`A = 440 Hz`). `librosa.estimate_tuning` measured **+4.0 cents** overall on `guitars.wav` (30 s windows: `+1` to `+6` cents) and **−7.0 cents** on `bass.wav`. No tuning offset is applied.
- **Meter & Origin:** 4/4 time, **292.049 s** duration, **651 tracked beats / 163 bars**.
  - **Bar 1, Beat 1 (`barOrigin`):** `0.555 s` — the first fretted D♯4 (fret 4) of Angus Young's intro riff and the first quarter-note drum pulse, preceded by a single 16th-note open B3 pickup at `0.470 s`.
  - **Snare phase:** Consistently on beats 2 and 4 across all 157 full band bars (no 2/4 turnaround bars or phase slips).
- **Live Studio Tempo Drift:** Measured from `drums.wav` at 5 ms resolution via dynamic-programming beat tracking (written to the private handoff file `beat-grid.json`):
  - Median IBI: `0.4500 s` (**133.33 BPM**); mean across the full performance: **134.02 BPM**.
  - First half (`0–150 s`, Intro through Verse 2): steady **133.33 BPM**.
  - Pre-chorus 2 / Chorus 2 (`150–180 s`): slight pullback to **~132.3–132.6 BPM**.
  - Guitar solo, Bridge, and Final Choruses (`180–280 s`): live push from **134.2 BPM** up to **136.5–137.1 BPM**.
- Tracking the true beat-by-beat grid prevented multi-beat drift in the second half of the song and locked every riff 16th-note and chord hit to the live performance.

## Roster (10 Players)

Defined in `data/roster.json` using standard orchestra sections (`percussion`, `strings`, `brass`, `choir`) and renderer-compatible IDs (`bd`, `snare`, `cym`, `cb`, `ten`, `alto`, `sop` plus dedicated guitar parts `riff`, `rhythm`, `solo`):

| ID | Name | Section | MIDI Range | Stem | Base Preset | Role |
| --- | --- | --- | --- | --- | --- | --- |
| `bd` | Kick | `percussion` | `null` | `drums` | `basso` | Kick drum and Verse 1 / Bridge backbeat stomp |
| `snare` | Snare | `percussion` | `null` | `drums` | `morse` (`burst: 0`) | Backbeat snare crack on beats 2 & 4 |
| `cym` | Hats & cymbals | `percussion` | `null` | `drums` | `gamble` | Intro quarter-note pulse, 8th-note hi-hats, downbeat crashes |
| `cb` | Bass | `strings` | `[28, 55]` | `bass` | `outboard` (`burst: 0`) | Cliff Williams's driving 8th-note bass line (enters Bar 21, 36.5 s) |
| `riff` | Riff guitar | `strings` | `[52, 79]` | `guitars` | `reveille` | Dedicated bright, cutting valve for Angus's B-string hammer-on/pull-off riff + upper chord-riff hooks |
| `rhythm` | Rhythm guitar | `strings` | `[40, 68]` | `guitars` | `chesterfield` | Malcolm's 3-note power chords (`B5`, `A5`, `E5`, `E`, `D5`, `G5`, `F♯5`, `C♯5`; enters Bar 29, 50.9 s) |
| `solo` | Lead guitar | `brass` | `[59, 91]` | `guitars` | `squeaker` | Angus's main guitar solo (Bars 106–116, 190.2–208.2 s) and finale flurry (280.0–290.2 s) |
| `ten` | Thunder chant | `choir` | `[45, 67]` | `vocals` | `chesterfield` | Low gang backing valve doubling `"Thunder!"` shouts & choir body |
| `alto` | Backing alto | `choir` | `[55, 76]` | `vocals` | `reveille` | Mid gang backing valve doubling `"Thunder!"` and `"(ah-ah, ah-ah-ah)"` |
| `sop` | Backing high | `choir` | `[67, 86]` | `vocals` | `balloon` (`bend: 0`) | High falsetto backing valve doubling `"(ah-ah, ah-ah-ah)"` & upper gang screams |

## Transcription Method & Riff References

### Published Tab References (Credit)
The hammer-on/pull-off B-string fret patterns and core `B5–A5–E5` chord progression were cross-referenced against published online guitar transcriptions (no downloaded tab, MIDI, or sheet files were committed):
- **GuitarClub.io** — *AC/DC "Thunderstruck" Intro Riff Tab* (standard tuning B-string pedal-point cells `4-0-7-0`, `5-0-8-0`, and descending `12-0-10-0-9-0-10-0-9-0-7-0-9-0-5-0 / 7-0-4-0-5-0-4-0-5-0-4-0-5-0-4-0`): https://guitarclub.io/
- **Ultimate Guitar** — *AC/DC "Thunderstruck" Guitar Tab & Chords* (`B5`, `A5`, `E5` verse/chorus power-chord progression and song structure): https://www.ultimate-guitar.com/
- **JustinGuitar / Guitar Alliance** — *Thunderstruck Riff & Tempo Reference* (standard tuning, 4/4, ~133–135 BPM): https://www.justinguitar.com/ · https://guitaralliance.com/

### Stem Alignment & Separation Strategy
1. **Stereo guitar unmixing (`guitars.wav`):** Inspection revealed clean stereo panning between Angus Young (panned right, `L/R = 0.45` in intro) and Malcolm Young (panned left, `L/R = 2.08` in Verse 1, `L/R` correlation `0.091`). High-passing `R - 0.32 * L` above 215 Hz isolates Angus's hammer-on riff even underneath Malcolm's B5 chords in Bars 29–52.
2. **Riff guitar (`riff`):** Aligned the four B-string 16th-note cells (`A1`, `A2`, `B1`, `B2`) onto the tracked beat grid, snapped every 16th-note onset to the 5 ms right-channel flux peak within ±28 ms (preserving Angus's slight pull-off micro-timing groove and opening open-B3 pickup at `0.470 s`), and verified each bar against the stem. Confirmed 53 hammer-on riff bars (Bars 1–52 continuously + Bar 61 return) plus upper-register chord-riff hooks in Choruses and Bridge.
3. **Rhythm guitar (`rhythm`):** Enters at Bar 29 (`50.92 s`), respects the dramatic Bar 90 stop (`160.8–162.6 s`), and tracks 3-note rock power chords (root + 5th + octave) from the left/mid guitar channels via Viterbi chord tracking and strum-flux peak segmentation.
4. **Lead guitar (`solo`):** High-register (`> 280 Hz`, MIDI 62–88) Viterbi harmonic ridge over the main guitar solo (`190.2–208.2 s`) and finale flurry (`280.0–290.2 s`), with note starts snapped to pick-transient flux peaks.
5. **Bass (`cb`):** Autocorrelation-guided harmonic-comb Viterbi tracking (MIDI 28–55) on `bass.wav` with 8th-note flux re-attack splitting.
6. **Drums (`bd`, `snare`, `cym`):** 24 kHz (5 ms hop) 5-band flux detector separating low kick/floor-tom (`30–125 Hz`), snare crack (`140–4800 Hz`), and high hi-hat/crash air (`4800–11500 Hz`), plus a separate quiet threshold for the Bars 1–16 intro quarter-note pulse.
7. **Gang backing vocals (`ten`, `alto`, `sop`):** Stereo side signal `vS = 0.5 * (vL - vR)` cleanly separates wide stereo gang chants (`"Thunder!"`, `"(ah-ah, ah-ah-ah)"`, Bridge, and Outro harmonies; `S/M = 0.25–0.65`) from Brian Johnson's mono center lead vocal (`S/M = 0.08–0.12`). Backing valves stay silent during solo verses and pre-choruses so CHIMERA carries the lead unencumbered.

## Transcription Accuracy Measurements

Measured by `orchestra/tools/check-thunder.py` against the isolated 48 kHz stems:

| Part / Group | Notes | Pitch within ±1 st (exact) | Pitch within ±1 st (oct-folded) | Onset F1 (±70 ms) | Chroma (global / 8 s) | Notes |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| `riff` (hammer-on intro, `0–50.9 s`) | 449 | **85.2%** (comb) | — | **0.805** (`0.798` @ ±35 ms) | — | Pure solo guitar intro |
| `riff` (all 53 hammer-on bars) | 849 | **72.1%** (comb) / 69.7% (CQT) | **76.5%** | **0.795** | — | Includes under Malcolm's B5 (Bars 29–52) |
| `riff` (full part) | 1,150 | **78.0%** (CQT) | — | **0.672** | **0.771** / 0.740 | Synthesized valve vs score: **525/525 (100.0%)** |
| `rhythm` | 2,019 (673 hits) | **61.4%** | **96.5%** | **0.633** | **0.760** / 0.746 | 3-note power chords (`B5`, `A5`, `E5`, `E`, etc.) |
| `solo` | 102 | **70.5%** | **74.7%** | **0.366** | **0.682** / 0.689 | Main solo (`190.2–208.2 s`) + finale (`280–290.2 s`) |
| `cb` (bass) | 1,011 | **85.1%** | **95.9%** | **0.806** | **0.704** / 0.708 | Independent FFT check: **10.0 ¢ median**, **98.0%** ≤ 50 ¢ |
| `bd` (kick) | 715 | — | — | **0.681** (`0.639` @ ±35 ms) | — | vs `35–130 Hz` low band (`≥ 28.8 s`) |
| `snare` | 458 | — | — | **0.825** (`0.825` @ ±35 ms) | — | vs `350–2400 Hz` crack band (`≥ 28.8 s`) |
| `cym` (hats & cymbals) | 1,008 | — | — | **0.837** (`0.837` @ ±35 ms) | — | vs `5–11.5 kHz` air band (incl. intro pulse) |
| `ten` + `alto` + `sop` (backing) | 629 (`185/222/222`) | **54.1%** | **73.5%** | **0.406** | **0.909** / 0.849 | Backing regions only (`vS`-isolated) |

### Shared Yardstick (`orchestra/tools/check_part.py`, 8 s windows)

| Stem Group | Parts | Notes | Chroma | Onset F1 | Missing | Extra |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `drums.wav` | `bd`, `snare`, `cym` | 2,181 | — | 0.564 | 0.793 | 0.000 |
| `bass.wav` | `cb` | 1,011 | 0.708 | 0.716 | 0.058 | 0.000 |
| `guitars.wav` | `riff`, `rhythm`, `solo` | 3,271 | 0.748 | 0.639 | 0.054 | 0.000 |
| `vocals.wav` | `ten`, `alto`, `sop` | 629 | 0.738 | 0.215 | 0.412 | 0.000 |

*(Note: `vocals.wav` `missing = 0.412` is intentional because the backing valves stay silent during Brian Johnson's solo verses and pre-choruses; `drums.wav` `missing` reflects fixed percussion hit durations vs continuous cymbal/room decay.)*

## Voice Fitting (`data/voices.json`)

Fitted against 44.1 kHz resampled mono stems via `orchestra/tools/fit-thunder.ts` using the same harmonic-profile / 7-band percussion fingerprint, YIN pitch check, fart guard rails, and distinctness criterion (`τ = 0.25`) as `fit_voices.ts`. All 10 voices improved over their starting presets, with **0 pairs below `0.25`** (minimum pair distance `0.315` for `alto`/`sop`; `riff`/`rhythm` separated from `0.264` to `0.927`).

| Member | Fit Before | Fit After | YIN Pitch Median | Exposed Notes | Mix Gain | Scaled Active Level |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `bd` | 1.014 | **0.849** | — | 10 | 1.690 | −16.5 dB |
| `snare` | 1.821 | **1.271** | — | 10 | 1.990 | −13.0 dB (−17.0 post-trim) |
| `cym` | 2.046 | **1.894** | — | 10 | 0.4656 | −24.5 dB |
| `cb` | 1.217 | **1.048** | **1.0 ¢** | 10 | 1.118 | −19.5 dB |
| `riff` | 1.456 | **1.352** | **1.1 ¢** | 10 | 0.7943 | −15.5 dB |
| `rhythm` | 1.378 | **1.063** | **19.0 ¢** | 10 | 0.8597 | −18.0 dB |
| `solo` | 1.649 | **1.192** | **11.7 ¢** | 10 | 2.200 | −15.3 dB |
| `ten` | 1.737 | **0.954** | **2.0 ¢** | 4 | 0.3792 | −25.5 dB |
| `alto` | 1.526 | **1.147** | **4.4 ¢** | 7 | 0.4393 | −26.5 dB |
| `sop` | 1.089 | **0.914** | **6.6 ¢** | 10 | 0.4172 | −26.5 dB |

- **Riff valve verification:** Rendering the first 60 s of `riff.json` with its fitted `reveille` voice (`pressure: 0.76, tension: 0.429, wetness: 0.079, flutter: 0.14, breath: 0.08, potency: 0.402, decay: 0.061, surface: 2`) produced **525/525 hammer-on notes (100.0%)** within ±1 semitone of the written score (`peak = 0.805`, `rms = 0.200`).
- **Level calibration:** Because the four isolated stems were independently mastered (`bass.wav` RMS `0.20` vs intro `guitars.wav` RMS `0.04`), gains were calibrated on each rendered part's active 75th-percentile K-weighted energy so `riff` (`−15.5 dB`) and `solo` (`−15.3 dB`) cut cleanly above `rhythm` (`−18.0 dB`) and `cb` (`−19.5 dB`), `bd`/`snare` hit solidly (`−16.5`/`−17.0 dB` post-`SNARE_TRIM`), `cym` adds light shimmer (`−24.5 dB`), and the three backing choir valves sit tastefully behind CHIMERA vocals (`−25.5` to `−26.5 dB`).

## Known Gaps

- **Solo onset F1 (`0.366`):** Angus's solo uses sustained blues string bends, vibrato, and legato hammer-ons over loud rhythm chords; broadband onset detection on `guitars.wav` fires heavily on the backing rhythm strums while missing soft legato bends, lowering onset F1 even though pitch accuracy is `70.5%` (`74.7%` pitch-class).
- **Hammer-on riff under Malcolm's B5 (Bars 29–52):** Stereo unmixing (`R - 0.32 * L`) removes most left-panned bleed, but room reverb from Malcolm's B5 chord still lowers measured pitch agreement from `85.2%` (solo intro) to `72.1%` across all 53 hammer-on bars; the written notes themselves follow the verified riff cleanly.
- **Backing vocal pitch (`54.1%` exact / `73.5%` octave-folded) and onset F1 (`0.406`):** `"Thunder!"` is a raspy multi-voice gang shout with strong upper formant noise (`780–950 Hz`) rather than pure pitched choir singing, and the soft breathy `"(ah-ah, ah-ah-ah)"` attacks have gradual envelopes compared to percussive onsets. Global chroma in backing regions is `0.909`.
- **Kick onset F1 (`0.681`):** Low-end floor-tom and snare-bottom resonance in `drums.wav` (`35–130 Hz`) produces extra reference peaks (`992` vs `715` detected kicks); `snare` (`0.825`) and `cym` (`0.837`) are tighter.
- **Cymbal timbre fit (`1.894`):** High-frequency metallic crash wash (`> 6 kHz`) cannot be fully replicated by a pressure-driven slit valve under the fart guard rails, though the `gamble` fit moves centroid and decay in the right direction.

## Reproduce

```bash
PY=/home/farrell/scratch/agent-tmp/runtime/task-Abp1PiG1/ymt3/bin/python
STEMS=/path/to/stems
WORK=/path/to/band

# 1. Analyse private 48 kHz stems
OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 \
agent-run --cores 1 --mem 896M --est 30s --label "Transcribe Thunderstruck" -- \
  $PY orchestra/tools/transcribe-thunder.py "$STEMS" "$WORK"

# 2. Arrange all 10 parts (requires $WORK/beat-grid.json)
$PY orchestra/tools/arrange-thunder.py "$WORK"

# 3. Measure accuracy against stems
OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 \
agent-run --cores 1 --mem 896M --est 30s --label "Check Thunderstruck" -- \
  $PY orchestra/tools/check-thunder.py "$STEMS" "$WORK" --json "$WORK/check.json"

# 4. Fit all 10 voices and mix gains (after resampling stems to 44.1 kHz mono in $WORK/stems44k)
agent-run --cores 5 --mem 768M --est 50s --label "Fit Thunderstruck voices" -- \
  bun orchestra/tools/fit-thunder.ts --stems44k "$WORK/stems44k" --work "$WORK" --jobs 4
```
