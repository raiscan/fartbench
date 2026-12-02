#!/usr/bin/env python3
"""Measure pitch accuracy (within ±1 semitone), onset F1, and CQT chroma for every Thunderstruck part against its stem.

Usage:
  python orchestra/tools/check-thunder.py STEMS_DIR WORK_DIR [SONG_DIR] [--json report.json]
"""
import argparse
import json
import sys
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf
from scipy import fft, signal

from check_part import chroma as cqt_chroma, onset_f1, piano_roll, stem_cqt

SR_CQT = 22050
HOP_CQT = 512
STEP_CQT = HOP_CQT / SR_CQT
FMIN_MIDI = 24


def load_notes(path: Path):
    return json.loads(path.read_text())["notes"]


def load_48k_resamp(path: Path, sr_out: int, stereo=False):
    y, sr = sf.read(path, dtype="float32", always_2d=True)
    if stereo:
        L = signal.resample_poly(y[:, 0], sr_out, sr).astype(np.float32)
        R = signal.resample_poly(y[:, 1], sr_out, sr).astype(np.float32)
        return L, R
    return signal.resample_poly(y.mean(axis=1), sr_out, sr).astype(np.float32)


def score_pitch_framewise(notes, times, target_midi, eligible, tol=1.0, oct_fold=False):
    """Fraction of eligible frames where at least one active note is within ±tol semitones of target."""
    if not np.any(eligible):
        return None, 0
    hit = np.zeros(len(times), dtype=bool)
    for n in notes:
        if n["midi"] is None:
            continue
        inside = (times >= n["t"]) & (times < n["t"] + n["dur"])
        if not np.any(inside):
            continue
        diff = np.abs(target_midi[inside] - n["midi"])
        if oct_fold:
            diff = np.minimum(diff % 12, 12 - (diff % 12))
        hit[inside] |= (diff <= tol)
    return float(hit[eligible].mean()), int(eligible.sum())


def mask_from_notes(notes, times, pad=0.04):
    m = np.zeros(len(times), dtype=bool)
    for n in notes:
        m |= (times >= n["t"] - pad) & (times < n["t"] + n["dur"] + pad)
    return m


def filter_onsets_by_mask(onsets, times, mask, step):
    if len(onsets) == 0:
        return onsets
    idx = np.clip(np.rint(onsets / step).astype(int), 0, len(mask) - 1)
    return onsets[mask[idx]]


def band_onsets(wave, sr, lo, hi, hop=256):
    sos = signal.butter(3, [lo, min(hi, sr * 0.48)], fs=sr, btype="band", output="sos")
    filt = signal.sosfiltfilt(sos, wave).astype(np.float32)
    env = librosa.onset.onset_strength(y=filt, sr=sr, hop_length=hop, n_fft=1024)
    return librosa.onset.onset_detect(onset_envelope=env, sr=sr, hop_length=hop, units="time", backtrack=False)


def cqt_metrics(notes_list, cqt, lo, hi, region_mask=None):
    nF = cqt.shape[1]
    band = np.zeros(84, bool)
    band[max(0, lo - FMIN_MIDI):min(84, hi - FMIN_MIDI + 1)] = True
    Cb = cqt * band[:, None]
    R = piano_roll(notes_list, nF) * band[:, None]
    if region_mask is not None:
        Cb = Cb[:, region_mask[:nF]]
        R = R[:, region_mask[:nF]]
    cs = cqt_chroma(Cb).sum(axis=1)
    cr = cqt_chroma(R).sum(axis=1)
    ch = float(cs @ cr / (np.linalg.norm(cs) * np.linalg.norm(cr))) if cs.sum() > 0 and cr.sum() > 0 else None
    # Also window-averaged chroma (8s windows)
    wf = int(8.0 / STEP_CQT)
    chs = []
    for w0 in range(0, Cb.shape[1], wf):
        w1 = min(Cb.shape[1], w0 + wf)
        c1, c2 = cqt_chroma(Cb[:, w0:w1]).sum(1), cqt_chroma(R[:, w0:w1]).sum(1)
        if c1.sum() > 0 and c2.sum() > 0:
            chs.append(float(c1 @ c2 / (np.linalg.norm(c1) * np.linalg.norm(c2))))
    return {
        "global_chroma": round(ch, 3) if ch is not None else None,
        "window8s_chroma": round(float(np.mean(chs)), 3) if chs else None,
    }


def is_real_stem_sustain(sig, sr, t0, dur):
    """Return (ok, metrics) verifying whether sig[t0:t0+dur] is a genuine single sustained note
    rather than merged rhythmic strums or notes bridged over silent gaps.
    """
    a = max(0, int(t0 * sr))
    e = min(len(sig), int((t0 + dur) * sr))
    seg = sig[a:e]
    if len(seg) < int(0.4 * sr):
        return False, {"reason": "too_short_stem"}
    w = max(1, int(0.05 * sr))
    h = max(1, int(0.01 * sr))
    env = np.sqrt(np.maximum(0.0, signal.fftconvolve(seg ** 2, np.ones(w, dtype=np.float32) / w, mode="same")))[::h]
    inner = env[10:max(11, len(env) - 10)]
    pk = float(env.max()) + 1e-9
    min_ratio = float(inner.min() / pk)
    t_ax = np.arange(len(inner)) * 0.01
    if len(inner) >= 50:
        poly = np.polyfit(t_ax, inner, 1)
        detr = inner - np.polyval(poly, t_ax)
        sp = np.abs(fft.rfft(detr * np.hanning(len(detr)), 2048)) ** 2
        fr = fft.rfftfreq(2048, 0.01)
        mod_rms = float(np.sqrt(np.mean(detr ** 2)) / (float(inner.mean()) + 1e-9))
        rhy_frac = float(sp[(fr >= 1.8) & (fr <= 6.0)].sum() / (sp[fr >= 0.3].sum() + 1e-12))
    else:
        mod_rms, rhy_frac = 0.0, 0.0
    w2 = max(1, int(0.015 * sr))
    e2 = np.sqrt(np.maximum(0.0, signal.fftconvolve(seg ** 2, np.ones(w2, dtype=np.float32) / w2, mode="same")))[::h]
    fl = np.maximum(0.0, np.diff(e2, prepend=e2[:1]))[15:-10]
    n_re = int(len(signal.find_peaks(fl, height=float(np.percentile(e2, 85)) * 0.14, distance=18)[0])) if len(fl) > 20 else 0
    is_sust = (
        (min_ratio >= 0.18)
        and (n_re < 3)
        and not (dur > 2.6 and rhy_frac >= 0.30 and mod_rms >= 0.08)
        and (dur <= 5.5)
    )
    return is_sust, {
        "min_ratio": round(min_ratio, 3),
        "mod_rms": round(mod_rms, 3),
        "rhy_frac": round(rhy_frac, 3),
        "n_reattacks": n_re,
    }


def check_strays(parts_map, stem_sigs, sr_stem, vM_22k, vS_22k, sr_v):
    """Scan all 10 parts for stray notes:
    1. Isolated blips: notes/islands < 0.45s with > 1.0s silence on both sides (pitched & backing parts).
    2. Off-key / octave-spike outliers: notes in out-of-key pitch classes (C, F, A#) or brief >=12st spikes.
    3. Silent-stem / bleed notes: notes sounding where their stem (or backing vS & S/M after 63.2s) is silent/bleed.
    4. Over-long notes (> 2.0s) not backed by a genuine smooth stem sustain (fails check-thunder.py!).
    """
    out_key_pcs = {0, 5, 10}  # C, F, A# (foreign to Thunderstruck's B/E/A harmony)
    res = {}
    for pid, notes in parts_map.items():
        isolated = []
        off_key = []
        octave_spikes = []
        silent_stem = []
        overlong = []

        # Group into phrases separated by > 1.0s
        phrases = []
        for n in notes:
            if phrases and n["t"] - (phrases[-1][-1]["t"] + phrases[-1][-1]["dur"]) > 1.0:
                phrases.append([n])
            else:
                if not phrases:
                    phrases.append([n])
                else:
                    phrases[-1].append(n)
        for ph in phrases:
            t0, t1 = ph[0]["t"], ph[-1]["t"] + ph[-1]["dur"]
            if pid not in ("bd", "snare", "cym") and (t1 - t0) < 0.45:
                isolated.append({"t": round(t0, 2), "dur": round(t1 - t0, 2), "n": len(ph)})

        # Off-key & octave spikes (pitched parts)
        if pid not in ("bd", "snare", "cym"):
            for i, n in enumerate(notes):
                if n["midi"] is None:
                    continue
                if (n["midi"] % 12) in out_key_pcs:
                    off_key.append({"t": round(n["t"], 2), "dur": round(n["dur"], 2), "midi": n["midi"]})
                if pid in ("solo", "riff") and n.get("art") != "riff" and 0 < i < len(notes) - 1 and n["dur"] <= 0.20:
                    p, q = notes[i - 1], notes[i + 1]
                    if p["midi"] is not None and q["midi"] is not None:
                        if (n["t"] - (p["t"] + p["dur"]) < 0.35 and q["t"] - (n["t"] + n["dur"]) < 0.35 and
                                abs(n["midi"] - p["midi"]) >= 12 and abs(n["midi"] - q["midi"]) >= 12):
                            octave_spikes.append({"t": round(n["t"], 2), "dur": round(n["dur"], 2), "midi": n["midi"]})

        # Silent-stem / lead-bleed check
        sig = stem_sigs[pid]
        for n in notes:
            if pid in ("ten", "alto", "sop"):
                a = max(0, int(n["t"] * sr_v))
                b = min(len(vM_22k), int((n["t"] + max(n["dur"], 0.05)) * sr_v))
                rm = float(np.sqrt(np.mean(vM_22k[a:b] ** 2))) if b > a else 0.0
                rs = float(np.sqrt(np.mean(vS_22k[a:b] ** 2))) if b > a else 0.0
                if n["t"] < 63.2:
                    if max(rm, rs) < 0.010:
                        silent_stem.append({"t": round(n["t"], 2), "vM": round(rm, 4), "vS": round(rs, 4)})
                else:
                    # After 63.2s, backing valves must have real stereo side energy (not center lead bleed)
                    if rs < 0.020 or (rs / (rm + 1e-6)) < 0.24:
                        silent_stem.append({"t": round(n["t"], 2), "vM": round(rm, 4), "vS": round(rs, 4), "ratio": round(rs / (rm + 1e-6), 2)})
            else:
                a = max(0, int(n["t"] * sr_stem[pid]))
                b = min(len(sig), int((n["t"] + max(n["dur"], 0.05)) * sr_stem[pid]))
                rm = float(np.sqrt(np.mean(sig[a:b] ** 2))) if b > a else 0.0
                if rm < 0.008:
                    silent_stem.append({"t": round(n["t"], 2), "rms": round(rm, 5)})
            if n["dur"] > 2.0:
                ok_sust, info = is_real_stem_sustain(sig, sr_stem[pid], n["t"], n["dur"])
                if not ok_sust:
                    overlong.append({"t": round(n["t"], 2), "dur": round(n["dur"], 2), "midi": n["midi"], **info})

        res[pid] = {
            "isolated_blips": len(isolated),
            "off_key_notes": len(off_key),
            "octave_spikes": len(octave_spikes),
            "silent_or_bleed": len(silent_stem),
            "overlong_notes": len(overlong),
            "examples": {
                "isolated": isolated[:8],
                "off_key": off_key[:8],
                "octave_spikes": octave_spikes[:8],
                "silent_or_bleed": silent_stem[:8],
                "overlong": overlong[:8],
            },
        }
    return res


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("stems", type=Path)
    ap.add_argument("work", type=Path)
    ap.add_argument("song_dir", type=Path, nargs="?",
                    default=Path(__file__).resolve().parents[1] / "songs/thunderstruck")
    ap.add_argument("--json", type=Path)
    ap.add_argument("--dry-dir", type=Path, help="Optional directory of dry .f32 renders to scan for synth artefacts.")
    args = ap.parse_args()

    parts_dir = args.song_dir / "parts"
    report = {}

    # ------------------------------------------------------------------ 1. DRUMS
    drm_24k = load_48k_resamp(args.stems / "drums.wav", 24000)
    drm_env = librosa.onset.onset_strength(y=drm_24k, sr=24000, hop_length=240, n_fft=1024)
    drm_ref_all = librosa.onset.onset_detect(onset_envelope=drm_env, sr=24000, hop_length=240, units="time", backtrack=False)
    bd_notes = load_notes(parts_dir / "bd.json")
    sn_notes = load_notes(parts_dir / "snare.json")
    cy_notes = load_notes(parts_dir / "cym.json")
    kit_est = np.array(sorted({round(n["t"], 3) for n in bd_notes + sn_notes + cy_notes}))

    bd_ref = band_onsets(drm_24k, 24000, 35, 130, hop=240)
    sn_ref = band_onsets(drm_24k, 24000, 350, 2400, hop=240)
    cy_ref = band_onsets(drm_24k, 24000, 5000, 11500, hop=240)

    bd_est = np.array([n["t"] for n in bd_notes])
    sn_est = np.array([n["t"] for n in sn_notes])
    cy_est = np.array([n["t"] for n in cy_notes])

    # Evaluate bd and snare after 28.8s (when kit kicks in)
    report["drums"] = {
        "kit_notes": len(bd_notes) + len(sn_notes) + len(cy_notes),
        "kit_ref_onsets": len(drm_ref_all),
        "kit_onset_f1_35ms": round(onset_f1(drm_ref_all, kit_est, tol=0.035) or 0, 3),
        "kit_onset_f1_70ms": round(onset_f1(drm_ref_all, kit_est, tol=0.070) or 0, 3),
        "bd": {"notes": len(bd_notes), "ref": len(bd_ref[bd_ref >= 28.8]),
               "f1_35ms": round(onset_f1(bd_ref[bd_ref >= 28.8], bd_est, tol=0.035) or 0, 3),
               "f1_70ms": round(onset_f1(bd_ref[bd_ref >= 28.8], bd_est, tol=0.070) or 0, 3)},
        "snare": {"notes": len(sn_notes), "ref": len(sn_ref[sn_ref >= 28.8]),
                  "f1_35ms": round(onset_f1(sn_ref[sn_ref >= 28.8], sn_est, tol=0.035) or 0, 3),
                  "f1_70ms": round(onset_f1(sn_ref[sn_ref >= 28.8], sn_est, tol=0.070) or 0, 3)},
        "cym": {"notes": len(cy_notes), "ref": len(cy_ref),
                "f1_35ms": round(onset_f1(cy_ref, cy_est, tol=0.035) or 0, 3),
                "f1_70ms": round(onset_f1(cy_ref, cy_est, tol=0.070) or 0, 3)},
    }

    # ------------------------------------------------------------------ 2. BASS
    cb_notes = load_notes(parts_dir / "cb.json")
    cqt_bass, _ = stem_cqt(str(args.stems / "bass.wav"))
    nF_b = cqt_bass.shape[1]
    t_cqt_b = np.arange(nF_b) * STEP_CQT
    bass_band = cqt_bass[28 - FMIN_MIDI:56 - FMIN_MIDI]
    b_max = bass_band.max(axis=0)
    b_elig = b_max >= np.percentile(b_max[b_max > 0], 35)
    b_target = bass_band.argmax(axis=0) + 28
    b_pitch_1st, b_nfr = score_pitch_framewise(cb_notes, t_cqt_b, b_target, b_elig, tol=1.0)
    b_pitch_pc, _ = score_pitch_framewise(cb_notes, t_cqt_b, b_target, b_elig, tol=1.0, oct_fold=True)

    # Independent harmonic FFT cents check on bass.wav (like Flush)
    bass_12k = load_48k_resamp(args.stems / "bass.wav", 12000)
    cents_errs = []
    for n in cb_notes:
        a = int((n["t"] + 0.025) * 12000)
        b = int((n["t"] + min(n["dur"], 0.25) - 0.01) * 12000)
        if b - a < 512 or b >= len(bass_12k):
            continue
        seg = bass_12k[a:b]
        nfft = 16384
        spec = np.abs(fft.rfft(seg * signal.windows.hann(len(seg)), nfft))
        f0 = 440.0 * 2.0 ** ((n["midi"] - 69.0) / 12.0)
        # Search ±1.5 semitones around fundamental + 2nd harmonic
        cand_f = f0 * 2.0 ** (np.linspace(-1.5, 1.5, 61) / 12.0)
        sc = []
        for cf in cand_f:
            k1 = int(round(cf * nfft / 12000))
            k2 = int(round(2 * cf * nfft / 12000))
            sc.append(spec[k1] + 0.7 * spec[k2])
        best_f = cand_f[int(np.argmax(sc))]
        cents_errs.append(abs(1200.0 * np.log2(best_f / f0)))

    b_ref_on = band_onsets(bass_12k, 12000, 35, 350, hop=128)
    b_ref_on = b_ref_on[b_ref_on >= 36.0]
    b_est_on = np.array([n["t"] for n in cb_notes])
    report["cb"] = {
        "notes": len(cb_notes),
        "pitch_within_1st": round(b_pitch_1st or 0, 3),
        "pitch_within_1st_oct": round(b_pitch_pc or 0, 3),
        "eligible_frames": b_nfr,
        "median_abs_cents": round(float(np.median(cents_errs)), 1) if cents_errs else None,
        "within_half_st_fft": round(float(np.mean(np.array(cents_errs) <= 50.0)), 3) if cents_errs else None,
        "onset_f1_70ms": round(onset_f1(b_ref_on, b_est_on, tol=0.070) or 0, 3),
        "ref_onsets": len(b_ref_on),
        **cqt_metrics(cb_notes, cqt_bass, 28, 55),
    }

    # ------------------------------------------------------------------ 3. GUITARS
    riff_notes = load_notes(parts_dir / "riff.json")
    rhy_notes = load_notes(parts_dir / "rhythm.json")
    solo_notes = load_notes(parts_dir / "solo.json")
    cqt_gtr, _ = stem_cqt(str(args.stems / "guitars.wav"))
    nF_g = cqt_gtr.shape[1]
    t_cqt_g = np.arange(nF_g) * STEP_CQT

    # Load stereo guitars for clean channel-specific evaluation of riff (gR) and rhythm (gL)
    gL_22k, gR_22k = load_48k_resamp(args.stems / "guitars.wav", SR_CQT, stereo=True)
    gR_clean = signal.sosfiltfilt(signal.butter(3, 215, fs=SR_CQT, btype="high", output="sos"),
                                  gR_22k - 0.32 * gL_22k).astype(np.float32)
    C_gR = np.abs(librosa.cqt(gR_clean, sr=SR_CQT, hop_length=HOP_CQT,
                              fmin=librosa.midi_to_hz(FMIN_MIDI), n_bins=84, bins_per_octave=12))
    # Riff guitar evaluation:
    # A. On hammer-on riff notes (art=="riff") vs gR_clean in MIDI 59..72!
    riff_ho = [n for n in riff_notes if n.get("art") == "riff"]
    ho_mask = mask_from_notes(riff_ho, t_cqt_g, pad=0.0)
    riff_band = C_gR[59 - FMIN_MIDI:73 - FMIN_MIDI]
    r_target = riff_band.argmax(axis=0) + 59
    r_elig = ho_mask & (riff_band.max(axis=0) >= np.percentile(riff_band.max(axis=0)[ho_mask], 15))
    ho_pitch_1st, ho_nfr = score_pitch_framewise(riff_ho, t_cqt_g, r_target, r_elig, tol=1.0)
    ho_pitch_pc, _ = score_pitch_framewise(riff_ho, t_cqt_g, r_target, r_elig, tol=1.0, oct_fold=True)

    # Also harmonic-comb fundamental pitch check on gR_clean (avoids B3->B4 2nd-harmonic bias on open B string)
    analysis = np.load(args.work / "thunder-analysis.npz")
    r_sal = analysis["riff_sal"]
    r_ax = analysis["riff_notes"]
    r_hop = float(analysis["hop"])
    r_t = np.arange(len(r_sal)) * r_hop
    b0_idx = int(59 - r_ax[0])
    r_comb_tgt = r_sal[:, b0_idx:b0_idx + 13].argmax(axis=1) + 59
    # Check inner steady part of each riff note (t+15ms .. min(t+dur, next_t)-5ms)
    # so legato crossfade overlap (+6ms) does not include the next note's onset transient.
    ho_inner = np.zeros(len(r_t), bool)
    for i_ho, n in enumerate(riff_ho):
        nxt_t = riff_ho[i_ho + 1]["t"] if i_ho + 1 < len(riff_ho) else (n["t"] + n["dur"])
        end_t = min(n["t"] + n["dur"], nxt_t) - 0.005
        if end_t > n["t"] + 0.015:
            ho_inner |= (r_t >= n["t"] + 0.015) & (r_t < end_t)
    ho_comb_elig = ho_inner & (r_sal[:, b0_idx:b0_idx + 13].max(axis=1) > 0)
    ho_comb_1st, ho_comb_nfr = score_pitch_framewise(riff_ho, r_t, r_comb_tgt, ho_comb_elig, tol=1.0)
    # Intro-only (0..50.9s) pure solo guitar riff pitch check
    ho_intro_1st, ho_intro_nfr = score_pitch_framewise(riff_ho, r_t, r_comb_tgt, ho_comb_elig & (r_t < 50.9), tol=1.0)

    # Also measure ALL riff notes against full-band gR_clean (MIDI 52..79)
    all_riff_mask = mask_from_notes(riff_notes, t_cqt_g, pad=0.0)
    r_all_band = C_gR[52 - FMIN_MIDI:80 - FMIN_MIDI]
    r_all_target = r_all_band.argmax(axis=0) + 52
    r_all_elig = all_riff_mask & (r_all_band.max(axis=0) >= np.percentile(r_all_band.max(axis=0)[all_riff_mask], 15))
    riff_all_1st, riff_all_nfr = score_pitch_framewise(riff_notes, t_cqt_g, r_all_target, r_all_elig, tol=1.0)

    # Riff onset F1 vs gR_clean onsets inside riff regions (and intro 0..50.9s pure riff!)
    gR_env = librosa.onset.onset_strength(y=gR_clean, sr=SR_CQT, hop_length=256, n_fft=1024)
    gR_on = librosa.onset.onset_detect(onset_envelope=gR_env, sr=SR_CQT, hop_length=256, units="time", backtrack=False)
    riff_est_on = np.array([n["t"] for n in riff_notes])
    ho_est_on = np.array([n["t"] for n in riff_ho])
    gR_on_ho = filter_onsets_by_mask(gR_on, t_cqt_g, mask_from_notes(riff_ho, t_cqt_g, pad=0.08), STEP_CQT)
    gR_on_all = filter_onsets_by_mask(gR_on, t_cqt_g, mask_from_notes(riff_notes, t_cqt_g, pad=0.08), STEP_CQT)
    intro_ref = gR_on[gR_on < 50.8]
    intro_est = riff_est_on[riff_est_on < 50.8]

    report["riff"] = {
        "notes": len(riff_notes),
        "hammer_on_notes": len(riff_ho),
        "hammer_on_pitch_1st_comb": round(ho_comb_1st or 0, 3),
        "intro_riff_pitch_1st_comb": round(ho_intro_1st or 0, 3),
        "hammer_on_pitch_1st_cqt": round(ho_pitch_1st or 0, 3),
        "hammer_on_pitch_pc_cqt": round(ho_pitch_pc or 0, 3),
        "hammer_on_frames": ho_comb_nfr,
        "all_riff_pitch_1st_cqt": round(riff_all_1st or 0, 3),
        "intro_onset_f1_70ms": round(onset_f1(intro_ref, intro_est, tol=0.070) or 0, 3),
        "intro_onset_f1_35ms": round(onset_f1(intro_ref, intro_est, tol=0.035) or 0, 3),
        "hammer_on_onset_f1_70ms": round(onset_f1(gR_on_ho, ho_est_on, tol=0.070) or 0, 3),
        "all_riff_onset_f1_70ms": round(onset_f1(gR_on_all, riff_est_on, tol=0.070) or 0, 3),
        **cqt_metrics(riff_notes, C_gR, 52, 79, region_mask=all_riff_mask),
    }

    # Rhythm guitar evaluation against gL + guitars.wav (>= 50.8s)
    rhy_mask = mask_from_notes(rhy_notes, t_cqt_g, pad=0.0)
    rhy_band = cqt_gtr[40 - FMIN_MIDI:69 - FMIN_MIDI]
    rhy_target = rhy_band.argmax(axis=0) + 40
    rhy_elig = rhy_mask & (rhy_band.max(axis=0) >= np.percentile(rhy_band.max(axis=0)[rhy_mask], 15))
    rhy_pitch_1st, rhy_nfr = score_pitch_framewise(rhy_notes, t_cqt_g, rhy_target, rhy_elig, tol=1.0)
    rhy_pitch_pc, _ = score_pitch_framewise(rhy_notes, t_cqt_g, rhy_target, rhy_elig, tol=1.0, oct_fold=True)
    gL_on = band_onsets(gL_22k, SR_CQT, 70, 2200, hop=256)
    gL_on_rhy = gL_on[gL_on >= 50.7]
    rhy_est_on = np.array(sorted({round(n["t"], 3) for n in rhy_notes}))
    report["rhythm"] = {
        "notes": len(rhy_notes),
        "chord_hits": len(rhy_est_on),
        "pitch_within_1st": round(rhy_pitch_1st or 0, 3),
        "pitch_within_1st_oct": round(rhy_pitch_pc or 0, 3),
        "eligible_frames": rhy_nfr,
        "onset_f1_70ms": round(onset_f1(gL_on_rhy, rhy_est_on, tol=0.070) or 0, 3),
        "ref_onsets": len(gL_on_rhy),
        **cqt_metrics(rhy_notes, cqt_gtr, 40, 68, region_mask=rhy_mask),
    }

    # Solo guitar evaluation against high-register guitars.wav inside solo windows
    solo_mask = mask_from_notes(solo_notes, t_cqt_g, pad=0.0)
    solo_band = cqt_gtr[62 - FMIN_MIDI:89 - FMIN_MIDI]
    solo_target = solo_band.argmax(axis=0) + 62
    solo_elig = solo_mask & (solo_band.max(axis=0) >= np.percentile(solo_band.max(axis=0)[solo_mask], 15)) if np.any(solo_mask) else np.zeros(nF_g, bool)
    solo_pitch_1st, solo_nfr = score_pitch_framewise(solo_notes, t_cqt_g, solo_target, solo_elig, tol=1.0)
    solo_pitch_pc, _ = score_pitch_framewise(solo_notes, t_cqt_g, solo_target, solo_elig, tol=1.0, oct_fold=True)
    gM_hi = band_onsets(0.5 * (gL_22k + gR_22k), SR_CQT, 350, 4500, hop=256)
    solo_reg = ((t_cqt_g >= 190.2) & (t_cqt_g <= 208.2)) | ((t_cqt_g >= 280.0) & (t_cqt_g <= 290.2))
    gM_on_solo = filter_onsets_by_mask(gM_hi, t_cqt_g, solo_reg, STEP_CQT)
    solo_est_on = np.array([n["t"] for n in solo_notes])
    report["solo"] = {
        "notes": len(solo_notes),
        "pitch_within_1st": round(solo_pitch_1st or 0, 3),
        "pitch_within_1st_oct": round(solo_pitch_pc or 0, 3),
        "eligible_frames": solo_nfr,
        "onset_f1_70ms": round(onset_f1(gM_on_solo, solo_est_on, tol=0.070) or 0, 3),
        "ref_onsets": len(gM_on_solo),
        **cqt_metrics(solo_notes, cqt_gtr, 59, 91, region_mask=solo_reg),
    }

    # Combined guitars check
    all_gtr_notes = riff_notes + rhy_notes + solo_notes
    gtr_on_all = librosa.onset.onset_detect(
        onset_envelope=librosa.onset.onset_strength(y=0.5 * (gL_22k + gR_22k), sr=SR_CQT, hop_length=256),
        sr=SR_CQT, hop_length=256, units="time", backtrack=False
    )
    all_gtr_on = np.array(sorted({round(n["t"], 3) for n in all_gtr_notes}))
    report["guitars_combined"] = {
        "notes": len(all_gtr_notes),
        "onset_f1_70ms": round(onset_f1(gtr_on_all, all_gtr_on, tol=0.070) or 0, 3),
        **cqt_metrics(all_gtr_notes, cqt_gtr, 40, 88),
    }

    # ------------------------------------------------------------------ 4. BACKING VOCALS
    ten_notes = load_notes(parts_dir / "ten.json")
    alto_notes = load_notes(parts_dir / "alto.json")
    sop_notes = load_notes(parts_dir / "sop.json")
    all_vox = ten_notes + alto_notes + sop_notes
    vL_22k, vR_22k = load_48k_resamp(args.stems / "vocals.wav", SR_CQT, stereo=True)
    vS_22k = 0.5 * (vL_22k - vR_22k)
    cqt_vox, _ = stem_cqt(str(args.stems / "vocals.wav"))
    nF_v = cqt_vox.shape[1]
    t_cqt_v = np.arange(nF_v) * STEP_CQT
    vox_mask = mask_from_notes(all_vox, t_cqt_v, pad=0.0)

    # Combine vM onsets in intro (<64.5s, pure backing) and vS onsets in rest of song (>=64.5s)
    vM_22k = 0.5 * (vL_22k + vR_22k)
    vM_env = librosa.onset.onset_strength(y=vM_22k, sr=SR_CQT, hop_length=256, n_fft=1024)
    vM_on = librosa.onset.onset_detect(onset_envelope=vM_env, sr=SR_CQT, hop_length=256, units="time", backtrack=False)
    vS_env = librosa.onset.onset_strength(y=vS_22k, sr=SR_CQT, hop_length=256, n_fft=1024)
    vS_on = librosa.onset.onset_detect(onset_envelope=vS_env, sr=SR_CQT, hop_length=256, units="time", backtrack=False)
    vox_ref_comb = np.sort(np.concatenate([vM_on[vM_on < 64.5], vS_on[vS_on >= 64.5]]))
    vS_on_reg = filter_onsets_by_mask(vox_ref_comb, t_cqt_v, mask_from_notes(all_vox, t_cqt_v, pad=0.08), STEP_CQT)
    vox_est_on = np.array(sorted({round(n["t"], 3) for n in all_vox}))

    vox_band = cqt_vox[45 - FMIN_MIDI:87 - FMIN_MIDI]
    v_target = vox_band.argmax(axis=0) + 45
    v_elig = vox_mask & (vox_band.max(axis=0) >= np.percentile(vox_band.max(axis=0)[vox_mask], 15)) if np.any(vox_mask) else np.zeros(nF_v, bool)
    v_pitch_1st, v_nfr = score_pitch_framewise(all_vox, t_cqt_v, v_target, v_elig, tol=1.0)
    v_pitch_pc, _ = score_pitch_framewise(all_vox, t_cqt_v, v_target, v_elig, tol=1.0, oct_fold=True)
    report["backing_vocals"] = {
        "notes": {"ten": len(ten_notes), "alto": len(alto_notes), "sop": len(sop_notes), "total": len(all_vox)},
        "pitch_within_1st": round(v_pitch_1st or 0, 3),
        "pitch_within_1st_oct": round(v_pitch_pc or 0, 3),
        "eligible_frames": v_nfr,
        "onset_f1_70ms": round(onset_f1(vS_on_reg, vox_est_on, tol=0.070) or 0, 3),
        "ref_onsets": len(vS_on_reg),
        **cqt_metrics(all_vox, cqt_vox, 45, 86, region_mask=vox_mask),
    }

    # ------------------------------------------------------------------ 5. STRAY-NOTE & BLEED CHECK
    parts_map = {
        "bd": bd_notes, "snare": sn_notes, "cym": cy_notes,
        "cb": cb_notes, "riff": riff_notes, "rhythm": rhy_notes, "solo": solo_notes,
        "ten": ten_notes, "alto": alto_notes, "sop": sop_notes,
    }
    stem_sigs = {
        "bd": drm_24k, "snare": drm_24k, "cym": drm_24k,
        "cb": bass_12k, "riff": gR_22k, "rhythm": gL_22k, "solo": 0.5 * (gL_22k + gR_22k),
        "ten": vS_22k, "alto": vS_22k, "sop": vS_22k,
    }
    sr_stem = {
        "bd": 24000, "snare": 24000, "cym": 24000,
        "cb": 12000, "riff": SR_CQT, "rhythm": SR_CQT, "solo": SR_CQT,
        "ten": SR_CQT, "alto": SR_CQT, "sop": SR_CQT,
    }
    report["strays"] = check_strays(parts_map, stem_sigs, sr_stem, vM_22k, vS_22k, SR_CQT)
    overlong_total = sum(v["overlong_notes"] for v in report["strays"].values())
    report["overlong_fail"] = overlong_total > 0

    if args.dry_dir and args.dry_dir.exists():
        dry_art = {}
        sr_dry = 44100
        for pid, notes in parts_map.items():
            fp = args.dry_dir / f"{pid}.f32"
            if not fp.exists():
                continue
            x = np.fromfile(fp, dtype=np.float32)
            if pid in ("bd", "snare", "cym"):
                specs = []
                for n in notes[:60]:
                    a = int(n["t"] * sr_dry)
                    if a + 4096 <= len(x):
                        specs.append(np.abs(fft.rfft(x[a:a + 4096] * np.hanning(4096))) ** 2)
                if specs:
                    sp = np.mean(specs, axis=0)
                    fr = fft.rfftfreq(4096, 1.0 / sr_dry)
                    tot = float(sp.sum()) + 1e-12
                    dry_art[pid] = {
                        "low_30_200_frac": round(float(sp[(fr >= 30) & (fr < 200)].sum() / tot), 3),
                        "hi_2k_16k_frac": round(float(sp[(fr >= 2000) & (fr < 16000)].sum() / tot), 3),
                        "peak_hz": round(float(fr[int(np.argmax(sp))]), 1),
                    }
            else:
                w3k_n = pew_n = rogue_n = 0
                for n in notes:
                    if n["midi"] is None or n["dur"] < 0.055:
                        continue
                    a = int((n["t"] + min(0.015, n["dur"] * 0.2)) * sr_dry)
                    b = int((n["t"] + n["dur"] * 0.88) * sr_dry)
                    if b - a < 512 or b >= len(x):
                        continue
                    seg = x[a:b]
                    sp = np.abs(fft.rfft(seg * np.hanning(len(seg)), 8192)) ** 2
                    fr = fft.rfftfreq(8192, 1.0 / sr_dry)
                    tot = float(sp[(fr >= 40) & (fr <= 12000)].sum()) + 1e-12
                    t_mid = n["t"] + 0.5 * n["dur"]
                    f0s = [440.0 * 2.0 ** ((o["midi"] - 69.0) / 12.0) for o in notes
                           if o["midi"] is not None and o["t"] - 0.01 <= t_mid <= o["t"] + o["dur"] + 0.01]
                    hmask = np.zeros(len(fr), dtype=bool)
                    for f0 in (f0s or [440.0 * 2.0 ** ((n["midi"] - 69.0) / 12.0)]):
                        for k in range(1, 12):
                            fk = k * f0
                            if fk > 12000:
                                break
                            bw = max(18.0, 0.055 * fk)
                            hmask |= (fr >= fk - bw) & (fr <= fk + bw)
                    nh = sp * (~hmask)
                    if float(nh[(fr >= 2400) & (fr <= 3600)].sum() / tot) > 0.12:
                        w3k_n += 1
                    if (float(nh[(fr >= 170) & (fr <= 210)].sum() / tot) > 0.08 or
                            float(nh[(fr >= 1070) & (fr <= 1230)].sum() / tot) > 0.08):
                        pew_n += 1
                    if len(f0s) == 1:
                        pk_f = float(fr[int(np.argmax(nh))])
                        if float(nh[(fr >= pk_f - 40) & (fr <= pk_f + 40)].sum() / tot) > 0.15:
                            rogue_n += 1
                dry_art[pid] = {"whistle_3k": w3k_n, "pew_partial": pew_n, "rogue_tone": rogue_n}
        report["dry_artefacts"] = dry_art

    print(json.dumps(report, indent=2))
    if args.json:
        args.json.write_text(json.dumps(report, indent=2) + "\n")
    if report["overlong_fail"]:
        bad = {k: v["examples"]["overlong"] for k, v in report["strays"].items() if v["overlong_notes"] > 0}
        print(f"FAIL: over-long notes (>2.0s without genuine stem sustain) found: {bad}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
