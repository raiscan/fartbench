#!/usr/bin/env python3
"""Section-by-section vocal-to-backing balance, original stems against our mix buses.

    python orchestra/tools/section-levels.py FORM VOCALS BACKING... --ours VOCAL_BUS BAND_BUS

Each row is a section's integrated loudness (ITU-R BS.1770 via FFmpeg ebur128)
of the vocals minus the backing, in the original (stems summed) and in ours
(render.ts writes bus-vocals.wav and bus-band.wav beside the mix, both dry).
The last column is how far ours sits from the original. Sections without
lyrics are skipped.
"""
import argparse
import json
import re
import subprocess
import tempfile
from pathlib import Path


def lufs(inputs, start, end):
    mix = "".join(f"[{i}:a]" for i in range(len(inputs)))
    graph = (f"{mix}amix=inputs={len(inputs)}:normalize=0," if len(inputs) > 1 else "") + "ebur128"
    args = ["ffmpeg", "-nostdin", "-hide_banner", "-nostats"]
    for path in inputs:
        args += ["-ss", f"{start:.3f}", "-t", f"{end - start:.3f}", "-i", str(path)]
    out = subprocess.run(args + ["-filter_complex", graph, "-f", "null", "-"], capture_output=True, text=True).stderr
    found = re.findall(r"I:\s+(-?[\d.]+|-inf) LUFS", out[out.rfind("Summary"):])
    return float(found[0]) if found and found[0] != "-inf" else float("-inf")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("form", type=Path)
    parser.add_argument("vocals", type=Path)
    parser.add_argument("backing", type=Path, nargs="+")
    parser.add_argument("--ours", type=Path, nargs=2, required=True, metavar=("VOCAL_BUS", "BAND_BUS"))
    parser.add_argument("--json", type=Path, help="Also write the rows here")
    args = parser.parse_args()
    form = json.loads(args.form.read_text())
    words = form["lyrics"]
    rows = []
    print("| Section | Original vocal − backing (LU) | Ours (LU) | Ours − original (LU) |")
    print("| --- | ---: | ---: | ---: |")
    sections = form["sections"]
    for n, section in enumerate(sections):
        # Section membership follows lyricStart (as align-lyrics.py does) when the form gives it.
        if "lyricStart" in section:
            later = [s["lyricStart"] for s in sections[n + 1:]]
            if section["lyricStart"] >= len(words) or section["lyricStart"] in later:
                continue
        elif not any(section["start"] <= w["t"] < section["end"] for w in words):
            continue
        a, b = section["start"], section["end"]
        original = lufs([args.vocals], a, b) - lufs(args.backing, a, b)
        ours = lufs([args.ours[0]], a, b) - lufs([args.ours[1]], a, b)
        rows.append(dict(section=section["name"], start=a, original=round(original, 1), ours=round(ours, 1)))
        print(f"| {section['name']} | {original:+.1f} | {ours:+.1f} | {ours - original:+.1f} |")
    if args.json:
        args.json.write_text(json.dumps(rows, indent=1) + "\n")


if __name__ == "__main__":
    main()
