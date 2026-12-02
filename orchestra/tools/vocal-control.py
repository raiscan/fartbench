#!/usr/bin/env python3
"""Pitch, confidence and envelope controls from a private vocal stem for the CHIMERA front end.

    python orchestra/tools/vocal-control.py VOCALS.wav OUT.json [--hi 640]

Frames are [midi, confidence, rms, envelope] every 10 ms (110 samples at 11025 Hz).
The pitch follows normalised autocorrelation in a 68-1600 Hz band; the
envelope is the broadband RMS used for syllable boundaries. It is the same
analysis that tools/refine-flush.py runs for Can't Flush This.
"""
import argparse
import json
from math import gcd
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import fft, signal

SR = 11025
HOP = 110
STEP = HOP / SR


def frames(audio, width):
    padded = np.pad(audio, width // 2)
    return np.lib.stride_tricks.sliding_window_view(padded, width)[::HOP]


def pitch_block(x, lo, hi, width):
    """Normalised autocorrelation, selecting the shortest near-best period."""
    rms = np.sqrt(np.mean(x ** 2, axis=1))
    minlag, maxlag = int(SR / hi), int(np.ceil(SR / lo))
    spec = fft.rfft(x, 2 * width)
    ac = fft.irfft(abs(spec) ** 2)[:, :maxlag + 1]
    power = np.pad(np.cumsum(x ** 2, axis=1), ((0, 0), (1, 0)))
    ac /= np.sqrt((power[:, width - np.arange(maxlag + 1)] *
                   (power[:, -1:] - power[:, :maxlag + 1])).clip(1e-12))
    band = ac[:, minlag:maxlag]
    peaks = (band > ac[:, minlag - 1:maxlag - 1]) & (band >= ac[:, minlag + 1:maxlag + 1])
    best = np.max(np.where(peaks, band, 0), axis=1)
    lag = np.argmax(peaks & (band > (0.88 * best)[:, None]), axis=1) + minlag
    rows = np.arange(len(lag))
    left, center, right = (ac[rows, lag + d] for d in (-1, 0, 1))
    offset = (0.5 * (left - right) / np.minimum(-1e-6, left - 2 * center + right)).clip(-0.5, 0.5)
    midi = 69 + 12 * np.log2((SR / (lag + offset)) / 440)
    return midi, best, rms


def monophonic(audio, lo, hi, width):
    x = frames(audio, width)
    return tuple(np.concatenate(values) for values in zip(*(
        pitch_block(block, lo, hi, width) for block in np.array_split(x, 32)
    )))


def control(vocals, hi=640):
    """Control frames from a mono stem already at the analysis rate."""
    vocal_band = signal.sosfiltfilt(signal.butter(
        3, [68, 1600], fs=SR, btype="band", output="sos"), vocals)
    midi, confidence, rms = monophonic(vocal_band, 75, hi, 620)
    envelope = np.sqrt(np.mean(frames(vocals, 220) ** 2, axis=1))
    return np.column_stack((midi, confidence, rms, envelope))


def write(path, track):
    path.write_text(json.dumps({"hop": STEP, "frames": track.round(5).tolist()}))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("vocals", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--hi", type=float, default=640, help="Highest pitch searched (Hz)")
    args = parser.parse_args()
    audio, rate = sf.read(args.vocals, dtype="float32", always_2d=True)
    common = gcd(rate, SR)
    vocals = signal.resample_poly(audio.mean(axis=1), SR // common, rate // common)
    write(args.output, control(vocals, args.hi))


if __name__ == "__main__":
    main()
