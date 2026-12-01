# Can't Flush This

The Shrillfarttonic Orchasstra's second song is a non-commercial parody homage to “U Can't Touch This” (1990). Words and music of the original are credited to MC Hammer (Stanley Burrell), Rick James and Alonzo Miller. The backing riff comes from Rick James's “Super Freak.”

The bass carries the recurring descending riff. A dry, bright front-seat synth valve doubles its measured attacks up in the register where the notes cut through the drums. The same valve plays the monophonic keys fills between the riff notes. Kick, snare, hi-hat and bass continue to follow their stem transcriptions. The two hook valves and rap valve sit behind the English voices in the mix.

Three CHIMERA voices perform the lyric sheet. The Lead raps the verses and chants the hook. Calls speaks the parenthetical responses, “No flow” and the plumber breaks. Angelic Bridge sings the sustained vowels. Each voice has its own live articulator plate and edge tile. The eight valves and three vocalists fill all eleven edge slots.

The camera changes on downbeats and section entrances, moves toward the lead during verses, and frames the band for the hooks. The bridge goes to the back row. “Stop” and “plumber” cut to the Calls plate on their respective cues. The outro pulls sideways and back. Flush render mode derives its shot and plate states from the current frame to support chunked capture.

## Transcription references

- The keyboard riff's pitch order comes from Hall Music Productions' transcription. Emil Ortenmark's bass tab supplies the two riff variants and the breakdown as search references. The arrangement uses the bass stem's measured E–G response and retains its performed timing, variations and omissions. [Keyboard riff, p. 17](https://hallmusicproductions.com/binders/108%20Guitar%20Riffs%20on%20Piano%281.02%29.pdf#page=22) · [Bass transcription](https://www.basstabz.com/u-cant-touch-this/)
- EMI's piano/vocal/guitar edition lists G major and 132 BPM. Tency's same-key backing reference lists A minor and 133.2 BPM. The stem's main riff resolves to A and has the same pitch classes as the tablature. Its fitted grid is 133.14 BPM, with the first recurring downbeat at 0.900 s in the drum stem. The reference needed timing alignment and a register change for the synth doubling. [EMI piano/vocal/guitar edition](https://www.musicnotes.com/sheetmusic/mc-hammer/u-cant-touch-this/MN0075256) · [Tency reference](https://www.tencymusic.com/music-licensing/mc-hammer/u-can-t-touch-this.html)

## Reproduce

The score lives in `data/` and `parts/`. Generated metadata, traces, CHIMERA articulators and masters live in `../../web/media/cant-flush-this/`. The FartBench engine and CHIMERA synthesize all shipped audio. Keep the stems, MP3 and intermediate controls in the private reference directory.

1. Run `orchestra/tools/refine-flush.py REFERENCE orchestra/songs/cant-flush-this` from the repository root. It follows a single harmonic ridge in `other.wav` and extracts the private vocal pitch and onset controls.
2. Build the CHIMERA CLI from revision `1061b9872ef02d9d1be41ee0794a6487559ceb20` with [the timed speech patch](../../tools/chimera-timed-speech.patch) applied in the CHIMERA checkout. Use `cargo build --release --locked -p chimera-cli`. The stock `render speech` and `render text` commands generate their own timing and do not export articulators. The patch lets the existing tracked renderer take timed English speech input.
3. Set `ORCH_W` to the reference directory and `CHIMERA_REPO` to that CHIMERA checkout with its CMU pronunciation dictionary. Run `bun orchestra/tools/chimera.ts --song cant-flush-this --cli PATH`. The IPA speech planner uses the stem-aligned word anchors on the 133.14 BPM backing and looks for inner syllable boundaries in the stem envelope. It allocates short consonants and vowels, with faster articulator movement and extra breath pressure on stresses and rhymes. A compressed, smoothed f0 contour follows the reference intonation in a low male register. Calls use more pressure and the chant uses a narrower pitch range. Only the bridge uses sung notes and melismas. Audio and articulators come from the same CHIMERA render.
4. Run `bun orchestra/web/schedule.ts --song cant-flush-this`, then `bun orchestra/tools/render.ts --song cant-flush-this --jobs 2`. Use `agent-run` for stem analysis, the CLI build, CHIMERA synthesis, mixing and measurements.
5. For before/after rap measurements, pass the directories containing the previous and current solo CHIMERA WAVs to `python orchestra/tools/check-flush.py REFERENCE orchestra/songs/cant-flush-this --rap BEFORE_CHIMERA AFTER_CHIMERA`. The script also prints the correlation and paired frame count for every phrase. Use `PREVIOUS_KEYS_JSON` in place of `--rap BEFORE_CHIMERA AFTER_CHIMERA` to reproduce the backing comparisons.

## Rap, call and chant measurements

Both versions were measured from their solo CHIMERA WAVs against the same vocal stem. Syllable onset F1 uses detected acoustic attacks as a proxy, matched within 70 ms inside the lyric windows. Contour correlation is Pearson’s r on simultaneous voiced frames in semitones at the original song times. The table averages eligible phrases equally. Steady f0 is the share of synthesized voiced frames within a fully voiced, approximately 80 ms window spanning less than half a semitone.

| Delivery | Onset F1 | Mean phrase contour r | Steady f0 | Median f0 |
| --- | ---: | ---: | ---: | ---: |
| Verses | 0.567 → 0.577 | 0.310 → 0.418 | 47.8% → 8.0% | 230.3 → 105.4 Hz |
| Calls | 0.514 → 0.579 | 0.123 → 0.397 | 42.3% → 11.0% | 269.7 → 125.4 Hz |
| Hook chant | 0.560 → 0.531 | 0.455 → 0.413 | 54.1% → 18.3% | 246.7 → 130.7 Hz |
| Intro pickup | 0.167 → 0.000 | 0.470 → 0.741 | 64.0% → 4.7% | 225.6 → 101.0 Hz |

<details>
<summary>Per-phrase contour correlations</summary>

Phrase IDs refer to `data/form.json`. A dash means fewer than 12 simultaneously voiced frames or near-zero f0 variance.

| Delivery | Section | Phrase ID | Correlation | Paired voiced frames |
| --- | --- | ---: | ---: | ---: |
| Hook chant | Intro | 0 | — → 0.828 | 8 → 17 |
| Hook chant | Intro | 3 | 0.579 → 0.795 | 33 → 21 |
| Hook chant | Intro | 6 | 0.532 → 0.874 | 21 → 23 |
| Hook chant | Intro | 9 | 0.395 → 0.037 | 29 → 24 |
| Hook chant | Chorus | 53 | -0.156 → 0.195 | 22 → 27 |
| Hook chant | Chorus | 56 | 0.182 → 0.520 | 85 → 34 |
| Hook chant | Chorus | 117 | 0.880 → 0.114 | 43 → 18 |
| Hook chant | Chorus | 120 | 0.438 → — | 57 → 10 |
| Hook chant | Chorus | 128 | 0.240 → 0.064 | 102 → 38 |
| Hook chant | Chorus | 172 | 0.524 → 0.666 | 24 → 23 |
| Hook chant | Chorus | 175 | 0.620 → 0.374 | 53 → 48 |
| Hook chant | Outro | 228 | 0.764 → 0.074 | 48 → 37 |
| Intro pickup | Intro | 12 | 0.470 → 0.741 | 115 → 54 |
| Verses | Verse 1 | 16 | 0.416 → 0.567 | 175 → 138 |
| Verses | Verse 1 | 27 | 0.231 → 0.171 | 196 → 128 |
| Verses | Verse 1 | 35 | 0.333 → 0.801 | 169 → 94 |
| Verses | Verse 1 | 44 | 0.018 → 0.447 | 156 → 98 |
| Verses | Verse 2 | 63 | 0.578 → 0.804 | 176 → 111 |
| Verses | Verse 2 | 72 | 0.110 → 0.354 | 180 → 163 |
| Verses | Verse 2 | 81 | 0.256 → 0.246 | 179 → 91 |
| Verses | Verse 2 | 90 | 0.282 → 0.258 | 214 → 141 |
| Verses | Verse 2 | 98 | 0.504 → 0.325 | 226 → 181 |
| Verses | Verse 2 | 107 | 0.272 → 0.269 | 204 → 115 |
| Verses | Verse 3 | 135 | -0.049 → 0.512 | 211 → 106 |
| Verses | Verse 3 | 144 | 0.375 → 0.700 | 199 → 153 |
| Verses | Verse 3 | 152 | 0.381 → 0.395 | 211 → 154 |
| Verses | Verse 3 | 162 | 0.472 → 0.276 | 203 → 132 |
| Verses | Verse | 188 | 0.537 → 0.405 | 214 → 126 |
| Verses | Verse | 198 | 0.396 → 0.429 | 218 → 163 |
| Verses | Verse | 208 | 0.338 → 0.224 | 234 → 154 |
| Verses | Verse | 218 | 0.131 → 0.339 | 208 → 139 |
| Calls | Chorus | 56 | -0.139 → 0.767 | 25 → 23 |
| Calls | Chorus | 61 | 0.015 → 0.585 | 26 → 21 |
| Calls | Verse 2 | 115 | -0.168 → 0.488 | 24 → 28 |
| Calls | Chorus | 120 | 0.184 → 0.474 | 151 → 113 |
| Calls | Chorus | 128 | — → — | 9 → 5 |
| Calls | Chorus | 133 | 0.441 → 0.193 | 60 → 31 |
| Calls | Chorus | 175 | -0.185 → -0.122 | 53 → 52 |
| Calls | Angelic Bridge | 186 | 0.711 → 0.392 | 28 → 20 |

</details>

The verse and call attacks match more often. Hook attacks and contour correlation declined with the flatter chant. The four-word intro pickup had zero onset matches within 70 ms. Shortened vowels and more unvoiced articulation reduced overlap with source voicing in all four groups. This pass was checked acoustically and without speaker playback.

The 148.28 s synthesized Opus mix measured −15.0 LUFS integrated and −1.4 dBTP. Articulator and karaoke checks matched all 231 tokens (207 lead, 21 calls, three bridge). Four seeded One-Winged Angel render frames and its tracked web assets matched the starting revision byte-for-byte.

## Earlier backing and vocal transcription measurements

The previous sound used 1,080 backing keys notes and 660 vocal valve notes. The original `check_part.py` scores (8 s windows) were 0.852 chroma / 0.496 onset F1 for backing keys and 0.862 chroma / 0.453 onset F1 for vocal valves.

The drum kit found 483 of 520 strong reference attacks within 35 ms, with F1 of 0.836 at 35 ms and 0.853 at 70 ms. The detector emphasizes kick and snare, so it omits some hi-hat attacks. The independent bass harmonic FFT check measured a median absolute error of 32 cents over 312 notes and 95.8% within half a semitone.

| Reference and measurement | Before | After |
| --- | ---: | ---: |
| Signature riff vs. bass, within a semitone after octave mapping | 16.8% | 100% |
| Signature riff vs. bass, onset F1 within 70 ms | 0.385 | 0.818 |
| Backing keys vs. `other.wav`, dominant peak within a semitone | 48.2% | 26.0% |
| Backing keys vs. `other.wav`, onset F1 within 70 ms | 0.496 | 0.684 |
| Backing keys vs. `other.wav`, pitch-class cosine | 0.852 | 0.739 |
| Rap and calls vs. vocals, within a semitone | 49.8% | 52.9% |
| Rap and calls vs. vocals, onset F1 within 70 ms | 0.508 | 0.553 |
| Hook vs. vocals, within a semitone | 51.0% | 40.5% |
| Hook vs. vocals, onset F1 within 70 ms | 0.507 | 0.564 |
| Angelic Bridge vs. vocals, within a semitone | 95.2% | 94.5% |
| Angelic Bridge vs. vocals, onset F1 within 70 ms | 0.476 | 0.222 |
| All vocals, within a semitone | 50.4% | 45.4% |
| All vocals, onset F1 within 70 ms | 0.475 | 0.476 |

The lead doubles 253 measured bass attacks across 33 riff entries and adds 217 monophonic fills. The octave-mapped pitch score covers 5,186 voiced reference frames inside the riff notes. The synthesized valve itself tracked all 5,197 eligible riff frames within a semitone of its score. Riff onset F1 against the full mix was 0.637, where the reference detector also hears attacks from other instruments. Prioritizing a single riff and fills reduced coverage of the backing stem's polyphony.

Vocal pitch coverage counts source-voiced frames, including frames where synthesis is unvoiced. The baseline uses valve note events. The new values use acoustic pitch and detected attacks in the solo CHIMERA renders. The hook has CHIMERA voicing in 64.3% of source-voiced frames. The bridge holds the vowel across note changes and reproduces 94.5% of source-voiced pitch frames. Its sustained output articulates fewer internal attacks than the source. Some fast syllable boundaries and hook pitches remain approximate.

The 148.28 s performance master measured −14.9 LUFS integrated and −0.4 dBTP in Opus. The guest bus was set 3.5 dB above the dry non-kick orchestra during the sung regions. The valve traces contain 4,449 frames at 30 fps. The three CHIMERA tracks cover 209 lead words, 19 calls and three bridge vowel cues. Their 25 fps articulator timelines cover all 231 words and match the karaoke cues.

Render-mode checks covered verse, hook, bridge, “Stop” and “plumber-time” at 1440×810 and 432×768. All ten cold and warmed PNG pairs matched byte-for-byte. Four seeded One-Winged Angel render frames matched the starting revision byte-for-byte, and its shipped mix, score metadata and traces kept their original bytes.
