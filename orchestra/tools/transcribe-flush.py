#!/usr/bin/env python3
"""Analyse private stems into pitch tracks and drum events (numpy, scipy, soundfile).

Pass the private reference directory. The intermediate analysis stays there.
"""
import argparse
import json
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import fft, signal

SR = 11025
HOP = 110


def load(path):
    audio, sr = sf.read(path, dtype="float32", always_2d=True)
    if sr != 4 * SR:
        raise ValueError(f"Expected 44.1 kHz: {path}")
    return signal.resample_poly(audio.mean(axis=1), 1, 4)


def frames(audio, width):
    padded = np.pad(audio, width // 2)
    return np.lib.stride_tricks.sliding_window_view(padded, width)[::HOP]


def monophonic(audio, lo, hi, width):
    """Normalised autocorrelation, selecting the shortest near-best period."""
    x = frames(audio, width)
    return tuple(np.concatenate(values) for values in zip(*(
        pitch_block(block, lo, hi, width) for block in np.array_split(x, 32)
    )))


def pitch_block(x, lo, hi, width):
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


def backing(audio):
    """Sparse harmonic candidates in the polyphonic backing stem."""
    width, nfft = 1408, 4096
    midi = np.arange(43, 86)
    freqs = 440 * 2 ** ((midi - 69) / 12)
    bins = (freqs[:, None] * np.arange(1, 5) * nfft / SR).round().astype(int)
    taper = signal.windows.hann(width).astype("float32")
    result = np.concatenate([
        backing_block(block, bins, taper, nfft)
        for block in np.array_split(frames(audio, width), 32)
    ])
    return midi, result


def backing_block(block, bins, taper, nfft):
    spec = abs(fft.rfft(block * taper, nfft))
    # Remove the neighboring spectral floor before harmonic matching.
    nearby = 0.5 * (np.roll(spec, 5, axis=1) + np.roll(spec, -5, axis=1))
    residual = np.maximum(0, spec - nearby)
    result = np.zeros((len(spec), len(bins)), dtype="float32")
    for _ in range(3):
        harmonics = np.maximum.reduce([residual[:, bins + d] for d in (-1, 0, 1)])
        scores = harmonics[:, :, 0] + 0.55 * harmonics[:, :, 1] + 0.35 * harmonics[:, :, 2]
        scores *= np.minimum(1, 4 * harmonics[:, :, 0] / (scores + 1e-8))
        pick = scores.argmax(axis=1)
        rows = np.arange(len(spec))
        result[rows, pick] = np.maximum(result[rows, pick], scores[rows, pick])
        for delta in range(-2, 3):
            residual[rows[:, None], bins[pick] + delta] = 0
    return result


def drums(audio):
    """Detect transients from band flux and tag the low, mid and high attacks."""
    width = 440
    spec = abs(fft.rfft(frames(audio, width) * signal.windows.hann(width), 512))
    hz = fft.rfftfreq(512, 1 / SR)
    bands = [(28, 160), (160, 450), (450, 1850), (1850, 3800), (3800, 5513)]
    env = np.array([np.sqrt(np.mean(spec[:, (hz >= lo) & (hz < hi)] ** 2, axis=1))
                    for lo, hi in bands])
    flux = np.maximum(0, np.diff(env, prepend=env[:, :1], axis=1))
    weights = np.maximum(0.001, np.percentile(flux, 98, axis=1))
    normalized = flux / weights[:, None]
    activity = np.maximum.reduce([normalized[0], normalized[1:4].mean(axis=0), normalized[4]])
    peaks, _ = signal.find_peaks(activity, height=0.30, prominence=0.25, distance=5)
    hits = []
    for i in peaks:
        values = normalized[:, max(i - 1, 0):i + 3].max(axis=1)
        body, crack, air = values[0], np.mean(values[1:4]), values[4]
        if body >= 0.44 and body >= 0.70 * crack:
            hits.append([int(i), "bd", float(body)])
        if crack >= 0.52 and crack >= 0.64 * body:
            hits.append([int(i), "snare", float(crack)])
        if air >= 0.29 and (air > 1.25 * crack or (body < 0.44 and crack < 0.52)):
            hits.append([int(i), "cym", float(air)])
    return hits, activity


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reference", type=Path)
    folder = parser.parse_args().reference
    bass = load(folder / "stems/bass.wav")
    vocals = load(folder / "stems/vocals.wav")
    bass = signal.sosfiltfilt(signal.butter(3, [32, 700], fs=SR, btype="band", output="sos"), bass).astype("float32")
    m, strengths = backing(load(folder / "stems/other.wav"))
    hits, activity = drums(load(folder / "stems/drums.wav"))
    np.savez_compressed(folder / "flush-analysis.npz",
                        bass=monophonic(bass, 35, 320, 1100),
                        vocals=monophonic(vocals, 75, 650, 550),
                        keys_midi=m, keys_strength=strengths, drum_flux=activity,
                        hop=HOP / SR)
    (folder / "flush-drums.json").write_text(json.dumps(hits))


if __name__ == "__main__":
    main()
