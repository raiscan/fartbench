#!/usr/bin/env python3
"""Align a song's known lyrics with Wav2Vec2 CTC, independently per section.

Each token's voice is its `voice` field (a CHIMERA guest id). Can't Flush This
predates that field, so its tokens fall back to the original casting rules.
Given a vocal stem, every token is aligned in one source track; given a
directory, each voice is aligned in its own solo render, `<voice>.wav`. A word
may list further singers in `with`; their rows follow the words' own rows.
With --write-form, the source onsets become the form's word times.
"""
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
    if "voice" in word:
        return word["voice"]
    stop = re.match(r"^\(?stop[.,]", word["line"], re.I)
    if word["label"] == "ANGELIC BRIDGE" and not stop:
        return "flush-bridge"
    return "flush-calls" if aside or stop or re.match(r"^no flow\b", word["line"], re.I) else "flush-lead"


def write_form(path, form, rows, audio):
    """Set each word's time to its source onset, and hold it while the stem sounds.

    CTC letters cluster at a sung vowel's attack, so the hold follows the
    stem's 10 ms envelope until it falls 15 dB below the word's peak, the
    voice's next word starts, or 1.6 s pass.
    """
    words = form["lyrics"]
    hop = RATE // 100
    frames = audio[:len(audio) // hop * hop].reshape(-1, hop)
    env = 20 * np.log10(frames.pow(2).mean(1).sqrt().numpy() + 1e-9)
    voices = [word.get("voice") for word in words]
    for i, (word, row) in enumerate(zip(words, rows, strict=True)):
        later = [rows[j]["t"] for j in range(i + 1, len(words)) if voices[j] == voices[i]]
        limit = min(later[0] if later else np.inf, row["t"] + 1.6)
        a, b = round(row["t"] * 100), round(row["end"] * 100)
        peak = env[a:max(b, a + 1)].max()
        k = b
        while k < len(env) and k / 100 < limit and env[k] > peak - 15:
            k += 1
        word["t"] = round(row["t"], 4)
        word["dur"] = round(max(row["end"] - row["t"], min(k / 100, limit) - row["t"], 0.04), 4)
    path.write_text(json.dumps(form, indent=1, ensure_ascii=False) + "\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("form", type=Path)
    parser.add_argument("checkpoint", type=Path)
    parser.add_argument("audio", type=Path, help="Vocal stem, or directory of solo CHIMERA WAVs")
    parser.add_argument("output", type=Path)
    parser.add_argument("--threads", type=int, default=2)
    parser.add_argument("--lyrics", type=Path, help="Validate transcript against the private lyric sheet")
    parser.add_argument("--write-form", action="store_true", help="Write the source onsets into the form")
    parser.add_argument("--whole-sections", action="store_true",
                        help="Align each solo voice through whole sections instead of the source windows")
    args = parser.parse_args()
    form = json.loads(args.form.read_text())
    words = form["lyrics"]
    if args.lyrics:
        tokens = re.sub(r"^\[.*\]$", "", args.lyrics.read_text(), flags=re.M).split()
        assert [spelling(t) for t in tokens] == [spelling(w["text"]) for w in words]
    torch.set_num_threads(args.threads)
    torch.set_num_interop_threads(1)
    bundle = torchaudio.pipelines.WAV2VEC2_ASR_BASE_960H
    model = torchaudio.models.wav2vec2_base(aux_num_out=len(bundle.get_labels()))
    weights = torch.load(args.checkpoint, map_location="cpu", weights_only=True)
    # The published Fairseq head has three unused dictionary entries. Mirror
    # the torchaudio bundle's conversion when loading the local checkpoint.
    for name in ("aux.weight", "aux.bias"):
        if len(weights[name]) == len(bundle.get_labels()) + 3:
            weights[name] = torch.cat((weights[name][:1], weights[name][4:]))
    model.load_state_dict(weights)
    del weights
    model.eval()
    solo = args.audio.is_dir()
    voices = []
    aside = False
    for w in words:
        aside |= w["text"].startswith("(")
        voices.append(cast(w, aside) if solo else "source")
        aside &= ")" not in w["text"]
    # (word, voice) for every singer: the words' own voices first, then the rest of any stack.
    sung = [(i, voice) for i, voice in enumerate(voices)]
    if solo:
        sung += [(i, voice) for i, word in enumerate(words) for voice in word.get("with", [])]
        voices = [{voice, *word.get("with", [])} for voice, word in zip(voices, words, strict=True)]
    else:
        voices = [{voice} for voice in voices]
    audio = {voice: read_audio(args.audio / f"{voice}.wav" if solo else args.audio)
             for voice in sorted(set().union(*voices))}
    output = {}
    sections = form["sections"]
    first = [section.get("lyricStart", next(
        (i for i, word in enumerate(words) if word["t"] >= section["start"]), len(words)
    )) for section in sections] + [len(words)]
    for number, section in enumerate(sections):
        bounds = dict(start=max(0, section["start"] - .6), end=section["end"] + 1.35)
        windows = section.get("sourceWindows", [[first[number], bounds["start"], bounds["end"]]])
        if solo and "sourceWindows" not in section and number + 1 < len(sections):
            # Give trailing consonants room without picking up the next verse.
            windows = [[first[number], bounds["start"], section["end"]]]
        if solo and args.whole_sections and windows:
            # One path per voice through the whole section, so sustained tails at
            # line boundaries stay with their own words.
            windows = [[first[number], windows[0][1], windows[-1][2]]]
        for voice, wave in audio.items():
            if solo:
                wave = torch.nn.functional.pad(wave, (0, max(0, round(bounds["end"] * RATE) - len(wave))))
            stops = [window[0] for window in windows[1:]] + [first[number + 1]]
            for (first_word, start, end), last_word in zip(windows, stops, strict=True):
                indices = [i for i in range(first_word, last_word) if voice in voices[i]]
                if not indices:
                    continue
                if solo:
                    # Margin for early attacks and trailing consonants, but never into
                    # the voice's next scored word (its mouth moves up to 40 ms early).
                    later = [words[i]["t"] for i in range(last_word, len(words)) if voice in voices[i]]
                    start, end = max(0, start - .20), min(end + .20, later[0] - .05 if later else np.inf)
                rows = align(model, bundle.get_labels(), wave, dict(start=start, end=end),
                             [words[i] for i in indices])
                for i, row in zip(indices, rows, strict=True):
                    output[i, voice] = dict(index=i, text=words[i]["text"], section=section["name"], voice=voice, **row)
        print(section["name"], section["start"], flush=True)
    output = [output[key] for key in sung]
    args.output.write_text(json.dumps(output, indent=2) + "\n")
    if args.write_form:
        assert not solo, "--write-form takes the source stem"
        write_form(args.form, form, output, audio["source"])


if __name__ == "__main__":
    main()
