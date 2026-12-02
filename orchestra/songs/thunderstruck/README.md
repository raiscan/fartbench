# Thunderstruck

The Shrillfarttonic Orchasstra's third song is a non-commercial parody homage to AC/DC's “Thunderstruck” (*The Razors Edge*, 1990), written by Angus Young and Malcolm Young. No original recording is used or shipped: the band is physically modelled fart synthesis, and the five singers are CHIMERA.

The band (riff, rhythm and lead guitar valves, bass, kick, snare, cymbals and the vocal valves) is transcribed in [BAND.md](BAND.md). This file covers the vocals, the lyric sync, the stage, the camera and the mix.

## Voices

Five CHIMERA guests sing the lyric sheet. Every word in `data/form.json` names its first singer (`voice`) and any others who sing it at the same time (`with`). The karaoke reads each word once; every one of its singers has its own render, articulators and stage plate.

- **The lead line** is carried by three singers together, so it reads as one large raspy shout:
  - **Lead** (`thunder-lead`), the rasp: CHIMERA's female body at the stem's own pitch, with a high-pressure source and period-doubling roughness. Trials of one body singing all 175 lead words, checked by the alignment described below, gave p90 sync errors of 152 ms (male body at the stem's pitch, 41 words over 60 ms), 50 ms (female, 14 words) and 60 ms (child, 19 words); an octave down the male body gave 40 ms. The first version used the male body a fourth below the stem, which put the melody off the band's harmony on every sustained note.
  - **Body** (`thunder-body`): the male body an octave down, a little smoother. It carries the words, and doubles the “It's alright” breakdown.
  - **Scream** (`thunder-scream`): the female body again at the sung pitch, breathier and rougher, 4 dB down. It joins on every chorus and “Thunderstruck” line and on the verses' rhyme words (63 of 176 lead words), and stays out of the rest of the verses.
  - Each has its own source, a few milliseconds and cents of deterministic scatter per word (`human` in `tools/chimera-rock.ts`), and its own place in the stereo picture. Body has its own tract; Lead and Scream share one.
- **Gang** (`thunder-gang`) shouts the ten intro “Thunder!” calls and the four “(thunder)” answers in the first verse, on F♯3, the fifth of the riff’s B: the stem’s shouts have no steady pitch, and their voices sit near 95–160 Hz. At B2 the sync check lost two of the fourteen. It also sings the “(ah-ah, ah-ah-ah)” lines, with Body below it: F♯3 over B2 up to the first verse, and the rhythm guitar's root in the final chorus. The chant is a crowd with no sung pitch. Its strong G♯5–B5 band is the vowel's resonance, which earlier versions had transcribed as the note.
- **Asides** (`thunder-aside`) sings “Yeah”, “Ow”, “(whoa, baby, baby)” and the “Said, yeah, it's alright / We're doin' fine” breakdown at the stem's pitch, in the female body. It no longer uses CHIMERA's `fry`: that setting put the rendered pitch 2.6 semitones below its target.

The lead and the asides follow the stem's *notes* rather than its raw pitch contour (`notes` in `tools/chimera-speech.ts`). The stem's autocorrelation pitch flips an octave on rasp, consonants and bass bleed. The old lead's target jumped by more than 2.5 semitones between adjacent 10 ms frames 301 times inside phrases. One Viterbi path per phrase over semitones in A♭4–G♯5 now folds flips back once, ignores anything further out, prefers B minor pentatonic plus the A chord's C♯, and drops short leaping runs. A third of the stem's own deviation from each note is kept, up to 0.8 semitone, so bends survive. No voice's target now has such a jump.

The pitch targets were one source of stray tones; a second was a whistle. On a high pressed “ee” the fourth harmonic, near 2.6 kHz, stood up to 15 dB over everything below it. Lead, Scream and Asides open “ee” and “ay” as a belter does (`vowels`), and all three lead sources are less bright. Words also no longer split evenly between syllables when the first is an unstressed pickup (`pickup`): the “a” of “apart” had been held for 430 ms.

All five use the timed English speech planner from the [CHIMERA patch](../../tools/chimera-timed-speech.patch). The patch now also takes an optional per-voice `source` object (pressure, tension, roughness, fry and brightness), which this song uses for the rasp. Without it the CLI renders exactly as before, so Can't Flush This is unchanged. Audio and the 100 Hz articulator tracks for the stage plates come from the same render.

The planner lives in `tools/chimera-speech.ts`, generalised from Can't Flush This's `tools/chimera-flush.ts` (which Flush keeps using unchanged). A song supplies a style: who sings each word, each delivery's register, range, accents and attack lead, and its pronunciations. This song's style is `tools/chimera-rock.ts`. Run through the shared planner with Flush's settings, the generalised code reproduces Flush's CHIMERA input byte for byte. Pitch and envelope come from `tools/vocal-control.py`, the same analysis Flush uses.

## Sections

| Section | Start (s) | Content |
| --- | ---: | --- |
| Intro | 0.000 | The riff alone; six wordless “(ah-ah, ah-ah-ah)” calls from 9.075 s |
| Thunder! | 29.300 | Six “Thunder (ah-ah, ah-ah-ah)”, four “Thunder” |
| Verse 1 | 63.505 | “I was caught…” to “…tore me apart” |
| Chorus 1 | 108.485 | “You've been thunderstruck” |
| Verse 2 | 117.515 | “Rode down the highway…” to “…too kind” |
| Chorus 2 | 158.940 | “Thunderstruck” ×4, “Ooh”, “Yeah” |
| Bridge | 184.310 | “I was shaking at the knees…” “Ow” |
| Guitar Solo | 193.270 | |
| Chorus 3 | 203.975 | |
| It's Alright | 236.020 | The spoken breakdown |
| Final Chorus | 251.885 | To “You've been thunderstruck” |
| Outro | 283.630 | |

Section starts sit on the drum stem's downbeats from the band's beat grid. The studio tempo drifts from about 133.3 to 136.5 BPM, so `form.json` keeps all 163 downbeats and the camera cuts on them.

## Lyric sync

All 228 lyric-sheet tokens were forced-aligned against the vocal stem with the English Wav2Vec2 Base 960h CTC checkpoint (`tools/align-lyrics.py`, the generalised Flush aligner). Each section, and each line inside it, has its own window (`sourceWindows`). The aligned onsets *are* the form's word times; each word is held while the stem sounds, up to its voice's next word or 1.6 s. CHIMERA renders those times, and the karaoke, guest labels and articulator plates read the same times.

The aligner cannot place the gang's vowels, so `tools/chant-thunder.py` puts the chant on the beat grid afterwards: five quarter-note “ah”s from beat 4, every two bars, before the drums as well as after each of the first six “Thunder”s. The six intro calls are not on the lyric sheet; the script adds their 12 tokens to the form. The final chorus “ah”s keep their aligned times.

To verify, each solo CHIMERA render was aligned again, one CTC path per voice through each section (`--whole-sections`), and compared with the cue (`tools/check-lyric-sync.py`). Per-line windows let a sustained phrase-final vowel be claimed by the next line's first consonant. The CTC check cannot place open vowels (“ah-ah”, “Ooh”) because they have no consonant to anchor them. Like Flush's bridge vowels, they are timed instead from the render's 5 ms envelope: the first frame after the preceding trough that reaches a fifth of the word's peak.

Figures are median / p90 / maximum absolute error in ms. The form's times are the source onsets, so the two columns agree.

| Section | Tokens | Source error (ms) | Cue error (ms) |
| --- | ---: | ---: | ---: |
| Thunder! (29.3 s) | 10 | 10.0 / 10.0 / 10.0 | 10.0 / 10.0 / 10.0 |
| Verse 1 (63.505 s) | 61 | 20.0 / 40.0 / 120.0 | 20.0 / 40.0 / 120.0 |
| Chorus 1 (108.485 s) | 3 | 20.0 / 20.0 / 20.0 | 20.0 / 20.0 / 20.0 |
| Verse 2 (117.515 s) | 66 | 30.0 / 70.0 / 330.0 | 30.0 / 70.0 / 330.0 |
| Chorus 2 (158.94 s) | 10 | 25.0 / 102.0 / 750.0 | 25.0 / 102.0 / 750.0 |
| Bridge (184.31 s) | 12 | 20.0 / 40.0 / 40.0 | 20.0 / 40.0 / 40.0 |
| Chorus 3 (203.975 s) | 10 | 20.0 / 80.0 / 80.0 | 20.0 / 80.0 / 80.0 |
| It's Alright (236.02 s) | 15 | 10.0 / 96.0 / 1530.0 | 10.0 / 96.0 / 1530.0 |
| Final Chorus (251.885 s) | 20 | 20.0 / 60.0 / 80.0 | 20.0 / 60.0 / 80.0 |
| All consonant words | 207 | 20.0 / 54.0 / 1530.0 | 20.0 / 54.0 / 1530.0 |
| Open vowels, envelope onset | 21 | — | 22.5 / 32.5 / 47.5 |

Every stacked word, per singer (a word's first singer is in the table above):

| Singer | Words | Cue error (ms) | Against the word's first singer (ms) | Open vowels, envelope (ms) |
| --- | ---: | ---: | ---: | ---: |
| thunder-aside | 20 | 15.0 / 165.0 / 1530.0 | — | — |
| thunder-body | 188 | 20.0 / 50.0 / 2640.0 | 20.0 / 40.0 / 2620.0 | 52.5 / 56.5 / 57.5 |
| thunder-gang | 14 | 10.0 / 17.0 / 20.0 | — | 22.5 / 24.0 / 32.5 |
| thunder-lead | 173 | 20.0 / 50.0 / 330.0 | — | 42.5 / 46.5 / 47.5 |
| thunder-scream | 62 | 20.0 / 50.0 / 80.0 | 0.0 / 20.0 / 120.0 | 37.5 / 37.5 / 37.5 |
| Median of each word's singers | 207 | 20.0 / 54.0 / 760.0 | | |

<details>
<summary>Consonant words over 60 ms</summary>

| Token # | Word | Cue (s) | Render − cue (ms) |
| ---: | --- | ---: | ---: |
| 29 | of | 67.453 | +120 |
| 92 | Broke | 120.233 | +70 |
| 95 | we | 122.052 | −90 |
| 96 | hit | 122.312 | −230 |
| 103 | yeah, | 127.752 | −70 |
| 116 | who | 136.132 | −270 |
| 117 | gave | 136.412 | −270 |
| 124 | rules, | 140.873 | +330 |
| 126 | all | 142.232 | +70 |
| 154 | kind | 158.852 | −90 |
| 165 | Yeah | 179.153 | +750 |
| 181 | yeah, | 213.923 | −80 |
| 182 | yeah, | 217.542 | −80 |
| 190 | it's | 238.942 | +80 |
| 191 | alright | 239.202 | +100 |
| 197 | alright | 246.273 | +90 |
| 202 | fine | 250.792 | +1530 |
| 216 | Thunderstruck | 265.382 | +80 |

</details>

“please?” (+1320 ms before) is within 20 ms in Lead and Scream, “apart” (+380 ms) within 40 ms and “again” (+170 / +140 ms) within 40 ms in every singer. The check still loses Body's copy of the bridge “please?”. Lead's “hit”, “who gave” and “rules,” are misplaced while Body's copies are within 50 ms, and Body's “fine” in the breakdown is on time where the Asides' is not. The single-singer “Yeah” at 179 s is a held vowel. “of” (+120 to +140) is unchanged.

The figures below for the shipped Opus mix were measured on the earlier three-singer mix and have not been repeated.

An earlier Opus mix (before the five-singer cast) was checked as well; the check has not been repeated since. Aligning the encoded `mix.ogg` itself, through the band, put the 207 consonant words at a signed median of +20 ms from their cues. The mix's 1–4 kHz envelope lines up with the dry guest bus at 0 ms lag.

## Levels

`tools/section-levels.py` compares each section's vocal-to-backing loudness (BS.1770, gated) in the original stems against our dry guest and band buses, which `render.ts` writes beside the mix. The record's vocal sits 3.6–7.6 LU under the band. The guests sit a further ~2.4 LU forward than that (`guestDb: −4.2`), so the synthesized words stay intelligible over the fart band. The section-to-section shape follows the record within ±1.3 LU.

The trims in `songs.js` and the per-section word levels in `tools/chimera-rock.ts` follow this table, measured on the shipped mix.

| Section | Original vocal − backing (LU) | Ours (LU) | Ours − original (LU) |
| --- | ---: | ---: | ---: |
| Intro | −2.7 | −1.2 | +1.5 |
| Thunder! | −6.5 | −3.9 | +2.6 |
| Verse 1 | −3.6 | −1.7 | +1.9 |
| Chorus 1 | −7.6 | −5.0 | +2.6 |
| Verse 2 | −4.1 | −0.2 | +3.9 |
| Chorus 2 | −7.3 | −4.7 | +2.6 |
| Bridge | −5.4 | −3.8 | +1.6 |
| Chorus 3 | −5.2 | −3.6 | +1.6 |
| It's Alright | −4.4 | −1.6 | +2.8 |
| Final Chorus | −4.3 | −1.8 | +2.5 |

The 292.05 s master measures −15.3 LUFS integrated. Its limiter ceiling is −3 dBFS (`ceilingDb`), which keeps the Opus encode at −1.7 dBTP; the master WAV peaks at −2.4 dBTP.

## Stage and camera

The ten band valves and the five CHIMERA plates sit on the orchestra's riser arcs at 1.08× the orchestra's card size (`THUNDER_SCALE` in `web/layout.js`):

- Downstage: the three lead singers side by side at 0.8 scale, Body left, Lead centre, Scream right. At that height the wide shots still see the guitars over them.
- Floor: rhythm, riff, lead guitar and bass.
- First riser: cymbals, kick and snare. The cymbals sit in the bathtub.
- Second riser: the backing alto, “Thunder” chant and high valves, with the Asides plate at the left end.
- The Gang plate stands on the loft above the vocal valves.

The eleven edge tiles hold the three guitars and bass, the three drums, the three lead singers and the Gang (`tiles` in `songs.js`). The vocal valves and the Asides play on stage without a tile. On phones, the tiles form the 3×4 grid, and in render mode the twelfth cell is the address card.

The camera is a pure function of the score clock (`thunderCamera`), so every frame is reproducible and render mode can capture any chunk. It cuts on the drum stem's downbeats, and section starts sit on downbeats:

- Intro: one continuous push from the room onto the riff guitar, with wide cuts in the drum build.
- Thunder!: each gang “Thunder” (and each “(thunder)” answer later) cuts over the drums to the Gang plate on the loft. Between the calls the shots alternate between wide, riff and drums by bar.
- Verses: the three lead singers, with rhythm, bass and drums cutaways every fourth bar. Each aside cuts to the Asides plate.
- Choruses: a crane sweep over the stage alternates with the lead singers and the wide shot every bar.
- Guitar solo: the camera sweeps round the front of the lead guitar's card and rises over the section, with a crane on every fourth bar.
- It's Alright: drums, wide, bass and rhythm.
- Outro: a slow pull-back curtain call.

## Reproduce

The private reference directory (`$ORCH_W`) holds the stems, the lyric sheet and every intermediate. **The only CHIMERA and mix directory for this song is `$ORCH_W/render`** (`songs.js` sets `scratch: "render"`). `render.ts` refuses to mix CHIMERA tracks whose word starts differ from `form.json` by more than 250 ms, so a stale render cannot put the vocals late again.

Reference: `ORCH_W=/home/farrell/scratch/agent-tmp/runtime/task-vOJzC9jh` (stems at 48 kHz, `lyrics.txt`). Analysis Python is the ROCm torch environment with torchaudio, numpy, scipy and soundfile. The CHIMERA CLI is revision `1061b9872ef02d9d1be41ee0794a6487559ceb20` with `tools/chimera-timed-speech.patch` applied, built with `cargo build --release --locked -p chimera-cli`.

```sh
export ORCH_W=/home/farrell/scratch/agent-tmp/runtime/task-vOJzC9jh   # CHIMERA and mix: $ORCH_W/render ONLY
FORM=orchestra/songs/thunderstruck/data/form.json
MODEL=/home/farrell/scratch/agent-tmp/runtime/task-IUyeTY4u/ctc/base.pth
CHIMERA_REPO="$ORCH_W/vox/chimera-src"                      # patched checkout (with its CMU dictionary)
CHIMERA_CLI="$ORCH_W/vox/chimera-target/release/chimera"
export OMP_NUM_THREADS=2 TMPDIR="$ORCH_W/vox/ctc"

# 1. Word times: CTC-align the lyric sheet in the form's windows and write the onsets into the form.
agent-run --cores 2 --mem 1700M --est 30s --label "Thunderstruck source CTC" -- \
  python orchestra/tools/align-lyrics.py "$FORM" "$MODEL" "$ORCH_W/stems/vocals.wav" \
  "$ORCH_W/vox/ctc/source.json" --lyrics "$ORCH_W/lyrics.txt" --write-form

# 1b. The gang chant on the beat grid (the private lyric sheet has six "(ah-ah, ah-ah-ah)" lines ahead of the first "Thunder").
python orchestra/tools/chant-thunder.py "$FORM"

# 2. Pitch and envelope controls from the vocal stem.
python orchestra/tools/vocal-control.py "$ORCH_W/stems/vocals.wav" "$ORCH_W/thunderstruck-vocal-control.json" --hi 1000

# 3. CHIMERA: five solo renders and articulators into $ORCH_W/render/chimera and web/media/thunderstruck.
agent-run --cores 1 --mem 512M --est 150s --label "Thunderstruck CHIMERA" -- env CHIMERA_REPO="$CHIMERA_REPO" \
  bun orchestra/tools/chimera.ts --song thunderstruck --cli "$CHIMERA_CLI"

# 4. Verify the renders against the cues.
agent-run --cores 2 --mem 1700M --est 35s --label "Thunderstruck rendered CTC" -- \
  python orchestra/tools/align-lyrics.py "$FORM" "$MODEL" "$ORCH_W/render/chimera" "$ORCH_W/vox/ctc/rendered.json" --whole-sections
python orchestra/tools/check-lyric-sync.py "$FORM" "$ORCH_W/vox/ctc/source.json" "$ORCH_W/vox/ctc/rendered.json" --render-dir "$ORCH_W/render/chimera"

# 5. Schedule, band and mix (the guard checks the renders against the form before mixing).
bun orchestra/web/schedule.ts --song thunderstruck
agent-run --cores 3 --mem 1600M --est 1m --label "Thunderstruck audio" -- \
  env ORCH_W="$ORCH_W" bun orchestra/tools/render.ts --song thunderstruck --jobs 2

# 6. Section balance against the original.
python orchestra/tools/section-levels.py "$FORM" "$ORCH_W/stems/vocals.wav" "$ORCH_W/stems/"{drums,guitars,bass}.wav \
  --ours "$ORCH_W/render/bus-vocals.wav" "$ORCH_W/render/bus-band.wav"
```

Render mode and the recorder take `--song thunderstruck` (`bun orchestra/tools/record.ts --song thunderstruck --out …`). Like Flush, the page derives every shot and plate state from the frame being drawn.

## Credits

“Thunderstruck” words and music by Angus Young and Malcolm Young, recorded by AC/DC (1990). This is a parody homage for non-commercial use. It contains no audio from the recording: the stems were used privately for transcription, alignment and level matching only.
