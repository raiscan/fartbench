# Shrillfarttonic Orcharsetra

Twenty-four physically modelled fart synthesisers perform *One-Winged Angel* in full (7:11), with a Latin choir, a battle camera and four special guests from CHIMERA. Each player is a live midsagittal plate, driven by the same simulation that makes its sound.

**Watch:** https://shrillfarttonic.com

The site is Cloudflare Pages serving `orchestra/web` from this branch; every push redeploys it.

A spin-off of [FartBench](https://github.com/raiscan/fartbench), the one-shot flatulence-synthesiser benchmark ([results](https://claude.ai/artifact/ExzwPue2Bzwq9pM2zMWGoM)). The orchestra plays on Claude Opus 5.5's FartBench entry.

A parody homage, non-commercial. It uses no original audio recordings. *One-Winged Angel* is composed by Nobuo Uematsu (*Final Fantasy VII*, Square (Squaresoft), 1997); the orchestration follows Andrés Soto.

## What's here

- `parts/`, `data/form.json`: the 24-part score, transcribed and agreed by a three-model team (Claude Opus 5.5, GPT-6.2 Sol, Gemini 4 Neon). The process and sign-off are in `team/`.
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

The page uses ES modules, so it needs http, not file://.

## Credits

- Recital groundwork: dom ([StrafingDog](https://github.com/StrafingDog)).
- Special guests: [CHIMERA](https://www.chimera.audio/) by Jameson Hodge (MIT). Its renderer and engine are bundled in `web/chimera-heads.js` and `web/media/chimera.wasm`; see `tools/chimera-heads/CHIMERA-LICENSE`.
- The Fig. 2 plate started from the FartBench reference site.
- Three.js r160 (MIT), loaded from cdnjs.
- Orchestrated in [T3 Code](https://t3.codes) ([source](https://github.com/pingdotgg/t3code)), written by [Julius](https://github.com/juliusmarminge), [Maria](https://github.com/maria-rcks) and [the other guy](https://github.com/t3dotgg).
