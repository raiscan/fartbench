#!/usr/bin/env python3
"""Compare source, score and solo CHIMERA word onsets from align-lyrics.py.

With --render-dir, open-vowel tokens ("ah-ah", "Ooh"), whose CTC letters have
no consonant to anchor them, are also timed from each solo render's envelope:
the first 5 ms RMS frame after the cue's preceding trough that reaches a
fifth of the word's peak. The summary rows then split consonant words from
those vowels. Words with further singers (`with`) get one row per singer, and
the spread between a word's singers.
"""
import argparse
import json
import re
import subprocess
from pathlib import Path

import numpy as np


def stats(errors):
    if not len(errors):
        return "—"
    median, p90, maximum = np.percentile(np.abs(errors), (50, 90, 100))
    return f"{median:.1f} / {p90:.1f} / {maximum:.1f}"


def vowel_only(text):
    return re.fullmatch(r"[AHOU']+", re.sub(r"[^A-Z']", "", text.upper().replace("’", "'"))) is not None


def envelope_onsets(words, render_dir, singers=None):
    rate, hop = 16000, 80
    cache, onsets = {}, {}
    for i, word in enumerate(words):
        if not vowel_only(word["text"]):
            continue
        voice = singers[i] if singers else word["voice"]
        if voice is None:
            continue
        if voice not in cache:
            pcm = subprocess.check_output(["ffmpeg", "-nostdin", "-loglevel", "error", "-i", str(render_dir / f"{voice}.wav"),
                                           "-ac", "1", "-ar", str(rate), "-f", "f32le", "-"])
            x = np.frombuffer(pcm, dtype="<f4")
            cache[voice] = np.sqrt((x[:len(x) // hop * hop].reshape(-1, hop) ** 2).mean(1))
        env = cache[voice]
        a, b = round(word["t"] * rate / hop), round((word["t"] + word["dur"]) * rate / hop)
        peak = env[a:b].max(initial=0)
        lo = max(0, a - 30)
        trough = lo + int(np.argmin(env[lo:a + 1]))
        rise = np.flatnonzero(env[trough:b] >= peak / 5)
        if peak > 0 and len(rise):
            onsets[i] = (trough + rise[0]) * hop / rate
    return onsets


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("form", type=Path)
    parser.add_argument("source", type=Path)
    parser.add_argument("rendered", type=Path)
    parser.add_argument("--render-dir", type=Path, help="Solo CHIMERA WAVs, for the open-vowel envelope check")
    args = parser.parse_args()
    form, source, rendered = (json.loads(path.read_text()) for path in (args.form, args.source, args.rendered))
    words = form["lyrics"]
    rendered, stack = rendered[:len(words)], rendered[len(words):]
    for i, (word, original, synth) in enumerate(zip(words, source, rendered, strict=True)):
        assert i == original["index"] == synth["index"]
        assert word["text"] == original["text"] == synth["text"]
    starts = np.asarray([row["t"] for row in rendered])
    errors_source = (starts - [row["t"] for row in source]) * 1000
    errors_cue = (starts - [word["t"] for word in words]) * 1000
    vowels = np.asarray([vowel_only(word["text"]) for word in words]) if args.render_dir else np.zeros(len(words), bool)
    print("| Section | Tokens | Source error (ms) | Cue error (ms) |")
    print("| --- | ---: | ---: | ---: |")
    sections = form["sections"]
    for i, section in enumerate(sections):
        if "lyricStart" in section:
            end = next((s["lyricStart"] for s in sections[i + 1:] if s["lyricStart"] > section["lyricStart"]), len(words))
            indices = [k for k in range(section["lyricStart"], end) if not vowels[k]]
            if any(s["lyricStart"] == section["lyricStart"] for s in sections[i + 1:]):
                indices = []  # an instrumental section sharing its successor's first word
        else:
            indices = [k for k, word in enumerate(words) if section["start"] <= word["t"] < section["end"]]
        if indices:
            print(f"| {section['name']} ({section['start']:g} s) | {len(indices)} |"
                  f" {stats(errors_source[indices])} | {stats(errors_cue[indices])} |")
    if vowels.any():
        keep = ~vowels
        print(f"| All consonant words | {keep.sum()} | {stats(errors_source[keep])} | {stats(errors_cue[keep])} |")
        onsets = envelope_onsets(words, args.render_dir)
        envelope = np.asarray([(onsets[k] - words[k]["t"]) * 1000 for k in sorted(onsets)])
        print(f"| Open vowels, envelope onset | {len(envelope)} | — | {stats(envelope)} |")
    else:
        print(f"| All | {len(words)} | {stats(errors_source)} | {stats(errors_cue)} |")
    if stack:
        own = {row["voice"] for row in rendered}
        print("\n| Singer | Words | Cue error (ms) | Against the word's first singer (ms) | Open vowels, envelope (ms) |")
        print("| --- | ---: | ---: | ---: | ---: |")
        for voice in sorted(own | {row["voice"] for row in stack}):
            rows = [row for row in rendered + stack if row["voice"] == voice and not vowels[row["index"]]]
            joined = [row for row in stack if row["voice"] == voice and not vowels[row["index"]]]
            error = [(row["t"] - words[row["index"]]["t"]) * 1000 for row in rows]
            spread = [(row["t"] - rendered[row["index"]]["t"]) * 1000 for row in joined]
            sings = {row["index"] for row in rendered + stack if row["voice"] == voice}
            onsets = envelope_onsets(words, args.render_dir, [voice if k in sings else None for k in range(len(words))]) if args.render_dir else {}
            open_vowels = np.asarray([(t - words[k]["t"]) * 1000 for k, t in onsets.items()])
            print(f"| {voice} | {len(rows)} | {stats(error)} | {stats(spread)} | {stats(open_vowels)} |")
        # A word is heard where most of its singers are.
        times = {}
        for row in rendered + stack:
            times.setdefault(row["index"], []).append(row["t"])
        group = np.asarray([(np.median(times[k]) - words[k]["t"]) * 1000 for k in range(len(words)) if not vowels[k]])
        print(f"| Median of each word's singers | {len(group)} | {stats(group)} | | |")
    print("\n| Token # | Word | Cue (s) | Render − source (ms) | Render − cue (ms) |")
    print("| ---: | --- | ---: | ---: | ---: |")
    for i, word in enumerate(words):
        if not vowels[i] and max(abs(errors_source[i]), abs(errors_cue[i])) > 60 + 1e-6:
            print(f"| {i + 1} | {word['text']} | {word['t']:.5f} | {errors_source[i]:+.1f} | {errors_cue[i]:+.1f} |")


if __name__ == "__main__":
    main()
