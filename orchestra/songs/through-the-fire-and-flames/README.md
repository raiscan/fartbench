# Through the Fire and Flames

DragonForce, arranged for seventeen physically modelled fart synthesisers and seven singers from Jameson Hodge’s [CHIMERA](https://www.chimera.audio/). Ember and Frost play the leads, panned left and right. Each gets a Flying V and a dragon. The two players furthest out on the towers have one job between them, doing the guitar screeches.

Run `bun orchestra/web/serve.ts` from the repository root and open [the performance](http://127.0.0.1:8740/?song=through-the-fire-and-flames) or [the expanded stage](http://127.0.0.1:8740/?song=through-the-fire-and-flames&stage=1). **Stage** and **Plates** change the view without interrupting playback. **Stats** opens the telemetry. Escape closes the telemetry or returns to the plates. The motion control also honours the browser’s reduced motion preference.

## Where to jump

| Time | Section | On stage |
| --- | --- | --- |
| 0:00 | The Awakening | Two bars of count-in. The outer organ pipes light the eclipse. |
| 0:02 | They're hammer ons | Ember taps over a repeated G. Frost comes in above it. |
| 1:37 | Flying Free | Two rising squeals lead into the first chorus. The organ pipes cross streams. |
| 3:42 | Synth Death | The two trails of notes switch to the keyboard. |
| 4:04 | Grinding Scales I | The tempo drops to about 170 BPM. The fret camera follows the leads in turn. |
| 4:42 | Solo Fill II | A high squeal hangs in the gap between the runs. |
| 5:10 | Herman's Solo | Frost picks out a second line under Ember. |
| 5:19 | Herman's Solo | The two top valves break into different registers just before the handover. |
| 5:44 | What the..!? | Five guitarists and the bassist turn round. The jets come from the valves. |
| 6:22 | Here We Stand | The camera pulls back as Ember’s and Frost’s dragons fly in above the pipes. |
| 6:27 | So Far Away III | The dragons breathe fire and ice on the downbeat. The seven crystals follow the seven singers. |
| 6:44 | Rampaging Dragons | Frost banks towards the camera, then Ember takes a turn. |
| 7:10 | You Rock!!! | One more run down the neck, a dive on the last note and a salute. |

The [camera score](../../web/layout-flames.js) has 91 shots, cut on downbeats using the chart’s tempo map. The [set](../../web/stage-flames.js) loads only for this song. The flight paths, wing beats, breath, drum rebounds, fretting hands and particle trails all use the playback clock. The two high valves drive the horn jets and, once the dragons arrive, their jaws. With reduced motion the dragons appear on the final chorus without the fly-in. Each singer’s recorded level opens one crystal in the eclipse. A seek can land in the middle of a solo or a burst of fireworks.

The [fingering](../../web/flames/fingering.js) looks ahead through the phrase to choose a string and a four-fret position. High harmonics fold down to a reachable stop. The [gauntlets](../../web/flames/gauntlets.js) fit the posed wrists, bend four fingers over the neck and alternate the pick direction on each stroke. The guitarist can hold a chord while the next note moves to a different string.

## From chart to score

The source was the Neversoft & JohnieCanine chart of *Through the Fire and Flames* and its accompanying Opus stems. The stems were used privately for transcription. This non-commercial parody contains no audio from the original recording.

[The arranger](../../tools/arrange-flames.py) integrates 775 tempo events at 480 ticks per quarter note. The Expert guitar part has 3,722 distinct attack times. The two co-op guitar parts add another 113. Brand and Rime play whole bars where the charts differ, so the extra picks fall into a continuous rhythm. The five guitars and the keyboard cover all 3,835 times. The drums cover all 3,390 attacks, including the second kick pedal. The bass follows 2,382 of the 2,388 chart attacks. Six cues around 7:02 fall in a gap in the bass stem. There’s also a low valve slide in the count-in.

Fret colours give relative movement. To find the pitches, the arranger scores harmonic peaks in the centre and sides of the recording and traces a line through them using fret changes, register and key. The [solo parts](../../tools/flames_solos.py) have written pitches for the fast runs, 17 extra taps and pull-offs between chart notes, and a second line where both guitars come through on the isolated stem. At 5:10.41, for instance, there are peaks at 1,048 and 788 Hz. The picked notes start on pitch so even a 46 ms note gets through.

Shriek and Howl follow the high harmonics and whammy dives. Each part has its own pitch curve, pressure and flutter. There are 73 cues and 114 sweeps between them. The last pair falls to 140 and 65 Hz. These curves, the rapid runs and the [ensemble voicings](../../tools/flames_ensemble.py) are interpretations. The score has 22,417 valve notes in all.

The chart’s 479 lyric syllables make 384 words in 59 phrases. [The vocal arrangement](../../tools/chimera-flames.ts) reads four lines from [the vocal valve](parts/cantus.json). The lead and the octave below sing every word. The alto sings 208 words, the bass 168 and the descant 149. The gallery singers double the lead and the lower octave of the descant on 116 words apiece. Each singer has a small, repeatable spread in pitch and timing. The two organ manuals and the brass fill gaps in the vocals and build through the three choruses.

The complete lead exceeds CHIMERA’s 16,384-gesture limit. The renderer splits each voice at long breaks, gives each act a second of pre-roll and puts the audio and articulators back on the same clock at whole-second offsets. The stage uses the resulting 100 Hz mouth tracks. The edge plates show eight valves and three singers. All 24 players appear on stage.

The master runs for 442.363 seconds. FFmpeg’s EBU R128 meter measured the Opus mix at −15.0 LUFS integrated and −2.6 dBTP, and the MP3 at −15.5 LUFS and −3.5 dBTP.

## Rebuild

The [committed media](../../web/media/through-the-fire-and-flames/) is ready to play. To rebuild from the score, use Bun, FFmpeg and the same CHIMERA CLI as [Thunderstruck](../thunderstruck/README.md). Apply [the timed speech patch](../../tools/chimera-timed-speech.patch) to CHIMERA revision `1061b9872ef02d9d1be41ee0794a6487559ceb20` and build with `cargo build --release --locked -p chimera-cli`. Set `CHIMERA_REPO` to that checkout for its dictionary, `CLI` to the binary and `ORCH_W` to a fresh directory on disk. Export `CHIMERA_REPO` and `ORCH_W` before running these commands from the repository root.

```sh
song=through-the-fire-and-flames
export TMPDIR="$ORCH_W"
bun orchestra/web/schedule.ts --song "$song"
agent-run --cores 5 --mem 1088M --est 16s --label "Flames valve renders" -- \
  bun orchestra/tools/render.ts --song "$song" --stage members --jobs 4
agent-run --cores 1 --mem 384M --est 4m --label "Flames CHIMERA septet" -- \
  bun orchestra/tools/chimera.ts --song "$song" --cli "$CLI"
agent-run --cores 2 --mem 4G --est 34s --label "Flames stereo master" -- \
  bun orchestra/tools/render.ts --song "$song" --stage mix
bun test orchestra/tools/flames.test.js orchestra/tools/flames-rig.test.js orchestra/tools/previews.test.js
```

The rig test uses Three.js r160 from cdnjs or a local copy at `THREE_MODULE`. To check both hands and the cuffs of all six string players on every frame, run `FLAMES_ALL_FRAMES=1 bun test orchestra/tools/flames-rig.test.js`.

The WAV master and intermediate tracks stay in `$ORCH_W/flames-render`. See [video renders](../../VIDEO.md) for the recorder’s `--stage-only` option.

To regenerate the written score itself, set `ARCHIVE` to a local copy of `Dragonforce - Through The Fire & Flames (Neversoft & JohnieCanine).zip`. Run the following **before** the rebuild. It needs Python 3.10 or newer, NumPy, SciPy and FFmpeg. It reads the archive directly and caches the harmonic analysis under `ORCH_W`.

```sh
agent-run --cores 2 --mem 768M --est 30s --label "Flames arrangement" -- \
  python3 orchestra/tools/arrange-flames.py "$ARCHIVE" "$ORCH_W"
```
