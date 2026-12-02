# Can't Flush This

The Shrillfarttonic Orchasstra's second song is a non-commercial parody homage to “U Can't Touch This” (1990). Words and music of the original are credited to MC Hammer (Stanley Burrell), Rick James and Alonzo Miller. The backing riff comes from Rick James's “Super Freak.”

The bass carries the recurring descending riff. A dry, bright front-seat synth valve doubles its measured attacks up in the register where the notes cut through the drums. The same valve plays the monophonic keys fills between the riff notes. Kick, snare, hi-hat and bass continue to follow their stem transcriptions. The hook alto and rap valve sit behind the English voices in the mix. The soprano seat is now a two-voice horn section (arrangement, see below) that stabs the riff in the choruses and plays the hook when the band takes it.

Three CHIMERA voices perform the lyric sheet. The Lead raps the verses and chants the hook. Calls speaks the parenthetical responses, “No flow” and the plumber breaks. Angelic Bridge sings the sustained vowels. Each voice has its own live articulator plate and edge tile. The eight valves and three vocalists fill all eleven edge slots.

The camera changes on downbeats and section entrances, moves toward the lead during verses, and frames the band for the hooks. The bridge goes to the back row. “Stop” and “plumber” cut to the Calls plate on their respective cues; after the break the bar count frames the full band on the “time!” slam. The outro pulls sideways and back. Flush render mode derives its shot and plate states from the current frame to support chunked capture.

## Instrument choruses and the plumber break (arrangement)

`orchestra/tools/arrange-flush-choruses.py` rebuilds the score from the transcription at `c36fcc0`. Everything it adds is **arrangement, not transcription**, and carries `"src": "arrangement"` in the part files. Everything else is the stem transcription, moved only by the break.

| Where | Added (A minor, 133.14 BPM grid) |
| --- | --- |
| Chorus 1 (bars 17–20) | Unison horns on the riff's D–C–B–A, crash on bar 17, snare fill into verse 2 |
| Chorus 2 (bars 35–39) | Horns in diatonic thirds on the riff bars, keys riff an octave higher, crashes on 35/37/39, fill into bar 40 |
| Bar 40 “(Stop. Plumber!)” | Stab on the downbeat, the band drops out under the call, crash and horns as it slams back on bar 41 |
| Chorus 3 (bars 49–52) | Horns in thirds on every riff note, keys octave, crashes, claps (snare flams on 2 and 4), the horn hook in bar 52 |
| The break (bars 60–63) | See below |
| Outro (bars 74–83) | Instrumental chorus: horns, keys octave, crashes, claps, the horn hook every other bar, a fill and a tutti button on bar 84 |

The horn section uses the One-Winged Angel trumpet's fitted voice with a fast swell. Its riff voice is the transcribed keys riff an octave up, at the transcribed attacks; the upper voice is a diatonic third above. The hook figure G–E–C (with E–C–A below) is the vocal stem's median pitch on the hook words “Can't”, “flush”, “this” (55.5, 52.6, 48.5 MIDI over 11–13 hook instances), two octaves up, on beats 3½, 4 and 4½ where the vocal hook sits. The soprano valve's old part only doubled the alto an octave higher about 20 dB under the mix, so it was replaced. The keys' six transcribed B5–C6 fills are capped at velocity 0.75: one of them already pushed the shipped master to −0.5 dBTP.

### The plumber break

The source played straight through “Stop, plumber-time!”. Three bars (5.408 s) are now inserted at the bar-60 downbeat. Everything from bar 60, beat 3.75 (just before “Now”) moves three bars later; the song is 153.69 s.

| Bar | Time (s) | What happens |
| --- | --- | --- |
| 60.1 | 107.254 | “Stop!” (Calls) with a tutti stab: kick, snare, crash, bass A, keys Am, horns Am. The band then cuts out dead. |
| 60.2–61.3 | 107.70–110.41 | Silence apart from the stab's hall tail: −16 dB re the song RMS by beat 2, −49 dB by the end of bar 60, −55 to −79 dB through bar 61 |
| 61.4, 61.4½ | 110.409, 110.634 | “plum-ber” pickup (Calls, doubled by the rap valve) |
| 62.1 | 110.859 | “TIME!”: crash, kick and snare on the downbeat; the band slams back in on the transcribed riff from the top (source bar 61, one bar later) with the horns in thirds; the horns play the hook on 62.3½–4½ |
| 63 | 112.66 | The transcribed answer bar (source bar 62) to beat 3.75, then the source resumes with “Now” at 113.990 |

The three break words form their own section, “Plumber Time”, and its own karaoke line, “Stop, plumber time!”. The section starts after the bar-61 downbeat so the band camera lands on FULL BAND for the slam.

### Measurements

- Every transcribed note outside the break and the bar-40 drop-out maps back to its `c36fcc0` time and pitch exactly. Bars 62–63 copy source bars 61–62.
- Against private stems, horn riff voice: 83 attacks, 84.3% within 70 ms of a bass-stem onset, 100% of pitch classes within a semitone of the bass stem's pYIN (median 38 cents). Keys octave double: 77 attacks, 84.4%, 100%. The transcribed keys riff scores 77.1% and 100% in the same test. Hook figure: −0.54, −0.57 and −0.55 semitones from the vocal-stem medians.
- In the rendered horn track, 107 of 111 horn chords sound every written tone louder than its semitone neighbours; the keys octave double scores 84/84.
- Horns at the stab instants sit −9.6 dB (chorus 1), −7.0 (choruses 2 and 3), −5.2 (break) and −4.9 dB (outro) re the rest of the band, so the choruses build.
- The Opus master measured −15.0 LUFS integrated and −1.4 dBTP. Section loudness against `c36fcc0`: intro −0.2, verses −0.1 to 0.0, choruses 0.0/+0.2/+0.1, bridge 0.0, outro +1.1 dB (the instrumental chorus). The break measures −14.3 LUFS.
- Sync (solo CHIMERA, `align-flush.py`, cue error): all 232 tokens 20.0 / 40.0 ms median / p90. Break words 7.3 / 11.5 / 12.5 ms. Final verse 16.4 / 36.4 / 116.4 ms (“I've”, −116 ms). The post-break lead envelope correlates 0.989 with the previous verified render shifted by the insert (best lag +1–2 ms), so that outlier is aligner variance on an 80 ms word. Vocals in the mix sit at 0 ms lag against the renders. Render mode matched all 232 karaoke and guest cues at 100 kHz and on the first 60 fps frame.

## Chorus re-timing (lyric cues)

The base CTC model collapsed several ad-lib phrases. In chorus 3 its windows started after the words, so every cue from “Can't” to “this” sat on the wrong syllable. CHIMERA gabbled “(This fuckin sucks man) I can't flush this” into 90.9–92.4 s, over riff bleed. `orchestra/tools/retime-flush.py` re-anchors those words. Its onsets come from `orchestra/tools/realign-flush.py` (Wav2Vec2 Large LV60K 960h, same windows and report format as `align-flush.py`) in corrected `sourceWindows`. Vocal-dominant envelope segments (vocal stem ≥ 8 dB over `other.wav` in the same band), spectrograms of the stem and of `full.mp3`, and a free Whisper large-v3 transcription confirm the onsets. Whisper heard “…hell no, can't flush this / … sucks, man / I can't touch this”.

| Word | Before t / dur (s) | After t / dur (s) | Voice |
| --- | ---: | ---: | --- |
| Can't | 87.2525 / 0.22 | 86.7125 / 0.21 | Lead |
| flush | 87.6925 / 1.08 | 86.9725 / 0.23 | Lead |
| this | 88.8525 / 0.20 | 87.2525 / 0.25 | Lead |
| (This | 89.4025 / 0.42 | 88.1625 / 0.37 | Calls |
| fuckin | 89.9025 / 0.58 | 88.5625 / 0.40 | Calls |
| sucks | 90.5425 / 0.16 | 89.0625 / 0.36 | Calls |
| man) | 90.7225 / 0.08 | 89.4425 / 0.36 | Calls |
| I | 90.9025 / 0.02 | 89.9625 / 0.31 | Lead |
| can't | 90.9425 / 0.18 | 90.3725 / 0.24 | Lead |
| flush | 91.2625 / 0.20 | 90.6325 / 0.19 | Lead |
| this | 91.8825 / 0.56 | 90.8525 / 0.22 | Lead |

The chorus-3 hook is a cappella (the band drops out from 86.5 to 87.25 s). The ad-lib follows it and ends before the sung “I”, so the Calls and Lead voices do not overlap. The vocal-stem activity after 91.07 s is keys bleed, which `other.wav` has at the same time. The large model puts the “I” letter at the end of its 0.3 s vowel (90.27 s), as it does with the bridge vowels, so the cue uses the envelope rise instead.

Every source token below 0.15 CTC confidence was checked the same way. The script also fixes:

- **Chorus 1:** “Can't” sat 1.07 s early on an ad-lib vowel, which spread “Can't … flush this” over 1.7 s. The chant is at 32.66 / 32.88 / 33.10 s. “no)” moves from 31.29 to 31.11 s and now covers its 0.45 s sung vowel.
- **Chorus 2:** “(Gotta” started on the “oh, oh, oh” ad-libs (62.56 s, 1.32 s long) and now starts at 63.68 s. “man)” moves from 66.52 to 66.95 s. The last “Can't” moves from 66.94 to 68.68 s, where it was 1.76 s ahead of its “flush”.
- **Verse 1:** the window ended at 28.78 s inside “free!”. “me” and “free!” move from 28.21 and 28.31 s (40 ms and 0.28 s long) to 28.37 and 28.71 s.
- **Verse 2:** the “it's” onset moves from the vowel peak (41.74 s) to the burst after “huge” (41.66 s).

The other low-confidence tokens (the intro “My”s, “I've”, “I”, “won't”, “in”, “(Stop. Plumber!)”, “I'm” and the final verse's “outta”, “to”, “I”, “view”, “it”) lie within 60 ms of the large model's result in corrected windows, or the large model is the one that is off. The intro “My”s are an example: its greedy decode hears “by” at the existing cues. Those tokens keep their onsets. The bridge keeps its envelope spans.

Every other spoken word now lasts at least 0.10 s where the next cue leaves room (37 words had 20–80 ms CTC spans). Stretching words to the stem envelope's offset was tried and rejected because it put the rendered CTC onsets 80–180 ms late.

Results (solo CHIMERA vs. cue, median / p90 / max absolute error, all 232 tokens including the three bridge vowels):

- Large model (`realign-flush.py`): 10.0 / 27.5 / 4152.5 ms. Outliers over 60 ms are the bridge vowel, chorus-3 “I” (+100), “no)” (+460, tagged at the end of its long vowel) and chorus-2 “Can't” (−110, −120 before the change).
- Base model (`align-flush.py`): 20.0 / 40.0 / 4052.5 ms.
- Pacing: Pearson r of 20 ms envelopes (vocal stem vs. Lead+Calls), live → new. Chorus-3 hook 0.32 → 0.75, chorus-3 ad-lib line −0.07 → +0.44, chorus 1 0.19 → 0.34, chorus 2 0.38 → 0.46 and 0.56 → 0.60, “me free!” 0.56 → 0.66. Best lags are within ±20 ms.
- Vocals in the mix sit at 0 ms lag against the new renders in every fixed phrase (cross-correlation peak/median 36–60), against 6–11 for the old renders. Articulator level vs. audio: r 0.956 / 0.978 / 0.999 at 0 ms (lead, calls, bridge). Render mode showed the right karaoke word and guest label for all 25 re-anchored words at 100 kHz and on the first 60 fps frame. Paused media seeks matched as well.
- Master −15.0 LUFS, −1.3 dBTP (Opus). Section loudness vs. the previous master: intro, verses, bridge, break and outro within +0.3 dB, chorus 1 −0.2. Chorus 2 is −1.1 dB and chorus 3 −0.7 dB because the old render held long, wrong calls vowels (“(Gotta” 1.32 s, “flush” 1.08 s). The guest gain is unchanged (+6.3 dB vs. +6.2).

## Transcription references

- The keyboard riff's pitch order comes from Hall Music Productions' transcription. Emil Ortenmark's bass tab supplies the two riff variants and the breakdown as search references. The arrangement uses the bass stem's measured E–G response and retains its performed timing, variations and omissions. [Keyboard riff, p. 17](https://hallmusicproductions.com/binders/108%20Guitar%20Riffs%20on%20Piano%281.02%29.pdf#page=22) · [Bass transcription](https://www.basstabz.com/u-cant-touch-this/)
- EMI's piano/vocal/guitar edition lists G major and 132 BPM. Tency's same-key backing reference lists A minor and 133.2 BPM. The stem's main riff resolves to A and has the same pitch classes as the tablature. Its fitted grid is 133.14 BPM, with the first recurring downbeat at 0.900 s in the drum stem. The reference needed timing alignment and a register change for the synth doubling. [EMI piano/vocal/guitar edition](https://www.musicnotes.com/sheetmusic/mc-hammer/u-cant-touch-this/MN0075256) · [Tency reference](https://www.tencymusic.com/music-licensing/mc-hammer/u-can-t-touch-this.html)

## Reproduce

The score lives in `data/` and `parts/`. Generated metadata, traces, CHIMERA articulators and masters live in `../../web/media/cant-flush-this/`. The FartBench engine and CHIMERA synthesize all shipped audio. Keep the stems, MP3 and intermediate controls in the private reference directory.

The word alignment uses the English Wav2Vec2 Base 960h CTC checkpoint
(`wav2vec2_fairseq_base_ls960_asr_ls960.pth`). Run the following with
PyTorch and torchaudio in the analysis environment. Store the checkpoint
and both JSON reports in the private reference directory.

```bash
FORM=orchestra/songs/cant-flush-this/data/form.json
MODEL="$ORCH_W/ctc/base.pth"
ALIGN=orchestra/tools/align-flush.py
mkdir -p "$ORCH_W/ctc"
export TMPDIR="$ORCH_W/ctc"
export OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=2
agent-run --cores 2 --mem 2G --est 2m --label "Flush source CTC alignment" -- \
  python "$ALIGN" "$FORM" "$MODEL" "$ORCH_W/stems/vocals.wav" \
  "$ORCH_W/ctc/source.json" --lyrics "$ORCH_W/lyrics.txt"
agent-run --cores 2 --mem 2G --est 2m --label "Flush solo CTC alignment" -- \
  python "$ALIGN" "$FORM" "$MODEL" "$ORCH_W/cant-flush-this-render/chimera" \
  "$ORCH_W/ctc/rendered.json"
python orchestra/tools/check-flush-sync.py "$FORM" "$ORCH_W/ctc/source.json" "$ORCH_W/ctc/rendered.json"
```

The aligner scores the supplied words in section order with 20 ms CTC frames.
The zero-based `lyricStart` indices define section membership. The
`sourceWindows` overrides constrain repeated choruses and long sung vowels
using attacks and gaps visible in the stem envelope. The rendered verification
aligns each solo voice in the same windows with 200 ms of margin. The report uses absolute
errors for the median, p90 and maximum, and signed errors for individual words.
Karaoke and guest tiles read the score clock directly. Live playback uses the
audio element's current time, and fixed-frame capture subtracts pre-roll before
both karaoke and articulator lookup. Flush retains the 100 Hz CHIMERA
articulator frames.

The four intro “Can't” entries are at 0.1625, 3.7825, 7.3825 and 11.0025 s.
The first has an envelope rise at about 0.170 s. Word starts retain their
performed timing on the 133.14 BPM backing. The fast verse boundaries,
ad-libs and hook repetitions were checked against the stem's envelope and
CTC character paths. The long bridge vowels use envelope spans because the
CTC letter peaks cluster inside the sustained notes. Interior syllables
still use the planner's local envelope estimate.

1. Run `orchestra/tools/refine-flush.py REFERENCE orchestra/songs/cant-flush-this` from the repository root. It follows a single harmonic ridge in `other.wav` and extracts the private vocal pitch and onset controls.
2. Build the CHIMERA CLI from revision `1061b9872ef02d9d1be41ee0794a6487559ceb20` with [the timed speech patch](../../tools/chimera-timed-speech.patch) applied in the CHIMERA checkout. Use `cargo build --release --locked -p chimera-cli`. The stock `render speech` and `render text` commands generate their own timing and do not export articulators. The patch lets the existing tracked renderer take timed English speech input.
3. Set `ORCH_W` to the reference directory and `CHIMERA_REPO` to that CHIMERA checkout with its CMU pronunciation dictionary. Run `bun orchestra/tools/chimera.ts --song cant-flush-this --cli PATH`. The IPA speech planner uses the stem-aligned word anchors on the 133.14 BPM backing and looks for inner syllable boundaries in the stem envelope. It allocates short consonants and vowels, with faster articulator movement and extra breath pressure on stresses and rhymes. A compressed, smoothed f0 contour follows the reference intonation in a low male register. Calls use more pressure and the chant uses a narrower pitch range. Only the bridge uses sung notes and melismas. Audio and articulators come from the same CHIMERA render.
4. For this arrangement, run `python orchestra/tools/arrange-flush-choruses.py C36FCC0_SCORE orchestra/songs/cant-flush-this --control REFERENCE/flush-vocal-control.json ORCH_W/flush-vocal-control.json` first; it writes the score and the vocal control warped onto the new timeline, which CHIMERA reads from `ORCH_W`. Then run `bun orchestra/web/schedule.ts --song cant-flush-this`, then `bun orchestra/tools/render.ts --song cant-flush-this --jobs 2`. `ORCH_W` must point at the directory holding the *current* CHIMERA renders (`cant-flush-this-render/chimera/`); the shipped mix uses the forced-aligned renders, so a remix against older renders puts the vocals out of sync. Use `agent-run` for stem analysis, the CLI build, CHIMERA synthesis, mixing and measurements.
5. To re-time the collapsed chorus cues, run `python orchestra/tools/retime-flush.py orchestra/songs/cant-flush-this/data/form.json` on the arranged score before step 3's CHIMERA render. Check them with `TORCH_HOME=REFERENCE/torch python orchestra/tools/realign-flush.py FORM AUDIO OUT.json`, where AUDIO is the vocal stem or the solo CHIMERA directory.
6. For before/after rap measurements, pass the directories containing the previous and current solo CHIMERA WAVs to `python orchestra/tools/check-flush.py REFERENCE orchestra/songs/cant-flush-this --rap BEFORE_CHIMERA AFTER_CHIMERA`. The script also prints the correlation and paired frame count for every phrase. Use `PREVIOUS_KEYS_JSON` in place of `--rap BEFORE_CHIMERA AFTER_CHIMERA` to reproduce the backing comparisons.

## Word onset verification

The first solo render placed the median CTC attack 30 ms late for lead and
40 ms late for calls. The timed speech planner now starts moving the mouth
that much earlier. The score, karaoke and guest word labels retain the
source cue times. The lead also performs the hook.

Figures are median / p90 / maximum absolute error against the original
stem's CTC onset and the score cue, respectively.

| Section | Tokens | Source error (ms) | Cue error (ms) |
| --- | ---: | ---: | ---: |
| Intro (0 s) | 16 | 20.0 / 20.0 / 20.0 | 20.0 / 20.0 / 20.0 |
| Verse 1 (15.1 s) | 37 | 20.0 / 40.0 / 160.0 | 20.0 / 40.0 / 160.0 |
| Chorus (28.744 s) | 10 | 20.0 / 48.0 / 120.0 | 20.0 / 48.0 / 120.0 |
| Verse 2 (37.166 s) | 54 | 20.0 / 40.0 / 60.0 | 20.0 / 40.0 / 60.0 |
| Chorus (60.82 s) | 18 | 20.0 / 20.0 / 80.0 | 20.0 / 20.0 / 80.0 |
| Verse 3 (71.02 s) | 37 | 0.0 / 28.0 / 40.0 | 0.0 / 28.0 / 40.0 |
| Chorus (87.51 s) | 11 | 0.0 / 20.0 / 40.0 | 0.0 / 20.0 / 40.0 |
| Angelic Bridge (94.67 s) | 5 | 60.0 / 1304.0 / 1600.0 | 137.5 / 2564.5 / 4052.5 |
| Verse (108.44 s) | 40 | 20.0 / 20.0 / 60.0 | 20.0 / 20.0 / 60.0 |
| Outro (125.86 s) | 3 | 20.0 / 20.0 / 20.0 | 20.0 / 20.0 / 20.0 |
| All | 231 | 20.0 / 40.0 / 1600.0 | 20.0 / 40.0 / 4052.5 |

The aggregate cue errors meet the 30 ms median and 60 ms p90 targets. The
first “I” in Verse 1, “(Oh” in the first chorus and “Can’t” after “man)” in the
middle chorus remain outliers. The source alignment of
some quick ad-libs and repeated hooks is low-confidence.

<details>
<summary>All CTC onset errors over 60 ms</summary>

| Token # | Word | Cue (s) | Render − source (ms) | Render − cue (ms) |
| ---: | --- | ---: | ---: | ---: |
| 17 | I | 15.11250 | -160.0 | -160.0 |
| 57 | (Oh | 30.51250 | +120.0 | +120.0 |
| 126 | Can’t | 65.20250 | -80.0 | -80.0 |
| 184 | Ahhhhhhhhhhh, | 94.68000 | -860.0 | +332.5 |
| 185 | Ahhhhh! | 97.17000 | -1600.0 | -137.5 |
| 186 | Ahhhhhhhhehhhaaaahhhhhhh! | 101.84000 | +60.0 | +4052.5 |

</details>

The bridge's CTC paths often put letters well inside sustained vowels. In
the synthesized bridge solo, 5 ms RMS windows crossed 0.05 amplitude at
0, 15 and 0 ms relative to the three vowel cues, after the preceding troughs.
That envelope check is independent of the CTC estimates in the table.

The browser check matched all 231 score and guest cue intervals. Thirteen
exact render-mode captures checked the highlight and guest label with a
1.5 s pre-roll, including a check on the first 60 fps frame at or after each
cue. Three paused Opus seeks returned identical media and page times.
Four seeded One-Winged Angel frames matched `84f81be` byte-for-byte.
Its mix, guest files, score and traces also matched.

## Earlier rap, call and chant measurements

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

Before the instrument choruses, the 148.28 s synthesized Opus mix measured −15.0 LUFS integrated and −1.4 dBTP. Articulator and karaoke checks matched all 231 tokens (207 lead, 21 calls, three bridge). Four seeded One-Winged Angel render frames and its tracked web assets matched the starting revision byte-for-byte.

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

Before the instrument choruses, the 148.28 s performance master measured −14.9 LUFS integrated and −0.4 dBTP in Opus. The guest bus was set 3.5 dB above the dry non-kick orchestra during the sung regions. The valve traces contain 4,449 frames at 30 fps. The three CHIMERA tracks cover 209 lead words, 19 calls and three bridge vowel cues. Their 25 fps articulator timelines cover all 231 words and match the karaoke cues.

Render-mode checks covered verse, hook, bridge, “Stop” and “plumber-time” at 1440×810 and 432×768. All ten cold and warmed PNG pairs matched byte-for-byte. Four seeded One-Winged Angel render frames matched the starting revision byte-for-byte, and its shipped mix, score metadata and traces kept their original bytes.
