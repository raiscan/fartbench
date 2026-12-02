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
    put(two, beat(bar, 3), beat(bar, 5) - 0.08)
    put(three, beat(bar, 5), beat(bar, 8) - 0.06 + tail)  # the tail lengthens only the last "ah"
    two["starts"] = [round(beat(bar, b), 4) for b in (3, 4)]  # every "ah" on its beat
    three["starts"] = [round(beat(bar, b), 4) for b in (5, 6, 7)]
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
    starts = [(0, 206.6, 209.9), (2, 210.1, 213.4), (4, 213.7, 217.0), (6, 217.3, 221.0), (8, 221.2, 224.4), (9, 226.1, 228.3), (10, 228.3, 231.6), (14, 233.2, 235.6), (15, 235.6, 237.1)]
    next(s for s in sections if s["name"] == "Chorus 3")["sourceWindows"] = [[solo + i, a, b] for i, a, b in starts]
for bar, i in zip(range(115, 122, 2), range(solo, solo + 8, 2)):
    call(bar, words[i], words[i + 1], TAIL)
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
# Words read off the stem's spectrogram (the aligner had put them on the wrong syllable or phrase), each as
# (text, start, end, syllable starts). The nearest word of that text takes the cue.
if not any(w["text"] == "Ooh," and 221 < w["t"] < 223 for w in words):
    i = next(i for i, w in enumerate(words) if w["t"] > 221)
    words.insert(i, dict(words[i], t=221.82, dur=0.55, text="Ooh,"))  # a rising "ooh" before the chorus's first shout
    for s in sections:
        if s.get("lyricStart", 0) > i:
            s["lyricStart"] += 1
        for w in s.get("sourceWindows", []):
            if w[0] > i:
                w[0] += 1
CUES = [
    ("(thunder)", 92.28, 93.13, None),  # as long as the other three answers
    ("the", 119.02, 119.26, None), ("highway", 119.28, 120.22, [119.28, 119.72]), ("Broke", 120.42, 120.70, None), ("limit,", 121.13, 121.58, [121.13, 121.37]),
    ("through", 125.94, 126.22, None), ("to", 126.24, 126.42, None), ("Texas,", 126.48, 127.32, [126.48, 126.82]),
    ("yeah,", 127.76, 128.12, None), ("Texas,", 128.24, 128.86, [128.24, 128.57]),
    ("and", 128.95, 129.18, None), ("we", 129.21, 129.50, None), ("had", 129.53, 129.75, None), ("some", 129.85, 130.12, None), ("fun", 130.27, 131.05, None),
    ("Thunderstruck", 222.93, 224.10, [222.93, 223.24, 223.50]), ("Thunderstruck", 226.44, 227.95, [226.44, 226.80, 227.03]),
    ("thunderstruck", 230.00, 231.20, [230.00, 230.33, 230.62]), ("Thunderstruck", 233.56, 235.20, [233.56, 233.92, 234.15]),
    ("it's", 238.88, 239.08, None), ("alright", 239.12, 239.90, [239.12, 239.36]),
    ("We're", 241.24, 241.86, None), ("doin'", 242.40, 242.80, None), ("fine", 242.86, 243.50, None),
    ("it's", 245.92, 246.12, None), ("alright", 246.17, 247.00, [246.17, 246.41]), ("fine", 250.80, 251.12, None),
    ("Thunderstruck", 251.24, 252.60, [251.24, 251.58, 251.82]), ("Yeah,", 253.46, 254.02, None), ("yeah,", 254.07, 254.46, None), ("yeah,", 254.52, 254.75, None),
    ("thunderstruck", 254.77, 256.35, [254.77, 255.08, 255.36]),
    ("Thunderstruck", 257.18, 258.24, [257.18, 257.42, 257.80]), ("Thunderstruck", 258.28, 259.55, [258.28, 258.66, 258.95]),
    ("(whoa,", 259.42, 260.45, None), ("Thunderstruck", 261.88, 263.20, [261.88, 262.22, 262.47]),
    ("You've", 264.28, 264.66, None), ("been", 264.73, 265.12, None), ("Thunderstruck", 265.40, 266.50, [265.40, 265.74, 265.98]),
    ("Thunderstruck", 268.93, 270.35, [268.93, 269.24, 269.47]), ("Thunderstruck", 272.41, 273.85, [272.41, 272.70, 272.95]),
    ("thunderstruck", 275.92, 277.40, [275.92, 276.22, 276.45]), ("You've", 278.30, 278.66, None), ("been", 278.74, 279.12, None),
    ("thunderstruck", 279.20, 282.45, [279.20, 279.66, 279.98]),
]
used = set()
for text, a, b, starts in CUES:
    i = min((i for i, w in enumerate(words) if w["text"] == text and i not in used), key=lambda i: abs(words[i]["t"] - a))
    assert abs(words[i]["t"] - a) < 2.3, (text, a, words[i]["t"])
    used.add(i)
    put(words[i], a, b)
    if starts:
        words[i]["starts"] = starts
LEAD = ["thunder-lead", "thunder-body", "thunder-aside"]
for w in words:  # the chorus shouts "Thunder!" too, and the lead joins the four that follow the last opening call
    if w["voice"] == "thunder-gang" and "thunder" in w["text"].lower():
        w["with"] = CROWD + (LEAD if 50 < w["t"] < 64 else [])
    if w["voice"] == "thunder-aside" and 237 < w["t"] < 251.2:  # "Said, yeah, it's alright / We're doin' fine": everyone
        w["with"] = ["thunder-body", "thunder-lead", "thunder-gang"] + CROWD
path.write_text(json.dumps(form, indent=1, ensure_ascii=False) + "\n")
