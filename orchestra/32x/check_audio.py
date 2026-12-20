"""Measure the melody from the emulator's WAV, independently of the SH-2 code."""

import math
from pathlib import Path
from statistics import median
import struct
import wave
from song import SONG
from voice import BPM


def pitch(x, sr):
    # Normalised correlation. First strong peak rejects octave-down aliases.
    mean = sum(x) / len(x)
    x = [v - mean for v in x]
    corr = [0.0]
    for lag in range(1, int(sr / 68)):
        left = x[:-lag]
        right = x[lag:]
        energy = math.sqrt(sum(a * a for a in left) * sum(b * b for b in right))
        corr.append(sum(a * b for a, b in zip(left, right)) / max(energy, 1))
    floor = max(0.55, 0.86 * max(corr[int(sr / 260) :]))
    for i in range(int(sr / 260), len(corr) - 1):
        a, b, c = corr[i - 1 : i + 2]
        if a < b >= c and b > floor:
            return sr / (i + 0.5 * (a - c) / (a - 2 * b + c))
    return None


def measure(path):
    with wave.open(str(path), "rb") as wav:
        assert wav.getsampwidth() == 2 and wav.getnchannels() == 2
        sr = wav.getframerate()
        samples = [left for left, _ in struct.iter_unpack("<hh", wav.readframes(wav.getnframes()))]
    assert max(map(abs, samples)) < 32767
    # Reduce the search cost and suppress high-frequency noise.
    x = [sum(samples[i : i + 5]) / 5 for i in range(0, len(samples), 5)]
    sr /= 5
    start = next(i for i, v in enumerate(x) if abs(v) > 350) / sr
    beat = 0
    errors = []
    for lyric, midi, beats, _ in SONG:
        targets = [start + (beat + part * beats) * 60 / BPM for part in (0.4, 0.5, 0.6)]
        estimates = [pitch(x[round((t - 0.04) * sr) : round((t + 0.04) * sr)], sr) for t in targets]
        hz = median([v for v in estimates if v] or [1])
        cents = 1200 * math.log2(hz / 440) - 100 * (midi - 69)
        if abs(cents) > 50:
            print(lyric, midi, estimates, round(cents))
        errors.append(abs(cents))
        beat += beats
    print(
        f"{sum(e <= 50 for e in errors)}/{len(errors)} notes within 50 cents, "
        f"median absolute error {median(errors):.1f} cents, start {start:.3f}s"
    )
    assert max(errors) <= 50


if __name__ == "__main__":
    measure(Path("build/DaisyBell.wav"))
