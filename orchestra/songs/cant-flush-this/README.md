# Can't Flush This

The Shrillfarttonic Orchasstra's second song is a non-commercial parody homage to “U Can't Touch This” (1990). Words and music of the original are credited to MC Hammer (Stanley Burrell), Rick James and Alonzo Miller. The backing riff comes from Rick James's “Super Freak.”

The bass carries the recurring descending riff. A dry, bright front-seat synth valve doubles its measured attacks up in the register where the notes cut through the drums. The same valve plays the monophonic keys fills between the riff notes. Kick, snare, hi-hat and bass continue to follow their stem transcriptions. The two hook valves and rap valve sit behind the English voices in the mix.

Three CHIMERA voices perform the lyric sheet. The Lead raps and sings the hook, Calls delivers the parenthetical responses and plumber breaks, and Angelic Bridge sings the sustained vowels. Each voice has its own live articulator plate and edge tile. The eight valves and three vocalists fill all eleven edge slots.

The camera changes on downbeats and section entrances, moves toward the lead during verses, and frames the band for the hooks. The bridge goes to the back row. “Stop” and “plumber” cut to the Calls plate on their respective cues. The outro pulls sideways and back. Flush render mode derives its shot and plate states from the current frame to support chunked capture.

## Transcription references

- The keyboard riff's pitch order comes from Hall Music Productions' transcription. Emil Ortenmark's bass tab supplies the two riff variants and the breakdown as search references. The arrangement uses the bass stem's measured E–G response and retains its performed timing, variations and omissions. [Keyboard riff, p. 17](https://hallmusicproductions.com/binders/108%20Guitar%20Riffs%20on%20Piano%281.02%29.pdf#page=22) · [Bass transcription](https://www.basstabz.com/u-cant-touch-this/)
- EMI's piano/vocal/guitar edition lists G major and 132 BPM. Tency's same-key backing reference lists A minor and 133.2 BPM. The stem's main riff resolves to A and has the same pitch classes as the tablature. Its fitted grid is 133.14 BPM, with the first recurring downbeat at 0.900 s in the drum stem. The reference needed timing alignment and a register change for the synth doubling. [EMI piano/vocal/guitar edition](https://www.musicnotes.com/sheetmusic/mc-hammer/u-cant-touch-this/MN0075256) · [Tency reference](https://www.tencymusic.com/music-licensing/mc-hammer/u-can-t-touch-this.html)

## Reproduce

The score lives in `data/` and `parts/`. Generated metadata, traces, CHIMERA articulators and masters live in `../../web/media/cant-flush-this/`. The FartBench engine and CHIMERA synthesize all shipped audio. Keep the stems, MP3 and intermediate controls in the private reference directory.

1. Run `tools/refine-flush.py REFERENCE orchestra/songs/cant-flush-this` from the repository root. It follows a single harmonic ridge in `other.wav`, uses local harmonic attacks to separate repeated notes, and gives the stem-confirmed riff notes priority over overlapping fills. It also extracts the private vocal contour and onset envelope needed in the next step.
2. Set `ORCH_W` to the reference directory and `CHIMERA_REPO` to the CHIMERA source checkout with its CMU pronunciation dictionary. Run `bun orchestra/tools/chimera.ts --song cant-flush-this --cli PATH`. CHIMERA's English front end generates IPA syllables. The song front end fits those syllables within the timed words, looks for inner syllable attacks in the envelope, and maps their measured pitches to fractional notes, pitch bends or sung notes. The bridge carries its vowels over the measured notes as melismas. `--artic` samples the physical model's jaw, tongue, lips and other articulators for playback.
3. Run `bun orchestra/web/schedule.ts --song cant-flush-this`, then `bun orchestra/tools/render.ts --song cant-flush-this --jobs 2`. Use the shared job queue for stem analysis, CHIMERA, mixing and frame capture.
4. Run `tools/check-flush.py REFERENCE orchestra/songs/cant-flush-this PREVIOUS_KEYS_JSON` for the comparisons below. It uses librosa, SciPy, SoundFile and the backing stem's locally generated `check_part.py` CQT cache.

## Measurements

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
