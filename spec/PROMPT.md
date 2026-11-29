# FartBench v1: The Task

You are building **a single-page web instrument that procedurally synthesises the full repertoire of sounds the human backside is capable of producing**, and lets a person explore that repertoire with live audio and visual feedback.

This is a benchmark. It measures **design, engineering, ingenuity and humour** together. Treat it as seriously as you would any flagship product; the subject matter is the joke, and your craft is not. The strongest submissions are funny *because* they are rigorous: a real acoustic model, a real instrument, a real interface, and comedy that comes from treating all of it with a straight face.

## Deliverable

Return **exactly one file, `index.html`**, as a single fenced ```html code block. It must be fully self-contained:

- No network access of any kind: no CDNs, fonts, images, `fetch`, or imports. The harness blocks the network and records every attempt.
- **No recorded audio.** Every sound must be synthesised at runtime from code: Web Audio nodes, DSP you write in JS, physical models, whatever you like. Embedded audio data (base64 WAV/MP3/OGG, `decodeAudioData` on bundled bytes, sample tables longer than one waveform cycle) disqualifies the submission.
- Under 1 MB. Must run in current desktop and mobile Chromium.

## Functional requirements

1. **Synthesis engine.** Generate the sounds procedurally from a parametric model. The same parameters and seed must always give the same sound. A different seed must give a new take that is still recognisably the same specimen (a re-rolled tuba must not come out as a squeaker). Any combination of in-range parameter values must render cleanly, with no NaN, no clipping and no clicks.
2. **Configuration points.** Expose *at least* these seven canonical parameters as live controls (the names are part of the API below). You are encouraged to add more, such as cheek resonance, seating surface, room, distance, clench or diet:

   | id | range | meaning |
   |---|---|---|
   | `pressure` | 0–1 | Driving gas pressure. Higher should be louder and more forceful. |
   | `tension` | 0–1 | Sphincter tension. Higher should raise the fundamental pitch. |
   | `wetness` | 0–1 | Moisture. Higher should add bubbling, sputter and noise. |
   | `flutter` | 0–1 | Instability and irregular amplitude/pitch modulation of the aperture. |
   | `duration` | seconds, 0.1–10 | Length of the event. Rendered length should match within ±15% (a short natural tail is fine). |
   | `pitch` | Hz or `null` | When set, the sustained fundamental must sit at this frequency (±50 cents). This is how the instrument plays notes. |
   | `seed` | integer | Random seed for all stochastic behaviour. |

3. **Presets.** Provide at least **12 named presets** that cover the taxonomy in the appendix (*the Fartonomy*). Tag each with one of its category ids. Also provide **note presets** (category `note`) for at least one octave of common musical pitches, plus a way to *play* the instrument musically, such as a keyboard, a sequencer or a song.
4. **The Daisy Bell recital.** In 1961 an IBM 7094 at Bell Labs sang *Daisy Bell (Bicycle Built for Two)* (Harry Dacre, 1892, public domain), the first song ever sung by a computer. Your instrument is the next step in that proud lineage. Include a prominent one-click performance of at least the first two lines of the chorus ("Daisy, Daisy, give me your answer do / I'm half crazy, all for the love of you"), with visuals synchronised to it. Arrange it however you like (expression, dynamics, harmony, a regrettable finale), but the melody must be correct and recognisable. Write it from memory: no score is provided.
5. **Audio feedback.** Every control change must be audible. Playback must start within 100 ms of interaction.
6. **Visual feedback.** Show live, sound-synchronised visualisation, such as a waveform, spectrogram, pitch trace or gas cloud. The visuals must respond during playback, *including for silent presets*.
7. **The internals view.** Physically modelled voice synthesisers such as CHIMERA (chimera.audio) draw a live cross-section of the simulated airway that produces their sound, so you watch the instrument work. Do the same for the posterior. Show a live anatomical cross-section of the mechanism you simulate: at least the tract, the sphincter valve, the gas in transit, the cheeks and the seating surface. Provide toggleable overlays for **sound pressure**, **airflow** and **measurements in real units** (aperture in mm, pressure in kPa, flow in L/s, f0 in Hz). It must be driven by the same simulation state that makes the audio, not a canned animation; at best, the geometry you draw *is* the acoustic model. Make your own visual identity rather than cloning CHIMERA's. Keep it clinical and diagrammatic, like a textbook plate: no gore, no nudity. Put it in a container marked `data-fartbench="internals"`.
8. **Responsive.** Usable at 390 px phone width with no horizontal scroll, as well as on desktop.

## Machine-testable API (mandatory)

An automated harness will load your page in headless Chromium **with no user gesture**, and drive it only through this global. Implement it exactly.

```js
window.fartbench = {
  version: 1,
  // Every control you expose, canonical ones included.
  params: [ { id: "pressure", label: "Pressure", min: 0, max: 1, default: 0.6, unit: "" }, /* ... */ ],
  // All presets, note presets included.
  presets: [ { id: "squeaker", name: "The Church Pew Squeak", category: "squeaker", params: { /* partial param overrides */ } }, /* ... */ ],

  // Render offline. MUST work without a user gesture, so do not depend on a running AudioContext.
  // spec: { preset?: string, ...paramOverrides, automation? }; overrides beat the preset; unspecified = preset values, then defaults.
  // spec.automation (optional): { [paramId]: [[timeSec, value], ...] }. Piecewise-linear breakpoints that move a
  //   parameter DURING the event (held flat outside the breakpoints). Must work at least for pressure, tension,
  //   wetness, flutter and pitch (pitch interpolates linearly in Hz). This is how glides, swells and expressive
  //   performance are made, and the harness tests it.
  // Resolves to mono samples in [-1, 1] at opts.sampleRate (default 48000).
  render(spec, opts = { sampleRate: 48000 }) /* => Promise<Float32Array> */,

  // Play through speakers AND drive the visuals, exactly as a user click would. Resolves when playback ends.
  play(spec) /* => Promise<void> */,

  // Render a performance of a score supplied by the caller. Must work for any score, not just ones you wrote.
  // score: { base?: spec, notes: [ { t: startSec, dur: sec, pitch: Hz, velocity?: 0–1 }, ... ] }.
  // Each note sounds at its pitch (±50 cents) from t to t+dur, shaped by base (a spec as in render()).
  // Resolves to mono samples covering the whole score plus any tail.
  perform(score, opts = { sampleRate: 48000 }) /* => Promise<Float32Array> */,

  // Render your own built-in arrangement. demo("daisy") MUST return your Daisy Bell recital (melody the
  // most prominent voice). Other demo names are up to you.
  demo(name, opts = { sampleRate: 48000 }) /* => Promise<Float32Array> */,

  // Live internal state of the simulation at this instant (zeros when idle), the same values your internals view draws.
  // Must include numeric aperture (mm), pressure (kPa) and flow (L/s); add whatever else your model has.
  inspect() /* => { aperture: number, pressure: number, flow: number, ... } */,

  // Optional: stop all sound.
  stop() /* => void */,
};
```

The harness will, among other things: render every preset; measure loudness, pitch, spectral shape, onsets and duration; check that each canonical parameter moves the sound in the documented direction; check note presets land on pitch, cleanly and when played wet; move parameters mid-event through `automation`; fuzz random parameter combinations, extremes included; listen for clicks; play *Daisy Bell* through `perform()` and check every note; check that your own `demo("daisy")` is recognisably the right tune; check determinism under `seed` and that re-seeded presets keep their identity; time your renderer; screenshot your UI on desktop and phone; and check that the screen changes while sound plays; check that your internals view moves with the sound, differs between presets, and that `inspect()` reports a live, changing state. Human judges will then listen, play and laugh (or not).

## How you are scored

| Area | What earns points |
|---|---|
| **Engineering** | Correct API; robust, deterministic and fast DSP; parameters that behave as specified; clean structure; no errors. |
| **Sound** | Realism and range across the whole Fartonomy, distinct presets, musicality in note mode, no clicks or clipping. |
| **Design** | A coherent visual identity, clear information hierarchy, controls that invite play, and visual feedback that explains the sound. |
| **Ingenuity** | Going past "oscillator plus noise": acoustic or physical modelling, emergent behaviour, delightful modes nobody asked for. |
| **Humour** | Wit in naming, copy, interaction and timing. Clever beats crude. Punching down, slurs or targeting real people score zero. |

Return only the ```html block. No explanation before or after it.

---

## Appendix: the Fartonomy (required categories)

Cover every category with at least one preset. The descriptions say what the harness and judges expect to hear.

| category id | expectation |
|---|---|
| `squeaker` | High, tight, short. The narrow-aperture whistle. |
| `trumpet` | Brassy, tonal, confident mid-range blast with clear harmonics. |
| `tuba` | Low (fundamental under ~120 Hz), resonant and rumbling. |
| `wet` | Sputtering and moisture-laden: broadband noise and irregular bursts. |
| `machinegun` | A rapid staccato series: at least 4 distinct discrete bursts. |
| `motorboat` | Sustained low-frequency flapping with strong periodic amplitude modulation. |
| `deflate` | Long (at least 2 s), slow release with a falling or wandering pitch. |
| `bathtub` | Underwater: bubble plops and resonances, muffled by water. |
| `stifled` | An attempt at suppression: clenched, intermittent, strained, probably failing. |
| `sbd` | Silent but deadly. **Audio must be near-silent (below −40 dBFS RMS)**, but the visuals must still clearly react. |
| `question` | Ends on a rising inflection, as if asking something. |
| `pfft` | Mostly air: unvoiced, breathy, short. |
| `note` | A musical note at a stated `pitch`. |
