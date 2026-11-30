# Shrillfarttonic Orcharsetra: One-Winged Angel — design notes

Branch `orchestra/one-winged-angel`. Not part of the benchmark. Public, with credits and a parody notice.

## Decisions so far
- Full piece (7:11). Lyrics shown karaoke-style (Carmina Burana texts + "Sephiroth").
- Sound: the Opus 5.5 s1 FartBench engine, one voice per orchestra member.
- Visual: every member is a copy of the reference's Fig. 2 (midsagittal section), driven by that member's own synth trace.
- Source analysis: stems from the user's FLAC via OpenSMPS-Deck's bake-off tools (vocal cascade + BS-RoFormer SW), notes and instrument labels from YourMT3+, cross-checked against Andrés Soto's full score. The FLAC, stems and score PDFs are never published.
- Credit dom ([StrafingDog](https://github.com/StrafingDog), Wistaria Group) for the One-Winged Angel recital work; he has agreed to it being public.

## Layout
- Centre: a 3D group shot (Three.js) of the whole orchestra in standard seating, each member a card textured with its live Fig. 2. A scripted "battle camera" moves with the score: slow orbits, whip-pan + push-in on the melody section, low hero angle + shake on "Sephiroth!", spinning sweep through "Veni, veni, venias", pull back for the finale.
- Small RPG-style status box of our own design (Pressure / Dignity / Limit bars). Do not copy FF7's menu windows or any game assets.
- Outer edge: a fixed number of tiles showing the currently active members (inspired by multitrack a cappella grids; layout only, no likeness).
- Phone: stage on top, active tiles as a strip below.

## Edge-slot scheduling (precomputed from the score, deterministic)
- Active = has a note now or within a hold window (~2 bars, ≈4 s at 123 bpm). Rests and breaths don't count as idle.
- A member keeps its slot while active; no reshuffling.
- Newly active members take the longest-idle slot. If all slots are busy, the lowest-priority (quietest / least melodic) member yields. Melody and soloists always get a slot.
- Minimum dwell ≈3 s per assignment; swaps animate (crossfade or slide), never hard cuts.
- If more parts are active than slots (tutti), collapse a section into one tile ("Horns 1–4", several valves in one plate).
- The group shot always shows every member.

## Build tracks (from 2026-11-30)

Two tracks run alongside the score rounds. They meet at the media contract below.

**Audio track (owner: opus).** Fit every member's voice to the instrument it imitates, balance levels against the stems, and render the whole performance offline with the FartBench engine (`orchestra/web/engine.js`, runs unchanged in Bun/Node).
- `orchestra/data/voices.json`: `{ "<id>": { "spec": { engine params, preset optional }, "gain": linear, "fit": { metrics before/after } } }`. The roster's `voice` stays as the starting point; voices.json wins when present.
- `orchestra/tools/fit_voices.ts`, `orchestra/tools/render.ts`: reproducible; heavy runs through agent-run.
- A local-only A/B listening page for the user (stem vs fart per member), never committed (stem audio stays under `orchestra/web/local/`, which is gitignored).

**Visual track (owner: neon).** The performance page `orchestra/web/index.html` per the Layout and Edge-slot sections above: Three.js group shot with each member's live Fig. 2 as a card texture, scripted battle camera cued by `form.json` sections, edge tiles of active members, karaoke lyrics, a small RPG-style status box of our own design, responsive down to 390 px.

## Media contract (`orchestra/web/media/`)

- `mix.ogg` (Opus, ~128 kb/s) and `mix.mp3` fallback: the whole 431.1 s performance, the master clock. WAV intermediates are gitignored.
- `traces.json` + `traces.bin`: per-member synth state for the plates, sampled at `fps` (30). `traces.json` = `{ "fps": 30, "frames": N, "members": [ids in order], "fields": ["ap","P","flow","f0","level"], "scale": { field: max value }, "layout": "frame-major" }`. `traces.bin` = Uint8, value = round(255 × x / scale[field]), laid out `[frame][member][field]`. `f0` uses a log scale: byte = round(255 × log2(f0/20) / log2(4000/20)), 0 = unvoiced. Plus a per-member note-progress channel is not stored; the page derives gas-pocket progress from the part's note times.
- `schedule.json` (visual track computes it from the parts): `{ "slots": K, "assignments": [ { "slot": i, "member": id or "section:<name>", "t0": s, "t1": s } ] }` per the edge-slot rules.
- Until the real render exists the visual track uses stand-in traces generated from the parts (note on → level/aperture, f0 from MIDI) in the same format, so nothing waits on the audio track.

## Camera audit (added after the first publish)

`window.__orchestra.auditCamera(30)` simulates the battle camera over the whole piece and reports, per frame, the cue, how far the look target jumped, how fast the view turned, and where the sounding members (and singers) land on screen. Before the fix it found:
- 507 cue changes in 7:11, with 80–170 per minute in the choruses and battle march, because the "hottest section" was re-picked every frame and flip-flopped between near-equal sections
- 77 % of Veni with most of the sounding members off screen, because its 240° orbit swung behind the choir loft
- Sephiroth shots ping-ponging sides on every shout

Fix:
- the instrumental focus is smoothed over 1.5 s, held for at least 4 s, and handed over only to a section 30 % louder
- chorus push-ins go to the choir loft while the choir sings
- Veni sweeps a front arc aimed at the loft
- Sephiroth keeps one side per section

After: 86 cue changes, p95 turn speed in the choruses 73–83 → 34–41°/s, singers in view in the lyrical sections 0.69–0.97 (Veni 0.97).
