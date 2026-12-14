# Yo-de-lay-ee-RAM-ee-oo!

[uncleherbert’s song on Suno](https://suno.com/song/bcedbaf7-db35-4515-b513-14415aa3294b), arranged for six singers from Jameson Hodge’s [CHIMERA](https://www.chimera.audio/) and nine physically modelled fart synthesisers. One of the singers has to do the bass line with his mouth. He also gets the solo.

Run `bun orchestra/web/serve.ts` at the repository root. Open [the music box](http://127.0.0.1:8740/?song=yodelay-ram-ee-oo&stage=1) or [the performance with the plates](http://127.0.0.1:8740/?song=yodelay-ram-ee-oo). **Stage** and **Plates** switch between the two while the song’s playing. **Stats** brings up the valve readings. Escape closes the readings or returns to the plates. The motion control starts with the browser’s reduced motion preference.

## Where to jump

| Time | On stage |
| --- | --- |
| 0:06 | A pair of boots appears in the chimney. |
| 0:16 | The little ram is still in the clock. |
| 0:28 | Santa pinches four sticks of RAM, one at a time. Watch the monitor. |
| 0:38 | There’s a receipt where the cookies were. |
| 0:52 | The yodeller changes register. The ram comes out of the clock and the carollers answer. |
| 1:14 | The bass sings nine notes in a second and a half. The alto takes the clicks and hisses. |
| 1:46 | Grandma discovers what’s happened to her hearing aid. |
| 2:00 | Racks of servers rise behind the choir for Silent Night. |
| 2:50 | The sack opens. Four of the flying sticks make it all the way back to the PC. |
| 3:03 | Listen for the answer starting over the last part of the yodel. Both syllables light up. |
| 3:27 | Santa checks his phone. |

## Scoring the voices

The recording, vocal stems, MIDI and word alignment were guides for the transcription. All the audio here comes from CHIMERA and FartBench. The [written score](data/form.json) keeps the original timing, including 152 downbeats in 212.8 seconds. It has 74 phrases and 409 words and vocal effects. The karaoke follows 597 attacks, so the two halves of a single “lay-ee” can light up separately.

The [vocal arrangement](../../tools/chimera-yodel.ts) gives the soloist the turns from [the lead valve](parts/yodel.json). For example, at 0:53 he alternates B♭4 and G5. There’s a short slide on each change of register and a little vibrato on the longer notes. The carollers have their own [chord changes](data/harmony.json) and sing the “Sammy” answers lower. The alto and bass swap the mouth percussion between them. The pitched runs in the breaks have a note for each attack.

The nine valves play 4,577 notes between them. The lead valve doubles the yodel and three more play the harmonies. Two basses play the low line an octave apart, with bends on the upper one. The kick, snare and cymbal parts pick up the lip pops, breaths and clicks. The singers sit forward in the mix. FFmpeg’s EBU R128 meter measured the Opus encode at −15.1 LUFS integrated and −2.8 dBTP, and the MP3 at −15.5 LUFS and −3.3 dBTP.

## The show

The [camera score](../../web/layout-yodel.js) has 83 shots. Most cuts land on the first word of a phrase. The [cast](../../web/yodel/acting.js) walks between marks, with the hands and feet posed on the same rig as the rest of the orchestra. The six carved faces take their lip shape and jaw opening from the same 100 Hz tracks as the CHIMERA plates. Santa’s beard is hinged.

The [clock](../../web/yodel/play.js) drives the [ram](../../web/yodel/ram.js), [robbery](../../web/yodel/heist.js) and [fireworks](../../web/yodel/finale.js). Seeking straight into a chorus puts the ram, its trail and the stolen memory in place on the first frame. The stage draws all 15 performers. The 11 plates show seven valves, the three principals and the soprano.

## Rebuild

The [published media](../../web/media/yodelay-ram-ee-oo/) is ready to play. The score is self-contained, so rebuilding it doesn’t require the Suno files.

Use Bun, FFmpeg and CHIMERA at `1061b9872ef02d9d1be41ee0794a6487559ceb20`. Apply [the timed speech patch](../../tools/chimera-timed-speech.patch) in the CHIMERA checkout and build it with `cargo build --release --locked -p chimera-cli`. Set `CHIMERA_REPO` to that checkout, `CLI` to the binary and `ORCH_W` to a fresh scratch directory on disk. From the root of this repository, run

```sh
song=yodelay-ram-ee-oo
export CHIMERA_REPO ORCH_W
export TMPDIR="$ORCH_W"
bun orchestra/web/schedule.ts --song "$song"
agent-run --cores 3 --mem 832M --est 30s --label "Yodel valve renders" -- \
  bun orchestra/tools/render.ts --song "$song" --stage members --jobs 2
agent-run --cores 1 --mem 192M --est 5m --label "Yodel CHIMERA voices" -- \
  bun orchestra/tools/chimera.ts --song "$song" --cli "$CLI"
agent-run --cores 2 --mem 2176M --est 18s --label "Yodel stereo master" -- \
  bun orchestra/tools/render.ts --song "$song" --stage mix
bun test orchestra/tools/yodel.test.js orchestra/tools/yodel-rig.test.js orchestra/tools/previews.test.js
```

The rig test uses Three.js r160 from cdnjs or a local copy at `THREE_MODULE`. The stereo WAV and individual parts stay in `$ORCH_W/yodel-render`. See [video renders](../../VIDEO.md) for recording the stage with `--song yodelay-ram-ee-oo --stage-only --pre 0 --tail 0`.
