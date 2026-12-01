#!/usr/bin/env python3
"""Build the Can't Flush This score from private stem features and ASR word times.

The word-time file is faster-whisper output as [start, end, word, probability]
rows. The supplied lyric sheet determines all displayed text.
"""
import argparse
from difflib import SequenceMatcher
import json
from pathlib import Path
import re

import numpy as np
from scipy import ndimage, signal


def write_json(path, content):
    path.write_text(json.dumps(content, indent=1, ensure_ascii=False) + "\n")


def lyric_sheet(path):
    sections, words = [], []
    for line in path.read_text().splitlines():
        if not line.strip():
            continue
        if line.startswith("["):
            sections.append((line.strip("[]"), len(words)))
        else:
            phrase = len(words)
            spoken = line.startswith("Stop,")
            for word in line.split():
                spoken = spoken or word.startswith("(")
                words.append((word, phrase, line, sections[-1][0], spoken))
                if word.endswith(")"):
                    spoken = False
    return sections, words


def normalized(word):
    return re.sub(r"[^a-z0-9]", "", word.lower())


def align(words, recognition, end, prior=None):
    """Sequence alignment with fuzzy anchors, then interpolate missing words locally."""
    ref = [normalized(word[0]) for word in words]
    heard = [normalized(row[2]) for row in recognition]
    n, m = len(ref), len(heard)
    cost = np.zeros((n + 1, m + 1))
    move = np.zeros((n + 1, m + 1), dtype=np.uint8)
    cost[:, 0], cost[0, :] = np.arange(n + 1), np.arange(m + 1)
    move[:, 0], move[0, :] = 1, 2
    for i, want in enumerate(ref, 1):
        for j, got in enumerate(heard, 1):
            similarity = SequenceMatcher(None, want, got).ratio() if want != got else 1
            match = 2.1 * (1 - similarity) if similarity >= 0.57 else 2.1
            if prior is not None:
                match += min(2.1, 0.35 * abs(recognition[j - 1][0] - prior[i - 1][0]))
            options = (cost[i - 1, j - 1] + match, cost[i - 1, j] + 1, cost[i, j - 1] + 1)
            step = min(range(3), key=options.__getitem__)
            move[i, j], cost[i, j] = step, options[step]
    anchors = {}
    i, j = n, m
    while i or j:
        step = move[i, j]
        if step == 0:
            start, stop = recognition[j - 1][:2]
            anchors[i - 1] = (start, stop)
        i -= step != 2
        j -= step != 1

    starts, stops = np.zeros(n), np.zeros(n)
    previous = -1
    for i, (start, stop) in sorted(anchors.items()) + [(n, (end, end))]:
        starts[i:i + 1] = start
        stops[i:i + 1] = stop
        missing = range(previous + 1, i)
        if missing:
            left = stops[previous] if previous >= 0 else max(0, start - 0.24 * len(missing))
            right = max(left, start)
            # Split the gap by word length, capped so a long silent break isn't filled.
            duration = min(right - left, 0.6 * len(missing))
            if prior is not None and prior[missing.start][0] >= left and prior[i - 1][1] <= right:
                starts[previous + 1:i], stops[previous + 1:i] = np.asarray([prior[k][:2] for k in missing]).T
            else:
                weights = np.array([max(2, min(9, len(ref[k]))) for k in missing])
                boundaries = left + duration * np.r_[0, np.cumsum(weights) / weights.sum()]
                starts[previous + 1:i], stops[previous + 1:i] = boundaries[:-1], boundaries[1:]
        previous = i
    starts = np.maximum.accumulate(np.minimum(starts, end - 0.04))
    stops[:-1] = np.minimum(stops[:-1], starts[1:])
    stops = np.minimum(end, np.maximum(stops, starts + 0.035))
    return starts, stops, anchors


def event(t, dur, midi, vel):
    return {"t": round(float(t), 3), "dur": round(float(dur), 3),
            "midi": None if midi is None else int(midi), "vel": round(float(vel), 3)}


def runs(values):
    edges = np.r_[0, np.flatnonzero(np.diff(values)) + 1, len(values)]
    return zip(edges[:-1], edges[1:])


def bass_notes(track, hop):
    midi, confidence, rms = track
    gate = np.percentile(rms, 95) * 0.095
    quantized = ndimage.median_filter(np.rint(midi).astype(int), size=5)
    quantized[(confidence < 0.71) | (rms < gate)] = 0
    for a, b in list(runs(quantized)):
        if b - a <= 3 and a and b < len(midi) and quantized[a - 1] == quantized[b]:
            quantized[a:b] = quantized[b]
    ref = np.percentile(rms, 95)
    for a, b in runs(quantized):
        if quantized[a] and b - a >= 5:
            # Bass pitch windows straddle attacks; use the central RMS dip for retriggers.
            valleys, _ = signal.find_peaks(-rms[a:b], distance=10, prominence=ref * 0.12)
            edges = [a] + [a + v for v in valleys if 6 <= v < b - a - 6] + [b]
            for left, right in zip(edges, edges[1:]):
                vel = np.clip(0.40 + 0.48 * np.percentile(rms[left:right], 85) / ref, 0.4, 1)
                yield event(max(0, left * hop - 0.014), (right - left) * hop, quantized[a], vel)


def keys_notes(midi, strengths, hop):
    strengths = ndimage.median_filter(strengths, size=(5, 1))
    threshold = np.percentile(strengths.max(axis=1), 90) * 0.105
    for k, pitch in enumerate(midi):
        curve = strengths[:, k]
        active = (curve >= threshold) & (curve >= strengths.max(axis=1) * 0.23)
        active = ndimage.binary_closing(active, structure=np.ones(4))
        for a, b in runs(active):
            if active[a] and b - a >= 7:
                vel = min(0.88, 0.38 + 0.14 * np.log1p(curve[a:b].max() / threshold))
                yield event(max(0, a * hop - 0.012), (b - a) * hop, pitch, vel)


def tempo(hits, hop):
    times = np.array(sorted({i * hop for i, member, strength in hits if member != "cym" and strength > 0.65}))
    # Fit a single grid, preferring the tactus (a 16th-note grid has half/double aliases).
    bpms = np.arange(76, 154.01, 0.02)
    four = np.exp(2j * np.pi * bpms[:, None] * times / 15).mean(axis=1)
    two = np.exp(2j * np.pi * bpms[:, None] * times / 30).mean(axis=1)
    best = np.argmax(abs(four) + 0.5 * abs(two))
    bpm = round(float(bpms[best]), 2)
    step = 15 / bpm
    return bpm, np.angle(four[best]) * step / (2 * np.pi)


def vocal_notes(words, times, durations, track, hop):
    midi, confidence, rms = track
    ref = np.percentile(rms, 90)
    for index, (word, t, d) in enumerate(zip(words, times, durations)):
        _, _, _, section, spoken = word
        sung = not spoken and section in {"Intro", "Chorus", "Angelic Bridge", "Outro"}
        a, b = max(0, round(t / hop)), min(len(midi), round((t + d) / hop))
        if section == "Outro" and index == len(words) - 1:
            # The source repeats and fades the hook after its last written lyric.
            b = len(midi)
        if b <= a:
            continue
        good = (confidence[a:b] > (0.65 if sung else 0.57)) & (rms[a:b] > ref * 0.045)
        if not sung:
            if np.any(good):
                pitch = np.median(midi[a:b][good])
            elif rms[a:b].max() > ref * 0.055:
                pitch = 47
            else:
                continue
            # Accented words can contain several syllable-energy peaks.
            attacks, _ = signal.find_peaks(rms[a:b], prominence=ref * 0.16, distance=13)
            edges = [0] + [int(i) for i in attacks if 11 <= i < b - a - 6] + [b - a]
            for left, right in zip(edges, edges[1:]):
                end = min(d, right * hop)
                duration = max(0.038, min(0.22, end - left * hop - 0.012))
                local = good[left:right]
                local_midi = np.median(midi[a + left:a + right][local]) if np.any(local) else pitch
                vel = np.clip(0.42 + 0.46 * np.max(rms[a + left:a + right]) / ref, 0.45, 0.96)
                yield "rap", event(t + left * hop, duration, np.clip(round(local_midi), 41, 72), vel)
        else:
            # Follow sustained pitch changes on sung words, especially the bridge melismas.
            contour = ndimage.median_filter(np.rint(midi[a:b]).astype(int), size=7)
            contour[~good] = 0
            for left, right in list(runs(contour)):
                if right - left <= 4 and left and right < len(contour) and contour[left - 1] == contour[right]:
                    contour[left:right] = contour[right]
            for left, right in runs(contour):
                if not contour[left] or right - left < 6:
                    continue
                pitch = contour[left]
                t0 = a * hop + left * hop
                length = (right - left) * hop
                vel = np.clip(0.43 + 0.36 * rms[a + left:a + right].max() / ref, 0.44, 0.92)
                while pitch < 51:
                    pitch += 12
                yield "sop", event(t0, length, pitch, vel)
                yield "alto", event(t0, length, pitch - 12 if pitch >= 57 else pitch, vel * 0.79)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reference", type=Path)
    parser.add_argument("word_times", type=Path)
    parser.add_argument("--prior", type=Path, help="optional hand-cued word windows in lyric-sheet order")
    args = parser.parse_args()
    work = args.reference
    out = Path(__file__).resolve().parents[1] / "songs/cant-flush-this"
    (out / "parts").mkdir(exist_ok=True)
    analysis = np.load(work / "flush-analysis.npz")
    hits = json.loads((work / "flush-drums.json").read_text())
    hop = float(analysis["hop"])
    end = round((analysis["vocals"].shape[1] - 1) * hop, 2)
    bpm, origin = tempo(hits, hop)
    sections, words = lyric_sheet(work / "lyrics.txt")
    recognition = json.loads(args.word_times.read_text())
    prior = json.loads(args.prior.read_text()) if args.prior else None
    if prior is not None and [normalized(row[2]) for row in prior] != [normalized(word[0]) for word in words]:
        raise ValueError("Timing prior must contain every sheet word in order")
    starts, stops, anchors = align(words, recognition, end, prior)
    durations = stops - starts
    timings = [0.0] + [round(float(starts[i]), 3) for _, i in sections[1:]] + [end]
    form = {
        "bpm": bpm, "barOrigin": {"bar": 1, "time": 0.0 if abs(origin) < 0.02 else round(float(origin), 3)},
        "sections": [{"name": name, "start": start, "end": stop}
                     for (name, _), start, stop in zip(sections, timings, timings[1:])],
        "lyrics": [{"t": round(float(t), 3), "dur": round(float(d), 3), "text": text,
                    "phrase": phrase, "line": line, "label": section.upper()}
                   for (text, phrase, line, section, _), t, d in zip(words, starts, durations)],
    }
    write_json(out / "data/form.json", form)

    roster = json.loads((out / "data/roster.json").read_text())["members"]
    notes = {m["id"]: [] for m in roster}
    kit_duration = {"bd": 0.105, "snare": 0.085, "cym": 0.055}
    for i, member, energy in hits:
        notes[member].append(event(max(0, i * hop - 0.008), kit_duration[member],
                                  None, min(1, 0.36 + 0.48 * energy)))
    notes["cb"] = list(bass_notes(analysis["bass"], hop))
    notes["pno"] = list(keys_notes(analysis["keys_midi"], analysis["keys_strength"], hop))
    for member, note in vocal_notes(words, starts, durations, analysis["vocals"], hop):
        notes[member].append(note)
    for member in roster:
        id = member["id"]
        score = [n for n in notes[id] if n["t"] < end]
        for n in score:
            n["dur"] = round(min(n["dur"], end - n["t"]), 3)
        score.sort(key=lambda n: (n["t"], n["midi"] or 0))
        write_json(out / f"parts/{id}.json", {
            "id": id, "range": member["range"], "notes": score,
        })
        print(id, len(score))

    print(f"{len(anchors)}/{len(words)} words matched to supplied cue times")
    print(f"{bpm:g} BPM, grid phase {origin:.3f}s, duration {end:.2f}s")
    for section in form["sections"]:
        print(section["start"], section["name"])


if __name__ == "__main__":
    main()
