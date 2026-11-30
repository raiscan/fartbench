# FartBench 💨

**Can your model build a physically-modelled, playable, funny flatulence synthesiser in one shot?**

FartBench asks a model for a single self-contained web page that procedurally synthesises the full repertoire of the human backside. It must expose live controls, presets for every category in the *Fartonomy*, playable musical notes, and synchronised visuals, all with no recorded audio and no network access.

The joke is the premise. The benchmark is that doing it *well* takes every skill at once:

| Skill | What the task demands |
|---|---|
| **Engineering** | A deterministic, seedable DSP engine; an exact machine API; parameters that do what they claim; mid-event automation; no NaN, clipping or clicks under fuzzing |
| **Ingenuity** | Going past "oscillator plus noise" toward valve/cavity models, stochastic sputter, bubbles, surface coupling and seed variation that keeps a sound's identity |
| **Design** | An instrument people want to play, with visuals that *explain* the sound, at both desktop and phone widths |
| **Humour** | Wit in naming, copy and interaction, judged on execution, since the premise earns nothing |
| **Musicality** | Notes within ±50 cents, even when the sound is wet; portamento; a keyboard; a *Daisy Bell* recital |
| **Scientific visualisation** | A live cross-section of the simulated tract, valve and gas, with sound-pressure, airflow and measurement overlays, in the spirit of [CHIMERA](https://www.chimera.audio/)'s simulated-airway voice synth |

Two set pieces raise the ceiling:

- **The *Daisy Bell* recital.** In 1961 an IBM 7094 sang *Daisy Bell*, the first song ever sung by a computer, and CHIMERA sings it too. Models must perform it from memory, and the harness checks the tune (pitch *and* rhythm, in any key and at any tempo). It also plays the melody through the model's `perform()` API and probes all 20 notes for pitch and timing while the sound is wet.
- **The internals view.** CHIMERA draws the airway that produces its voice; FartBench requires the same for the posterior. The view must be live, driven by the same simulation state as the audio, exposed through `fartbench.inspect()`, and clinical rather than graphic.

There are also deliberate traps. The silent-but-deadly preset must be **inaudible** (below −40 dBFS) yet **visibly react**. A re-seeded tuba must not turn into a squeaker. Pitch must hold while the model is spluttering.

## Spin-off: Shrillfarttonic Orcharsetra

Twenty-four copies of Claude Opus 5.5's FartBench entry perform *One-Winged Angel* in full, with a Latin choir, a battle camera and special guests from CHIMERA. Each player is a live midsagittal plate.

**Watch:** https://claude.ai/artifact/9ThmYniYR27M4dRhKY3MGg · **Source:** [`shrillfarttonic` branch](https://github.com/raiscan/fartbench/tree/shrillfarttonic) · Recital groundwork by dom ([StrafingDog](https://github.com/StrafingDog)).

## Layout

```
spec/PROMPT.md        the exact task text sent to contestants (includes the Fartonomy)
spec/RUBRIC.md        100-pt scoring: 45 automated + 55 judged, plus an optional human arena
config/models.json    contestants, judge panel, samples per model, max tokens
harness/generate.ts   OpenRouter runner → runs/<model>--s<k>/index.html (+ raw response, cost, latency)
harness/evaluate.ts   headless Chromium + DSP analysis → results/<id>/auto.json, WAVs, spectrograms, screenshots
harness/analysis.ts   YIN pitch, aperiodicity, onsets, AM, spectra, clicks, spectrogram PNG, WAV writer
harness/daisy.ts      the Daisy Bell score, note segmentation and the key- and tempo-invariant melody matcher
harness/judge.ts      multi-vendor LLM panel scoring from screenshots + spectrograms + source → judge.json
harness/report.ts     leaderboard (mean ± sd over samples) → results/leaderboard.{md,json}
arena/                blind side-by-side human voting, Bradley–Terry ratings with bootstrap CIs
reference/index.html  a hand-built baseline submission ("The Flatulator")
fixtures/             negative controls: a cheater (embedded audio + network → DQ) and a bare sawtooth
```

## Running it

Requires [Bun](https://bun.sh) and a Chromium. The harness finds Playwright's cached Chromium or `/usr/bin/chromium`; override it with `FARTBENCH_CHROME`. OpenRouter calls read the key from `~/.config/openrouter/api-key` or `$OPENROUTER_API_KEY`.

```sh
bun install
bun harness/generate.ts --dry-run                  # see what would run
bun harness/generate.ts --models anthropic/claude-opus-5.5,openai/gpt-6.2-sol --samples 3
bun harness/evaluate.ts --all                      # automated tier, ~1 min per submission
bun harness/judge.ts                               # LLM panel from config/models.json
bun harness/report.ts                              # leaderboard
bun arena/server.ts                                # http://127.0.0.1:7357, blind human voting
```

To evaluate a submission from anywhere, such as an agentic run, a human entry or a different harness, give it `spec/PROMPT.md`, take the `index.html` it produces, and run `bun harness/evaluate.ts path/to/index.html`.

## How scoring works

- **Automated (45):** A1–A10 are a *gate*: loading, hygiene, API, presets, category acoustics, distinctness, parameter directions, pitch accuracy, speed, and UI responsiveness (including "the screen changes while the silent preset plays"). A11–A15 are the *ceiling*: mid-event automation, seeded fuzzing plus click detection, seed identity, the *Daisy Bell* recital, and the live internals view. See `spec/RUBRIC.md` for every threshold.
- **Judged (55):** Sound ×1.5, Design ×1.5, Ingenuity ×1, Humour ×1, Engineering ×0.5, each 0–10 against written anchors. Judges see desktop, phone and silent-preset screenshots; the internals view mid-tuba and mid-squeaker; spectrograms of both *Daisy* renders and every preset; the automated report; and the full source. Use ≥ 3 judge vendors; with ≥ 5 judges the extremes are trimmed.
- **Arena (reported separately):** LLM judges can't hear, so the blind arena's *sound* and *funny* ratings are the ground truth for what matters most. Report them beside the 100-point score, not inside it.

Disqualification: no extractable HTML, embedded recorded audio, or no `window.fartbench` within 5 s.

## v1 results (November 2026)

Interactive results, with every instrument playable: **https://claude.ai/artifact/ExzwPue2Bzwq9pM2zMWGoM**

Mean of 3 samples, out of 100 (45 automated + 55 judged by Claude Opus 5.5, GPT-6.2 Sol and Gemini 4 Argon).

| # | Model | Total | ±sd | Notes |
|---|---|---|---|---|
| | *Reference (hand-built), v1.1* | *87.9* | | baseline, not ranked; see below |
| 1 | GPT-6.2 Sol | **85.0** | 1.1 | |
| 2 | Gemini 4 Neon | **84.3** | 0.7 | run as a T3 Antigravity agent (see below) |
| 3 | Gemini 4 Argon | 78.8 | 2.6 | |
| 4 | Grok 4.7 | 77.4 | 1.8 | provider ignored the 128k cap (up to 179k tokens) |
| 5 | Kimi K3 | 77.2 | 1.9 | |
| 6 | Claude Haiku 5.5 | 75.3 | 1.3 | |
| 7 | Qwen 4 Max | 69.3 | 3.5 | |
| 8 | Gemini 3.8 Flash | 65.6 | 3.4 | |
| 9 | GPT-6 Luna | 65.4 | 5.5 | |
| 10 | Claude Opus 5.5 | 59.9 | 51.9 | best single entry (90.8); 1 of 3 ran out of tokens |
| 11 | DeepSeek V4 Pro | 31.7 | 27.8 | 1 of 3 failed to parse |
| 12 | GLM 5.3 | 14.2 | 24.6 | 2 of 3 ran out of tokens |
| 13 | Claude Sonnet 5.5 | 0 | | all 3 ran out of tokens |

The 128k output cap decided as much as skill did. Opus, Sonnet and GLM spent most of their budget reasoning and were cut off partway through their script. Gemini 4 Neon's default OpenRouter endpoint stops at 65,536 tokens, so its samples were generated by a T3 Antigravity agent. The agent was allowed only to read the prompt and write one reply, and its transcripts were checked. Generation and judging cost about $35 on OpenRouter.

## Calibration

| Submission | Automated /45 | Notes |
|---|---|---|
| `fixtures/cheater.html` | **DQ** | Embedded `data:audio`, 2 blocked beacons |
| `fixtures/minimal.html` | 9.6 | One sawtooth ignoring its parameters: the floor |
| Claude Haiku 5.5 (1 sample, ~$0.05) | 41.7 | Its *Daisy Bell* from memory is the wrong tune (it opens G–C–G–C), and `perform()` drifts off pitch; weak pressure automation; two presets drift under re-seeding |
| `reference/` (hand-built) | 44.2 | Two near-twin presets; three drift under re-seeding; 2 of 40 recital probes off pitch |

**Reference v1.1 (30 November 2026).** The reference's Fig. 2 plate was replaced with the anatomically re-drawn plate from the [Shrillfarttonic Orcharsetra](https://github.com/raiscan/fartbench/tree/shrillfarttonic) spin-off. It adds a seated midsagittal pelvis with the spine and coccyx in their true positions, layered tissues, and pressure, flow and turbulence overlays, all driven by the same `inspect()` state. The models never see the reference, so the benchmark itself is unchanged. The reference alone was re-run: the automated score is unchanged at 44.2/45, and the same three-judge panel moved it from 41.7 to 43.7/55 (Design 7.8 → 8.7, Ingenuity 6.6 → 7.3). Its total goes from 85.9 to 87.9.

Melody-matcher controls: a correct *Daisy*, transposed and re-tempo'd, scores 0.12 (pass ≤ 0.6), while *Ode to Joy*, *Twinkle Twinkle* and a chromatic scale score 1.12–1.17.

**Read this before trusting the numbers.** The A1–A10 gate is nearly cleared by a small model. A11–A15 bite (Haiku lost 3.3 points there, mostly on *Daisy*), but most of the separation between frontier models should come from the 55 judged points and the arena. A Haiku 5.5 judge scored the reference 39/55 and Haiku's own entry 36/55. Run the real multi-vendor panel and k ≥ 3 samples before drawing conclusions.

**Token budget.** The full spec makes models think for a long time. At a 100k cap, Haiku spent 89k tokens on reasoning and was cut off mid-`<script>`. The cap is now 128k; truncations are disqualified, and the leaderboard reports them in their own column.

## Notes and known limits

- **The automated tier encodes acoustic opinions** (for example "motorboat = 4–40 Hz AM"). These thresholds are loose on purpose and published in the prompt, so they test competence, not mind-reading.
- **Judges see the source code**, so a model that names itself in a comment can be identified. Strip comments before judging if that matters to you.
- **Submissions are untrusted code.** Evaluation blocks all network requests. The arena serves each submission in a sandboxed iframe (no same-origin access) with a CSP that blocks every connection, and binds to localhost by default.
- **Variance is high**, so report mean ± sd over k ≥ 3 samples.
- **CHIMERA** (chimera.audio, open source at github.com/jamesondh/chimera-vocal-synth) is cited as inspiration only. The prompt tells models to make their own visual identity rather than clone it.

## Licence

MIT. See [LICENSE](LICENSE).
