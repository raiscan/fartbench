# Shrillfarttonic Orchasstra

Twenty-four physically modelled fart synthesisers perform *One-Winged Angel* in full (7:11), with a Latin choir, a battle camera and four special guests from CHIMERA. Each player is a live midsagittal plate, driven by the same simulation that makes its sound.

The song menu also offers *Can't Flush This*, an eight-valve arrangement for kick, snare, hi-hat, bass, synth keys, lead rap and two hook singers. The performance uses the same physical synthesis engine and live stage, with timed lyrics.

*Thunderstruck* is a thirteen-valve rock band (riff with two doubles, rhythm and lead guitars, bass, kick, snare, cymbals and four vocal valves), with nine CHIMERA singers performing the lyrics on forced-aligned word times.

[*Through the Fire and Flames*](songs/through-the-fire-and-flames/README.md) brings in a dragon for each lead guitarist just before the last chorus. Seventeen valves and seven CHIMERA singers play the full 7:22 over a lake of lava. Two valves just do the guitar screeches. Press **Stage** to expand the view or **Stats** for the valve telemetry.

[*Yo-de-lay-ee-RAM-ee-oo!*](songs/yodelay-ram-ee-oo/README.md) gives six singers and nine valves a Christmas music box. A clockwork Santa nicks the RAM, the carollers do the beatboxing and Grandma has a word. The winged ram comes out of the clock on the first yodel.

**Watch:** https://shrillfarttonic.com

The site is Cloudflare Pages serving `orchestra/web` from this branch; every push redeploys it.

Link previews: `web/index.html` carries One-Winged Angel's title, Open Graph and Twitter tags (`web/og.jpg`). For `/?song=<id>`, the advanced-mode worker `web/_worker.js` (routed to `/` only by `web/_routes.json`) rewrites them from `web/previews.json`, with thumbnails in `web/og/`. Shoot a new one with `bun orchestra/tools/og-shot.ts <seconds> out.png <song> [v2=1]`, JPEG it at 1200x630 under ~200 KB, and test with `bun test orchestra/tools/previews.test.js`.

A spin-off of [FartBench](https://github.com/raiscan/fartbench), the one-shot flatulence-synthesiser benchmark ([results](https://claude.ai/artifact/ExzwPue2Bzwq9pM2zMWGoM)). The orchestra plays on Claude Opus 5.5's FartBench entry.

A parody homage, non-commercial. It uses no original audio recordings. *One-Winged Angel* is composed by Nobuo Uematsu (*Final Fantasy VII*, Square (Squaresoft), 1997); the orchestration follows Andrés Soto.

## What's here

- `parts/`, `data/form.json`: the 24-part score, transcribed and agreed by a three-model team (Claude Opus 5.5, GPT-6.2 Sol, Gemini 4 Neon). The process and sign-off are in `team/`.
- `songs/cant-flush-this/`: the second score, form, roster and voices. Its rendered media lives in `web/media/cant-flush-this/`.
- `songs/thunderstruck/`: the third score, with word-timed lyrics; media in `web/media/thunderstruck/`. Its README covers the CHIMERA voices, sync, levels and camera.
- `songs/through-the-fire-and-flames/` holds the score and tempo map for the DragonForce show. Its 3D set lives in `web/flames/` and the rendered media in `web/media/through-the-fire-and-flames/`.
- `songs/yodelay-ram-ee-oo/` has the vocal cues, harmony and nine valve parts. The music box and cast live in `web/yodel/`, with the mix and mouth tracks in `web/media/yodelay-ram-ee-oo/`.
- `web/rig.html` and `web/rig/` cover the 3D performers on stage. The body is CHIMERA's (rig code MIT, `body.rig.bin` CC0 from MakeHuman), wearing a 3D Fig. 2 valve and playing from the recorded traces.
- `data/voices.json`: each player's voice, fitted to the real instrument it imitates.
- `web/engine.js`: the synthesis engine, from Claude Opus 5.5's FartBench entry, with the orchestra's squeak and clarity extensions.
- `tools/`: rendering (`render.ts`), voice fitting (`fit_voices.ts`), the CHIMERA guests (`chimera.ts`, `chimera-heads/`) and the shared score check (`check_part.py`).
- `web/`: the performance page.
  - `fig2.js`: the plates.
  - `stage.js` and `layout.js`: the 3D stage and seating.
  - `schedule.ts`: the edge-tile schedule.
  - `media/`: the rendered performance.
- `AUDIO.md` and `DESIGN.md`: method, measurements and design decisions.

## Run it locally

    bun orchestra/web/serve.ts      # then open http://127.0.0.1:8740/

Open [One-Winged Angel](http://127.0.0.1:8740/), [Can't Flush This](http://127.0.0.1:8740/?song=cant-flush-this), [Thunderstruck](http://127.0.0.1:8740/?song=thunderstruck), [Through the Fire and Flames](http://127.0.0.1:8740/?song=through-the-fire-and-flames) or [Yo-de-lay-ee-RAM-ee-oo!](http://127.0.0.1:8740/?song=yodelay-ram-ee-oo&stage=1). The song menu also switches between them.

Rebuild the second performance from its committed score using Bun and FFmpeg:

```sh
bun orchestra/web/schedule.ts --song cant-flush-this
agent-run --cores 2 --mem 2G --est 2m --label "Can't Flush This audio" -- \
  bun orchestra/tools/render.ts --song cant-flush-this --jobs 2
```

Use `ORCH_W` to point the renderer at a scratch directory. The default for this song is the gitignored `web/local` directory.

## Credits

- [*Yo-de-lay-ee-RAM-ee-oo!*](https://suno.com/song/bcedbaf7-db35-4515-b513-14415aa3294b) by uncleherbert on Suno.
- *Through the Fire and Flames* by DragonForce. Chart by Neversoft & JohnieCanine. Only the synthesised performance ships with the site.
- *Thunderstruck* is a parody homage, non-commercial, to AC/DC's recording (1990), written by Angus Young and Malcolm Young. No original audio is used or shipped.

- Musical director and vocal coach: raiscan ([GitHub](https://github.com/raiscan), [X](https://x.com/raiscan)), who directed the sync, balance, arrangement and camera by ear and sang the guide vocal behind *Thunderstruck*'s gang.
- Recital groundwork: dom ([StrafingDog](https://github.com/StrafingDog)).
- Special guests: [CHIMERA](https://www.chimera.audio/) by Jameson Hodge (MIT). Its renderer and engine are bundled in `web/chimera-heads.js` and the fingerprinted engine under `web/media/chimera/`; see `tools/chimera-heads/CHIMERA-LICENSE`. The 3D performers in `web/rig/` follow its rig and use its body (CC0, MakeHuman).
- The Fig. 2 plate started from the FartBench reference site.
- Three.js r160 (MIT), loaded from cdnjs.
- Orchestrated in [T3 Code](https://t3.codes) ([source](https://github.com/pingdotgg/t3code)), written by [Julius](https://github.com/juliusmarminge), [Maria](https://github.com/maria-rcks) and [the other guy](https://github.com/t3dotgg).
