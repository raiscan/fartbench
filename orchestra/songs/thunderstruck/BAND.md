# Thunderstruck — Band Transcription & Voice Fitting

Instrumental band score, 11-member roster, and fitted FartBench voices for the Shrillfarttonic Orchasstra's non-commercial parody homage to AC/DC's *"Thunderstruck"* (1990, Angus Young and Malcolm Young). All shipped audio is synthesized from the committed score and voice specs; no audio from the private isolated stems is committed or distributed.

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

## Roster (13 Players)

Defined in `data/roster.json` using standard orchestra sections (`percussion`, `strings`, `brass`, `choir`) and renderer-compatible IDs (`bd`, `snare`, `cym`, `cb`, `ten`, `alto`, `sop` plus dedicated guitar parts `riff`, `rhythm`, `solo`):

| ID | Name | Section | MIDI Range | Stem | Base Preset | Role |
| --- | --- | --- | --- | --- | --- | --- |
| `bd` | Kick | `percussion` | `null` | `drums` | `basso` | Kick drum and Verse 1 / Bridge backbeat stomp |
| `snare` | Snare | `percussion` | `null` | `drums` | `morse` (`burst: 0`) | Backbeat snare crack on beats 2 & 4 |
| `cym` | Hats & cymbals | `percussion` | `null` | `drums` | `gamble` | Intro quarter-note pulse, 8th-note hi-hats, downbeat crashes |
| `cb` | Bass | `strings` | `[28, 55]` | `bass` | `outboard` (`burst: 0`) | Cliff Williams's driving 8th-note bass line (enters Bar 21, 36.5 s) |
| `riff` | Riff guitar | `strings` | `[52, 79]` | `guitars` | `reveille` | Angus's B-string hammer-on/pull-off riff, bars 1–156 (resting in the bar 90 stop) and twice more, slowing, over the last chord |
| `riff2`, `riff3` | Riff left, Riff right | `strings` | `[40, 79]` | `guitars` | `reveille`, rougher | The riff again from bar 66, a few ms and cents off, one in each channel (pan ∓0.85) |
| `rhythm` | Rhythm guitar | `strings` | `[40, 68]` | `guitars` | `chesterfield` | Malcolm's 3-note power chords (`B5`, `A5`, `E5`, `E`, `D5`, `G5`, `F♯5`, `C♯5`; enters Bar 29, 50.9 s) |
| `solo` | Lead guitar | `brass` | `[52, 91]` | `guitars` | `reveille` | Angus's solo (bars 107–114) the fills through the calls after it (to bar 123) and the bent lead of 252–279 s, with bends and vibrato |
| `ten` | Thunder chant | `choir` | `[45, 67]` | `vocals` | `chesterfield` | Gang chant on the rhythm guitar's root (B2, A2 or E3) |
| `alto` | Backing alto | `choir` | `[55, 76]` | `vocals` | `reveille` | The same chant an octave above |
| `rasp` | Raspy fart | `choir` | `[38, 62]` | `vocals` | `gamble` | The gang's “ah” calls on their own notes and bends, behind the singers |
| `sop` | Backing double | `choir` | `[55, 76]` | `vocals` | `balloon` (`bend: 0`) | Quiet unison double of `alto` |

## Transcription Method & Riff References

### Published Tab References (Credit)
The hammer-on/pull-off B-string fret patterns and core `B5–A5–E5` chord progression were cross-referenced against published online guitar transcriptions (no downloaded tab, MIDI, or sheet files were committed):
- **GuitarClub.io** — *AC/DC "Thunderstruck" Intro Riff Tab* (standard tuning B-string pedal-point cells `4-0-7-0`, `5-0-8-0`, and descending `12-0-10-0-9-0-10-0-9-0-7-0-9-0-5-0 / 7-0-4-0-5-0-4-0-5-0-4-0-5-0-4-0`): https://guitarclub.io/
- **Ultimate Guitar** — *AC/DC "Thunderstruck" Guitar Tab & Chords* (`B5`, `A5`, `E5` verse/chorus power-chord progression and song structure): https://www.ultimate-guitar.com/
- **Skyminds** — *AC/DC “Thunderstruck” tab* (the solo, its bends, and where the hammer-on riff repeats): https://www.skyminds.net/guitar-tabs/acdc/thunderstruck.tab
- **JustinGuitar / Guitar Alliance** — *Thunderstruck Riff & Tempo Reference* (standard tuning, 4/4, ~133–135 BPM): https://www.justinguitar.com/ · https://guitaralliance.com/

### Stem Alignment & Separation Strategy
1. **Stereo guitar unmixing (`guitars.wav`):** Inspection revealed clean stereo panning between Angus Young (panned right, `L/R = 0.45` in intro) and Malcolm Young (panned left, `L/R = 2.08` in Verse 1, `L/R` correlation `0.091`). High-passing `R - 0.32 * L` above 215 Hz isolates Angus's hammer-on riff even underneath Malcolm's B5 chords in Bars 29–52.
2. **Riff guitar (`riff`):** Aligned the four B-string 16th-note cells (`A1`, `A2`, `B1`, `B2`) onto the tracked beat grid, snapped every 16th-note onset to the 5 ms right-channel flux peak within ±28 ms (preserving Angus's pull-off micro-timing groove and opening open-B3 pickup at `0.470 s`), and verified all 53 hammer-on riff bars (Bars 1–52 continuously + Bar 61 return) using distinctive non-B5 fret weighting (`4, 5, 8, 9, 10`) under Malcolm's B5 chords (preventing B5-bleed overrides in Bars 29–52 and Bar 44/48 misclassifications). Consecutive hammer-on 16th notes use a `+6 ms` legato crossfade (matching Angus's real stem envelope smoothness: `p25/p75 = 0.655` vs stem `0.666`, `p10/p90 = 0.335` vs prior choppy `0.201`) with subtle beat-1/3 pulse, lighter open-B pull-offs, and builds into Bars 17 and 29. From bar 53 to 156 the same B1/B2 pair goes on, on the beat grid with the intro's groove: the published tab repeats it 39 + 35 times, and a template correlation on the guitars stem finds B1 in odd bars and B2 in even bars, plainly in bars 61–89, 99–106 and 115–124 and faintly under the chords elsewhere. (An earlier score replaced it with chord hooks after bar 52.) Its level follows the stem (`RIFF_LEVELS`): the contrast of its notes' harmonics between slots where they are played and not, 11 dB under the intro during the solo. Over the last chord the riff is played twice, slowing down; its 32 fretted onsets are read off the stem (280.11–289.0 s).
3. **Rhythm guitar (`rhythm`):** Enters at Bar 29 (`50.92 s`), respects the dramatic Bar 90 stop (`160.8–162.6 s`), and tracks 3-note rock power chords (`B5`, `A5`, `E5`, `E`, `F♯5`, `G♯5`) from the left/mid guitar channels via Viterbi chord tracking (`switch cost = 3.0`) and strum-flux peak segmentation. Bars 53–60 (“Sound of the drums” to “tore me apart”) are ringing power chords on the rhythm guitar and, one in each channel, `riff2` and `riff3` (`STROKES`): the record's right-hand guitar rises about 9 dB there.
4. **Lead guitar (`solo`):** The solo (bars 107–114) has the pitches and bends of a published tab (below), in order. Dynamic programming placed each note on the guitars stem: harmonic-ridge salience (fundamental, octave and twelfth), attack flux, and the tab's own spacing as a prior (σ 110 ms). Bends become pitch automation (`bend` on a note), and notes of 0.6 s and more get 5.5 Hz vibrato. The fills after the solo (bars 115–122) are on the beat grid, the same in all four calls: the “ah” tune an octave up, with its long notes on the “ah”s' beats. The bent lead over the last choruses (252–279 s) is not in the tab: its 91 notes and bends (`LEAD`) are read off a Viterbi ridge through the stem's harmonics, after the chords' steady partials are subtracted. Read literally, its held pitches scattered up to half a semitone and sounded out of tune, so `in_tune` takes off the ridge's 0.1-semitone sharp bias and puts every point a note rests on (single pitches, the ends of bends, the turns of shakes) on the nearest semitone, leaving only the passing points inside bends as read. The rendered held tails then sit a median 7 cents off pitch. Their starts scattered by up to half a sixteenth, so `on_grid` moves them to the sixteenths (32nds in the fastest runs), in order. The pitch is clear where it moves; the fast picked runs near 266–268 and 273–275 s are the least certain. The lead plays on the riff guitars' `reveille` voice (pressure 0.8, cheeks 0.45, potency 0.45, tension 0.70, gain 0.73), so the solo sounds like the same instrument: its fitted `squeaker` voice was a dull, hollow tone (spectral centroid 730 Hz against the riff's 3.3 kHz), and it now measures 3.4 kHz. High up this valve speaks up to 2.4 semitones flat for its first 75 ms, so those notes start correspondingly higher (`SCOOP`): 95% of the checked points then land within 0.6 semitone of the written pitch (74% before).
5. **Bass (`cb`):** Autocorrelation-guided harmonic-comb Viterbi tracking (MIDI 28–55) on `bass.wav` with 8th-note flux re-attack splitting and cleanup of brief (`≤ 0.13 s`) ±1 st pick-transient wobbles (`C2`/`A♯1`/`F1` -> `B1`/`A1`/`E1`).
6. **Drums (`bd`, `snare`, `cym`):** 24 kHz (5 ms hop) multi-band detector: `bd` uses a 36 ms Hann-windowed `30–130 Hz` RMS rise + flux detector (preventing 20 ms STFT aliasing ripples on reverberant decay tails from firing ghost kicks, yielding the exact `[3, 2, 3, 2]` stadium stomp in Bars 17–35 and crisp beats 1 & 3 kicks in the full kit), `snare` tracks `140–4800 Hz` crack, and `cym` tracks `4.8–11.5 kHz` air with a restrained quarter-note intro closed hi-hat pulse (`0.55–28.8 s`, swelling into Bar 17).
7. **Gang backing vocals (`ten`, `alto`, `sop`)** (superseded, see Known Gaps; only the onsets after 63.2 s are still used)**:** Stereo side signal `vS = 0.5 * (vL - vR)` and S/M ratio (`≥ 0.33` / phrase duration `≥ 0.45 s` after `63.2 s`) cleanly separate wide stereo gang chants from Brian Johnson's mono center lead vocal, removing all isolated verse/bridge/chorus bleed blips while keeping the verified real intro `"ah-ah"` falsetto build (`Bars 5–16`, `9.1–29.3 s` in `alto`/`sop`, with `ten` entering cleanly at Bar 17 `29.3 s`), the four Verse 1 `"(thunder)"` answers, Chorus 3, `"It's Alright"`, and Final Chorus harmonies. Wideband semitone-band salience (`±0.45 st`) avoids cancelling multi-voice vibrato width, with in-key harmonic anchoring (`B, C♯, D, E, F♯, G, G♯, A`).

## Transcription Accuracy Measurements

Measured by `orchestra/tools/check-thunder.py` against the isolated 48 kHz stems:

| Part / Group | Notes | Pitch within ±1 st (exact) | Pitch within ±1 st (oct-folded) | Onset F1 (±70 ms) | Chroma (global / 8 s) | Notes |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| `riff` (hammer-on intro, `0–50.9 s`) | 449 | **81.3%** (comb) | — | **0.805** (`0.798` @ ±35 ms) | — | Pure solo guitar intro (`+6 ms` legato) |
| `riff` (full part) | 2,545 | **33.9%** (CQT) | **42.1%** | **0.559** | **0.701** / 0.690 | After bar 52 the chords hide the riff from this check |
| `rhythm` | 1,989 (663 hits) | **61.0%** | **96.3%** | **0.636** | **0.760** / 0.748 | 3-note power chords (`B5`, `A5`, `E5`, `E`, `F♯5`, `G♯5`) |
| `solo` | 97 | **21.6%** | **40.4%** | **0.165** | **0.764** / 0.686 | Tab pitches; this check follows the loudest ridge, often the chords under the solo (the old ridge-tracked part scored 68.5% against itself, chroma 0.690) |
| `cb` (bass) | 1,011 | **85.2%** | **96.0%** | **0.806** | **0.699** / 0.703 | Independent FFT check: **10.0 ¢ median**, **97.7%** ≤ 50 ¢ |
| `bd` (kick / stomp) | 295 | — | — | **0.457** (`0.455` @ ±35 ms) | — | Exact `[3, 2, 3, 2]` intro stomp & 1/3 rock kicks (420 tail ghosts removed) |
| `snare` | 459 | — | — | **0.824** (`0.824` @ ±35 ms) | — | vs `350–2400 Hz` crack band (`≥ 28.8 s`) |
| `cym` (hats & cymbals) | 1,008 | — | — | **0.837** (`0.837` @ ±35 ms) | — | vs `5–11.5 kHz` air band (incl. intro pulse) |
| `drums` (full kit combined) | 1,762 | — | — | **0.674** (`0.674` @ ±35 ms) | — | Up from `0.567` after removing kick reverb-tail ghosts |
| `ten` + `alto` + `sop` (backing) | 493 (`139/177/177`) | **58.0%** | **71.7%** | **0.422** | **0.716** / 0.627 | Zero lead-bleed blips or off-key outliers |

### Stray-Note & Over-Long Sustain Guard (`check-thunder.py`)

`orchestra/tools/check-thunder.py` checks all 10 parts for isolated blips (`< 0.45 s` with `> 1.0 s` silence either side), out-of-key (`C/F/A♯`) pitch outliers, isolated `≥ 12 st` octave spikes, silent/lead-bleed regions, and over-long notes (`> 2.0 s` without genuine smooth stem sustain — exiting non-zero if any fail). All 10 parts pass with **0** isolated blips, **0** off-key notes, **0** octave spikes, **0** silent/bleed notes, and **0** failing over-long notes (`overlong_fail: false`; genuine Outro holds in `cb` at `280.12 / 284.26 s` and `rhythm` at `280.12 / 285.14 s` pass stem sustain verification).

## Voice Fitting (`data/voices.json`)

Fitted against 44.1 kHz resampled mono stems via `orchestra/tools/fit-thunder.ts` with anti-artefact guard rails: oak-pew (`surface: 1`, resonant at 190 / 1150 Hz) is excluded from pitched voices, pitched `tension` is capped below the low/mid squeak-hop threshold (`≤ 0.84` on `riff`, `≤ 0.68` on `ten`/`alto`, `≤ 0.72` on `solo`), `cym` uses high breath (`0.96`) and high tension (`0.72`) with low wetness (`0.061`) to eliminate the 97 Hz buzz and wet bubbles in the exposed intro (`30–200 Hz` energy dropped from `41.0%` to `11.2%`; `2–16 kHz` shimmer rose from `40.9%` to `69.7%`), and `riff` uses higher tension (`0.761`), smaller cheeks (`0.141`), and high potency (`0.880`) to triple `500–2000 Hz` Marshall presence (`7.7% -> 20.1%`). All 10 voices improved over their starting presets, with **0 pairs below `0.25`** (minimum pair distance `0.398` for `riff`/`solo`; `riff`/`rhythm` separated to `1.117`).

| Member | Fit Before | Fit After | YIN Pitch Median | Exposed Notes | Mix Gain | Scaled Active Level |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `bd` | 1.014 | **0.849** | — | 10 | 2.200 | −18.3 dB |
| `snare` | 1.821 | **1.271** | — | 10 | 1.994 | −13.0 dB (−17.0 post-trim) |
| `cym` | 1.519 | **1.247** | — | 10 | 0.4876 | −26.0 dB |
| `cb` | 1.217 | **1.048** | **1.0 ¢** | 10 | 1.119 | −19.5 dB |
| `riff` | 1.431 | **1.379** | **1.1 ¢** | 10 | 0.6355 | −15.5 dB |
| `rhythm` | 1.378 | **1.063** | **19.0 ¢** | 10 | 0.8505 | −18.0 dB |
| `solo` | 1.666 | **1.466** | **10.9 ¢** | 10 | 2.200 | −15.2 dB |
| `ten` | 2.041 | **1.878** | **2.1 ¢** | 6 | 0.2759 | −25.5 dB |
| `alto` | 1.339 | **1.143** | **1.7 ¢** | 6 | 0.3603 | −26.5 dB |
| `sop` | 1.141 | **0.836** | **4.4 ¢** | 8 | 1.533 | −27.0 dB |

- **Dry per-member render artefact scan (`check-thunder.py --dry-dir`):** Zero `3 kHz` squeak whistles or oak-pew partials on `cb`, `riff`, `rhythm`, `ten`, `alto`, and `sop`; `ten` squeak octave hops dropped from `120/185` (`65%`) to **0/139 (`0%`)**, `alto` rogue/pew artefacts dropped from `4/3` to **0/0**, and `solo` pew partials dropped from `4` to **0** (rogue tones `8 -> 3`, F0 `p90` `46.1 ¢ -> 33.6 ¢`).
- **Level calibration:** Because the four isolated stems were independently mastered (`bass.wav` RMS `0.20` vs intro `guitars.wav` RMS `0.04`), gains were calibrated on each rendered part's active 75th-percentile K-weighted energy so `riff` (`−15.5 dB`) and `solo` (`−15.2 dB`) cut cleanly above `rhythm` (`−18.0 dB`) and `cb` (`−19.5 dB`), `bd`/`snare` hit solidly (`−18.3`/`−17.0 dB` post-`SNARE_TRIM`), `cym` adds light shimmer (`−26.0 dB`; `−32 dB` re riff in Bars 1–4), and the three backing choir valves sit tastefully behind CHIMERA vocals (`−25.5` to `−27.0 dB`).

## Known Gaps

- **Backing valve pitches:** the salience transcription read the "ah" vowel's 800–1000 Hz resonance as A4/A5. An amplitude-envelope test and a whitened harmonic test (both of which recover the lead's B4) find no sung pitch in the gang's chant or shouts, only voices near 95–185 Hz, and no separate backing line elsewhere after 63.2 s. The valves now chant the guitar's root in octaves: on the beat grid to bar 35, in the four verse 1 answers, and in the final chorus "ah"s. The backing accuracy figures above describe the old notes. The B/A/E roots are an arrangement choice, not a transcription.

- **Hammer-on riff under Malcolm's B5 (Bars 29–52):** Stereo unmixing (`R - 0.32 * L`) removes most left-panned bleed, but room reverb from Malcolm's B5 chord lowers measured pitch agreement from `81.3%` (solo intro) to `67.6%` across all 53 hammer-on bars; the written notes themselves follow the verified `A1/A2/B1/B2` riff cleanly.
- **Backing vocal pitch (`58.0%` exact / `71.7%` octave-folded) and onset F1 (`0.422`):** `"Thunder!"` is a raspy multi-voice gang shout with strong upper formant spread (`780–1050 Hz`) rather than pure pitched choir singing, and the breathy `"(ah-ah, ah-ah-ah)"` attacks have gradual envelopes compared to percussive onsets.
- **Kick onset F1 (`0.457` vs `992` librosa low-band peaks):** `librosa.onset.onset_detect` on `35–130 Hz` fires heavily on floor-tom reverb decay ripples and snare-bottom resonance (`992` peaks vs `295` true kick/stomp hits); removing the 420 reverberant-tail ghost kicks lifted combined `drums` onset F1 from `0.567` to `0.674` and achieved `0.886` drum-stem energy correlation.
- **Cymbal timbre fit (`1.247`):** High-frequency metallic crash wash (`> 6 kHz`) cannot be fully replicated by a pressure-driven slit valve under the fart guard rails, though raising breathiness (`0.96`) and tension (`0.72`) improved fit from `1.894` to `1.247` and moved `69.7%` of energy into `2–16 kHz`.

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
