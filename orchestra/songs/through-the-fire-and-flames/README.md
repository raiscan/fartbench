# Through the Fire and Flames

DragonForce, arranged for nine physically modelled fart synthesisers and three singers from Jameson Hodge’s [CHIMERA](https://www.chimera.audio/). Ember and Frost play the leads, panned left and right. Each gets a Flying V and a dragon. The snare player gets the last drum roll.

Run `bun orchestra/web/serve.ts` from the repository root and open [the performance](http://127.0.0.1:8740/?song=through-the-fire-and-flames) or [the expanded stage](http://127.0.0.1:8740/?song=through-the-fire-and-flames&stage=1). **Stage** and **Plates** change the view without interrupting playback. **Stats** opens the telemetry. Escape closes the telemetry or returns to the plates. The motion control also honours the browser’s reduced motion preference.

## Where to jump

| Time | Section | On stage |
| --- | --- | --- |
| 0:00 | The Awakening | Two bars of count-in. The dragons light the eclipse. |
| 0:02 | They're hammer ons | Ember taps over a repeated G. Frost comes in above it. |
| 1:38 | So Far Away I | All three singers, crossfire and fireworks. |
| 3:42 | Synth Death | The two trails of notes switch to the keyboard. |
| 4:03 | Grinding Scales I | The tempo drops to about 170 BPM. The fret camera follows the leads in turn. |
| 5:00 | Herman's Solo | Each soloist's dragon takes a pass over the stage. |
| 5:44 | What the..!? | All four guitarists turn round. The jets come from the valves. |
| 6:43 | Rampaging Dragons | The dragons fly past the camera. |
| 7:10 | You Rock!!! | One more run down the neck, a dive on the last note and a salute. |

The [camera score](../../web/layout-flames.js) cuts on downbeats, using the chart’s tempo map. The [set](../../web/stage-flames.js) loads only for this song. The flight paths, wing beats, breath, drum rebounds, fretting hands and particle trails all use the playback clock. The same poses drive the visible players and the gas outlets. A seek can land in the middle of a solo or a burst of fireworks.

## From chart to score

The source was the Neversoft & JohnieCanine chart of *Through the Fire and Flames* and its accompanying Opus stems. The stems were used privately for transcription. This non-commercial parody contains no audio from the original recording.

[The arranger](../../tools/arrange-flames.py) integrates 775 tempo events at 480 ticks per quarter note. The Expert guitar and drum parts give 3,722 and 3,390 distinct attack times respectively. The valve parts cover each of them, including the second kick pedal. The bass follows 2,382 of the 2,388 chart attacks. Six cues around 7:02 fall in a gap in the bass stem. There’s also a low valve slide in the count-in.

Fret colours tell us about relative movement. To find the pitches, the arranger scores harmonic peaks in the centre and sides of the recording, then traces a line through them using fret changes, register and key. The opening taps, turnaround, vocal melody and final dive have written parts. The fast runs, chord voicings and harmonies are interpretations. There are 18,034 note events across the nine valves, including the rhythm guitarist’s fifths.

The chart’s 479 lyric syllables make 384 words in 59 phrases. [The vocal arrangement](../../tools/chimera-flames.ts) reads the melody from [the vocal valve](parts/cantus.json). One singer doubles the lead an octave down and another adds a harmony on 117 words. There’s a small, repeatable timing spread of up to 3, 8 and 11 ms respectively for lead, octave and harmony.

The complete lead exceeds CHIMERA’s 16,384-gesture limit. The renderer splits each voice at long breaks, gives each act a second of pre-roll and puts the audio and articulators back on the same clock at whole-second offsets. The stage uses the resulting 100 Hz mouth tracks. The edge plates show eight valves and three singers. The vocal valve plays on the second tier.

The master runs for 442.363 seconds. FFmpeg’s EBU R128 meter measured the Opus mix at −15.2 LUFS integrated and −1.7 dBTP, and the MP3 at −15.6 LUFS and −2.6 dBTP.

## Rebuild

The [committed media](../../web/media/through-the-fire-and-flames/) is ready to play. To rebuild from the score, use Bun, FFmpeg and the same CHIMERA CLI as [Thunderstruck](../thunderstruck/README.md). Apply [the timed speech patch](../../tools/chimera-timed-speech.patch) to CHIMERA revision `1061b9872ef02d9d1be41ee0794a6487559ceb20` and build with `cargo build --release --locked -p chimera-cli`. Set `CHIMERA_REPO` to that checkout for its dictionary, `CLI` to the binary and `ORCH_W` to a fresh directory on disk. Export `CHIMERA_REPO` and `ORCH_W` before running these commands from the repository root.

```sh
song=through-the-fire-and-flames
export TMPDIR="$ORCH_W"
bun orchestra/web/schedule.ts --song "$song"
agent-run --cores 5 --mem 1100M --est 15s --label "Flames valve renders" -- \
  bun orchestra/tools/render.ts --song "$song" --stage members --jobs 4
agent-run --cores 2 --mem 448M --est 2m --label "Flames CHIMERA trio" -- \
  bun orchestra/tools/chimera.ts --song "$song" --cli "$CLI"
agent-run --cores 2 --mem 2816M --est 35s --label "Flames stereo master" -- \
  bun orchestra/tools/render.ts --song "$song" --stage mix
bun test orchestra/tools/flames.test.js orchestra/tools/previews.test.js
```

The WAV master and intermediate tracks stay in `$ORCH_W/flames-render`. See [video renders](../../VIDEO.md) for the recorder’s `--stage-only` option.

To regenerate the written score itself, set `ARCHIVE` to a local copy of `Dragonforce - Through The Fire & Flames (Neversoft & JohnieCanine).zip`. Run the following **before** the rebuild. It needs Python 3.10 or newer, NumPy, SciPy and FFmpeg. It reads the archive directly and caches the harmonic analysis under `ORCH_W`.

```sh
agent-run --cores 2 --mem 768M --est 30s --label "Flames arrangement" -- \
  python3 orchestra/tools/arrange-flames.py "$ARCHIVE" "$ORCH_W"
```
