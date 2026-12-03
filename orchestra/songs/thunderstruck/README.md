# Thunderstruck

The Shrillfarttonic Orchasstra's third song is a non-commercial parody homage to AC/DC's “Thunderstruck” (*The Razors Edge*, 1990), written by Angus Young and Malcolm Young. No original recording is used or shipped: the band is physically modelled fart synthesis, and the nine singers are CHIMERA.

The band (riff, rhythm and lead guitar valves, bass, kick, snare, cymbals and the vocal valves) is transcribed in [BAND.md](BAND.md). This file covers the vocals, the lyric sync, the stage, the camera and the mix.

## Voices

Nine CHIMERA guests sing the lyric sheet. Every word in `data/form.json` names its first singer (`voice`) and any others who sing it at the same time (`with`). The karaoke reads each word once; every one of its singers has its own render, articulators and stage plate.

- **The lead line** is carried by three singers together, so it reads as one large raspy shout:
  - **Lead** (`thunder-lead`), the rasp: CHIMERA's female body at the stem's own pitch, with a high-pressure source and period-doubling roughness. Trials of one body singing all 175 lead words, checked by the alignment described below, gave p90 sync errors of 152 ms (male body at the stem's pitch, 41 words over 60 ms), 50 ms (female, 14 words) and 60 ms (child, 19 words); an octave down the male body gave 40 ms. The first version used the male body a fourth below the stem, which put the melody off the band's harmony on every sustained note.
  - **Body** (`thunder-body`): the male body an octave down, a little smoother. It carries the words, and doubles the “It's alright” breakdown.
  - **Scream** (`thunder-scream`): the female body again at the sung pitch, breathier and rougher, 4 dB down. It joins on every chorus and “Thunderstruck” line and on the verses' rhyme words (63 of 176 lead words), and stays out of the rest of the verses.
  - Each has its own source, a few milliseconds and cents of deterministic scatter per word (`human` in `tools/chimera-rock.ts`), and its own place in the stereo picture. Body has its own tract; Lead and Scream share one.
- **Gang** (`thunder-gang` and `thunder-gang2`–`5`): five singers, four male bodies and one female body an octave up, in unison on the “ah”s; on “Thunder!” each has its own key (0, +1.7 and −2.3 semitones, and −1.2 for the octave), and the fourth shouts it higher with a voice crack (`CRACK`), each with its own source, timing and tuning scatter and amount of bend, chanting “Thunder!” and the “(ah-ah, ah-ah-ah)” calls. The record's crowd has no steady pitch to transcribe: its strong G♯5–B5 band is the vowel's resonance. The notes and bends instead come from a guide vocal sung over the record (medians over seven calls and ten “Thunder!”s; only the numbers were kept) and hold as fixed contours (`contour`). The calls are D3, a scoop to D3, E3, a glide to F♯3 and a long fall; where the lead joins in bar 115 the record traces the same shape in the same octave within about a semitone. “Thunder!” starts on A3 and drops off a fifth and more; nothing on the stem confirms that pitch. The opening calls grow from the first to the last, as on the stem, set so each sits near the record's balance with the band. Every “ah” has its own onset (`starts`) on its beat, the mouths move early (`attackLead`, `nudge`) and the chorus's timing scatter is quartered there; the word used to be split evenly, so the longer tail after the solo dragged its “ah”s off the beat. After the solo Body joins the calls, and the last “ah” is held 0.35 s longer. A raspy fart valve (`rasp`) plays the same notes and bends behind them. Lead, Body and Asides join the four “Thunder!”s after the opening calls stop.
- **Asides** (`thunder-aside`) sings “Yeah”, “Ow”, “(whoa, baby, baby)” and the “Said, yeah, it's alright / We're doin' fine” breakdown at the stem's pitch, in the female body; Lead, Body and the whole gang sing the breakdown with it, the gang 6 dB down and its men an octave below. It no longer uses CHIMERA's `fry`: that setting put the rendered pitch 2.6 semitones below its target.

The lead and the asides follow the stem's *notes* rather than its raw pitch contour (`notes` in `tools/chimera-speech.ts`). The stem's autocorrelation pitch flips an octave on rasp, consonants and bass bleed. The old lead's target jumped by more than 2.5 semitones between adjacent 10 ms frames 301 times inside phrases. One Viterbi path per phrase over semitones in A♭4–G♯5 now folds flips back once, ignores anything further out, prefers B minor pentatonic plus the A chord's C♯, and drops short leaping runs. A third of the stem's own deviation from each note is kept, up to 0.8 semitone, so bends survive. No voice's target now has such a jump.

The pitch targets were one source of stray tones; a second was a whistle. On a high pressed “ee” the fourth harmonic, near 2.6 kHz, stood up to 15 dB over everything below it. Lead, Scream and Asides open “ee” and “ay” as a belter does (`vowels`), and all three lead sources are less bright. Words also no longer split evenly between syllables when the first is an unstressed pickup (`pickup`): the “a” of “apart” had been held for 430 ms.

All nine use the timed English speech planner from the [CHIMERA patch](../../tools/chimera-timed-speech.patch). The patch now also takes an optional per-voice `source` object (pressure, tension, roughness, fry and brightness), which this song uses for the rasp. Without it the CLI renders exactly as before, so Can't Flush This is unchanged. Audio and the 100 Hz articulator tracks for the stage plates come from the same render.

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

The aligner cannot place the gang's vowels, so `tools/chant-thunder.py` puts the chant on the beat grid afterwards: five quarter-note “ah”s from beat 4, every two bars, before the drums as well as after each of the first six “Thunder”s. The six intro calls and four more after the solo (bars 115–121) are added by the script, as are the three calls of the final chorus on the grid (bars 149, 151 and 153). The aligner had spread the post-solo lines over those calls, so the script moves them to the stem's onsets (222–237 s); a lone shout near 205 s is left unsung. “too kind”, “You've been” and “Said, yeah” are placed by the stem's loudness dips. Forty-odd more words in verse 2, the breakdown and the last choruses, which the aligner had on the wrong syllable or phrase, are read off the stem's spectrogram (`CUES`), with an onset for each syllable of “highway”, “Texas”, “alright” and those “Thunderstruck”s. The rising “Ooh” at 221.8 s is in the tab and on the stem, so it is sung too.

To verify, each solo CHIMERA render was aligned again, one CTC path per voice through each section (`--whole-sections`), and compared with the cue (`tools/check-lyric-sync.py`). Per-line windows let a sustained phrase-final vowel be claimed by the next line's first consonant. The CTC check cannot place open vowels (“ah-ah”, “Ooh”) because they have no consonant to anchor them. Like Flush's bridge vowels, they are timed instead from the render's 5 ms envelope: the first frame after the preceding trough that reaches a fifth of the word's peak.

The table predates the cues re-read from the spectrogram (verse 2, the breakdown, the last choruses) and has not been re-run. The “ah”s were measured on the final renders instead: the sound reaches half its peak within 10 ms of the beat for most, and 15–20 ms after it for the third of each call (25 ms at worst).

Figures are median / p90 / maximum absolute error in ms. The form's times are the source onsets, so the two columns agree.

| Section | Tokens | Source error (ms) | Cue error (ms) |
| --- | ---: | ---: | ---: |
| Thunder! (29.3 s) | 10 | 25.0 / 41.0 / 140.0 | 25.0 / 41.0 / 140.0 |
| Verse 1 (63.505 s) | 61 | 20.0 / 40.0 / 120.0 | 20.0 / 40.0 / 120.0 |
| Chorus 1 (108.485 s) | 3 | 20.0 / 20.0 / 20.0 | 20.0 / 20.0 / 20.0 |
| Verse 2 (117.515 s) | 66 | 20.0 / 70.0 / 662.5 | 20.0 / 70.0 / 662.5 |
| Chorus 2 (158.94 s) | 10 | 26.3 / 102.0 / 750.0 | 26.3 / 102.0 / 750.0 |
| Bridge (184.31 s) | 12 | 20.0 / 58.0 / 2980.0 | 20.0 / 58.0 / 2980.0 |
| Chorus 3 (203.975 s) | 10 | 27.5 / 38.5 / 92.5 | 27.5 / 38.5 / 92.5 |
| It's Alright (236.02 s) | 15 | 17.5 / 826.0 / 1550.0 | 17.5 / 826.0 / 1550.0 |
| Final Chorus (251.885 s) | 20 | 0.0 / 60.0 / 80.0 | 0.0 / 60.0 / 80.0 |
| All consonant words | 207 | 20.0 / 60.0 / 2980.0 | 20.0 / 60.0 / 2980.0 |
| Open vowels, envelope onset | 41 | — | 42.5 / 75.0 / 76.3 |

Every stacked word, per singer (a word's first singer is in the table above):

| Singer | Words | Cue error (ms) | Against the word's first singer (ms) | Open vowels, envelope (ms) |
| --- | ---: | ---: | ---: | ---: |
| thunder-aside | 20 | 18.8 / 804.0 / 1550.0 | — | — |
| thunder-body | 188 | 20.0 / 50.0 / 897.5 | 20.0 / 40.0 / 3020.0 | 52.5 / 72.5 / 72.5 |
| thunder-gang | 14 | 20.0 / 30.0 / 140.0 | — | 46.8 / 75.0 / 76.3 |
| thunder-gang2 | 14 | 20.0 / 30.0 / 40.0 | 0.0 / 20.0 / 160.0 | 56.9 / 73.7 / 76.3 |
| thunder-gang3 | 14 | 20.0 / 40.0 / 40.0 | 20.0 / 54.0 / 180.0 | 60.6 / 74.2 / 77.5 |
| thunder-gang4 | 14 | 20.0 / 37.0 / 160.0 | 20.0 / 34.0 / 40.0 | 58.1 / 73.7 / 75.0 |
| thunder-gang5 | 14 | 25.0 / 40.0 / 460.0 | 20.0 / 54.0 / 320.0 | 53.2 / 71.2 / 72.5 |
| thunder-lead | 173 | 20.0 / 50.0 / 2980.0 | — | 42.5 / 42.5 / 42.5 |
| thunder-scream | 62 | 20.0 / 40.0 / 90.0 | 0.0 / 40.0 / 2960.0 | 37.5 / 37.5 / 37.5 |
| Median of each word's singers | 207 | 20.0 / 50.0 / 770.0 | | |

<details>
<summary>Consonant words over 60 ms</summary>

| Token # | Word | Cue (s) | Render − cue (ms) |
| ---: | --- | ---: | ---: |
| 13 | Thunder | 29.28250 | -140.0 |
| 41 | of | 67.45250 | +120.0 |
| 104 | Broke | 120.23250 | +70.0 |
| 107 | we | 122.05250 | -90.0 |
| 108 | hit | 122.31250 | -230.0 |
| 111 | Went | 125.59250 | -90.0 |
| 136 | rules, | 140.87250 | +330.0 |
| 138 | all | 142.23250 | +70.0 |
| 157 | I | 153.35250 | +70.0 |
| 159 | again, | 153.89250 | +90.0 |
| 166 | kind | 158.06000 | +662.5 |
| 177 | Yeah | 179.15250 | +750.0 |
| 188 | please? | 190.28250 | +2980.0 |
| 201 | yeah, | 229.05000 | +92.5 |
| 211 | alright | 239.20250 | +100.0 |
| 214 | fine | 243.39250 | +1290.0 |
| 216 | it's | 245.99250 | +130.0 |
| 217 | alright | 246.27250 | +90.0 |
| 222 | fine | 250.79250 | +1550.0 |
| 230 | (whoa, | 259.56250 | -80.0 |

</details>

The large outliers are the check's, not the singing: “please?”, “Yeah” at 179 s and both “fine”s start on cue in the audio, and the other singers of “please?”, “kind” and the first “fine” are on time. Lead's “hit” and “rules,” are misplaced while Body's “hit” is on time. “of” (+120) is unchanged.

The figures below for the shipped Opus mix were measured on the earlier three-singer mix and have not been repeated.

An earlier Opus mix (before the nine-singer cast) was checked as well; the check has not been repeated since. Aligning the encoded `mix.ogg` itself, through the band, put the 207 consonant words at a signed median of +20 ms from their cues. The mix's 1–4 kHz envelope lines up with the dry guest bus at 0 ms lag.

## Levels

`tools/section-levels.py` compares each section's vocal-to-backing loudness (BS.1770, gated) in the original stems against our dry guest and band buses, which `render.ts` writes beside the mix. The record's vocal sits 3.6–7.6 LU under the band. The guests sit up to 6.2 LU further forward than that (`guestDb: −1.2`, raised 3 dB by ear), so the synthesized words stay intelligible over the fart band. The section-to-section shape follows the record within ±1.9 LU.

The trims in `songs.js` and the per-section word levels in `tools/chimera-rock.ts` follow this table, measured on the shipped mix.

| Section | Original vocal − backing (LU) | Ours (LU) | Ours − original (LU) |
| --- | ---: | ---: | ---: |
| Intro | -2.7 | -0.2 | +2.5 |
| Thunder! | -6.5 | -2.3 | +4.2 |
| Verse 1 | -3.6 | +0.3 | +3.9 |
| Chorus 1 | -7.6 | -1.7 | +5.9 |
| Verse 2 | -4.1 | +2.1 | +6.2 |
| Chorus 2 | -7.3 | -2.2 | +5.1 |
| Bridge | -5.4 | -1.7 | +3.7 |
| Chorus 3 | -5.2 | -0.2 | +5.0 |
| It's Alright | -4.4 | +1.3 | +5.7 |
| Final Chorus | -4.3 | +1.0 | +5.3 |

The 292.05 s master measures −15.2 LUFS integrated. Its limiter ceiling is −3 dBFS (`ceilingDb`), which keeps the Opus encode at −1.5 dBTP; the master WAV peaks at −1.6 dBTP.

After the solo's "ah" calls, the second half of Chorus 3 (220–236 s, the lead alone) fell 3–4 dB under the record against the song as a whole: the lead and the band sat 3.5 and 2 dB low there. `rides` in `songs.js` lifts them by those amounts, eased over half a second, which brings both within 1 dB of the record.

## Stage and camera

The stage follows the record's video: the band on the deck, everyone else up in scaffolding that rings it (`THUNDER_SEATING`, `THUNDER_SCAFFOLD` and `THUNDER_GUEST_SEATS` in `web/layout.js`; `makeScaffold` in `web/stage.js`). Everyone sits at 1.08× the orchestra's card size (`THUNDER_SCALE`):

- Downstage: the three lead singers side by side, Body left, Lead centre, Scream right.
- The floor: rhythm, riff, lead guitar and bass.
- The drum riser: the snare and the cymbals in their bathtub.
- The scaffold's lower walkway (2.4 m up): the two riff doubles, the kick and the four vocal valves.
- Its upper walkway (4.6 m up): the five Gang singers and the Asides.

The orchestra's two high tiers and the loft are hidden for this song. Each walkway is a deck, its posts (one instanced mesh for the lot) and one line set of rails and braces.

The solo opens with a duckwalk: the lead guitarist hops across the front of the stage and back, a hop a beat, facing where he goes (`THUNDER_CROSS` in `layout.js`, `crossAt` in `rig/performer.js`), with a camera panning along over the singers' heads. Only the guitarists move about the stage; the rhythm and bass step up to the microphones for the choruses.

The gas lingers (`rig/gas.js`): each player's pool grows round their feet with what they have let out, and the room's fog takes on the blend of every mixture released, thickening with the song's progress and the gas so far. Both are running totals over the traces, so any frame can be drawn cold.

The eleven edge tiles hold the three guitars and bass, the three drums, the three lead singers and the Gang (`tiles` in `songs.js`). The vocal valves and the Asides play on stage without a tile. On phones, the tiles form the 3×4 grid, and in render mode the twelfth cell is the address card.

The camera is a pure function of the score clock (`thunderCamera`), so every frame is reproducible and render mode can capture any chunk. It cuts on the drum stem's downbeats, and section starts sit on downbeats. Each shot holds four bars (about seven seconds), and its move (push, crane, sweep, the fly's crawl) runs across the whole hold rather than restarting each bar:

- Intro: headstock, riff guitar (one continuous push from the room), glass floor, then riff, fly and wide cuts.
- Thunder!: the shot over the drums up to the Gang on the scaffold alternates with drumstick, headstock, fly and glass floor.
- Verses: the three lead singers, with rhythm, headstock and fly cutaways. The asides cut to the Asides singer, one held shot (at least two bars) for each cluster.
- Choruses: crane, glass floor, pods and drumstick alternate with the lead singers.
- Guitar solo: the duckwalk, then the sweep round the lead guitar, the fly or the headstock.
- It's Alright: drumstick, pods, bass and rhythm.
- Outro: a slow pull-back curtain call.

Four set-ups (`mountedShot` and `pods` in `layout.js`) carry over the record's video, directed by David Mallet at Brixton Academy in August 1990: small cameras on the guitar's headstock (so heavy the neck drooped) and on a drumstick, the see-through floor with the duckwalk above it, and fans in stacked viewing pods ([Songfacts](https://www.songfacts.com/facts/ac-dc/thunderstruck), [Loudwire](https://loudwire.com/acdc-thunderstruck-video-surpasses-1-billion-youtube-views/), [iHeart](https://1059therock.iheart.com/content/2020-11-03-watch-acdc-go-behind-the-scenes-on-shot-in-the-dark-music-video-set/)). The fly is ours: the camera sits on the glass with the card as its ground (`up` is the card's normal), scuttling between beats. The mounted cameras hold still under reduced motion.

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

# 3. CHIMERA: nine solo renders and articulators into $ORCH_W/render/chimera and web/media/thunderstruck.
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
