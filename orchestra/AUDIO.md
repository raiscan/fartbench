# Shrillfarttonic Orcharsetra: audio track

Owner: opus (audio). This covers voice fitting, levels, and the offline render behind `web/media/`.

## What to listen to first

Open `orchestra/web/local/ab.html` on this machine (it's local only and gitignored). Start with **Full orchestra · 30 s at the first chorus**: the original mix, then the fart orchestra at the same moment. Then try the best and worst fits side by side: **Bells** and **Violin I** (closest), then **Clarinets**, **Bassoons** and **Bass (choir)** (furthest; see weak spots below).

## Method

All the measuring and searching is in TypeScript (`tools/audio-lib.ts`), and the stem and the fart render go through the same code. That matters more than any individual feature.

1. **Exposed notes** (`fit_voices.ts`, `selectExposed`). For each member, candidate notes come from its agreed part (sustained members: ≥ 0.15 s, no rolls). For each candidate, the code builds a **collision mask** from the parts. A harmonic k (k = 1–10, kept below 15 kHz) is masked when a partial (j ≤ 8) of any other note in the same stem lands within ¼ f0 of it, counting only other notes that cover ≥ 30 % of the analysis window; the gaps between harmonics are masked the same way. This includes the member's own chord tones. Candidates are ranked by clean low harmonics, then by a register-weighted overlap count, and spread at least 1.5 s apart with at most two per pitch. The stem must confirm each one: the harmonic comb at the written pitch has to beat a semitone either side by ≥ 2 dB (*salience*), and the note can't be more than 30 dB below the loudest candidate. Up to 10 notes per member are kept.
2. **Fingerprint** at each note (`fingerprint`, `fpDist`):
   - pitched: harmonic profile k = 1–10 compared as a **shape** (mean dB offset removed, 45 dB floor, clean harmonics only); noise in the clean inter-harmonic gaps relative to the clean harmonics. The noise term is one-sided: bleed only ever adds noise to a stem, so the fart costs full for being noisier and half for being cleaner, and the term is skipped when fewer than two gaps are clean. Also "air" above the 10th harmonic (penalised only when the fart is buzzier) and the 10–90 % attack time of the 5 ms RMS envelope. Struck members (timpani, piano, bells) are measured 12–300 ms after the hit and add the time to fall 12 dB.
   - unpitched (snare, bass drum, cymbals): 7-band energy profile (30 Hz–15 kHz), spectral centroid, attack, and the time to fall 12 dB, over a 0.15 / 0.2 / 0.6 s window.
   - The distance is normalised so that 1 ≈ a clearly audible difference: 6 dB RMS of harmonic shape, 6 dB of noise, half an octave of centroid, a factor 4 in attack, a factor 2.8 in decay. Weights: harmonics/bands 2 (scaled down when most harmonics are masked), noise 0.75, air 0.5, centroid 1, attack 0.5, decay 1.
3. **Candidate renders**: each exposed note is rendered alone, exactly as the full render does it: the same note index → seed, velocity → `pmul` and gain, fixed percussion durations, and the voice's room (the engine's own reverb, minus its limiter).
4. **Search** (`fitMember`): start from the roster voice; 36 Gaussian samples around it; then a pattern search (steps 16 → 2 % of each range; every seating surface tried). The search covers pressure, tension (±0.35 from the preset), wetness, flutter, cheeks, breath, potency, room, decay and surface. Sustained members also get *swell*, an orchestra extension: a pressure ramp from 25 % to full over 0–0.2 s, written into the engine's own pressure automation. The fixed-length percussion get a hit duration, and the snare gets burst rate/duty. About 160–300 renders per member.
   - **Guard rails** (still a fart): stealth 0, clench 0, breath ≤ 0.6 (flutes ≤ 0.75), wetness ≥ 0.03, flutter ≥ 0.08, wetness + flutter ≥ 0.15, roster inflection kept (|bend| ≤ 1 st). Everything else stays inside the engine's documented ranges.
   - **Pitch**: a candidate is only accepted if YIN on its render, searched ±1.2 octaves round the note, has a median error ≤ 30 ¢ with ≤ 15 % of notes off by more than 100 ¢.
5. **Distinctness**: there are 69 pairs of members that share a stem and overlap their ranges by ≥ 7 semitones. For each pair, both voices render the same notes and are compared with the same distance. Any pair under 0.25 gets one member refitted with a penalty, `2 × (0.25 − d)`.
6. **Levels** (`render.ts --stage levels`): per stem, a weighted non-negative least squares on 0.5 s K-weighted frame energies: stem(f) ≈ Σ gain² · member(f). The weighting is relative (quiet passages count like loud ones), and a weak ridge (15 %) pulls towards "every member equally loud per active second", with each gain clamped to ×¼–×4 of that prior. The stems sum to the mix, so matching each stem's own energy also sets section against section.
7. **Master** (`render.ts --stage mix`): 24 mono parts panned by seat (constant power, choir and strings spread, percussion centre-right), summed, normalised to −14 LUFS integrated (BS.1770 gating, checked with ffmpeg `ebur128`), then a 5 ms look-ahead limiter at −1.5 dBFS. Output is `mix.ogg` (Opus 128 kb/s VBR) and `mix.mp3` (160 kb/s). `traces.bin`/`traces.json` follow the media contract: 30 fps, frame-major, and in each frame the loudest 256-sample engine block per member. A trace's level is engine RMS × velocity, without the mix gain, so quiet sections still animate.

Reproduce:

```sh
agent-run --cores 8 --mem 4G --est 8m  --label "fart-orchestra audio fit_voices" -- bun orchestra/tools/fit_voices.ts --jobs 8
agent-run --cores 8 --mem 6G --est 12m --label "fart-orchestra audio render"     -- bun orchestra/tools/render.ts --jobs 8
```

WAV intermediates and per-member renders go to `$W/team-opus-audio/` (`render/`, `fit/`, `mix.wav`), and nothing large goes in the repository.

## Results

Fingerprint distance to the stem at the exposed notes (1 ≈ clearly audible difference). *Before* is the roster voice; *after* is the fitted voice in `data/voices.json`. The pitch column is the median |error| of the fitted render, by YIN.

| Member | Before | After | Pitch error (median) | Exposed notes | Gain |
|---|---:|---:|---:|---:|---:|
| Soprano | 1.09 | **0.82** | 2 ¢ | 8 | 0.3395 |
| Alto | 1.21 | **0.80** | 5 ¢ | 9 | 0.1442 |
| Tenor | 1.09 | **0.78** | 2 ¢ | 7 | 0.3699 |
| Bass (choir) | 1.74 | **1.37** | 12 ¢ | 7 | 0.2948 |
| Violin I | 0.87 | **0.46** | 2 ¢ | 10 | 1.387 |
| Violin II | 0.87 | **0.62** | 4 ¢ | 10 | 1.807 |
| Viola | 1.22 | **0.72** | 7 ¢ | 10 | 0.4422 |
| Cello | 1.28 | **0.91** | 10 ¢ | 10 | 0.767 |
| Contrabass | 0.97 | **0.80** | 25 ¢ | 9 | 0.2507 |
| Trumpets | 1.22 | **0.85** | 4 ¢ | 10 | 0.1875 |
| Horns | 1.40 | **0.95** | 8 ¢ | 10 | 0.3315 |
| Trombones | 1.07 | **0.89** | 6 ¢ | 10 | 0.1029 |
| Tuba | 1.38 | **0.96** | 1 ¢ | 2 | 0.1492 |
| Piccolo | 1.44 | **0.71** | 4 ¢ | 10 | 1.497 |
| Flutes | 0.89 | **0.51** | 3 ¢ | 10 | 0.2059 |
| Oboes & Cor anglais | 1.18 | **0.94** | 7 ¢ | 10 | 0.34 |
| Clarinets | 1.82 | **1.44** | 20 ¢ | 10 | 0.47 |
| Bassoons | 1.48 | **1.39** | 29 ¢ | 10 | 0.4032 |
| Piano | 1.27 | **1.08** | 22 ¢ | 10 | 1.149 |
| Timpani | 0.81 | **0.66** | 18 ¢ | 6 | 1.365 |
| Snare drum | 1.27 | **0.64** | — | 10 | 1.226 |
| Bass drum | 0.94 | **0.78** | — | 10 | 0.4495 |
| Cymbals & Gong | 1.68 | **0.60** | — | 10 | 0.1321 |
| Bells & Xylophone | 1.03 | **0.31** | 1 ¢ | 6 | 0.7321 |

**Mean over 24 members: 1.22 → 0.83 (−32 %).** Every member improved.

**Distinctness:** the roster had 10 of 69 register-sharing pairs under 0.25, including identical pairs: Violin I/Piccolo 0.00, Violin II/Piccolo 0.01 and Violin I/Violin II 0.015, all "squeaker". After fitting, the minimum is 0.29 (Cello/Horns) and the median is about 0.6. Three pairs share no exposed notes in a common range and were not measured (Violin I/Bassoons, Trombones/Flutes, Flutes/Bassoons); their registers barely touch.

**Levels** (non-negative least squares per stem; `corr` = how well the fitted member mix follows the stem's energy over time):

| Stem | Members and gains | corr |
|---|---|---:|
| vocals | Soprano 0.34 · Alto 0.14 · Tenor 0.37 · Bass 0.29 | 0.88 |
| other | Vln I 1.39 · Vln II 1.81 · Viola 0.44 · Cello 0.77 · Trumpets 0.19 · Horns 0.33 · Trombones 0.10 · Piccolo 1.50 · Flutes 0.21 · Oboes 0.34 · Clarinets 0.47 · Bassoons 0.40 | 0.79 |
| bass | Contrabass 0.25 · Tuba 0.15 | 0.16 (the stem is silent outside Veni/Gloriosa/Sephiroth, so this fit is weak) |
| piano | Piano 1.15 · Bells 0.73 | 0.51 |
| drums | Timpani 1.37 · Snare 1.23 · Bass drum 0.45 · Cymbals 0.13 | 0.55 |

**Master:** −14.3 LUFS before normalisation (+0.3 dB applied); the limiter's deepest gain reduction is 6.2 dB on the loudest hits. WAV −14.3 LUFS / −1.2 dBTP; Ogg −14.3 LUFS / −0.5 dBTP (encoding overshoot; a later pass can lower the ceiling).

## Known weak spots

- **The stems are not isolated instruments.** `other` carries strings, brass and woodwinds together, and the separator leaves reverb and bleed. The collision mask removes partials the score predicts, but not reverb tails, unscored doublings or separation artefacts. Tutti members (Trumpets, Horns, Trombones, Oboes, Clarinets) often have only 1–5 of 10 harmonics clean, so their fits lean on fewer harmonics and on attack. The noise term is the weakest measurement, which is why it's one-sided and down-weighted.
- **Clarinets (1.44) and Bassoons (1.39) fit worst**, for a measurable reason. At their low exposed notes the `other` stem has almost no fundamental: H1 is 25–40 dB under H2, and the even harmonics are strong, which no clarinet produces and no fart voice can imitate. Most of this is the separator: the fundamental is missing from both `other` and `bass`, yet present in the mix (e.g. bassoon E2 at 163.25 s: mix H1 52 dB, H2 53 dB). **For the score reviewers:** at **Clarinets 185.23 s (D2) and 188.99 s (F2)**, and at their repeats 357.73 s and 361.49 s, the fundamental is 30–38 dB under the octave **in the full mix as well**. The sounding pitch is very likely an octave higher (D3, F3), i.e. the clarinet part is probably an octave low there. The 31.5 s E2 is similar in `other` (mix H1 11 dB under H2), which is weaker evidence. I have not edited any part.
- **Bass (choir) (1.37):** the vocal stem's bass notes have a weak fundamental and a broad formant peak near harmonics 3–6, which the "basso" family can only approach (cheeks 1.0). Only 7 notes passed the salience check.
- **Tuba:** only 2 exposed notes passed verification (salience 1.8 and 0.9 dB, below the usual 2 dB bar, taken as the best available). Its fit rests on thin evidence; its "air" term is pinned at the cap because the `bass` stem has almost nothing above harmonic 10.
- **Piano (1.08):** a struck, inharmonic, quickly decaying tone has no real analogue in a pressure-driven valve. The fit moves its spectrum and decay the right way but stays far off.
- **Pitch:** every fitted voice passes the YIN check. The largest median errors are Bassoons 29 ¢, Contrabass 25 ¢, Piano 22 ¢ and Clarinets 20 ¢: low notes with flutter, plus the timpani's roster bend of −1 st. Notes above 4000 Hz (MIDI 108, piccolo/bells top C) are clamped to 4000 Hz by the engine, 80 ¢ flat; very few notes are affected.
- **Vibrato and articulation are not part of the fingerprint.** Choir and string vibrato only come through the engine's flutter, which wobbles pitch noisily rather than periodically.
- The **attack** measurement depends on the parts' onset times. An onset 30 ms late in a part reads as a slower attack in the stem.
- A fart voice is always a fart: the guard rails stop the search before it strips the sputter or wobble. Some members (Horns, Oboes, Trumpets) would match better with a cleaner valve than the rails allow, and that's on purpose.
- Process note: during development one fitting run ran briefly outside the machine queue (8 processes for about two minutes) because of a typo in a test command. All later runs went through `agent-run`, and `--one` without an id is now an error.

_Results table and levels filled in by the coordinator from `data/voices.json` and the render log, after the audio session ended before writing them._

## The hall (added after the first publish)

The first render gave every voice its own small comb-filter room from the engine, so the orchestra sounded like 24 players in 24 different bathrooms. The performance is now rendered dry and every seat sends into one shared stereo concert hall in the mix (`hallIR` + `convolve` in `tools/audio-lib.ts`):

- synthetic impulse response: 21 ms pre-delay, 16 early reflections that differ left and right, then a decorrelated noise tail with RT60 2.3 s (lows), 1.9 s (mids), 1.05 s (highs); measured broadband T30 1.8 s, L/R correlation 0.02
- send depth by section (strings 0.30 → choir 0.42), low instruments at 0.6×, send high-passed at 140 Hz so the bass stays tight, reverb panned at half width
- direct-to-reverb ratio 11.6 dB; master −14.4 LUFS, WAV −1.7 dBTP, Ogg −0.9 dBTP
- `ORCH_VOICE_ROOM=1` restores the old per-voice rooms; `ORCH_WET` sets the return level (default 0.9)

## Special guests: CHIMERA

[CHIMERA](https://www.chimera.audio/) (Jameson Hodge, MIT; github.com/jamesondh/chimera-vocal-synth) is a physically modelled voice synthesiser. Four of its singers double the choir lines in Latin, on top of the fart choir (`tools/chimera.ts`):

- CHIMERA has no Latin front end, so each choir note's syllable is written as IPA (ecclesiastical Latin: `tuans` → t w a n s, `Ge` → dʒ ɛ, `ci` → tʃ i, `ri-us` split over its note) and sung with `chimera render notes … --artic` at commit 1061b98, built from source. Gaps shorter than 160 ms are sung through so phrases stay legato.
- Bodies: soprano and alto female, tenor and bass male; divisi parts sing the line that carries the words.
- Pitch check (pyin, first two choruses): every note voiced, median error −2 cents, 98–100% of notes within 50 cents.
- In the mix: the part's velocities as a gain envelope (the outro fade), panned −0.3…+0.3 at the front, into the same hall. Level: while they sing (138 s in all), their combined loudness is 4.5 dB below the whole orchestra's over the same passages (`ORCH_GUEST_DB`). Tried by ear: +1 dB against the fart choir alone was buried; +2 dB over the orchestra (about 13 dB louder) was too loud once all four sang together; −4.5 dB sits halfway, 6.5 dB below that. `ORCH_GUESTS=0` leaves them out.
- On stage: four guest plates in the choir loft, a step in front of the fart choir and in its gaps (soprano outside the fart soprano, alto between soprano and alto, tenor between tenor and bass, bass outside the fart bass), each a midsagittal head drawn from CHIMERA's articulator tracks (jaw, tongue body and tip, lips, velum, larynx; `web/chimera-plate.js`, our own plate style), an entrance banner and camera cue at the first chorus, and close-ups at Veni, Gloriosa, the reprise and the outro, turned to whichever side is singing.

## Snare fix

The fitted snare was the machine-gun preset with a 5.1 Hz burst train and 0.56 s hits, so every written note sounded as about three stutters off the beat (1,119 sounding hits for 400 notes; the fit missed it because it only looked at the first 0.15 s). Now: no burst train, the fit window covers 0.3 s, hit length 0.06–0.22 s, and the snare and bass drum are choked at 92% of the gap to their next hit so fast figures stay separate. Result: 401 sounding hits for 400 notes, all on a note; drums-stem level fit correlation 0.539 → 0.579.

## The squeak regime (high notes)

High notes sounded like ordinary farts pitched up. A real high fart is a different regime: a tight, stiff sphincter driven into flow-induced self-oscillation, like a stretched balloon neck or pressed phonation. `engine.js` gains an opt-in extension, `S.squeak` (0..1, off by default so the FartBench voice is unchanged). `noteSpec` turns it on for every pitched, non-percussion member. Its strength follows the **effective tension** a note demands: the inverse of the engine's own pitch law, Te = log2(f0/38)/4.4. It starts around G♯4 and is complete by about A5, so low notes are untouched. Physics, and where it comes from:

- **Short open phase, abrupt closure.** Stiffer folds and valves spend less of each cycle open and close faster (the open-quotient/stiffness relation in Titze, *Principles of Voice Production*). The open quotient drops by up to 0.3 and the closing phase shortens, which adds high harmonics.
- **Narrow, short slit.** Gap width and slit length use the effective tension, so the aperture roughly halves: piccolo D6 averages 0.70 → 0.30 mm. The plates show it.
- **Resonators stop helping.** The cheek cavities resonate at 110–650 Hz, far below a squeak's f0, so their contribution fades (×0.25). A tight seal also sputters and bubbles less (wet turbulence ×0.3, sputter ×0.4).
- **Jet edge tone.** Flow through a very narrow slit adds a ~3 kHz resonance: the "ee" in a squeak.
- **Stick, pop and chirp at onset.** A tight, moist seal adheres. It stays shut for 4–14 ms while pressure builds, then releases with a short broadband click. The membrane then chirps up to pitch (−3.5 st decaying over 35 ms), because tension rises with strain. On rapid repeated notes this is the audible effect: every note starts with a tick and a chirp, like a squeaky toy.
- **Register hops.** A stiff valve near its threshold briefly locks to the octave above or below: the subharmonics and frequency jumps of nonlinear vocal-fold dynamics (Herzel et al., 1994, *J. Speech Hear. Res.* 37). These are rare (≈0.6–2.8/s at full squeak), last 6–20 ms, and never occur in a note's first 50 ms.

Pitch is held, measured by YIN, the same pitch tracker as the fit, on 0.5 s notes: piccolo D6 −1 c, violin I A5 0 c, flute C5 0 c, fart soprano E5 −18 c. Spectral centroid on high notes rises by 500–700 Hz. `ORCH_SQUEAK=0` turns it off.

## Deep drums in dense passages

Measured on the final mix: a bass-drum or timpani hit stood out of the 40–140 Hz band by a median +22 dB in sparse passages but only +12 dB in the densest third. There, the tuba, contrabass, bassoons, bass choir and CHIMERA bass fill the same band, and the master limiter works hardest. Two changes:

- **Sidechain ducking:** the bass drum and timpani bus ducks everything else's low band (< 160 Hz, 12 dB/oct split) by up to 5 dB. Attack is 3 ms and release 150 ms, scaled by hit strength (`ORCH_DUCK_DB`).
- **More headroom:** the master target goes from −14 to −15 LUFS, so the limiter's deepest gain reduction falls from 5.7 to 4.4 dB (`ORCH_LUFS`).

## Lyric fix at 3:43–3:49 (and the reprise)

The tenor and bass parts had a hole at 224.5–227.9 s. The first "Ne me mori facias" stopped at "ri", with "mo" and "ri" at the wrong pitch, and the second statement began on "me". The full-mix transcription shows all seven syllables in octaves at 223.75–225.24 s, a rest, then "Ne" at 227.75. Both passes of the repeat are corrected in `parts/ten.json`, `parts/bass_ch.json` and `data/form.json`, and CHIMERA's tenor and bass were re-rendered. This changes the signed score, so it is noted in each part's `method`.

Ducking alone barely helped: dense hits stood out by +12.3 dB instead of +11.9. The real gap was dynamics. One fitted level per drum cannot follow a recording whose drums play much harder in the tutti sections. So the deep-drum bus now follows the recording section by section. For each bass-drum or timpani hit, it measures how far the drums stand out of everything else in 40–300 Hz over the first 100 ms, in the original stems (drums vs bass + other + vocals + piano) and in our mix. The per-section median difference becomes a gain on the drum bus, limited to −3…+9 dB, with 1 s crossfades and its mean over all hits removed so the overall level stays where the levels stage put it (`ORCH_DRUM_MATCH=0` turns it off).

## Chorus clarity

Measure: the share of the 100–5000 Hz energy that sits within ±35 cents of harmonics 1–10 of the notes sounding in the score (`check-tonal.py`). Before: choruses 65–66 %, Gloriosa 85 %. Muting one layer at a time showed where the "noisy air" came from: snare + cymbals 67 → 77 %, timpani → 71 %, hall reverb no change, the CHIMERA guests *help* (without them 56 %).

- **A tighter snare.** The refit had stretched every hit to its 0.22 s ceiling, a quarter-second of air per note. The ceiling is now 0.11 s. The refit then matches the stem better (fit distance 0.70 → 0.63) and still sounds 400 hits for 400 notes.
- **Snare trim and carve.** The levels stage matches energy, but a real snare's energy is a crack above 2 kHz and a fart snare's is air across the tune's register. So the snare is trimmed by 4 dB (`ORCH_SNARE_TRIM_DB`), and the snare and cymbals get a −6 dB bell at 800 Hz (`ORCH_CARVE=0` turns it off).
- **A firmer seal on sustained tones** (`S.clarity` in engine.js, `ORCH_CLARITY`). Once a pitched note settles (after 60–160 ms, and not in its last 90 ms) breath leak, wet turbulence, sputter and bubbles fall by 60–70 %. Attacks, releases and short notes keep all their air. It barely moves the chorus number, because chorus notes are short, but it cleans the long notes elsewhere.

After: choruses 70–73 % (Chorus 1 65.7 → 72.4 %), all choruses and Gloriosas 70.2 → 74.4 %.
