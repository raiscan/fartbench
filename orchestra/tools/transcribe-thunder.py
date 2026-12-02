#!/usr/bin/env python3
"""Analyse private 48 kHz Thunderstruck stems into drum events, bass pitch, guitar features, and vocal backing features.

Usage:
  python orchestra/tools/transcribe-thunder.py STEMS_DIR WORK_DIR
"""
import argparse
import json
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import fft, ndimage, signal

SR_LOW = 12000   # Exact 1/4 of 48 kHz (pitched stems)
HOP_LOW = 120    # 10 ms hop
SR_DRM = 24000   # Exact 1/2 of 48 kHz (drums: keeps 6-12 kHz hi-hat/crash air)
HOP_DRM = 120    # 5 ms hop


def load_stereo(path: Path, decimate: int):
    audio, sr = sf.read(path, dtype="float32", always_2d=True)
    if sr != 48000:
        raise ValueError(f"Expected 48 kHz stem: {path} (got {sr})")
    L = signal.resample_poly(audio[:, 0], 1, decimate).astype(np.float32)
    R = signal.resample_poly(audio[:, 1], 1, decimate).astype(np.float32)
    return L, R, len(audio) / sr


def frames(audio: np.ndarray, width: int, hop: int):
    padded = np.pad(audio, width // 2)
    return np.lib.stride_tricks.sliding_window_view(padded, width)[::hop]


def pitch_block(x, lo, hi, width, sr):
    rms = np.sqrt(np.mean(x ** 2, axis=1))
    minlag, maxlag = int(sr / hi), int(np.ceil(sr / lo))
    spec = fft.rfft(x, 2 * width)
    ac = fft.irfft(np.abs(spec) ** 2)[:, :maxlag + 1]
    power = np.pad(np.cumsum(x ** 2, axis=1), ((0, 0), (1, 0)))
    ac /= np.sqrt((power[:, width - np.arange(maxlag + 1)] *
                   (power[:, -1:] - power[:, :maxlag + 1])).clip(1e-12))
    band = ac[:, minlag:maxlag]
    peaks = (band > ac[:, minlag - 1:maxlag - 1]) & (band >= ac[:, minlag + 1:maxlag + 1])
    best = np.max(np.where(peaks, band, 0), axis=1)
    lag = np.argmax(peaks & (band > (0.86 * best)[:, None]), axis=1) + minlag
    rows = np.arange(len(lag))
    left, center, right = (ac[rows, lag + d] for d in (-1, 0, 1))
    offset = (0.5 * (left - right) / np.minimum(-1e-6, left - 2 * center + right)).clip(-0.5, 0.5)
    midi = 69.0 + 12.0 * np.log2((sr / (lag + offset)) / 440.0)
    return midi.astype(np.float32), best.astype(np.float32), rms.astype(np.float32)


def monophonic_ac(audio, lo, hi, width, sr=SR_LOW, hop=HOP_LOW):
    x = frames(audio, width, hop)
    parts = [pitch_block(block, lo, hi, width, sr) for block in np.array_split(x, 32)]
    return tuple(np.concatenate(vals) for vals in zip(*parts))


def harmonic_salience(audio, midi_lo, midi_hi, width=1024, nfft=8192, sr=SR_LOW, hop=HOP_LOW,
                      h_weights=(1.0, 0.55, 0.35, 0.20), floor_delta=9):
    """Per-frame harmonic comb salience over [midi_lo, midi_hi] plus spectral flux."""
    notes = np.arange(midi_lo, midi_hi + 1)
    hz = 440.0 * 2.0 ** ((notes - 69.0) / 12.0)
    nh = len(h_weights)
    w_arr = np.array(h_weights, dtype=np.float32)
    bins = np.round(hz[:, None] * np.arange(1, nh + 1) * nfft / sr).astype(int)
    max_bin = nfft // 2
    valid = (bins + floor_delta < max_bin) & (bins - floor_delta >= 1)
    bins_c = np.clip(bins, floor_delta + 1, max_bin - floor_delta - 1)
    taper = signal.windows.hann(width, sym=False).astype(np.float32)

    strengths = []
    flux = []
    prev_band = None
    f_lo = max(1, int(round(hz[0] * 0.9 * nfft / sr)))
    f_hi = min(max_bin, int(round(min(sr * 0.45, hz[-1] * 3.0) * nfft / sr)))

    for block in np.array_split(frames(audio, width, hop), 64):
        spec = np.abs(fft.rfft(block * taper, nfft))
        sal = np.maximum.reduce([spec[:, bins_c + d] for d in (-1, 0, 1)])
        flr = 0.5 * (spec[:, bins_c - floor_delta] + spec[:, bins_c + floor_delta])
        harm = np.maximum(0.0, sal - 0.85 * flr) * valid[None, :, :]
        f0_term = harm[:, :, 0]
        upper = harm[:, :, 1:] @ w_arr[1:]
        # Require real fundamental so upper harmonics don't trigger false octaves
        score = f0_term * w_arr[0] + np.minimum(upper, f0_term * 1.8)
        strengths.append(score.astype(np.float32))
        band = np.log1p(spec[:, f_lo:f_hi:2])
        if prev_band is None:
            prev_band = band[0]
        flux.append(np.maximum(0.0, np.diff(band, axis=0, prepend=prev_band[None])).mean(axis=1).astype(np.float32))
        prev_band = band[-1]

    return notes, np.concatenate(strengths, axis=0), np.concatenate(flux, axis=0)


def semitone_salience(audio, midi_lo, midi_hi, width=960, nfft=8192, sr=SR_LOW, hop=HOP_LOW):
    """Wideband semitone-bin spectral salience (±0.45 st) for multi-voice gang vocals with wide vibrato/chorus.

    Unlike narrow-bin floor subtraction (which cancels ±40 Hz gang-chant unison spread at high pitches),
    integrating RMS energy across each semitone band preserves true vocal formants and falsetto peaks.
    """
    notes = np.arange(midi_lo, midi_hi + 1)
    freqs = fft.rfftfreq(nfft, 1.0 / sr)
    lo_hz = 440.0 * 2.0 ** ((notes - 0.45 - 69.0) / 12.0)
    hi_hz = 440.0 * 2.0 ** ((notes + 0.45 - 69.0) / 12.0)
    # Build sparse band index ranges for fundamental and 2nd harmonic
    ranges1 = [(int(np.searchsorted(freqs, a)), max(int(np.searchsorted(freqs, a)) + 1, int(np.searchsorted(freqs, b))))
               for a, b in zip(lo_hz, hi_hz)]
    ranges2 = [(int(np.searchsorted(freqs, 2 * a)), max(int(np.searchsorted(freqs, 2 * a)) + 1, int(np.searchsorted(freqs, 2 * b))))
               for a, b in zip(lo_hz, hi_hz)]
    taper = signal.windows.hann(width, sym=False).astype(np.float32)

    out = []
    max_b = len(freqs)
    for block in np.array_split(frames(audio, width, hop), 64):
        spec = np.abs(fft.rfft(block * taper, nfft))
        csum = np.pad(np.cumsum(spec ** 2, axis=1), ((0, 0), (1, 0)))
        mat = np.empty((len(block), len(notes)), dtype=np.float32)
        for k, ((a1, b1), (a2, b2)) in enumerate(zip(ranges1, ranges2)):
            e1 = np.sqrt(np.maximum(0.0, csum[:, b1] - csum[:, a1]) / max(1, b1 - a1))
            if b2 < max_b:
                e2 = np.sqrt(np.maximum(0.0, csum[:, b2] - csum[:, a2]) / max(1, b2 - a2))
                mat[:, k] = e1 + 0.25 * e2
            else:
                mat[:, k] = e1
        out.append(mat)
    return notes, np.concatenate(out, axis=0)


def analyse_drums(dM: np.ndarray):
    """Multi-band onset flux at 24 kHz (5 ms hop) for bd, snare, and cym."""
    width, nfft = 480, 1024
    taper = signal.windows.hann(width, sym=False).astype(np.float32)
    hz = fft.rfftfreq(nfft, 1.0 / SR_DRM)
    bands = [(30, 125), (140, 420), (420, 1900), (1900, 4800), (4800, 11500)]
    masks = [(hz >= lo) & (hz < hi) for lo, hi in bands]

    env_chunks = []
    for block in np.array_split(frames(dM, width, HOP_DRM), 64):
        spec = np.abs(fft.rfft(block * taper, nfft))
        e = np.array([np.sqrt(np.mean(spec[:, m] ** 2, axis=1)) for m in masks], dtype=np.float32)
        env_chunks.append(e)
    env = np.concatenate(env_chunks, axis=1)  # (5, T)
    flux = np.maximum(0.0, np.diff(env, prepend=env[:, :1], axis=1))

    # Global 98th-percentile normalization (over main kit region > 29s)
    step = HOP_DRM / SR_DRM
    main_sl = slice(int(29.0 / step), int(282.0 / step))
    weights = np.maximum(1e-4, np.percentile(flux[:, main_sl], 98, axis=1))
    norm = flux / weights[:, None]

    # Separate intro quiet pulse (< 28.8s) vs main kit (>= 28.8s)
    hits = []
    # 1. Intro pulse (0.45s .. 28.8s): quiet quarter-note closed hi-hat pulse on drums.wav
    i_end = int(28.8 / step)
    intro_act = flux[3:5, :i_end].mean(axis=0) + 0.35 * flux[2, :i_end]
    i_thr = np.percentile(intro_act[int(1.0 / step):i_end], 93)
    i_peaks, _ = signal.find_peaks(intro_act, height=max(1e-5, i_thr * 0.75),
                                   prominence=max(1e-5, i_thr * 0.55), distance=int(0.28 / step))
    i_ref = np.percentile(intro_act[i_peaks], 90) if len(i_peaks) else 1.0
    for idx in i_peaks:
        t_hit = idx * step
        if t_hit < 0.45:
            continue
        val = float(intro_act[idx] / (i_ref + 1e-8))
        # Subtle, tight closed hi-hat chick in intro, swelling slightly in Bar 16 into drum entry
        swell = 1.0 + 0.18 * max(0.0, (t_hit - 25.0) / 4.0)
        hits.append([int(idx), "cym", round(float(np.clip((0.16 + 0.11 * val) * swell, 0.15, 0.34)), 4)])

    # 2. Full drum kit (>= 28.8s)
    # Use a proper 36 ms Hann-windowed RMS on 30-130 Hz for kick/stomp so 20 ms STFT aliasing
    # on reverberant low-end decay tails cannot fire fake ghost kicks between real beats.
    sos_lo = signal.butter(3, [30, 130], fs=SR_DRM, btype="band", output="sos")
    d_lo = signal.sosfiltfilt(sos_lo, dM).astype(np.float32)
    w_lo = signal.windows.hann(864, sym=False).astype(np.float32)
    w_lo /= w_lo.sum()
    env_lo = np.sqrt(np.maximum(0.0, signal.fftconvolve(d_lo ** 2, w_lo, mode="same")))[::HOP_DRM]
    pre_min = ndimage.minimum_filter1d(np.pad(env_lo, (10, 0), mode="edge"), size=11)[:-10]
    rise_lo = np.maximum(0.0, env_lo - pre_min)
    flux_lo_sm = ndimage.uniform_filter1d(np.maximum(0.0, np.diff(env_lo, prepend=env_lo[:1])), size=3)
    r_ref = float(np.percentile(rise_lo[main_sl], 98))
    f_ref = float(np.percentile(flux_lo_sm[main_sl], 98))
    bd_score = 0.55 * (rise_lo / (r_ref + 1e-6)) + 0.45 * (flux_lo_sm / (f_ref + 1e-6))

    crack_n = 0.25 * norm[1] + 0.45 * norm[2] + 0.30 * norm[3]
    air_n = 0.35 * norm[3] + 0.65 * norm[4]
    activity = np.maximum.reduce([bd_score, crack_n, air_n])
    # Peak detection per drum class: crisp kicks/stomps, backbeat snares, and hats/crashes
    bd_peaks, _ = signal.find_peaks(bd_score, height=0.42, prominence=0.30, distance=int(0.165 / step))
    sn_peaks, _ = signal.find_peaks(crack_n, height=0.38, prominence=0.26, distance=int(0.14 / step))
    cy_peaks, _ = signal.find_peaks(air_n, height=0.22, prominence=0.16, distance=int(0.10 / step))

    for i in bd_peaks:
        if i < i_end or rise_lo[i] < 0.28 * r_ref:
            continue
        # Snap to sharp attack flux peak just ahead of the RMS rise peak
        f_lo_i = max(i_end, int(i) - 4)
        f_hi_i = min(len(flux_lo_sm), int(i) + 2)
        i_snap = f_lo_i + int(np.argmax(flux_lo_sm[f_lo_i:f_hi_i]))
        body = float(rise_lo[i] / (r_ref + 1e-6))
        hits.append([int(i_snap), "bd", round(float(np.clip(body, 0.35, 1.35)), 4)])

    for i in sn_peaks:
        if i < i_end:
            continue
        loc = norm[:, max(0, i - 1):i + 3].max(axis=1)
        body = float(rise_lo[i] / (r_ref + 1e-6))
        crack = float(0.25 * loc[1] + 0.45 * loc[2] + 0.30 * loc[3])
        if crack >= 0.40 and loc[2] >= 0.35 and crack >= 0.50 * body:
            hits.append([int(i), "snare", round(crack, 4)])

    for i in cy_peaks:
        if i < i_end:
            continue
        loc = norm[:, max(0, i - 1):i + 3].max(axis=1)
        crack = float(0.25 * loc[1] + 0.45 * loc[2] + 0.30 * loc[3])
        air = float(0.35 * loc[3] + 0.65 * loc[4])
        if air >= 0.46 or (air >= 0.23 and air >= 0.80 * crack and loc[4] >= 0.22):
            hits.append([int(i), "cym", round(air, 4)])

    hits.sort(key=lambda h: (h[0], h[1]))
    return hits, activity.astype(np.float32), step


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("stems", type=Path)
    ap.add_argument("work", type=Path)
    args = ap.parse_args()
    args.work.mkdir(parents=True, exist_ok=True)

    print("Loading 48 kHz stems...")
    dL, dR, dur = load_stereo(args.stems / "drums.wav", decimate=2)
    bL, bR, _ = load_stereo(args.stems / "bass.wav", decimate=4)
    gL, gR, _ = load_stereo(args.stems / "guitars.wav", decimate=4)
    vL, vR, _ = load_stereo(args.stems / "vocals.wav", decimate=4)

    dM = 0.5 * (dL + dR)
    bM = 0.5 * (bL + bR)
    gM = 0.5 * (gL + gR)
    vM = 0.5 * (vL + vR)
    vS = 0.5 * (vL - vR)

    print("Analysing drums...")
    drum_hits, drum_act, drum_step = analyse_drums(dM)
    (args.work / "thunder-drums.json").write_text(json.dumps({
        "step": drum_step, "duration": round(dur, 4), "hits": drum_hits
    }))
    counts = {k: sum(1 for h in drum_hits if h[1] == k) for k in ("bd", "snare", "cym")}
    print(f"  Drums: {counts}")

    print("Analysing bass...")
    bass_bp = signal.sosfiltfilt(signal.butter(3, [26, 480], fs=SR_LOW, btype="band", output="sos"), bM).astype(np.float32)
    bass_ac = monophonic_ac(bass_bp, 34.0, 220.0, 1200)
    bass_notes, bass_sal, bass_flux = harmonic_salience(
        bass_bp, 28, 55, width=1600, nfft=16384, h_weights=(1.0, 0.70, 0.35, 0.15), floor_delta=5
    )

    print("Analysing guitars (stereo L, R, unmixed R_clean, and solo high-pass)...")
    # Stereo unmixed right channel reduces Malcolm's left-panned chord bleed into Angus's riff!
    gR_clean = signal.sosfiltfilt(signal.butter(3, 215, fs=SR_LOW, btype="high", output="sos"),
                                  gR - 0.32 * gL).astype(np.float32)
    gR_hi = signal.sosfiltfilt(signal.butter(3, 215, fs=SR_LOW, btype="high", output="sos"), gR).astype(np.float32)
    gM_solo = signal.sosfiltfilt(signal.butter(3, 280, fs=SR_LOW, btype="high", output="sos"), gM).astype(np.float32)

    riff_notes, riff_sal, riff_flux = harmonic_salience(
        gR_clean, 52, 79, width=768, nfft=4096, h_weights=(1.0, 0.55, 0.30, 0.15), floor_delta=6
    )
    # Also compute raw gR_hi flux at 5 ms resolution for razor-sharp 16th-note riff onset snapping!
    gR_env_5ms = np.sqrt(np.mean(frames(gR_hi, 180, 60) ** 2, axis=1)).astype(np.float32)
    gR_flux_5ms = np.maximum(0.0, np.diff(gR_env_5ms, prepend=gR_env_5ms[:1])).astype(np.float32)

    # Rhythm guitar (gL + gM power chord range MIDI 40..68)
    rhy_notes, rhy_sal_L, rhy_flux_L = harmonic_salience(
        gL, 40, 68, width=1200, nfft=8192, h_weights=(1.0, 0.55, 0.30, 0.15), floor_delta=7
    )
    _, rhy_sal_M, rhy_flux_M = harmonic_salience(
        gM, 40, 68, width=1200, nfft=8192, h_weights=(1.0, 0.55, 0.30, 0.15), floor_delta=7
    )

    # Lead guitar solo (high register MIDI 59..91)
    solo_notes, solo_sal, solo_flux = harmonic_salience(
        gM_solo, 59, 91, width=960, nfft=8192, h_weights=(1.0, 0.50, 0.30, 0.15), floor_delta=8
    )

    print("Analysing vocals (Mid + Side for backing chants and ah-ah)...")
    vM_rms = np.sqrt(np.mean(frames(vM, 360, HOP_LOW) ** 2, axis=1)).astype(np.float32)
    vS_rms = np.sqrt(np.mean(frames(vS, 360, HOP_LOW) ** 2, axis=1)).astype(np.float32)
    vS_flux = np.maximum(0.0, np.diff(vS_rms, prepend=vS_rms[:1])).astype(np.float32)
    vM_flux = np.maximum(0.0, np.diff(vM_rms, prepend=vM_rms[:1])).astype(np.float32)
    vox_notes, vox_sal_M = semitone_salience(vM, 45, 86, width=960, nfft=8192)
    _, vox_sal_S = semitone_salience(vS, 45, 86, width=960, nfft=8192)

    gL_rms = np.sqrt(np.mean(frames(gL, 360, HOP_LOW) ** 2, axis=1)).astype(np.float32)
    gR_rms = np.sqrt(np.mean(frames(gR, 360, HOP_LOW) ** 2, axis=1)).astype(np.float32)
    gM_rms = np.sqrt(np.mean(frames(gM, 360, HOP_LOW) ** 2, axis=1)).astype(np.float32)

    out_npz = args.work / "thunder-analysis.npz"
    np.savez_compressed(
        out_npz,
        duration=np.float32(dur),
        hop=np.float32(HOP_LOW / SR_LOW),
        drum_step=np.float32(drum_step),
        drum_act=drum_act,
        bass_ac=np.stack(bass_ac),
        bass_notes=bass_notes, bass_sal=bass_sal, bass_flux=bass_flux,
        riff_notes=riff_notes, riff_sal=riff_sal, riff_flux=riff_flux,
        gR_flux_5ms=gR_flux_5ms, gR_env_5ms=gR_env_5ms,
        rhy_notes=rhy_notes, rhy_sal_L=rhy_sal_L, rhy_flux_L=rhy_flux_L,
        rhy_sal_M=rhy_sal_M, rhy_flux_M=rhy_flux_M,
        solo_notes=solo_notes, solo_sal=solo_sal, solo_flux=solo_flux,
        gL_rms=gL_rms, gR_rms=gR_rms, gM_rms=gM_rms,
        vox_notes=vox_notes, vox_sal_M=vox_sal_M, vox_sal_S=vox_sal_S,
        vM_rms=vM_rms, vS_rms=vS_rms, vM_flux=vM_flux, vS_flux=vS_flux,
    )
    print(f"Saved {out_npz}")


if __name__ == "__main__":
    main()
