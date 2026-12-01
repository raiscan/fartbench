#!/usr/bin/env python3
"""Compare the original Flush score and new synth renders against private stems."""

import argparse
import importlib.util
import json
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf
from scipy import signal

from check_part import onset_f1, stem_cqt

module = importlib.util.spec_from_file_location("transcribe", Path(__file__).with_name("transcribe-flush.py"))
audio = importlib.util.module_from_spec(module)
module.loader.exec_module(audio)
STEP = audio.HOP / audio.SR
CQT_STEP = 512 / 22050


def load_notes(path):
    return json.loads(path.read_text())["notes"]


def score_pitch(notes, times, target, eligible):
    hit = np.zeros(len(times), dtype=bool)
    for n in notes:
        inside = (times >= n["t"]) & (times < n["t"] + n["dur"])
        hit |= inside & (abs(target - n["midi"]) <= 1)
    return float(hit[eligible].mean())


def voice_pitch(wave):
    band = signal.sosfiltfilt(signal.butter(
        3, [73, 1500], fs=audio.SR, btype="band", output="sos"), wave)
    return audio.monophonic(band, 75, 640, 540)


def attacks(wave):
    hop = 128
    flux = librosa.onset.onset_strength(y=wave, sr=audio.SR, hop_length=hop, n_fft=512)
    return librosa.onset.onset_detect(onset_envelope=flux, sr=audio.SR, hop_length=hop,
                                      units="time", backtrack=False)


def vocal_stats(source, rendered, previous, mask):
    src_pitch, src_confidence, src_rms, src_onset = source
    new_pitch, new_confidence, new_rms, new_onset = rendered
    n = min(len(src_pitch), len(new_pitch))
    times = STEP * np.arange(n)
    mask = mask[:n]
    voiced = mask & (src_confidence[:n] > 0.73) & (src_rms[:n] > 0.012)
    synthesis = (new_confidence[:n] > 0.65) & (new_rms[:n] > 0.004)
    delta = abs(src_pitch[:n] - new_pitch[:n])

    def in_mask(t):
        k = np.clip(np.round(t / STEP).astype(int), 0, n - 1)
        return t[mask[k]]

    ref = in_mask(src_onset)
    estimates = in_mask(new_onset)
    prior = in_mask(np.unique([n["t"] for n in previous]))
    return dict(reference_frames=int(voiced.sum()),
                before_pitch=score_pitch(previous, times, src_pitch[:n], voiced),
                after_pitch=float((synthesis & (delta <= 1))[voiced].mean()),
                after_voiced_coverage=float(synthesis[voiced].mean()),
                before_onset_f1=onset_f1(ref, prior),
                after_onset_f1=onset_f1(ref, estimates))


def keys_stats(notes, cqt, lower=48, upper=84):
    """Use the strongest local peak of the backing stem as a monophonic proxy."""
    band = cqt[lower - 24:upper - 23]
    times = CQT_STEP * np.arange(band.shape[1])
    eligible = band.max(axis=0) >= np.percentile(band.max(axis=0), 50)
    target = band.argmax(axis=0) + lower
    flux = np.maximum(0, np.diff(np.log1p(100 * band), axis=1, prepend=0)).sum(axis=0)
    onset = librosa.onset.onset_detect(onset_envelope=flux, sr=22050, hop_length=512, units="time")
    return dict(notes=len(notes), reference_frames=int(eligible.sum()),
                pitch=score_pitch(notes, times, target, eligible),
                onset_f1=onset_f1(onset, np.unique([n["t"] for n in notes])))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("reference", type=Path)
    p.add_argument("score", type=Path)
    p.add_argument("old_keys", type=Path)
    a = p.parse_args()
    parts = a.score / "parts"
    cqt, _ = stem_cqt(str(a.reference / "stems/other.wav"))
    old_keys = load_notes(a.old_keys)
    new_keys = load_notes(parts / "pno.json")
    doubling = [n for n in new_keys if n.get("art") == "riff"]
    print("Keys, dominant backing stem peak", json.dumps({
        "before": keys_stats(old_keys, cqt),
        "after": keys_stats(new_keys, cqt),
        "riff_notes": len(doubling),
    }))
    bass = audio.load(a.reference / "stems/bass.wav")
    bass_pitch, confidence, bass_rms = audio.monophonic(bass, 35, 220, 1100)
    times = np.arange(len(bass_pitch)) * STEP
    starts = np.array([n["t"] for n in doubling])
    anchors = np.array([n["t"] for n in doubling if n["midi"] == 62])

    def riff_region(t):
        return np.any((t[:, None] >= anchors - 0.075) & (t[:, None] < anchors + 2.92), axis=1)

    # Map the bass analysis to the published riff's octave for both score versions.
    target = (bass_pitch + 9) % 12 + 51
    expected_sounding = np.zeros(len(times), dtype=bool)
    for n in doubling:
        expected_sounding |= (times >= n["t"] + 0.025) & (times < n["t"] + n["dur"] - 0.015)
    eligible = expected_sounding & (confidence >= 0.75) & (bass_rms > 0.012)
    bass_attacks = attacks(bass)
    reference = bass_attacks[riff_region(bass_attacks)]
    old_starts = np.unique([n["t"] for n in old_keys])
    old_starts = old_starts[riff_region(old_starts)]
    print("Riff against bass in the lead octave", json.dumps(dict(
        reference_frames=int(eligible.sum()),
        before_pitch=score_pitch(old_keys, times, target, eligible),
        after_pitch=score_pitch(doubling, times, target, eligible),
        before_onset_f1=onset_f1(reference, old_starts),
        after_onset_f1=onset_f1(reference, starts),
    )))
    mix, sr = sf.read(a.reference / "full.mp3", dtype="float32", always_2d=True)
    mix = signal.resample_poly(mix.mean(axis=1), audio.SR, sr)
    mix_onsets = attacks(mix)
    print("Riff attacks in full mix, ±70 ms",
          onset_f1(mix_onsets[riff_region(mix_onsets)], starts))
    lead_file = a.reference / "cant-flush-this-render/render/pno.f32"
    lead = signal.resample_poly(np.fromfile(lead_file, dtype=np.float32), 1, 4)
    lead_pitch, lead_confidence, lead_rms = voice_pitch(lead)
    lead_times = STEP * np.arange(len(lead_pitch))
    reliable = (lead_confidence >= 0.65) & (lead_rms > 0.004)
    riff_active = np.zeros(len(lead_pitch), dtype=bool)
    for n in doubling:
        riff_active |= (lead_times >= n["t"] + 0.025) & (lead_times < n["t"] + n["dur"] - 0.015)
    print("Riff synth pitch on reliable frames", int((reliable & riff_active).sum()),
          score_pitch(doubling, lead_times, lead_pitch, reliable & riff_active),
          "voiced coverage", float(reliable[riff_active].mean()))
    vocals = audio.load(a.reference / "stems/vocals.wav")
    tracks = []
    for name in ("lead", "calls", "bridge"):
        rendered, sr = sf.read(a.reference / f"cant-flush-this-render/chimera/flush-{name}.wav", dtype="float32")
        tracks.append(signal.resample_poly(rendered, audio.SR, sr))
    generated = np.zeros(len(vocals))
    for t in tracks:
        n = min(len(t), len(vocals))
        generated[:n] += t[:n]
    previous = [n for key in ("rap", "alto", "sop") for n in load_notes(parts / f"{key}.json")]
    lyrics = json.loads((a.score / "data/form.json").read_text())["lyrics"]
    times = np.arange(len(vocals) // audio.HOP + 1) * STEP
    group = np.full(len(times), "", dtype=object)
    aside = False
    for w in lyrics:
        aside |= w["text"].startswith("(")
        label = ("bridge" if w["label"] == "ANGELIC BRIDGE" and not w["line"].lower().startswith("stop,")
                 else "hook" if "flush this" in w["line"].lower() and not aside else "rap/calls")
        if ")" in w["text"]:
            aside = False
        group[(times >= w["t"] - 0.045) & (times < w["t"] + w["dur"] + 0.045)] = label
    source = (*voice_pitch(vocals), attacks(vocals))
    rendered = (*voice_pitch(generated), attacks(generated))
    for label in ["all", "rap/calls", "hook", "bridge"]:
        mask = np.ones(len(times), dtype=bool) if label == "all" else group == label
        print("Vocals", label, json.dumps(vocal_stats(source, rendered, previous, mask)))


if __name__ == "__main__":
    main()
