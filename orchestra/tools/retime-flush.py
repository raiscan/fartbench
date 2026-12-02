#!/usr/bin/env python3
"""Re-time the Flush lyric cues that the base CTC alignment collapsed.

Usage: retime-flush.py FORM [--source-out JSON]

1. Re-anchors the words listed in FIXES (score time; all lie before the
   plumber-break insert, so score time equals stem time). Onsets come from
   the large Wav2Vec2 model (realign-flush.py, LV60K 960h) run in the
   corrected WINDOWS below on the private vocal stem, checked against
   vocal-dominant envelope segments (vocal stem >= 8 dB over the other stem
   in the same band) and spectrograms; see the README, "Chorus re-timing".
   Where the CTC letter path sits at the end of a sustained vowel (chorus 3
   "I"), the onset is the envelope rise instead. Ends are the end of each
   word's vocal-dominant segment.
2. Replaces those sections' sourceWindows so align-flush.py and
   realign-flush.py reproduce the anchors.
3. Gives every other spoken word at least 0.10 s (CTC letter spans end at
   the last letter peak, which left 20-80 ms words), never running into the
   next cue (20 ms guard). Onsets are not moved. Stretching words to the
   stem envelope's offset was tried and rejected: the longer CHIMERA
   syllables put the rendered CTC onsets 80-180 ms late. The bridge vowels
   and the arranged "Stop, plumber time!" break are left alone.
"""
import argparse
import json
from pathlib import Path

MIN_DUR, GUARD = 0.10, 0.02

# index: (onset, end) in score time. All are before the break, so score time = stem time.
FIXES = {
    # Verse 1 tail: the window ended at 28.78 s, inside "free!".
    51: (28.3725, 28.63, "me"),
    52: (28.7125, 28.98, "free!"),
    # Verse 2: "it's" onset is the 41.66 s burst after "huge" (was the vowel peak).
    77: (41.6625, 41.86, "it’s"),
    # Chorus 1: "Can't" sat on an ad-lib vowel 1.07 s before the real chant.
    56: (30.5125, 30.68, "(Oh"),
    57: (31.1125, 31.56, "no)"),
    58: (32.6625, 32.86, "Can’t"),
    59: (32.8825, 33.08, "flush"),
    60: (33.1025, 33.36, "this!"),
    # Chorus 2: "(Gotta" spanned the "oh, oh, oh" ad-libs; "man)" and "Can't" were early.
    120: (63.6825, 64.02, "(Gotta"),
    128: (66.1325, 66.26, "(Ah"),
    129: (66.9525, 67.28, "man)"),
    130: (68.6825, 68.88, "Can’t"),
    131: (68.9025, 69.16, "flush"),
    132: (69.1825, 69.47, "this!"),
    # Chorus 3: the whole chorus sat 0.5-1.0 s late; windows started after the words.
    172: (86.7125, 86.92, "Can't"),
    173: (86.9725, 87.20, "flush"),
    174: (87.2525, 87.50, "this"),
    175: (88.1625, 88.53, "(This"),
    176: (88.5625, 88.96, "fuckin"),
    177: (89.0625, 89.42, "sucks"),
    178: (89.4425, 89.80, "man)"),
    179: (89.9625, 90.27, "I"),  # envelope rise; CTC puts the letter at the vowel's end (90.27)
    180: (90.3725, 90.61, "can't"),
    181: (90.6325, 90.82, "flush"),
    182: (90.8525, 91.07, "this"),
}

# Section index: sourceWindows ([first word, start, end] in score time).
WINDOWS = {
    1: [[16, 15.09, 28.99]],
    2: [[53, 28.99, 29.82], [56, 30.27, 31.75], [58, 32.2, 34.31], [61, 34.31, 36.74]],
    4: [[117, 60.49, 62.32], [120, 63.55, 65.98], [128, 65.98, 67.6], [130, 68.3, 71.25], [133, 71.25, 72.27]],
    5: [[135, 72.27, 86.68]],
    6: [[172, 86.6, 87.62], [175, 88.0, 89.88], [179, 89.88, 92.79]],
}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("form", type=Path)
    ap.add_argument("--source-out", type=Path, help="Write the cue onsets as an align-flush style source report")
    args = ap.parse_args()
    form = json.loads(args.form.read_text())
    words = form["lyrics"]
    for i, (t, end, text) in FIXES.items():
        assert words[i]["text"] == text, (i, words[i]["text"], text)
        words[i]["t"], words[i]["dur"] = t, round(end - t, 4)
    for s, windows in WINDOWS.items():
        form["sections"][s]["sourceWindows"] = windows
    changed = []
    for i, w in enumerate(words):
        if w["label"] in ("ANGELIC BRIDGE", "PLUMBER TIME") or i in FIXES:
            continue
        nxt = words[i + 1]["t"] if i + 1 < len(words) else w["t"] + 2
        dur = round(max(w["dur"], min(MIN_DUR, nxt - GUARD - w["t"])), 4)
        if dur > w["dur"]:
            changed.append((i, w["text"], w["dur"], dur))
            w["dur"] = dur
    args.form.write_text(json.dumps(form, indent=1) + "\n")
    print(f"re-anchored {len(FIXES)} words; lengthened {len(changed)} short spans")
    for row in changed:
        print("  %3d %-14s %.3f -> %.3f" % row)
    if args.source_out:
        args.source_out.write_text(json.dumps([
            dict(index=i, text=w["text"], section="", voice="cue", t=w["t"], end=round(w["t"] + w["dur"], 5),
                 confidence=1.0, letters=[]) for i, w in enumerate(words)], indent=2) + "\n")


if __name__ == "__main__":
    main()
