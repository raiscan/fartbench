#!/usr/bin/env python3
"""Place Thunderstruck's gang chant on the beat grid, after align-lyrics.py --write-form.

The CTC aligner cannot place open vowels, so the "ah"s come from the downbeats instead: five
quarter notes from beat 4, every two bars. Six wordless calls run from bar 5, before the first
"Thunder"; they are added to the form (and belong in the private lyric sheet, one
"(ah-ah, ah-ah-ah)" line each, ahead of the first "Thunder"). Safe to run again.

  python orchestra/tools/chant-thunder.py orchestra/songs/thunderstruck/data/form.json
"""
import json
import sys
from pathlib import Path

path = Path(sys.argv[1])
form = json.loads(path.read_text())
down, words, sections = form["downbeats"], form["lyrics"], form["sections"]
LINE, CALLS = "(ah-ah, ah-ah-ah)", 6


def beat(bar, b):
    bar, b = bar + b // 4, b % 4
    return down[bar - 1] + (down[bar] - down[bar - 1]) * b / 4


def put(word, a, b):
    word["t"], word["dur"] = round(a, 4), round(b - a, 4)


if words[0]["text"] == "Thunder":
    for w in words:
        w["phrase"] += CALLS
    calls = [dict(t=0, dur=0, text=text, phrase=p, line=LINE, label="INTRO", voice="thunder-gang")
             for p in range(CALLS) for text in ("(ah-ah,", "ah-ah-ah)")]
    words[:0] = calls
    for s in sections:
        if s["name"] != "Intro":
            s["lyricStart"] += len(calls)
        for w in s.get("sourceWindows", []):
            w[0] += len(calls)

lines = [(5 + 2 * k, words[2 * k:2 * k + 2]) for k in range(CALLS)]
first = 2 * CALLS
lines += [(17 + 2 * k, words[first + 3 * k:first + 3 * k + 3]) for k in range(6)]
for bar, line in lines:
    *shout, two, three = line
    assert [two["text"], three["text"]] == ["(ah-ah,", "ah-ah-ah)"], (bar, line)
    for w in shout:  # keep the aligned onset; "-der" lasts to the end of beat 2
        put(w, w["t"], beat(bar, 2) - 0.03)
    put(two, beat(bar, 3), beat(bar, 5) - 0.03)
    put(three, beat(bar, 5), beat(bar, 8) - 0.06)
    for w in (two, three):
        w["with"] = ["thunder-body"]
sections[0]["sourceWindows"] = [[2 * k, round(beat(5 + 2 * k, 3) - 0.4, 4), round(beat(5 + 2 * k, 8) + 0.2, 4)] for k in range(CALLS)]
path.write_text(json.dumps(form, indent=1, ensure_ascii=False) + "\n")
