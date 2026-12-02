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

CROWD = ["thunder-gang2", "thunder-gang3", "thunder-gang4", "thunder-gang5"]
BRIAN = ["thunder-body"]  # the lead singer joins the calls from the second half
TAIL = 0.35  # and holds them longer


def call(bar, two, three, tail=0.0):
    put(two, beat(bar, 3), beat(bar, 5) - 0.03)
    put(three, beat(bar, 5), beat(bar, 8) - 0.06 + tail)
    for w in (two, three):
        w["with"] = CROWD + (BRIAN if tail else [])


lines = [(5 + 2 * k, words[2 * k:2 * k + 2]) for k in range(CALLS)]
first = 2 * CALLS
lines += [(17 + 2 * k, words[first + 3 * k:first + 3 * k + 3]) for k in range(6)]
for bar, line in lines:
    *shout, two, three = line
    assert [two["text"], three["text"]] == ["(ah-ah,", "ah-ah-ah)"], (bar, line)
    for w in shout:  # keep the aligned onset; "-der" lasts to the end of beat 2
        put(w, w["t"], beat(bar, 2) - 0.03)
    call(bar, two, three)
sections[0]["sourceWindows"] = [[2 * k, round(beat(5 + 2 * k, 3) - 0.4, 4), round(beat(5 + 2 * k, 8) + 0.2, 4)] for k in range(CALLS)]

# After the solo the record has four calls (bars 115-121, wide in the stereo, with the lead joining), which the
# aligner filled with the next lines' words. Those lines come after them, at the onsets on the stem.
solo = next(i for i, w in enumerate(words) if w["t"] > 200)
if words[solo]["text"] != "(ah-ah,":
    after = next(i for i, w in enumerate(words) if w["label"] == "BREAKDOWN")
    moved = words[solo:after]
    assert len(moved) == 10, [w["text"] for w in moved]
    # thunderstruck x2, yeah x3 + thunderstruck, thunderstruck, yeah x3
    cues = [(221.70, 224.05), (226.38, 228.05), (228.65, 229.05), (229.05, 229.50), (229.50, 229.97), (229.99, 231.20),
            (233.45, 235.25), (235.95, 236.28), (236.28, 236.65), (236.65, 237.05)]
    for w, (a, b) in zip(moved, cues):
        put(w, a, b)
    calls = [dict(t=0, dur=0, text=text, phrase=1000 + k, line=LINE, label="CHORUS", voice="thunder-gang")
             for k in range(4) for text in ("(ah-ah,", "ah-ah-ah)")]
    words[solo:solo] = calls
    for s in sections:
        if s.get("lyricStart", 0) > solo:
            s["lyricStart"] += len(calls)
        for w in s.get("sourceWindows", []):
            if w[0] > solo:
                w[0] += len(calls)
    for bar, i in zip(range(115, 122, 2), range(solo, solo + 8, 2)):
        call(bar, words[i], words[i + 1], TAIL)
    starts = [(0, 206.6, 209.9), (2, 210.1, 213.4), (4, 213.7, 217.0), (6, 217.3, 221.0), (8, 221.2, 224.4), (9, 226.1, 228.3), (10, 228.3, 231.6), (14, 233.2, 235.6), (15, 235.6, 237.1)]
    next(s for s in sections if s["name"] == "Chorus 3")["sourceWindows"] = [[solo + i, a, b] for i, a, b in starts]
final = [i for i, w in enumerate(words) if w["text"] == "(ah-ah," and w["t"] > 250]
for bar, i in zip((149, 151, 153), final):
    call(bar, words[i], words[i + 1])  # the lead shouts "Thunderstruck" across these
# Words the aligner held too long into the next, placed by the stem's loudness dips.
FIXES = {157.8725: [("too", 157.87, 158.03), ("kind", 158.06, 158.80)], 160.2025: [("You've", 160.18, 160.44), ("been", 160.50, 160.95)],
         237.1225: [("Said,", 237.08, 237.33), ("yeah,", 237.34, 238.20)]}
for cue, fixes in FIXES.items():
    i = next((i for i, w in enumerate(words) if w["t"] == cue), None)
    for k, (text, a, b) in enumerate(fixes if i is not None else []):
        assert words[i + k]["text"] == text, words[i + k]
        put(words[i + k], a, b)
for w in words:  # the chorus shouts "Thunder!" too
    if w["voice"] == "thunder-gang" and "thunder" in w["text"].lower():
        w["with"] = CROWD
path.write_text(json.dumps(form, indent=1, ensure_ascii=False) + "\n")
