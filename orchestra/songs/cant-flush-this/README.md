# Can't Flush This

Eight valves perform the 2:28 arrangement. Kick, snare and hi-hat reproduce the drum attacks. Bass and synth keys follow the pitched backing. A front-seat lead turns the rap and asides into short pitched or percussive valve notes. The hook and Angelic Bridge use the vocal contour in two registers.

- `data/form.json` contains the beat grid, section boundaries and individual word cues.
- `data/roster.json` and `data/voices.json` contain the cast, engine voice parameters and mix gains.
- `parts/*.json` contains note events in seconds and integer MIDI pitches.
- `../../web/media/cant-flush-this/` contains the rendered audio, valve traces and generated web score metadata.

## Transcription

`tools/transcribe-flush.py` measures the private stems on a 10 ms hop. It picks bass and vocal periods by normalized autocorrelation and extracts up to three simultaneous keys candidates through harmonic peak matching. Positive spectral flux in five frequency bands detects drum attacks. The relative low body, midrange crack and high air classify kick, snare and hi-hat, allowing simultaneous hits.

`tools/arrange-flush.py` turns the pitch tracks into velocity-weighted notes with silence gates and short-gap smoothing. It aligns locally generated Whisper word timestamps to the supplied text in sequence, then fills missing times between neighboring anchors. The text, punctuation and section labels come from the lyric sheet. Parenthetical calls and the plumber-time break use the rap valve. The two hook valves follow the stronger voiced pitches across sustained words.

The analysis scripts read the private reference directory and write their intermediate features there. The audio renderer works from the score and the FartBench physical synthesis engine. See the [orchestra README](../../README.md) for the render command.

## Stem checks

The drum grid fitted at 133.14 BPM. Against a separate detector for strong low- and mid-band events, the kit found 483 of 520 reference attacks within 35 ms using one-to-one matching. F1 was 0.836 at 35 ms and 0.853 at 70 ms. The detector emphasizes kick and snare, so the reference omits some hi-hats.

A separate harmonic FFT compared 312 bass notes of at least 100 ms with the source at the middle of each note. Median absolute pitch error was 32 cents and 95.8% were within half a semitone. The biggest remaining errors include a few octave choices.

The repository's `check_part.py` compared the note data with independent stem analysis in eight-second windows.

| Stem | Notes | Pitch-class cosine | Onset F1 within 70 ms |
| --- | ---: | ---: | ---: |
| Bass | 380 | 0.783 | 0.668 |
| Backing keys | 1,080 | 0.852 | 0.496 |
| Vocals | 660 | 0.862 | 0.453 |
| Drums | 906 | — | 0.763 |

Whisper supplied timing matches for 143 of 231 display tokens. The other cues use a hand-cued phrase grid derived from the vocal envelope and interpolation around neighboring matches. All display text comes from the supplied lyrics. The backing keys summarize the main harmonic lines, and the valve lead reproduces the vocal rhythm and pitch contour. Fine articulations, exact polyphonic voicings, and the timing of some unrecognized words are approximate.

The 148.28-second master measured −15.5 LUFS integrated and −0.3 dBTP in Opus. The page uses 4,449 trace frames at 30 fps.
