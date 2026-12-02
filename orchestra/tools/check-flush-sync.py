#!/usr/bin/env python3
"""Compare source, score and solo CHIMERA word onsets from align-flush.py."""
import argparse
import json
from pathlib import Path

import numpy as np


def stats(errors):
    median, p90, maximum = np.percentile(np.abs(errors), (50, 90, 100))
    return f"{median:.1f} / {p90:.1f} / {maximum:.1f}"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("form", type=Path)
    parser.add_argument("source", type=Path)
    parser.add_argument("rendered", type=Path)
    args = parser.parse_args()
    form, source, rendered = (json.loads(path.read_text()) for path in (args.form, args.source, args.rendered))
    words = form["lyrics"]
    for i, (word, original, synth) in enumerate(zip(words, source, rendered, strict=True)):
        assert i == original["index"] == synth["index"]
        assert word["text"] == original["text"] == synth["text"]
    starts = np.asarray([row["t"] for row in rendered])
    errors_source = (starts - [row["t"] for row in source]) * 1000
    errors_cue = (starts - [word["t"] for word in words]) * 1000
    print("| Section | Tokens | Source error (ms) | Cue error (ms) |")
    print("| --- | ---: | ---: | ---: |")
    sections = form["sections"]
    for i, section in enumerate(sections):
        if "lyricStart" in section:
            end = sections[i + 1]["lyricStart"] if i + 1 < len(sections) else len(words)
            indices = list(range(section["lyricStart"], end))
        else:
            indices = [i for i, word in enumerate(words) if section["start"] <= word["t"] < section["end"]]
        if indices:
            print(f"| {section['name']} ({section['start']:g} s) | {len(indices)} |"
                  f" {stats(errors_source[indices])} | {stats(errors_cue[indices])} |")
    print(f"| All | {len(words)} | {stats(errors_source)} | {stats(errors_cue)} |")
    print("\n| Token # | Word | Cue (s) | Render − source (ms) | Render − cue (ms) |")
    print("| ---: | --- | ---: | ---: | ---: |")
    for i, word in enumerate(words):
        if max(abs(errors_source[i]), abs(errors_cue[i])) > 60 + 1e-6:
            print(f"| {i + 1} | {word['text']} | {word['t']:.5f} | {errors_source[i]:+.1f} | {errors_cue[i]:+.1f} |")


if __name__ == "__main__":
    main()
