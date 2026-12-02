#!/usr/bin/env python3
"""Build the Thunderstruck band score (10 parts) from private stem analysis and beat-grid.json.

Usage:
  python orchestra/tools/arrange-thunder.py WORK_DIR [SONG_DIR]
"""
import argparse
import json
from pathlib import Path

import numpy as np
from scipy import ndimage, signal

# Published B-string riff templates (standard tuning, open B3 = MIDI 59).
# Source: Ultimate Guitar / GuitarClub.io / Scribd standard Thunderstruck transcriptions,
# verified note-for-note against guitars.wav right channel.
RIFF_TEMPLATES = {
    "A1": [4, 0, 7, 0, 4, 0, 7, 0, 4, 0, 7, 0, 4, 0, 7, 0],
    "A2": [5, 0, 8, 0, 5, 0, 8, 0, 5, 0, 8, 0, 5, 0, 8, 0],
    "B1": [12, 0, 10, 0, 9, 0, 10, 0, 9, 0, 7, 0, 9, 0, 5, 0],
    "B2": [7, 0, 4, 0, 5, 0, 4, 0, 5, 0, 4, 0, 5, 0, 4, 0],
}

# AC/DC rhythm power-chord dictionary (root MIDI -> 3-string rock power-chord voicing MIDIs: root + 5th + octave)
CHORD_VOICINGS = {
    "B5":  (47, [47, 54, 59]),   # B2 + F#3 + B3
    "A5":  (45, [45, 52, 57]),   # A2 + E3 + A3
    "E5":  (40, [40, 47, 52]),   # E2 + B2 + E3
    "E5h": (52, [40, 47, 56]),   # Open E major ringing chord (E2 + B2 + G#3)
    "D5":  (50, [50, 57, 62]),   # D3 + A3 + D4
    "G5":  (43, [43, 50, 55]),   # G2 + D3 + G3
    "F#5": (42, [42, 49, 54]),   # F#2 + C#3 + F#3
    "C#5": (49, [49, 56, 61]),   # C#3 + G#3 + C#4
}


def write_json(path: Path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(content, indent=1, ensure_ascii=False) + "\n")


def event(t, dur, midi, vel, art=None):
    d = {
        "t": round(float(t), 4),
        "dur": round(float(dur), 4),
        "midi": None if midi is None else int(midi),
        "vel": round(float(np.clip(vel, 0.05, 1.0)), 3),
    }
    if art:
        d["art"] = art
    return d


def viterbi_ridge(notes, strengths, flux, hop, thr_pct=82, thr_mul=0.14,
                  rest_cost=1.25, stay_base=0.85, step_cost=0.14, max_step=2.8,
                  min_frames=5, reattack_ratio=1.35, reattack_dist=9, flux_pct=85):
    """Follow one monophonic harmonic ridge with explicit rest state and flux re-attacks."""
    T, K = strengths.shape
    active_max = strengths.max(axis=1)
    nz = active_max[active_max > 0]
    loudest = float(np.percentile(nz, thr_pct)) if len(nz) else 1.0
    floor = max(1e-4, loudest * thr_mul)
    emission = np.log(np.maximum(strengths, 1e-7) / floor)
    emission = np.column_stack((emission, np.zeros(T, dtype=np.float32)))

    dist = np.abs(notes[:, None] - notes[None, :])
    cost = np.full((K + 1, K + 1), rest_cost, dtype=np.float32)
    cost[:-1, :-1] = np.minimum(max_step, stay_base + step_cost * dist)
    np.fill_diagonal(cost, 0.0)

    path = np.empty((T, K + 1), dtype=np.int16)
    best = emission[0].copy()
    for i in range(1, T):
        tr = best[:, None] - cost
        path[i] = tr.argmax(axis=0)
        best = tr.max(axis=0) + emission[i]

    state = int(best.argmax())
    contour = np.empty(T, dtype=np.int16)
    for i in range(T - 1, -1, -1):
        contour[i] = state
        state = int(path[i, state]) if i else state
    contour = ndimage.median_filter(contour, size=3)

    boundaries = set(np.flatnonzero(np.diff(contour, prepend=-1)).tolist())
    if flux is not None and len(flux) == T:
        f_thr = float(np.percentile(flux, flux_pct)) * 0.72
        attacks, _ = signal.find_peaks(flux, distance=reattack_dist, prominence=max(1e-6, f_thr))
        for k in attacks:
            p = int(contour[k])
            if p >= K:
                continue
            if min((abs(k - j) for j in boundaries), default=100) < max(4, reattack_dist - 2):
                continue
            pre = float(strengths[max(0, k - 5):k, p].mean()) if k > 0 else 0.0
            post = float(strengths[k:min(T, k + 5), p].mean())
            if post > reattack_ratio * pre:
                boundaries.add(int(k))

    edges = sorted(boundaries) + [T]
    out = []
    for a, b in zip(edges, edges[1:]):
        p = int(contour[a])
        if p >= K or (b - a) < min_frames:
            continue
        mag = float(np.percentile(strengths[a:b, p], 75))
        vel = float(np.clip(0.42 + 0.48 * mag / (loudest + 1e-8), 0.35, 1.0))
        out.append(event(a * hop, (b - a) * hop, int(notes[p]), vel))
    return out


def arrange_drums(drum_data, duration):
    step = float(drum_data["step"])
    hits = drum_data["hits"]
    kit_dur = {"bd": 0.11, "snare": 0.085, "cym": 0.055}
    lead_comp = {"bd": 0.006, "snare": 0.005, "cym": 0.005}
    out = {"bd": [], "snare": [], "cym": []}
    for idx, member, energy in hits:
        t = max(0.0, idx * step - lead_comp[member])
        if t >= duration - 0.02:
            continue
        if member == "cym" and t < 28.8:
            vel = float(np.clip(energy, 0.20, 0.48))
        else:
            vel = float(np.clip(0.36 + 0.46 * energy, 0.30, 1.0))
        out[member].append(event(t, min(kit_dur[member], duration - t), None, vel))
    return out


def arrange_bass(data, beats, duration):
    """Transcribe driving rock bass (8th notes + held notes) from isolated bass.wav."""
    hop = float(data["hop"])
    notes = data["bass_notes"]      # MIDI 28..55
    sal = data["bass_sal"]          # (T, K)
    flux = data["bass_flux"]        # (T,)
    ac_midi, ac_conf, ac_rms = data["bass_ac"]
    T, K = sal.shape

    rms_ref = float(np.percentile(ac_rms[ac_rms > 0.01], 90)) if np.any(ac_rms > 0.01) else 0.15
    gate = ac_rms >= (rms_ref * 0.14)

    # Zero out salience where bass is silent (e.g. Intro Bars 1-20 before 36.4s)
    sal_gated = sal * gate[:, None]
    # Soft boost where autocorrelation confirms fundamental pitch within 0.6 semitones
    for k, m in enumerate(notes):
        agree = (ac_conf >= 0.72) & (np.abs(ac_midi - m) <= 0.65)
        sal_gated[agree, k] *= 1.35

    raw = viterbi_ridge(
        notes, sal_gated, flux, hop,
        thr_pct=85, thr_mul=0.16, rest_cost=1.45, stay_base=1.25, step_cost=0.18,
        min_frames=7, reattack_ratio=1.28, reattack_dist=18, flux_pct=82
    )

    # Split long same-pitch runs only on strong eighth-note flux attacks (prevents over-splitting steady sustains)
    flux_thr = float(np.percentile(flux[gate], 78)) if np.any(gate) else 0.01
    flux_peaks, _ = signal.find_peaks(flux, height=flux_thr, prominence=flux_thr * 0.55, distance=19)

    final = []
    for n in raw:
        a = int(round(n["t"] / hop))
        b = int(round((n["t"] + n["dur"]) / hop))
        if b - a >= 36:
            sub_peaks = [p for p in flux_peaks if a + 17 <= p <= b - 15]
            if not sub_peaks and b - a >= 46:
                vals, _ = signal.find_peaks(-ac_rms[a:b], distance=19, prominence=rms_ref * 0.09)
                sub_peaks = [a + int(v) for v in vals if 16 <= v <= (b - a) - 14]
            edges = [a] + sorted(sub_peaks) + [b]
            for l, r in zip(edges, edges[1:]):
                if r - l < 9:
                    continue
                vel = float(np.clip(0.45 + 0.48 * np.percentile(ac_rms[l:r], 85) / rms_ref, 0.42, 1.0))
                t0 = max(0.0, l * hop - 0.010)
                dur = min((r - l) * hop, duration - t0)
                final.append(event(t0, dur, n["midi"], vel))
        else:
            t0 = max(0.0, n["t"] - 0.010)
            dur = min(n["dur"], duration - t0)
            vel = float(np.clip(0.45 + 0.48 * np.percentile(ac_rms[a:max(a+1,b)], 85) / rms_ref, 0.42, 1.0))
            final.append(event(t0, dur, n["midi"], vel))

    # Avoid overlaps
    final.sort(key=lambda x: x["t"])
    for i in range(len(final) - 1):
        gap = final[i + 1]["t"] - final[i]["t"]
        if final[i]["dur"] > gap - 0.005:
            final[i]["dur"] = round(max(0.04, gap - 0.005), 4)
    return final


def arrange_riff_guitar(data, beats, downbeats, duration):
    """Dedicated bright, cutting riff guitar: hammer-on/pull-off riff + chorus/bridge upper riff hooks."""
    hop = float(data["hop"])
    notes_axis = data["riff_notes"]    # MIDI 52..79
    sal = data["riff_sal"]             # (T, K) from unmixed gR_clean (>215Hz)
    flux_5ms = data["gR_flux_5ms"]     # 5 ms onset flux of gR_hi
    env_5ms = data["gR_env_5ms"]       # 5 ms RMS envelope of gR_hi
    gR_rms = data["gR_rms"]
    T, K = sal.shape
    base_idx = int(59 - notes_axis[0])  # index of B3 (59) in notes_axis

    riff_notes = []
    riff_bars = set()

    # 0. Opening 16th-note open-B3 pickup before Bar 1 Beat 1 (measured at 0.470s)
    t_b0 = float(beats[0])
    t_pick = max(0.0, t_b0 - 0.25 * (float(beats[1]) - t_b0))
    # Snap pickup to flux peak near 0.47s
    p_lo, p_hi = int((t_pick - 0.03) / 0.005), int((t_pick + 0.04) / 0.005)
    p_best = p_lo + int(np.argmax(flux_5ms[p_lo:p_hi]))
    t_pick_snap = p_best * 0.005
    riff_notes.append(event(t_pick_snap, max(0.06, t_b0 - t_pick_snap - 0.005), 59, 0.78, art="riff"))

    # 1. Scan all bars for hammer-on/pull-off riff (A1, A2, B1, B2)
    env_ref = float(np.percentile(env_5ms[:int(94.0 / 0.005)], 90))
    for bar_i in range(len(downbeats) - 1):
        if bar_i * 4 + 4 >= len(beats):
            break
        # Never put hammer-on riff inside the main guitar solo (Bars 106-115)
        if 105 <= bar_i <= 114:
            continue

        # Build 16 sixteenth-note slots for this bar
        slots = []
        for bo in range(4):
            bi = bar_i * 4 + bo
            tb0, tb1 = float(beats[bi]), float(beats[bi + 1])
            for sub in range(4):
                t0 = tb0 + (sub / 4.0) * (tb1 - tb0)
                t1 = tb0 + ((sub + 1) / 4.0) * (tb1 - tb0)
                slots.append((t0, t1))

        # Measure per-slot salience vector on frets 0..12 (MIDI 59..71)
        slot_frets = []
        slot_vecs = []
        for t0, t1 in slots:
            fa = max(0, int(round((t0 + 0.015) / hop)))
            fb = min(T, max(fa + 1, int(round(t1 / hop))))
            vec = sal[fa:fb, base_idx:base_idx + 13].mean(axis=0)
            slot_vecs.append(vec)
            slot_frets.append(int(np.argmax(vec)))

        # Score against each published tab template
        best_name, best_score = None, 0.0
        for name, tmpl in RIFF_TEMPLATES.items():
            # Check exact match + octave-0/12 tolerance on beat-1 fret 12
            matches = 0
            for idx_s, (det, want) in enumerate(zip(slot_frets, tmpl)):
                if det == want or (want == 12 and det == 0 and idx_s == 0):
                    matches += 1
                else:
                    # Check if want is within 75% of max salience in that slot
                    v = slot_vecs[idx_s]
                    if v.max() > 0 and v[want] >= 0.72 * v.max():
                        matches += 0.75
            sc = matches / 16.0
            if sc > best_score:
                best_score = sc
                best_name = name

        # Confirm hammer-on riff bar: continuous Bars 1-52 (>=0.55), plus genuine later Riff B returns (Bars 61-62, 69-70)
        is_post_riff = (bar_i >= 52) and (best_name in ("B1", "B2")) and (best_score >= 0.72) and (bar_i in (60, 61, 68, 69))
        if (bar_i < 52 and best_score >= 0.55) or is_post_riff:
            riff_bars.add(bar_i)
            tmpl = RIFF_TEMPLATES[best_name]
            bar_events = []
            for idx_s, ((t0, t1), fret) in enumerate(zip(slots, tmpl)):
                # Angus's hammer-on/pull-off groove sits ~18ms after strict 16th grid on pull-offs (odd slots)
                t_center = t0 + (0.018 if (idx_s % 2 == 1) else 0.008)
                f_lo = max(0, int(round((t_center - 0.028) / 0.005)))
                f_hi = min(len(flux_5ms), int(round((t_center + 0.028) / 0.005)) + 1)
                if f_hi > f_lo and flux_5ms[f_lo:f_hi].max() > 0:
                    pk = f_lo + int(np.argmax(flux_5ms[f_lo:f_hi]))
                    if flux_5ms[pk] > 1.25 * flux_5ms[f_lo:f_hi].mean():
                        t_snap = pk * 0.005
                    else:
                        t_snap = t_center
                else:
                    t_snap = t_center

                # Pitch: follow template unless stem strongly overrides with a clear different pitch
                vec = slot_vecs[idx_s]
                det = slot_frets[idx_s]
                use_fret = fret
                if det != fret and not (fret == 12 and det == 0 and idx_s == 0):
                    if vec[det] > 3.0 * max(vec[fret], 1e-6) and abs(det - fret) >= 2:
                        if bar_i >= 28 and det in (0, 4, 5, 7, 8, 9, 10, 12):
                            use_fret = det

                midi = 59 + use_fret
                e_slot = float(env_5ms[max(0, int(t_snap / 0.005)):min(len(env_5ms), int(t1 / 0.005) + 1)].mean())
                vel = float(np.clip(0.58 + 0.36 * (e_slot / (env_ref + 1e-8)), 0.52, 0.98))
                if use_fret == 0:
                    vel = max(0.48, vel * 0.86)
                bar_events.append((t_snap, t1, midi, vel))

            for i_e, (ts, te, m, v) in enumerate(bar_events):
                # Fill smoothly up to the next snapped note so there are no unintended silent micro-gaps!
                nxt = bar_events[i_e + 1][0] if i_e + 1 < len(bar_events) else (te + 0.015)
                dur = max(0.055, min(0.165, nxt - ts - 0.002))
                riff_notes.append(event(ts, dur, m, v, art="riff"))

    # 2. Outside hammer-on riff bars (and outside Solo Bars 106-115 and Ending Solo Bars 157-162):
    # Track bright upper-register Angus hooks / main chord-riff top notes in gR_clean!
    mask_other = np.ones(T, dtype=bool)
    for bar_i in riff_bars:
        a = max(0, int(round(downbeats[bar_i] / hop)))
        b = min(T, int(round(downbeats[bar_i + 1] / hop)))
        mask_other[a:b] = False
    mask_other[:int(round(downbeats[52] / hop))] = False
    mask_other[int(round(189.5 / hop)):int(round(208.0 / hop))] = False
    mask_other[int(round(280.0 / hop)):] = False

    sal_other = sal.copy()
    sal_other[~mask_other, :] = 0.0
    hi_mask = (notes_axis >= 57) & (notes_axis <= 76)
    sal_other[:, ~hi_mask] = 0.0
    sal_other[gR_rms < 0.040, :] = 0.0

    other_hooks = viterbi_ridge(
        notes_axis, sal_other, data["riff_flux"], hop,
        thr_pct=86, thr_mul=0.26, rest_cost=1.55, stay_base=1.25, step_cost=0.16,
        min_frames=11, reattack_ratio=1.45, reattack_dist=16, flux_pct=86
    )
    for n in other_hooks:
        n["vel"] = round(min(0.92, n["vel"] * 0.92), 3)
        riff_notes.append(n)

    riff_notes.sort(key=lambda x: x["t"])
    # Ensure strictly non-overlapping monophonic riff line
    for i in range(len(riff_notes) - 1):
        gap = riff_notes[i + 1]["t"] - riff_notes[i]["t"]
        if riff_notes[i]["dur"] > gap - 0.004:
            riff_notes[i]["dur"] = round(max(0.035, gap - 0.004), 4)
    riff_notes = [n for n in riff_notes if n["t"] < duration - 0.02 and n["dur"] >= 0.035]
    return riff_notes, sorted(riff_bars)


def arrange_rhythm_guitar(data, beats, downbeats, duration):
    """Malcolm's driving power-chord rhythm guitar (B5, A5, E5, etc.) from gL + gM."""
    hop = float(data["hop"])
    notes_axis = data["rhy_notes"]  # MIDI 40..68
    sal_L = data["rhy_sal_L"]
    sal_M = data["rhy_sal_M"]
    flux_L = data["rhy_flux_L"]
    flux_M = data["rhy_flux_M"]
    gL_rms = data["gL_rms"]
    gM_rms = data["gM_rms"]
    T, K = sal_L.shape

    # Combined rhythm signal: prefer gL (Malcolm's hard-left channel!) when active, blended with gM
    sal = 0.72 * sal_L + 0.28 * sal_M
    flux = 0.70 * flux_L + 0.30 * flux_M
    rms = 0.70 * gL_rms + 0.30 * gM_rms

    # Rhythm guitar enters at Bar 29 (50.92s)
    start_t = float(downbeats[28]) - 0.05
    start_f = int(round(start_t / hop))
    rms_ref = float(np.percentile(rms[start_f:], 90))

    # Build chord templates over notes_axis (MIDI 40..68)
    chord_names = list(CHORD_VOICINGS.keys())
    templates = np.zeros((len(chord_names), K), dtype=np.float32)
    for ci, cname in enumerate(chord_names):
        root, voicing = CHORD_VOICINGS[cname]
        for m in voicing:
            if notes_axis[0] <= m <= notes_axis[-1]:
                templates[ci, m - notes_axis[0]] += 1.0
            if notes_axis[0] <= m + 12 <= notes_axis[-1]:
                templates[ci, m + 12 - notes_axis[0]] += 0.45
        templates[ci] /= (np.linalg.norm(templates[ci]) + 1e-8)

    # Frame-wise chord scores
    chord_scores = sal @ templates.T  # (T, C)
    # Gate silent intro (< 50.8s) and dramatic stops (like Bar 90 where rms < 0.032)
    active = (np.arange(T) >= start_f) & (rms >= 0.036)
    chord_scores[~active, :] = 0.0

    # Viterbi chord tracker (prevents rapid jitter between B5/A5/E5)
    C = len(chord_names)
    nz = chord_scores.max(axis=1)
    loud = float(np.percentile(nz[nz > 0], 82)) if np.any(nz > 0) else 1.0
    em = np.log(np.maximum(chord_scores, 1e-7) / max(1e-4, loud * 0.16))
    em = np.column_stack((em, np.zeros(T, dtype=np.float32)))
    cost = np.full((C + 1, C + 1), 2.2, dtype=np.float32)
    np.fill_diagonal(cost, 0.0)
    path = np.empty((T, C + 1), dtype=np.int16)
    best = em[0].copy()
    for i in range(1, T):
        tr = best[:, None] - cost
        path[i] = tr.argmax(axis=0)
        best = tr.max(axis=0) + em[i]
    st = int(best.argmax())
    seq = np.empty(T, dtype=np.int16)
    for i in range(T - 1, -1, -1):
        seq[i] = st
        st = int(path[i, st]) if i else st
    seq = ndimage.median_filter(seq, size=7)

    # Detect strum attacks from rhythm flux
    f_thr = float(np.percentile(flux[active], 76)) if np.any(active) else 0.01
    attacks, _ = signal.find_peaks(flux, height=f_thr, prominence=f_thr * 0.48, distance=17)
    boundaries = set(np.flatnonzero(np.diff(seq, prepend=-1)).tolist())
    for k in attacks:
        if seq[k] >= C:
            continue
        if min((abs(k - j) for j in boundaries), default=100) < 14:
            continue
        boundaries.add(int(k))

    edges = sorted(boundaries) + [T]
    rhythm_notes = []
    for a, b in zip(edges, edges[1:]):
        ci = int(seq[a])
        if ci >= C or (b - a) < 8:
            continue
        loc_rms = rms[a:b]
        pk_rms = float(loc_rms.max())
        if pk_rms < 0.036:
            continue
        above = np.flatnonzero(loc_rms >= max(0.025, pk_rms * 0.20))
        if len(above) == 0:
            continue
        b_eff = a + int(above[-1]) + 1
        t0 = max(0.0, a * hop - 0.008)
        dur = min((b_eff - a) * hop, duration - t0, 2.2)
        if dur < 0.065:
            continue
        vel = float(np.clip(0.42 + 0.44 * (pk_rms / (rms_ref + 1e-8)), 0.38, 0.92))
        cname = chord_names[ci]
        _, voicing = CHORD_VOICINGS[cname]
        # Emit crisp 3-note rock power chord (root + 5th + octave, balanced velocity so 3 notes don't clip)
        for vi, m in enumerate(voicing):
            v_scale = 0.78 if vi == 0 else (0.64 if vi == 1 else 0.58)
            rhythm_notes.append(event(t0, dur, m, vel * v_scale))

    rhythm_notes.sort(key=lambda x: (x["t"], x["midi"]))
    return rhythm_notes


def arrange_solo_guitar(data, downbeats, duration):
    """Angus Young's lead guitar solo (Bars 106-116, 189.5-208.0s) and finale lead flurry (280.0-290.5s)."""
    hop = float(data["hop"])
    notes_axis = data["solo_notes"]  # MIDI 59..91
    sal = data["solo_sal"].copy()
    flux = data["solo_flux"]
    T, K = sal.shape

    mask = np.zeros(T, dtype=bool)
    mask[int(round(190.2 / hop)):int(round(208.2 / hop))] = True
    mask[int(round(280.0 / hop)):int(round(290.2 / hop))] = True

    sal[~mask, :] = 0.0
    lo_ok = (notes_axis >= 62) & (notes_axis <= 88)
    sal[:, ~lo_ok] = 0.0

    # Smooth salience slightly (30ms) so vibrato & pick noise don't fragment singing lead notes
    sal = ndimage.uniform_filter1d(sal, size=3, axis=0)
    solo_notes = viterbi_ridge(
        notes_axis, sal, flux, hop,
        thr_pct=88, thr_mul=0.17, rest_cost=1.45, stay_base=1.35, step_cost=0.15, max_step=2.8,
        min_frames=8, reattack_ratio=1.45, reattack_dist=14, flux_pct=85
    )
    # Snap solo note starts to nearby solo_flux pick transients within ±35ms so attacks lock to Angus's picking!
    for idx_n, n in enumerate(solo_notes):
        fi = int(round(n["t"] / hop))
        lo_f, hi_f = max(0, fi - 4), min(len(flux), fi + 4)
        if hi_f > lo_f:
            pk = lo_f + int(np.argmax(flux[lo_f:hi_f]))
            if flux[pk] > 1.35 * flux[lo_f:hi_f].mean():
                t_new = pk * hop
                dt = t_new - n["t"]
                if abs(dt) <= 0.035:
                    n["t"] = round(t_new, 4)
                    n["dur"] = round(max(0.05, n["dur"] - dt), 4)
    solo_notes.sort(key=lambda x: x["t"])
    for i in range(len(solo_notes) - 1):
        gap = solo_notes[i + 1]["t"] - solo_notes[i]["t"]
        if solo_notes[i]["dur"] > gap - 0.005:
            solo_notes[i]["dur"] = round(max(0.045, gap - 0.005), 4)
    for n in solo_notes:
        n["dur"] = round(min(n["dur"], duration - n["t"]), 4)
        n["vel"] = round(min(1.0, n["vel"] * 1.05), 3)
        n["art"] = "solo"
    return solo_notes


def arrange_backing_vocals(data, beats, downbeats, duration):
    """Extract gang backing vocals ('Thunder!' chants and '(ah-ah, ah-ah-ah)' harmonies) into ten, alto, sop.

    Uses stereo side energy (vS) to isolate wide gang vocals from Brian Johnson's center-panned lead vocal.
    """
    hop = float(data["hop"])
    vox_notes = data["vox_notes"]   # MIDI 45..86
    sal_M = data["vox_sal_M"]
    sal_S = data["vox_sal_S"]
    vM_rms = data["vM_rms"]
    vS_rms = data["vS_rms"]
    vM_flux = data["vM_flux"]
    vS_flux = data["vS_flux"]
    T, K = sal_M.shape

    # Identify backing-only frames:
    # 1. Intro (7.5s .. 64.5s): NO lead vocal at all; everything in vocals.wav is backing chant/ah-ah!
    # 2. Rest of song (>= 64.5s): wide stereo backing where vS is strong AND S/M ratio is elevated!
    t_arr = np.arange(T) * hop
    ratio = vS_rms / (vM_rms + 1e-6)
    # Smooth ratio over 150ms to avoid transient spikes on lead vocal sibilants
    ratio_sm = ndimage.uniform_filter1d(ratio, size=15)
    vS_sm = ndimage.uniform_filter1d(vS_rms, size=11)

    is_intro_backing = (t_arr >= 8.0) & (t_arr < 64.5) & ((vM_rms >= 0.014) | (vS_rms >= 0.009))
    is_later_backing = (t_arr >= 64.5) & (vS_sm >= 0.022) & (ratio_sm >= 0.25)
    # Exclude main guitar solo region just in case
    backing_mask = (is_intro_backing | is_later_backing) & ~((t_arr >= 191.0) & (t_arr < 205.5))
    # Close tiny gaps (< 80ms) and remove tiny blips (< 70ms)
    backing_mask = ndimage.binary_closing(backing_mask, structure=np.ones(8))
    backing_mask = ndimage.binary_opening(backing_mask, structure=np.ones(7))

    # Build onset-segmented backing vocal syllables from vS_flux (+ vM_flux in intro)
    env = np.where(t_arr < 64.5, 0.55 * vM_rms + 0.45 * vS_rms, vS_rms)
    flux = np.where(t_arr < 64.5, 0.55 * vM_flux + 0.45 * vS_flux, vS_flux)
    env_ref = float(np.percentile(env[backing_mask], 90)) if np.any(backing_mask) else 0.05
    flux_thr = float(np.percentile(flux[backing_mask], 70)) if np.any(backing_mask) else 0.005

    # Combined salience (Side + Mid in intro, Side-heavy later so lead pitch doesn't leak in!)
    sal_comb = np.where(
        (t_arr < 64.5)[:, None],
        0.5 * sal_M + 0.5 * sal_S,
        0.85 * sal_S + 0.15 * sal_M
    )

    # Split backing_mask into contiguous islands, then sub-segment each island by syllable flux peaks
    edges = np.flatnonzero(np.diff(backing_mask.astype(np.int8), prepend=0, append=0))
    islands = list(zip(edges[0::2], edges[1::2]))

    # Three distinct vocal registers:
    # - sop: high "(ah-ah, ah-ah-ah)" falsetto & upper gang harmonic (MIDI 69..85)
    # - alto: mid backing voice (MIDI 57..74)
    # - ten: low gang "Thunder!" chant voice (MIDI 47..64)
    out = {"ten": [], "alto": [], "sop": []}
    # B minor / B major pentatonic + A/G# backing scale weights for clean musicality when shout is noisy
    # (keep actual stem peak whenever clear, gentle tie-breaker for raspy shouts)
    scale_pcs = {11, 1, 2, 3, 4, 6, 8, 9}  # B, C#, D, D#, E, F#, G#, A

    def pick_pitch(seg_sal, lo_m, hi_m, fallback):
        i0 = max(0, lo_m - int(vox_notes[0]))
        i1 = min(K, hi_m - int(vox_notes[0]) + 1)
        vec = seg_sal[:, i0:i1].mean(axis=0)
        if vec.max() <= 1e-6:
            return fallback
        # Slight 1.08x preference for in-key notes to stabilize noisy shouts without overriding real pitches
        w = np.array([1.08 if ((lo_m + j) % 12) in scale_pcs else 1.0 for j in range(len(vec))])
        return int(lo_m + int(np.argmax(vec * w)))

    for a, b in islands:
        if b - a < 12:
            continue
        # Detect clean syllable attacks (240ms min spacing: 'Thun-der!' and '(ah-ah, ah-ah-ah)')
        loc_flux = flux[a:b]
        pks, _ = signal.find_peaks(loc_flux, height=flux_thr * 1.45, prominence=flux_thr * 1.10, distance=24)
        cuts = [a] + [a + int(p) for p in pks if 18 <= p <= (b - a) - 14] + [b]

        for l, r in zip(cuts, cuts[1:]):
            if r - l < 10:
                continue
            t0 = max(0.0, l * hop - 0.010)
            dur = min((r - l) * hop, duration - t0, 1.2)
            loc_env = float(np.percentile(env[l:r], 85))
            vel_base = float(np.clip(0.38 + 0.50 * (loc_env / (env_ref + 1e-8)), 0.35, 0.95))

            seg_sal = sal_comb[l:r]
            # Check spectral balance: "Thunder!" shouts have strong low-mid energy & occur on beats 1-2 of odd bars (or Verse 1 bars 40,44,48,52)
            # "(ah-ah, ah-ah-ah)" has strong high energy (> 650 Hz, MIDI >= 75)
            p_sop = pick_pitch(seg_sal, 71, 84, 81)
            p_alto = pick_pitch(seg_sal, 59, 73, p_sop - 12)
            p_ten = pick_pitch(seg_sal, 47, 62, 59)

            # Determine if this phrase is pure "(ah-ah)" (Intro Bars 5-16 before 29.0s -> high falsetto sop + alto)
            # or full gang chant / "Thunder!" / Bridge / Outro (all 3 valves: ten + alto + sop!)
            t_mid = 0.5 * (t0 + t0 + dur)
            if t_mid < 29.0:
                # Quiet intro "(ah-ah, ah-ah-ah)": sop + alto (no heavy low tenor shout yet!)
                out["sop"].append(event(t0, dur, p_sop, vel_base * 0.92))
                out["alto"].append(event(t0, dur, p_alto, vel_base * 0.72))
            else:
                # Full gang "Thunder!" shouts, Bridge & Outro chants: all 3 valves!
                # Check if high band is active for sop
                hi_e = float(seg_sal[:, (vox_notes >= 74) & (vox_notes <= 85)].mean())
                lo_e = float(seg_sal[:, (vox_notes >= 47) & (vox_notes <= 64)].mean())
                out["ten"].append(event(t0, dur, p_ten, vel_base * 0.88))
                out["alto"].append(event(t0, dur, p_alto, vel_base * 0.85))
                if hi_e >= 0.35 * max(lo_e, 1e-6) or t_mid >= 207.0:
                    out["sop"].append(event(t0, dur, p_sop, vel_base * 0.80))

    # Avoid overlaps within each voice
    for vid in ("ten", "alto", "sop"):
        notes = sorted(out[vid], key=lambda x: x["t"])
        for i in range(len(notes) - 1):
            gap = notes[i + 1]["t"] - notes[i]["t"]
            if notes[i]["dur"] > gap - 0.005:
                notes[i]["dur"] = round(max(0.04, gap - 0.005), 4)
        out[vid] = notes
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("work", type=Path)
    ap.add_argument("song_dir", type=Path, nargs="?",
                    default=Path(__file__).resolve().parents[1] / "songs/thunderstruck")
    args = ap.parse_args()

    grid = json.loads((args.work / "beat-grid.json").read_text())
    beats = np.array(grid["beats"], dtype=np.float64)
    downbeats = np.array(grid["downbeats"], dtype=np.float64)
    duration = float(grid["duration"])

    data = np.load(args.work / "thunder-analysis.npz")
    drum_data = json.loads((args.work / "thunder-drums.json").read_text())
    roster = json.loads((args.song_dir / "data/roster.json").read_text())["members"]
    by_id = {m["id"]: m for m in roster}

    drum_parts = arrange_drums(drum_data, duration)
    bass_part = arrange_bass(data, beats, duration)
    riff_part, riff_bars = arrange_riff_guitar(data, beats, downbeats, duration)
    rhythm_part = arrange_rhythm_guitar(data, beats, downbeats, duration)
    solo_part = arrange_solo_guitar(data, downbeats, duration)
    vox_parts = arrange_backing_vocals(data, beats, downbeats, duration)

    all_parts = {
        "bd": (drum_parts["bd"], "Multi-band low-frequency flux peak detection on 24 kHz drums stem."),
        "snare": (drum_parts["snare"], "Multi-band mid-crack flux peak detection on 24 kHz drums stem."),
        "cym": (drum_parts["cym"], "High-band air flux detection (including quiet intro quarter-note pulse) on 24 kHz drums stem."),
        "cb": (bass_part, "Autocorrelation-guided harmonic comb Viterbi ridge with 8th-note flux re-attack splitting on bass stem."),
        "riff": (riff_part, "Published B-string hammer-on/pull-off tab templates aligned to tracked beat grid and stem-verified on stereo-unmixed right guitar channel, plus upper-register chord-riff hooks."),
        "rhythm": (rhythm_part, "Power-chord template Viterbi tracker with strum-flux onset segmentation on left/mid guitar channels."),
        "solo": (solo_part, "High-register monophonic harmonic-comb Viterbi ridge tracking the main guitar solo (Bars 106-116) and finale lead flurry (Bars 157-162)."),
        "ten": (vox_parts["ten"], "Low gang backing chant ('Thunder!' and backing choir) isolated via stereo side channel of vocals stem."),
        "alto": (vox_parts["alto"], "Mid gang backing harmony ('Thunder!' and '(ah-ah, ah-ah-ah)') isolated via stereo side channel of vocals stem."),
        "sop": (vox_parts["sop"], "High falsetto backing ('(ah-ah, ah-ah-ah)' and upper gang harmonic) isolated via stereo side channel of vocals stem."),
    }

    parts_dir = args.song_dir / "parts"
    parts_dir.mkdir(parents=True, exist_ok=True)
    for pid, (notes, method) in all_parts.items():
        write_json(parts_dir / f"{pid}.json", {
            "id": pid,
            "range": by_id[pid]["range"],
            "method": method,
            "notes": notes,
        })
        print(f"  {pid:8s}: {len(notes):4d} notes")
    print(f"Confirmed hammer-on riff bars ({len(riff_bars)}): {[b+1 for b in riff_bars[:12]]} ... {[b+1 for b in riff_bars[-6:]]}")


if __name__ == "__main__":
    main()
