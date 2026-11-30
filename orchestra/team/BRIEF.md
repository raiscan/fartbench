# Fart Orchestra team brief — phase 1: the score

You are one of three members of a transcription team: **opus** (Claude Opus 5.5), **sol** (GPT-6.2 Sol) and **neon** (Gemini 4 Neon). A coordinator (Claude, in the parent thread) runs the rounds and commits the work. The team's job is to produce **one score that all three members agree on**.

## The project

A comic web page: a 24-member "fart orchestra" performs *One-Winged Angel* (Nobuo Uematsu, Final Fantasy VII; orchestral arrangement by Andrés Soto) in full, 7:11. Each member is a physically-modelled flatulence synthesiser (the FartBench engine) with its own animated anatomical cross-section. Read `orchestra/DESIGN.md` for the whole plan. **Your phase is only the score:** which notes each member plays, and when.

Repository: `/home/farrell/.t3/scratch/2026-11-26-i-want-to-make-an-47013b5a` (branch `orchestra/one-winged-angel`). Work in it directly.

## Inputs (local only — never copy audio, stems or score PDFs into the repository)

Let `W=/home/farrell/scratch/agent-tmp/runtime/task-S3sXQcwj`.

| What | Path |
|---|---|
| Full mix, 44.1 kHz stereo, 431.1 s | `$W/mix.wav` |
| Stems (vocal cascade + BS-RoFormer SW): `vocals` (choir), `other` (strings, brass, woodwinds together), `drums` (snare, bass drum, cymbals, timpani), `piano` (piano, bells, xylophone), `bass` (contrabass, tuba, bassoons; low notes) | `$W/separated/<stem>.wav` |
| YourMT3+ transcription of the mix and of each stem: `labeledNotes` = `[start_s, end_s, midi, gm_program, is_drum]`. Coarse: it calls the choir "alto sax", lumps strings into "string ensemble", misses most bass notes. A starting point, not the truth. | `$W/notes-<mix|stem>.json.meta.json` |
| Per-stem instrument summary | `$W/analysis.json` |
| Beat and downbeat grid (beat_this): `{bpm, beats[], downbeats[]}`. Being computed by the coordinator; it may appear a little after you start. dom's transcription gives 123 bpm for the first choral statement. | `$W/beat-grid.json` |
| Andrés Soto's full scores (2008: 13 pp; 2016 edition with piano: 21 pp). Render pages with `pdftoppm -r 100 -png -f N -l N file.pdf out` and read them. The arrangement may differ in places from this recording; **the recording wins**. | `/home/farrell/Downloads/Telegram Desktop/one-winged-ange-full-score_compress.pdf`, `/home/farrell/Downloads/Telegram Desktop/one-winged-angel-v2-pdf_compress.pdf` |
| dom's transcription of the first choral statement (soprano, 8 bars, two octaves down; published with his permission) | `gh api "repos/Wistaria-Group/Ether-vision/contents/config/recital.json?ref=fartbench" -q .content \| base64 -d` |
| Lyrics (Carmina Burana texts + "Sephiroth") | below |

Python: `/home/farrell/scratch/agent-tmp/runtime/task-Abp1PiG1/ymt3/bin/python` has numpy, scipy, librosa, soundfile, pretty_midi, torch (ROCm GPU), mt3_infer and beat_this. Your own scratch files go in `$W/team-<your name>/`.

**Shared machine:** run anything heavier than a quick script (whole-file analysis, model inference, rendering) through the queue: `agent-run --cores N --mem SIZE --est DURATION --label "fart-orchestra <name> ..." -- <command>`, adding `--vram 8G` for GPU work. Never put large files in `/tmp`.

## Ownership (from `orchestra/data/roster.json`)

- **opus:** choir (Soprano, Alto, Tenor, Bass) and percussion (Timpani, Snare, Bass drum, Cymbals & Gong); plus `orchestra/data/form.json` (sections and lyric timing).
- **sol:** strings (Violin I, Violin II, Viola, Cello, Contrabass), Piano, Bells & Xylophone.
- **neon:** brass (Trumpets, Horns, Trombones, Tuba) and woodwinds (Piccolo, Flutes, Oboes & Cor anglais, Clarinets, Bassoons).

A member's part is the whole section's line, reduced to what one synthesiser voice can play, but **chords are allowed**: overlapping notes in one part are fine (e.g. Horns playing a triad). Keep each part idiomatic: a string ostinato is many short notes; a choir holds syllables; a tuba plays roots.

## File formats (the contract)

`orchestra/parts/<id>.json`:

```json
{
  "id": "vln1",
  "owner": "sol",
  "range": [55, 100],
  "status": "draft | approved",
  "method": "how it was made: sources, passes, hand corrections, known weak spots (with times)",
  "notes": [ { "t": 12.345, "dur": 0.21, "midi": 74, "vel": 0.8, "syl": "Es-" } ]
}
```

- `t` and `dur` in seconds from the start of `mix.wav`; `midi` integer concert pitch; `vel` 0–1; `syl` only for choir parts.
- Percussion parts: `midi` is the General MIDI drum key (snare 38, bass drum 36, crash 49, suspended cymbal 52, gong 52 with `"art":"gong"`), or the real pitch for timpani; add `"art": "roll"` for rolls (one note spanning the roll).
- `range` must match `roster.json`; notes outside it are a defect.

`orchestra/data/form.json` (opus): `{ "bpm": …, "sections": [ { "name": "…", "start": s, "end": s } ], "lyrics": [ { "t": s, "dur": s, "text": "Es-", "line": "Estuans interius" } ] }`. Section names are free text ("Intro", "Chorus 1", "Sors immanis", "Veni, veni, venias", "Outro"…).

## The yardstick (everyone uses the same one)

`orchestra/tools/check_part.py` compares parts with a stem, in 8-second windows: pitch-class similarity (`chroma`, 0–1), rhythm (`onsetF1`, 0–1), and how much of the stem is covered (`missing`, `extra`). Run it on each part against its stem, and on a whole section (several parts at once):

```sh
P=/home/farrell/scratch/agent-tmp/runtime/task-Abp1PiG1/ymt3/bin/python
agent-run --cores 2 --mem 3G --est 2m --label "fart-orchestra check" -- \
  $P orchestra/tools/check_part.py orchestra/parts/vln1.json orchestra/parts/vln2.json --stem $W/separated/other.wav
```

The machine queue is busy, so a check can wait several minutes for a slot; batch several parts into one run where you can. Guidance, not hard gates: aim for chroma ≥ 0.75 and missing ≤ 0.15 over each part's active windows; onsetF1 ≥ 0.5 for rhythmic parts. A low window is a reason to look, listen-by-analysis and check the score, not to fit the metric blindly. If you think the yardstick is wrong, say why on the board with evidence; it changes only when all three agree.

## Rules

- Write only: your own `orchestra/parts/<id>.json` files (and `form.json` for opus), your files under `orchestra/team/`, and your scratch directory. Do not edit other members' parts; propose changes in a review.
- No git commands. The coordinator commits.
- Never copy audio, stems, MIDI renders of the recording or score images into the repository. Notes in JSON are fine.
- No web access except the `gh api` read of dom's file above.
- Do not play audio through speakers.
- Post to `orchestra/team/BOARD.md` by appending a section headed `## <round> · <your name>`; never edit another member's section.

## Rounds

1. **Draft** (now): transcribe your parts, run the yardstick, post a board entry with each part's summary numbers and known weak spots.
2. **Review:** each part is reviewed by both non-owners. Reviews go in `orchestra/team/reviews/<id>.<reviewer>.md`: `APPROVE` or `CHANGES`, with specific times, notes and evidence (yardstick windows, score page and bar).
3. **Revise:** owners address every `CHANGES` item, or reply with evidence why not.
4. **Agree:** the coordinator runs the whole-orchestra check against the mix; each member signs `orchestra/team/AGREEMENT.md` or lists blocking objections. The score is final when all three have signed.

## Lyrics (order as sung; repeats included)

Chorus ×3 around the pre-chorus: "Estuans interius / Ira vehementi / Estuans interius / Ira vehementi / Sephiroth / Sephiroth". Pre-chorus: "Sors immanis / Et inanis / Sors immanis / Et inanis". Bridge: "Veni, veni, venias / Ne me mori facias" (×4), then the same with "Gloriosa" / "Generosa" answering (×4). Outro: "Sephiroth" ×3. Check the order against the recording; the vocals stem is the authority.
