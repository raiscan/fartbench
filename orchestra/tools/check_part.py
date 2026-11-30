#!/usr/bin/env python3
"""Shared yardstick for the fart orchestra transcription (agreed by the team; propose changes on team/BOARD.md).

Compares transcribed parts against the separated stems, window by window.

  check_part.py PART.json [PART.json ...] --stem STEM.wav [--window 8] [--json out.json]
  check_part.py --mix parts/*.json --stem mix.wav          # whole-orchestra check against the full mix

Per window it reports:
  chroma  cosine similarity (0..1) of the part's pitch-class content vs the stem, restricted to the
          parts' combined MIDI range (constant-Q, 1 bin per semitone). Higher = right notes.
  onsetF1 F1 of note onsets vs onsets detected in the same band of the stem (±70 ms). Higher = right rhythm.
  active  fraction of the window where the stem band is above -40 dB of its own peak; notes = fraction where
          the parts sound. A big gap between the two means missing or extra material.
Percussion parts (range null) are scored on onsetF1 only, over the whole stem.
Use the ymt3 venv python (numpy, librosa, soundfile). Stems are cached as CQT .npz next to the stem.
"""
import argparse, json, os, sys
import numpy as np, librosa, soundfile as sf

SR, HOP = 22050, 512
FMIN_MIDI = 24

def load_parts(paths):
    parts = []
    for p in paths:
        j = json.load(open(p)); j["_path"] = p; parts.append(j)
    return parts

def stem_cqt(path):
    cache = path + ".cqt.npz"
    if os.path.exists(cache) and os.path.getmtime(cache) > os.path.getmtime(path):
        z = np.load(cache); return z["C"], z["onset_env"]
    y, _ = librosa.load(path, sr=SR, mono=True)
    C = np.abs(librosa.cqt(y, sr=SR, hop_length=HOP, fmin=librosa.midi_to_hz(FMIN_MIDI), n_bins=84, bins_per_octave=12))
    onset_env = librosa.onset.onset_strength(y=y, sr=SR, hop_length=HOP)
    np.savez_compressed(cache, C=C.astype(np.float32), onset_env=onset_env.astype(np.float32))
    return C, onset_env

def piano_roll(notes, n_frames):
    R = np.zeros((84, n_frames), np.float32)
    for n in notes:
        if n.get("midi") is None: continue
        a = int(n["t"] * SR / HOP); b = max(a + 1, int((n["t"] + n["dur"]) * SR / HOP))
        k = int(n["midi"]) - FMIN_MIDI
        for h, w in ((0, 1.0), (12, 0.5), (19, 0.33), (24, 0.25)):  # a few harmonics, like a real instrument
            if 0 <= k + h < 84: R[k + h, a:b] += w * n.get("vel", 0.8)
    return R

def chroma(M):
    c = np.zeros((12, M.shape[1]), np.float32)
    for k in range(M.shape[0]): c[(k + FMIN_MIDI) % 12] += M[k]
    return c

def onset_f1(ref, est, tol=0.07):
    ref = np.sort(ref); est = np.sort(est); used = np.zeros(len(ref), bool); hit = 0
    for e in est:
        i = np.searchsorted(ref, e)
        for j in (i - 1, i):
            if 0 <= j < len(ref) and not used[j] and abs(ref[j] - e) <= tol: used[j] = True; hit += 1; break
    if not len(ref) and not len(est): return None
    p = hit / max(1, len(est)); r = hit / max(1, len(ref))
    return 0.0 if p + r == 0 else 2 * p * r / (p + r)

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("parts", nargs="+"); ap.add_argument("--stem", required=True)
    ap.add_argument("--window", type=float, default=8.0); ap.add_argument("--json"); ap.add_argument("--mix", action="store_true")
    a = ap.parse_args()
    parts = load_parts(a.parts); C, onset_env = stem_cqt(a.stem); nF = C.shape[1]
    notes = [n for p in parts for n in p.get("notes", [])]
    ranges = [p.get("range") for p in parts if p.get("range")]
    perc = not ranges
    lo, hi = (min(r[0] for r in ranges), max(r[1] for r in ranges)) if ranges else (FMIN_MIDI, FMIN_MIDI + 83)
    band = np.zeros(84, bool); band[max(0, lo - FMIN_MIDI):min(84, hi - FMIN_MIDI + 1)] = True
    Cb = C * band[:, None]; R = piano_roll(notes, nF) * band[:, None]
    # band-limited onset envelope from the stem's CQT flux
    flux = np.maximum(0, np.diff(np.log1p(100 * Cb), axis=1)).sum(0); flux = np.concatenate([[0], flux])
    env = onset_env if perc else flux
    ref_on = librosa.onset.onset_detect(onset_envelope=env, sr=SR, hop_length=HOP, units="time", backtrack=False)
    est_on = np.array(sorted({round(n["t"], 3) for n in notes}))
    peak = np.percentile(Cb.sum(0), 99) + 1e-9
    wf = int(a.window * SR / HOP); rows = []
    for w0 in range(0, nF, wf):
        w1 = min(nF, w0 + wf); t0, t1 = w0 * HOP / SR, w1 * HOP / SR
        cs, cr = chroma(Cb[:, w0:w1]).sum(1), chroma(R[:, w0:w1]).sum(1)
        act = float(np.mean(Cb[:, w0:w1].sum(0) > peak * 0.01)); nact = float(np.mean(R[:, w0:w1].sum(0) > 0))
        ch = None if perc or cs.sum() == 0 or cr.sum() == 0 else float(cs @ cr / (np.linalg.norm(cs) * np.linalg.norm(cr)))
        f1 = onset_f1(ref_on[(ref_on >= t0) & (ref_on < t1)], est_on[(est_on >= t0) & (est_on < t1)])
        rows.append({"t0": round(t0, 1), "t1": round(t1, 1), "chroma": None if ch is None else round(ch, 3), "onsetF1": None if f1 is None else round(f1, 3), "active": round(act, 2), "notes": round(nact, 2)})
    def avg(k): xs = [r[k] for r in rows if r[k] is not None]; return round(float(np.mean(xs)), 3) if xs else None
    summary = {"parts": [p.get("id", p["_path"]) for p in parts], "stem": a.stem, "range": [lo, hi], "noteCount": len(notes),
               "chroma": avg("chroma"), "onsetF1": avg("onsetF1"),
               "missing": round(float(np.mean([max(0, r["active"] - r["notes"]) for r in rows])), 3),
               "extra": round(float(np.mean([max(0, r["notes"] - r["active"]) for r in rows])), 3)}
    print(json.dumps(summary))
    for r in rows: print(f"  {r['t0']:6.1f}-{r['t1']:6.1f}s chroma {r['chroma']}  onsetF1 {r['onsetF1']}  stem-active {r['active']}  notes {r['notes']}")
    if a.json: json.dump({"summary": summary, "windows": rows}, open(a.json, "w"), indent=1)

if __name__ == "__main__": main()
