#!/usr/bin/env python3
"""Extract the Flush lead and vocal control features from the private references."""

import argparse
import importlib.util
import json
from pathlib import Path

import numpy as np
from scipy import fft, ndimage, signal

module = importlib.util.spec_from_file_location("transcribe", Path(__file__).with_name("transcribe-flush.py"))
source = importlib.util.module_from_spec(module)
module.loader.exec_module(source)
STEP = source.HOP / source.SR


def lead(audio):
    """Follow one harmonic ridge with a continuity penalty and an explicit rest state."""
    notes = np.arange(48, 85)
    hz = 440 * 2 ** ((notes - 69) / 12)
    width, nfft = 1024, 8192
    centers = hz[:, None] * np.arange(1, 6) * nfft / source.SR
    bins = centers.round().astype(int)
    window = signal.windows.hann(width)
    strengths, flux = [], []
    previous = None
    for block in np.array_split(source.frames(audio, width), 64):
        spectrum = abs(fft.rfft(block * window, nfft))
        salience = np.maximum.reduce([spectrum[:, bins + d] for d in (-1, 0, 1)])
        floor = spectrum[:, bins - 9] + spectrum[:, bins + 9]
        harmonics = np.maximum(0, salience - 0.45 * floor)
        fundamental = harmonics[:, :, 0]
        upper = harmonics[:, :, 1:] @ np.array([0.48, 0.38, 0.23, 0.15])
        strengths.extend(fundamental + np.minimum(upper, fundamental * 2))
        band = np.log1p(spectrum[:, 100:1550:3])
        if previous is None:
            previous = band[0]
        flux.extend(np.maximum(0, np.diff(band, axis=0, prepend=previous[None])).mean(axis=1))
        previous = band[-1]
    strengths = np.asarray(strengths)
    flux = np.asarray(flux)
    loudest = np.percentile(strengths.max(axis=1), 80)
    emission = np.log(np.maximum(strengths, 1e-7) / max(0.1, loudest * 0.10))
    emission = np.column_stack((emission, np.zeros(len(emission))))
    distance = abs(notes[:, None] - notes)
    cost = np.full((len(notes) + 1, len(notes) + 1), 1.3)
    cost[:-1, :-1] = np.minimum(2.8, 0.94 + 0.13 * distance)
    np.fill_diagonal(cost, 0)
    path = np.empty_like(emission, dtype=np.int16)
    best = emission[0]
    for i in range(1, len(emission)):
        transition = best[:, None] - cost
        path[i] = transition.argmax(axis=0)
        best = transition.max(axis=0) + emission[i]
    state = best.argmax()
    contour = np.empty(len(path), dtype=int)
    for i in range(len(path) - 1, -1, -1):
        contour[i] = state
        state = path[i, state] if i else state
    contour = ndimage.median_filter(contour, size=5)
    attacks, _ = signal.find_peaks(flux, distance=9, prominence=np.percentile(flux, 85) * 0.7)
    boundaries = set(np.flatnonzero(np.diff(contour, prepend=-1)))
    # Recover repeated attacks on the same pitch. Use local harmonic amplitude
    # rises to reject percussion bleed and attacks on quieter backing notes.
    for k in attacks:
        pitch = contour[k]
        if pitch >= len(notes) or min((abs(k - j) for j in boundaries), default=100) < 7:
            continue
        pre = strengths[max(0, k - 6):k, pitch].mean()
        post = strengths[k:k + 6, pitch].mean()
        if post > 1.35 * pre:
            boundaries.add(int(k))
    result = []
    edges = sorted(boundaries) + [len(contour)]
    for a, b in zip(edges, edges[1:]):
        pitch = contour[a]
        if pitch >= len(notes) or b - a < 6:
            continue
        mag = np.median(strengths[a:b, pitch])
        result.append({"t": round(a * STEP, 4), "dur": round((b-a) * STEP, 4),
                       "midi": int(notes[pitch]), "vel": round(float(np.clip(0.42 + 0.38 * mag / loudest, 0.42, 1)), 3)})
    return result


def riff_double(bass, bpm):
    """Select performed riff events using the published contour as a search guide.

    The template gives candidate pitch classes and beat offsets. An event
    must already be present in the measured bass score to enter the double.
    """
    beat = 60 / bpm
    # D-C-B-A downstroke, then the stem's E-G response and B-A turnaround.
    guide = [(0, 2), (0.86, 0), (1.34, 11), (1.91, 9),
             (3.30, 4), (3.86, 7), (5.23, 11), (5.85, 9)]
    result = []
    for anchor in bass:
        if anchor["midi"] % 12 != 2 or anchor["dur"] < 0.24:
            continue
        start = anchor["t"]
        matches = []
        for beats, pc in guide:
            predicted = start + beats * beat
            candidates = [n for n in bass if abs(n["t"] - predicted) <= 0.15
                          and n["midi"] % 12 == pc and n["dur"] >= 0.065]
            matches.append(min(candidates, key=lambda n: abs(n["t"] - predicted), default=None))
        if any(note is None for note in matches[:4]):
            continue
        for note in filter(None, matches):
            # Use the stem's pitch class in the riff's upper register.
            midi = 60 + note["midi"] % 12
            if midi > 62:
                midi -= 12
            result.append({**note, "midi": midi, "vel": round(min(1, 0.20 + note["vel"]), 3),
                           "art": "riff"})
    return sorted({(note["t"], note["midi"]): note for note in result}.values(), key=lambda n: n["t"])


def combine_lead(fills, riff):
    """Give the upper-register riff priority over overlapping keys fills."""
    result = list(riff)
    for note in fills:
        left, right = note["t"], note["t"] + note["dur"]
        overlapping = [n for n in riff if n["t"] < right and n["t"] + n["dur"] > left]
        for n in overlapping:
            if n["t"] - left >= 0.075:
                result.append({**note, "t": round(left, 4), "dur": round(n["t"] - left, 4)})
            left = max(left, n["t"] + n["dur"])
        if right - left >= 0.075:
            result.append({**note, "t": round(left, 4), "dur": round(right - left, 4)})
    return sorted(result, key=lambda n: n["t"])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reference", type=Path)
    parser.add_argument("score", type=Path)
    args = parser.parse_args()
    other = source.load(args.reference / "stems/other.wav")
    part_path = args.score / "parts/pno.json"
    part = json.loads(part_path.read_text())
    form = json.loads((args.score / "data/form.json").read_text())
    duration = form["sections"][-1]["end"]
    bass = json.loads((args.score / "parts/cb.json").read_text())["notes"]
    fills = lead(other)
    riff = riff_double(bass, form["bpm"])
    notes = combine_lead(fills, riff)
    notes = [n for n in notes if n["t"] < duration]
    ends = [n["t"] for n in notes[1:]] + [duration]
    notes = [{**n, "dur": round(min(n["dur"], end - n["t"]), 4)}
             for n, end in zip(notes, ends) if min(n["dur"], end - n["t"]) >= 0.015]
    part.update(notes=notes, method=(
        "Upper-register double of the stem-confirmed bass riff, guided by the published contour. "
        "Between riff attacks, a monophonic harmonic ridge follows fills in the other stem."
    ))
    part_path.write_text(json.dumps(part, ensure_ascii=False, indent=1) + "\n")

    vocals = source.load(args.reference / "stems/vocals.wav")
    vocal_band = signal.sosfiltfilt(signal.butter(
        3, [68, 1600], fs=source.SR, btype="band", output="sos"), vocals)
    midi, confidence, rms = source.monophonic(vocal_band, 75, 640, 620)
    envelope = np.sqrt(np.mean(source.frames(vocals, 220) ** 2, axis=1))
    track = np.column_stack((midi, confidence, rms, envelope))
    (args.reference / "flush-vocal-control.json").write_text(json.dumps({
        "hop": STEP, "frames": track.round(5).tolist(),
    }))


if __name__ == "__main__":
    main()
