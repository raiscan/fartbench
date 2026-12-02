# Thunderstruck

The Shrillfarttonic Orchasstra's third song is a non-commercial parody homage to AC/DC's “Thunderstruck” (*The Razors Edge*, 1990), written by Angus Young and Malcolm Young. No original recording is used or shipped: the band is physically modelled fart synthesis, and the three singers are CHIMERA.

The band (riff, rhythm and lead guitar valves, bass, kick, snare, cymbals and the vocal valves) is transcribed in [BAND.md](BAND.md). This file covers the vocals, the lyric sync, the stage, the camera and the mix.

## Voices

Three CHIMERA guests sing the lyric sheet. Every word in `data/form.json` names its voice (`voice`).

- **Lead** (`thunder-lead`) sings the verses and every “Thunderstruck” line. The shout follows the vocal stem's own contour a fourth below it, around F#4–A4. That is still a high male belt, with a pressed, high-pressure source and period-doubling roughness for the rasp. At the stem's own pitch (A#4–D5 median) the male body lost intelligibility: the render check's p90 rose from 50 to 190 ms, mostly on held phrase-final words. An octave down tested at 44 ms but would have lost the register.
- **Gang** (`thunder-gang`) shouts the ten intro “Thunder!” calls and the four “(thunder)” answers in the first verse. It also sings the “(ah-ah, ah-ah-ah)” lines an octave below the stem's falsetto. The shouts hold no steady pitch in the stem, so they sit on a fixed register with a strong accent.
- **Asides** (`thunder-aside`) speaks “Yeah”, “Ow”, “(whoa, baby, baby)” and the “Said, yeah, it's alright / We're doin' fine” breakdown, a little below the stem, with fry.

All three use the timed English speech planner from the [CHIMERA patch](../../tools/chimera-timed-speech.patch). The patch now also takes an optional per-voice `source` object (pressure, tension, roughness, fry and brightness), which this song uses for the rasp. Without it the CLI renders exactly as before, so Can't Flush This is unchanged. Audio and the 100 Hz articulator tracks for the stage plates come from the same render.

The planner lives in `tools/chimera-speech.ts`, generalised from Can't Flush This's `tools/chimera-flush.ts` (which Flush keeps using unchanged). A song supplies a style: who sings each word, each delivery's register, range, accents and attack lead, and its pronunciations. This song's style is `tools/chimera-rock.ts`. Run through the shared planner with Flush's settings, the generalised code reproduces Flush's CHIMERA input byte for byte. Pitch and envelope come from `tools/vocal-control.py`, the same analysis Flush uses.

## Sections

| Section | Start (s) | Content |
| --- | ---: | --- |
| Intro | 0.000 | The riff alone, then the drums |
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

All 228 lyric tokens were forced-aligned against the vocal stem with the English Wav2Vec2 Base 960h CTC checkpoint (`tools/align-lyrics.py`, the generalised Flush aligner). Each section, and each line inside it, has its own window (`sourceWindows`). The aligned onsets *are* the form's word times; each word is held while the stem sounds, up to its voice's next word or 1.6 s. CHIMERA renders those times, and the karaoke, guest labels and articulator plates read the same times.

To verify, each solo CHIMERA render was aligned again, one CTC path per voice through each section (`--whole-sections`), and compared with the cue (`tools/check-lyric-sync.py`). Per-line windows let a sustained phrase-final vowel be claimed by the next line's first consonant. The CTC check cannot place open vowels (“ah-ah”, “Ooh”) because they have no consonant to anchor them. Like Flush's bridge vowels, they are timed instead from the render's 5 ms envelope: the first frame after the preceding trough that reaches a fifth of the word's peak.

Figures are median / p90 / maximum absolute error in ms. The form's times are the source onsets, so the two columns agree.

| Section | Tokens | Source error (ms) | Cue error (ms) |
| --- | ---: | ---: | ---: |
| Thunder! (29.3 s) | 10 | 10 / 11 / 20 | 10 / 11 / 20 |
| Verse 1 (63.5 s) | 61 | 20 / 40 / 380 | 20 / 40 / 380 |
| Chorus 1 (108.5 s) | 3 | 20 / 20 / 20 | 20 / 20 / 20 |
| Verse 2 (117.5 s) | 66 | 10 / 45 / 170 | 10 / 45 / 170 |
| Chorus 2 (158.9 s) | 10 | 10 / 30 / 30 | 10 / 30 / 30 |
| Bridge (184.3 s) | 12 | 20 / 132 / 1320 | 20 / 132 / 1320 |
| Chorus 3 (204.0 s) | 10 | 20 / 80 / 80 | 20 / 80 / 80 |
| It's Alright (236.0 s) | 15 | 10 / 82 / 120 | 10 / 82 / 120 |
| Final Chorus (251.9 s) | 20 | 20 / 42 / 80 | 20 / 42 / 80 |
| **All consonant words** | **207** | **20 / 50 / 1320** | **20 / 50 / 1320** |
| Open vowels, envelope onset | 21 | — | 52.5 / 92.5 / 117.5 |

<details>
<summary>Consonant words over 60 ms</summary>

| Token # | Word | Cue (s) | Render − cue (ms) |
| ---: | --- | ---: | ---: |
| 29 | of | 67.453 | +160 |
| 84 | apart | 104.773 | +380 |
| 122 | all | 140.393 | +90 |
| 147 | again, | 153.893 | +170 |
| 175 | again, | 189.903 | +140 |
| 176 | please? | 190.283 | +1320 |
| 181 | yeah, | 213.923 | −80 |
| 182 | yeah, | 217.543 | −80 |
| 191 | alright | 239.203 | +120 |
| 196 | it's | 245.993 | +70 |
| 197 | alright | 246.273 | +90 |
| 210 | (whoa, | 259.563 | −80 |

</details>

“please?” in the bridge is a long, high, rough vowel that the CTC check places on the following “Ow”. The others are short function words or ad-libs on held notes. Source alignment is weakest in the intro chants, the breakdown and the repeated “yeah”s, where the stem has gang and lead vocals together.

The shipped Opus mix was checked as well. Aligning the encoded `mix.ogg` itself, through the band, put the 207 consonant words at a signed median of +20 ms from their cues. The mix's 1–4 kHz envelope lines up with the dry guest bus at 0 ms lag.

## Levels

`tools/section-levels.py` compares each section's vocal-to-backing loudness (BS.1770, gated) in the original stems against our dry guest and band buses, which `render.ts` writes beside the mix. The record's vocal sits 3.6–7.6 LU under the band. The guests sit a further ~2.5 LU forward than that (`guestDb: −4.2`), so the synthesized words stay intelligible over the fart band. The section-to-section shape follows the record within ±1 LU, apart from Chorus 2.

The first pass had the gang's chants 2.7 LU hotter than the rest and the lead's verses ~1.8 LU quieter than its choruses, relative to the record. The gang now has `guestTrimDb: −2.5`. The lead's verse and chorus words carry +1.8 / −0.9 dB velocity, which the mix follows.

| Section | Original vocal − backing (LU) | Ours (LU) | Ours − original (LU) |
| --- | ---: | ---: | ---: |
| Thunder! | −6.5 | −3.6 | +2.9 |
| Verse 1 | −3.6 | −1.4 | +2.2 |
| Chorus 1 | −7.6 | −5.4 | +2.2 |
| Verse 2 | −4.1 | −1.5 | +2.6 |
| Chorus 2 | −7.3 | −3.4 | +3.9 |
| Bridge | −5.4 | −2.8 | +2.6 |
| Chorus 3 | −5.2 | −3.1 | +2.1 |
| It's Alright | −4.4 | −2.0 | +2.4 |
| Final Chorus | −4.3 | −2.4 | +1.9 |

The 292.05 s master measures −15.5 LUFS integrated. Its limiter ceiling is −3 dBFS (`ceilingDb`), which keeps the Opus encode at −1.7 dBTP; the master WAV peaks at −2.5 dBTP.

## Stage and camera

The ten band valves and the three CHIMERA plates sit on the orchestra's riser arcs at 1.08× the orchestra's card size (`THUNDER_SCALE` in `web/layout.js`):

- Floor: rhythm, riff, lead guitar and bass.
- First riser: cymbals, kick and snare. The cymbals sit in the bathtub.
- Second riser: the backing alto, “Thunder” chant and high valves, with the Asides plate at the left end.
- The Lead plate stands downstage centre; the Gang plate stands on the loft above the vocal valves.

The eleven edge tiles hold the three guitars and bass, the three drums, the chant valve and the three plates (`tiles` in `songs.js`). The backing alto and high valves play on stage without a tile. On phones, the tiles form the 3×4 grid, and in render mode the twelfth cell is the address card.

The camera is a pure function of the score clock (`thunderCamera`), so every frame is reproducible and render mode can capture any chunk. It cuts on the drum stem's downbeats, and section starts sit on downbeats:

- Intro: one continuous push from the room onto the riff guitar, with wide cuts in the drum build.
- Thunder!: each gang “Thunder” (and each “(thunder)” answer later) cuts over the drums to the Gang plate on the loft. Between the calls the shots alternate between wide, riff and drums by bar.
- Verses: the Lead, with rhythm, bass and drums cutaways every fourth bar. Each aside cuts to the Asides plate.
- Choruses: a crane sweep over the stage alternates with the Lead and the wide shot every bar.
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

# 2. Pitch and envelope controls from the vocal stem.
python orchestra/tools/vocal-control.py "$ORCH_W/stems/vocals.wav" "$ORCH_W/thunderstruck-vocal-control.json" --hi 1000

# 3. CHIMERA: three solo renders and articulators into $ORCH_W/render/chimera and web/media/thunderstruck.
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
