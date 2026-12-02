#!/usr/bin/env python3
"""Align the known Flush lyrics with the larger Wav2Vec2 CTC model (LV60K 960h).

Same windows and output format as align-flush.py (base model), so
check-flush-sync.py reads either report. `--windows JSON` replaces the
sourceWindows with explicit [first_word, start, end] triples keyed by section
index, e.g. for a tighter single-phrase alignment. The checkpoint is
torchaudio's WAV2VEC2_ASR_LARGE_LV60K_960H; set TORCH_HOME to keep it in
the private reference directory."""
import argparse
import json
import re
import subprocess
from pathlib import Path

import numpy as np
import torch
import torchaudio

RATE = 16000
HOP = 320
WINDOW = 400


def spelling(text):
    text = text.upper().replace("’", "'")
    if re.fullmatch(r"[^A-Z]*AH[HAE]+[^A-Z]*", text):
        return "AH"
    return re.sub(r"[^A-Z']", "", text.strip("'\"()")).strip("'")


def read_audio(path):
    pcm = subprocess.check_output([
        "ffmpeg", "-nostdin", "-loglevel", "error", "-threads", "1", "-filter_threads", "1", "-i", str(path),
        "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"
    ])
    return torch.from_numpy(np.frombuffer(pcm, dtype="<f4").copy())


def viterbi(log_probs, target):
    """Best CTC path through blank-interleaved transcript states."""
    states = np.zeros(2 * len(target) + 1, dtype=int)
    states[1::2] = target
    skip = (states[2:] != 0) & (states[2:] != states[:-2])
    score = np.full(len(states), -np.inf)
    score[0] = 0
    trace = np.empty((len(log_probs), len(states)), dtype=np.uint8)
    for i, frame in enumerate(log_probs):
        advance = np.full((3, len(states)), -np.inf)
        advance[0] = score
        advance[1, 1:] = score[:-1]
        advance[2, 2:] = np.where(skip, score[:-2], -np.inf)
        trace[i] = advance.argmax(axis=0)
        score = advance.max(axis=0) + frame[states]
    state = len(states) - 1 - int(score[-2] > score[-1])
    if not np.isfinite(score[state]):
        raise ValueError("CTC transcript does not fit audio window")
    path = np.empty(len(trace), dtype=int)
    for i in range(len(trace) - 1, -1, -1):
        path[i] = state
        state -= int(trace[i, state])
    return path


def align(model, labels, audio, section, words):
    start = round(section["start"] * RATE)
    stop = round(section["end"] * RATE)
    segment = audio[start:stop]
    # Overlapping inference windows bound attention memory. Keep only the
    # center of each window and solve a single CTC path over the entire section.
    block = 400 * HOP
    context = 60 * HOP
    emissions = []
    for left in range(0, len(segment), block):
        padded_left = max(0, left - context)
        right = min(len(segment), left + block + context)
        with torch.inference_mode():
            logits, _ = model(segment[padded_left:right][None])
        offset = (left - padded_left) // HOP
        emissions.append(logits[0, offset:offset + block // HOP].log_softmax(-1).numpy())
    probabilities = np.concatenate(emissions)
    spellings = [spelling(word["text"]) for word in words]
    target = [labels.index(c) for c in "|".join(spellings)]
    path = viterbi(probabilities, target)
    cursor = 0
    result = []
    def frame_time(frame, edge):
        # Give each CTC frame a hop-wide interval around its receptive-field center.
        return round((start + frame * HOP + (WINDOW + edge * HOP) / 2) / RATE, 5)

    for word in spellings:
        first, last = 2 * cursor + 1, 2 * (cursor + len(word) - 1) + 1
        frames = np.flatnonzero((path >= first) & (path <= last) & (path % 2 == 1))
        t = frame_time(frames[0], -1)
        end = frame_time(frames[-1], 1)
        confidence = np.exp(probabilities[frames, np.asarray(target)[path[frames] // 2]]).mean()
        letters = []
        for j, char in enumerate(word):
            char_frames = frames[path[frames] == first + 2 * j]
            letters.append([char, frame_time(char_frames[0], -1), frame_time(char_frames[-1], 1)])
        result.append(dict(t=t, end=end, confidence=round(float(confidence), 3), letters=letters))
        cursor += len(word) + 1
    return result


def cast(word, aside):
    stop = re.match(r"^\(?stop[.,]", word["line"], re.I)
    if word["label"] == "ANGELIC BRIDGE" and not stop:
        return "bridge"
    return "calls" if aside or stop or re.match(r"^no flow\b", word["line"], re.I) else "lead"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("form", type=Path)
    parser.add_argument("audio", type=Path, help="Vocal stem, or directory of solo CHIMERA WAVs")
    parser.add_argument("output", type=Path)
    parser.add_argument("--threads", type=int, default=2)
    parser.add_argument("--lyrics", type=Path, help="Validate transcript against the private lyric sheet")
    parser.add_argument("--windows", type=Path, help="JSON {section index: [[first_word, start, end], ...]} overrides")
    parser.add_argument("--only", help="Comma-separated section names to align (others are skipped)")
    args = parser.parse_args()
    form = json.loads(args.form.read_text())
    words = form["lyrics"]
    if args.lyrics:
        tokens = re.sub(r"^\[.*\]$", "", args.lyrics.read_text(), flags=re.M).split()
        assert [spelling(t) for t in tokens] == [spelling(w["text"]) for w in words]
    torch.set_num_threads(args.threads)
    torch.set_num_interop_threads(1)
    bundle = torchaudio.pipelines.WAV2VEC2_ASR_LARGE_LV60K_960H
    model = bundle.get_model()
    model.eval()
    solo = args.audio.is_dir()
    voices = []
    aside = False
    for w in words:
        aside |= w["text"].startswith("(")
        voices.append(cast(w, aside) if solo else "source")
        aside &= ")" not in w["text"]
    audio = {voice: read_audio(args.audio / f"flush-{voice}.wav" if solo else args.audio)
             for voice in sorted(set(voices))}
    output = [None] * len(words)
    sections = form["sections"]
    first = [section.get("lyricStart", next(
        (i for i, word in enumerate(words) if word["t"] >= section["start"]), len(words)
    )) for section in sections] + [len(words)]
    overrides = json.loads(args.windows.read_text()) if args.windows else {}
    only = set(args.only.split(",")) if args.only else None
    for number, section in enumerate(sections):
        if only and section["name"] not in only and str(number) not in only:
            continue
        if str(number) in overrides:
            section = dict(section, sourceWindows=overrides[str(number)])
        bounds = dict(start=max(0, section["start"] - .6), end=section["end"] + 1.35)
        windows = section.get("sourceWindows", [[first[number], bounds["start"], bounds["end"]]])
        if solo and "sourceWindows" not in section and number + 1 < len(sections):
            # Give trailing consonants room without picking up the next verse.
            windows = [[first[number], bounds["start"], section["end"]]]
        for voice, wave in audio.items():
            if solo:
                wave = torch.nn.functional.pad(wave, (0, max(0, round(bounds["end"] * RATE) - len(wave))))
            stops = [window[0] for window in windows[1:]] + [first[number + 1]]
            for (first_word, start, end), last_word in zip(windows, stops, strict=True):
                indices = [i for i in range(first_word, last_word) if voices[i] == voice]
                if not indices:
                    continue
                if solo:
                    start, end = max(0, start - .20), end + .20
                rows = align(model, bundle.get_labels(), wave, dict(start=start, end=end),
                             [words[i] for i in indices])
                for i, row in zip(indices, rows, strict=True):
                    output[i] = dict(index=i, text=words[i]["text"], section=section["name"], voice=voice, **row)
        print(section["name"], section["start"], flush=True)
    if not only:
        assert all(row is not None for row in output)
    args.output.write_text(json.dumps([row for row in output if row], indent=2) + "\n")


if __name__ == "__main__":
    main()
