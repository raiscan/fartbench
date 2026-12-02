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
# Song harmony is B5 / A5 / E5 / E (major) plus F#5 and G#5 in the "It's Alright" breakdown.
CHORD_VOICINGS = {
    "B5":  (47, [47, 54, 59]),   # B2 + F#3 + B3
    "A5":  (45, [45, 52, 57]),   # A2 + E3 + A3
    "E5":  (40, [40, 47, 52]),   # E2 + B2 + E3
    "E5h": (52, [40, 47, 56]),   # Open E major ringing chord (E2 + B2 + G#3)
    "F#5": (42, [42, 49, 54]),   # F#2 + C#3 + F#3
    "G#5": (44, [44, 51, 56]),   # G#2 + D#3 + G#3 (It's Alright breakdown)
}

# Song harmonic pitch-class palette (B major / B Mixolydian / E major / B minor pentatonic):
# B(11), C#(1), D(2), D#(3), E(4), F#(6), G#(8), A(9). Excludes out-of-key C(0), F(5), G(7), A#(10).
SONG_KEY_PCS = {11, 1, 2, 3, 4, 6, 8, 9}
VOX_HARMONY_PCS = {11, 1, 2, 4, 6, 8, 9}  # B, C#, D, E, F#, G#, A (clean rock backing harmony)


def suppress_upper_octaves(sal: np.ndarray, notes_axis: np.ndarray, ratio=0.45, damp=0.52):
    """Dampen 2nd-harmonic octave-flip bias when the fundamental an octave below is strong."""
    out = sal.copy()
    idx_map = {int(m): i for i, m in enumerate(notes_axis)}
    for i, m in enumerate(notes_axis):
        lo_i = idx_map.get(int(m) - 12)
        if lo_i is not None:
            strong_sub = sal[:, lo_i] >= ratio * np.maximum(sal[:, i], 1e-6)
            out[strong_sub, i] *= damp
    return out


def remove_octave_spikes(notes, max_dur=0.18, min_jump=10):
    """Snap or drop isolated brief octave-flip spikes jumping >= min_jump semitones out and back."""
    if len(notes) < 3:
        return notes
    cleaned = [dict(n) for n in notes]
    for i in range(1, len(cleaned) - 1):
        cur = cleaned[i]
        prv, nxt = cleaned[i - 1], cleaned[i + 1]
        if cur["midi"] is None or prv["midi"] is None or nxt["midi"] is None:
            continue
        if cur["dur"] > max_dur:
            continue
        if cur["t"] - (prv["t"] + prv["dur"]) > 0.35 or nxt["t"] - (cur["t"] + cur["dur"]) > 0.35:
            continue
        dj_prev = abs(cur["midi"] - prv["midi"])
        dj_next = abs(cur["midi"] - nxt["midi"])
        if dj_prev >= min_jump and dj_next >= min_jump and abs(prv["midi"] - nxt["midi"]) <= 5:
            # If cur is an octave flip of its neighbor, fold it back to the neighbor's register
            folded = cur["midi"] - 12 if cur["midi"] > prv["midi"] else cur["midi"] + 12
            if abs(folded - prv["midi"]) <= 5:
                cur["midi"] = int(folded)
            else:
                cur["midi"] = int(prv["midi"])
    return cleaned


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
            vel = float(np.clip(energy, 0.15, 0.34))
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

    # Clean brief (<=0.13s) ±1 st pick-transient pitch wobbles (e.g. B1 -> C2/A#1 -> B1)
    # and off-key C/F/A# blips while preserving real Chorus 2 D2->G1 turnarounds.
    final.sort(key=lambda x: x["t"])
    for i in range(len(final)):
        m = final[i]["midi"]
        if final[i]["dur"] <= 0.13 and (m % 12) in {0, 5, 10}:
            prv = final[i - 1]["midi"] if i > 0 and final[i]["t"] - (final[i - 1]["t"] + final[i - 1]["dur"]) < 0.25 else None
            nxt = final[i + 1]["midi"] if i + 1 < len(final) and final[i + 1]["t"] - (final[i]["t"] + final[i]["dur"]) < 0.25 else None
            if prv is not None and abs(m - prv) <= 2 and (prv % 12) not in {0, 5, 10}:
                final[i]["midi"] = prv
            elif nxt is not None and abs(m - nxt) <= 2 and (nxt % 12) not in {0, 5, 10}:
                final[i]["midi"] = nxt
    # Avoid overlaps
    for i in range(len(final) - 1):
        gap = final[i + 1]["t"] - final[i]["t"]
        if final[i]["dur"] > gap - 0.005:
            final[i]["dur"] = round(max(0.04, gap - 0.005), 4)
    return final


def arrange_riff_guitar(data, beats, downbeats, duration, rhythm_notes=None):
    """Dedicated bright, cutting riff guitar: hammer-on/pull-off riff + grid-aligned post-94s chord-riff hooks."""
    hop = float(data["hop"])
    notes_axis = data["riff_notes"]    # MIDI 52..79
    sal = data["riff_sal"]             # (T, K) from unmixed gR_clean (>215Hz)
    flux_5ms = data["gR_flux_5ms"]     # 5 ms onset flux of gR_hi
    env_5ms = data["gR_env_5ms"]       # 5 ms RMS envelope of gR_hi
    gL_rms = data["gL_rms"]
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
            # Under Malcolm's B5 rhythm guitar (Bars 29-52), frets 0 (B) and 7 (F#) bleed from gL;
            # weight distinctive non-B5 frets (4, 5, 8, 9, 10, 12) higher so bleed never confuses B2 with A1/B1!
            matches = 0.0
            w_tot = 0.0
            for idx_s, (det, want) in enumerate(zip(slot_frets, tmpl)):
                w = 2.0 if (bar_i >= 28 and want in (4, 5, 8, 9, 10)) else 1.0
                w_tot += w
                if det == want or (want == 12 and det == 0 and idx_s == 0):
                    matches += w
                else:
                    v = slot_vecs[idx_s]
                    if v.max() > 0 and v[want] >= 0.72 * v.max():
                        matches += 0.75 * w
            sc = matches / max(w_tot, 1.0)
            if sc > best_score:
                best_score = sc
                best_name = name

        # In Bars 9-52 (continuous B1/B2 hammer-on alternation), verify distinctive non-B5 fret salience
        # directly between B1 and B2 so Malcolm's B5 bleed in Bars 29-52 cannot misclassify a B2 bar as A1/B1.
        if 8 <= bar_i < 52:
            sc_b1 = sum(slot_vecs[s][RIFF_TEMPLATES["B1"][s]] for s in range(0, 16, 2) if RIFF_TEMPLATES["B1"][s] in (4, 5, 9, 10))
            sc_b2 = sum(slot_vecs[s][RIFF_TEMPLATES["B2"][s]] for s in range(0, 16, 2) if RIFF_TEMPLATES["B2"][s] in (4, 5, 9, 10))
            if sc_b1 > 1.5 * sc_b2 and (bar_i % 2 == 0):
                best_name = "B1"
                best_score = max(best_score, 0.75)
            elif sc_b2 > 1.5 * sc_b1 and (bar_i % 2 == 1):
                best_name = "B2"
                best_score = max(best_score, 0.75)

        # Confirm hammer-on riff bar: continuous Bars 1-52 (>=0.55), plus genuine later Riff B return (Bar 61)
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

                # Follow the verified B-string tab template cleanly (no B5-bleed overrides in Bars 29-52)
                use_fret = fret
                midi = 59 + use_fret
                e_slot = float(env_5ms[max(0, int(t_snap / 0.005)):min(len(env_5ms), int(t1 / 0.005) + 1)].mean())
                # Floor stem-separation dip (e.g. Bar 28 under vocal build) so continuous hammer-ons stay even
                e_norm = max(0.45, e_slot / (env_ref + 1e-8))
                vel = float(np.clip(0.56 + 0.34 * e_norm, 0.56, 0.96))
                # Intro pulse & swell: subtle beat 1 / beat 3 accent, lighter open-B pull-offs, slight build into Bar 17 & Bar 29
                if idx_s in (0, 8):
                    vel = min(0.98, vel * 1.04)
                if use_fret == 0:
                    vel = max(0.48, vel * 0.87)
                if 14 <= bar_i <= 15:
                    vel = min(0.98, vel * (1.02 + 0.03 * (bar_i - 14 + idx_s / 16.0)))
                elif 26 <= bar_i <= 27:
                    vel = min(0.98, vel * (1.01 + 0.04 * (bar_i - 26 + idx_s / 16.0)))
                bar_events.append((t_snap, t1, midi, vel))

            for i_e, (ts, te, m, v) in enumerate(bar_events):
                # Legato hammer-on/pull-off crossfade (+6 ms overlap into next note's 12 ms attack)
                # matches the real stem's valley/peak envelope ratio (~0.417 vs 0.414) without smearing pitch boundaries.
                nxt = bar_events[i_e + 1][0] if i_e + 1 < len(bar_events) else (te + 0.014)
                dur = max(0.058, min(0.172, nxt - ts + 0.006))
                riff_notes.append(event(ts, dur, m, v, art="riff"))

    # 2. Outside hammer-on riff bars (Bars 53..156, 94.1..280.0s, skipping Bar 61 hammer-on & Solo 190.0..208.0s):
    # Transcribe Angus's right-channel chord-riff hooks and driving chugs on the tracked 8th-note grid,
    # locked harmonically to Malcolm's active power chord and gated by gR energy (resting cleanly on
    # Bar 62, Bars 67-70 Verse 2 drop-out, Pre-Chorus rests, and Bar 90 stop). Re-attacks on strum flux,
    # RMS lifts, and beat boundaries prevent steady B5 chugging from ever merging into multi-bar drones!
    chord_upper = {
        47: {59, 66, 71, 63},       # B5 -> B3, F#4, B4 (D#4)
        45: {57, 64, 69, 76},       # A5 -> A3, E4, A4, E5
        40: {59, 64, 68, 71, 76},   # E5/E -> B3, E4, G#4, B4, E5
        42: {61, 66, 73},           # F#5 -> C#4, F#4, C#5
        44: {63, 68, 71},           # G#5 -> D#4, G#4, B4
    }
    rhy_spans = []
    if rhythm_notes:
        by_t = {}
        for rn in rhythm_notes:
            by_t.setdefault(rn["t"], []).append(rn)
        rhy_spans = [(t, t + ns[0]["dur"], min(x["midi"] for x in ns)) for t, ns in sorted(by_t.items())]

    def chord_root_at(s0, s1):
        best_r, best_ov = None, 0.0
        for a, b, r in rhy_spans:
            if a > s1:
                break
            if b < s0:
                continue
            ov = min(b, s1) - max(a, s0)
            if ov > best_ov:
                best_ov, best_r = ov, r
        return best_r

    sal_sup = sal
    p94_r = gR_rms[int(94.0 / hop):min(T, int(280.0 / hop))]
    r_ref = float(np.percentile(p94_r[p94_r > 0.03], 85)) if np.any(p94_r > 0.03) else 0.14
    f_ref = float(np.percentile(flux_5ms[int(94.0 / 0.005):min(len(flux_5ms), int(280.0 / 0.005))], 85))

    grid_slots = []
    for bar_i in range(52, len(downbeats) - 1):
        if bar_i in riff_bars or bar_i * 4 + 4 >= len(beats):
            continue
        if downbeats[bar_i] >= 280.0:
            break
        for bo in range(4):
            bi = bar_i * 4 + bo
            tb0, tb1 = float(beats[bi]), float(beats[bi + 1])
            for sub in range(2):
                s0 = tb0 + sub * 0.5 * (tb1 - tb0)
                s1 = tb0 + (sub + 1) * 0.5 * (tb1 - tb0)
                if 189.8 <= s0 < 208.0 or s0 >= 280.0:
                    continue
                grid_slots.append((bar_i, bo, sub, s0, s1))

    slot_info = []
    prev_midi = None
    for bar_i, bo, sub, s0, s1 in grid_slots:
        fa = max(0, int(round(s0 / hop)))
        fb = min(T, max(fa + 1, int(round(s1 / hop))))
        rr = float(gR_rms[fa:fb].mean())
        rl = float(gL_rms[fa:fb].mean())
        # Require genuine right-channel guitar presence; cleanly rests on quiet drop-outs & stops
        if not ((rr >= 0.092) or (rr >= 0.068 and rr >= 0.72 * rl)):
            slot_info.append(None)
            prev_midi = None
            continue

        vec = sal_sup[fa:fb].mean(axis=0)
        c_root = chord_root_at(s0, s1)
        ctones = chord_upper.get(c_root, set())
        best_m, best_sc = 59, -1.0
        for k, m in enumerate(notes_axis):
            mi = int(m)
            if mi < 57 or mi > 76 or (mi % 12) not in SONG_KEY_PCS:
                continue
            sc = float(vec[k])
            if ctones:
                sc *= (1.40 if mi in ctones else 0.78)
            if prev_midi is not None and mi == prev_midi:
                sc *= 1.08
            elif prev_midi is not None and abs(mi - prev_midi) >= 12:
                sc *= 0.78
            if sc > best_sc:
                best_sc = sc
                best_m = mi

        f0 = max(0, int(round((s0 - 0.025) / 0.005)))
        f1 = min(len(flux_5ms), int(round((s0 + 0.025) / 0.005)) + 1)
        if f1 > f0:
            pk_i = f0 + int(np.argmax(flux_5ms[f0:f1]))
            pk_val = float(flux_5ms[pk_i])
            t_snap = pk_i * 0.005 if pk_val > 1.25 * float(flux_5ms[f0:f1].mean() + 1e-9) else s0
        else:
            pk_val, t_snap = 0.0, s0
        slot_info.append({
            "bar": bar_i + 1, "s0": s0, "s1": s1, "t": t_snap,
            "midi": best_m, "rr": rr, "attack": pk_val >= 0.85 * f_ref,
        })
        prev_midi = best_m

    # Segment into crisp rhythmic strums & chord hits (max 2 eighth-note slots = 1 beat ~0.45s; never stuck tones!)
    other_hooks = []
    idx = 0
    while idx < len(slot_info):
        cur = slot_info[idx]
        if cur is None:
            idx += 1
            continue
        j = idx + 1
        while j < len(slot_info) and slot_info[j] is not None:
            nxt = slot_info[j]
            if nxt["s0"] - slot_info[j - 1]["s1"] > 0.05 or nxt["midi"] != cur["midi"]:
                break
            rms_rise = nxt["rr"] >= 1.12 * slot_info[j - 1]["rr"]
            if nxt["attack"] or rms_rise or (j - idx) >= 2:
                break
            j += 1
        t0 = cur["t"]
        t1 = slot_info[j - 1]["s1"]
        dur = min(0.90, max(0.08, (t1 - t0) * 0.90))
        mean_rr = float(np.mean([slot_info[k]["rr"] for k in range(idx, j)]))
        vel = float(np.clip(0.48 + 0.42 * (mean_rr / (r_ref + 1e-8)), 0.46, 0.90))
        # Tuck steady Verse 2 B5 chugging (Bars 66-82, 117.5-148.1s) slightly behind Brian Johnson's lead vocal
        if 117.5 <= t0 < 148.1:
            vel = round(min(0.68, vel * 0.78), 3)
        other_hooks.append(event(t0, dur, cur["midi"], vel))
        idx = j

    other_hooks = remove_octave_spikes(other_hooks, max_dur=0.24, min_jump=10)
    # Drop isolated short blips (< 0.25s with > 1.0s silence both sides)
    filtered_hooks = []
    for i, n in enumerate(other_hooks):
        prev_gap = n["t"] - (other_hooks[i - 1]["t"] + other_hooks[i - 1]["dur"]) if i > 0 else 9.9
        next_gap = other_hooks[i + 1]["t"] - (n["t"] + n["dur"]) if i + 1 < len(other_hooks) else 9.9
        if n["dur"] < 0.25 and prev_gap > 1.0 and next_gap > 1.0:
            continue
        filtered_hooks.append(n)
    riff_notes.extend(filtered_hooks)

    riff_notes.sort(key=lambda x: x["t"])
    # Preserve the +6 ms legato overlap between consecutive hammer-on riff notes,
    # while keeping non-riff hooks strictly non-overlapping.
    for i in range(len(riff_notes) - 1):
        gap = riff_notes[i + 1]["t"] - riff_notes[i]["t"]
        both_ho = (riff_notes[i].get("art") == "riff" and riff_notes[i + 1].get("art") == "riff" and gap <= 0.19)
        max_dur = gap + 0.007 if both_ho else gap - 0.004
        if riff_notes[i]["dur"] > max_dur:
            riff_notes[i]["dur"] = round(max(0.045, max_dur), 4)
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

    # Viterbi chord tracker (prevents rapid jitter between B5/A5/E5/F#5/G#5)
    C = len(chord_names)
    nz = chord_scores.max(axis=1)
    loud = float(np.percentile(nz[nz > 0], 82)) if np.any(nz > 0) else 1.0
    em = np.log(np.maximum(chord_scores, 1e-7) / max(1e-4, loud * 0.16))
    em = np.column_stack((em, np.zeros(T, dtype=np.float32)))
    cost = np.full((C + 1, C + 1), 3.0, dtype=np.float32)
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
    seq = ndimage.median_filter(seq, size=9)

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
    """Angus Young's lead guitar solo (Bars 106-116, 190.2-208.2s) and finale lead flurry (280.0-290.2s)."""
    hop = float(data["hop"])
    notes_axis = data["solo_notes"]  # MIDI 59..91
    sal = data["solo_sal"].copy()
    # Dampen only extreme upper-octave harmonic artefacts (>= MIDI 82) when fundamental an octave below is strong
    idx_map = {int(m): i for i, m in enumerate(notes_axis)}
    for i, m in enumerate(notes_axis):
        if int(m) >= 82:
            lo_i = idx_map.get(int(m) - 12)
            if lo_i is not None:
                strong_sub = sal[:, lo_i] >= 0.40 * np.maximum(sal[:, i], 1e-6)
                sal[strong_sub, i] *= 0.45
    flux = data["solo_flux"]
    T, K = sal.shape

    f_main0, f_main1 = int(round(190.2 / hop)), int(round(208.2 / hop))
    f_fin0, f_fin1 = int(round(280.0 / hop)), int(round(290.2 / hop))
    mask = np.zeros(T, dtype=bool)
    mask[f_main0:f_main1] = True
    mask[f_fin0:f_fin1] = True

    sal[~mask, :] = 0.0
    # Restrict to in-key rock/blues lead pitches (includes blues G; excludes quantized F/A#/C bend-passing blips)
    # Main solo: MIDI 62..83 (D4..B5, eliminates bogus D6/D#6/E6 2nd-harmonic flips & 3 kHz squeak whistles)
    # Finale flurry: MIDI 62..78 (D4..F#5)
    solo_pcs = SONG_KEY_PCS | {7}
    in_key = np.array([(int(m) % 12) in solo_pcs for m in notes_axis], dtype=bool)
    main_ok = in_key & (notes_axis >= 62) & (notes_axis <= 83)
    fin_ok = in_key & (notes_axis >= 62) & (notes_axis <= 78)
    sal[f_main0:f_main1, ~main_ok] = 0.0
    sal[f_fin0:f_fin1, ~fin_ok] = 0.0

    # Smooth salience (30ms) so vibrato & pick noise don't fragment singing lead notes
    sal = ndimage.uniform_filter1d(sal, size=3, axis=0)
    solo_notes = viterbi_ridge(
        notes_axis, sal, flux, hop,
        thr_pct=88, thr_mul=0.17, rest_cost=1.45, stay_base=1.35, step_cost=0.15, max_step=3.0,
        min_frames=8, reattack_ratio=1.45, reattack_dist=14, flux_pct=85
    )
    solo_notes = remove_octave_spikes(solo_notes, max_dur=0.18, min_jump=10)
    # Split any over-long solo run (> 1.4s, e.g. Outro 285.9s picked flurry) on genuine pick-flux peaks
    # so repeated picking on one pitch is never merged into a stuck 3+ s drone.
    f_mask = flux[mask]
    sf_thr = float(np.percentile(f_mask[f_mask > 0], 72)) if np.any(f_mask > 0) else 0.05
    sf_peaks, _ = signal.find_peaks(flux, height=sf_thr, prominence=sf_thr * 0.35, distance=22)
    split_solo = []
    for n in solo_notes:
        if n["dur"] > 1.4:
            a = int(round(n["t"] / hop))
            b = int(round((n["t"] + n["dur"]) / hop))
            subs = [int(p) for p in sf_peaks if a + 20 <= p <= b - 18]
            if subs:
                edges = [a] + subs + [b]
                for l, r in zip(edges, edges[1:]):
                    if r - l < 10:
                        continue
                    split_solo.append(event(l * hop, (r - l) * hop, n["midi"], n["vel"]))
                continue
        split_solo.append(n)
    solo_notes = split_solo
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


def chant_events(downbeats):
    """(start, end, kind, velocity) of the gang chant up to bar 35: five quarter-note "ah"s from beat 4, every two
    bars (bars 5-16 swelling in, then after each of the first six "Thun-der!"s, bars 17-28), then four bare calls."""
    def beat(bar, b):  # 1-based bar, 0-based beat that may run past the bar
        bar, b = bar + b // 4, b % 4
        return float(downbeats[bar - 1] + (downbeats[bar] - downbeats[bar - 1]) * b / 4)

    out = []
    for bar in range(5, 36, 2):
        if bar >= 17:
            out += [(beat(bar, k), beat(bar, k + 1) - 0.03, "thunder", 0.8) for k in (0, 1)]
        if bar <= 27:
            swell = 0.3 + 0.4 * min(1.0, (bar - 5) / 10)
            out += [(beat(bar, 3 + k), beat(bar, 4 + k) - 0.04, "ah", swell) for k in range(5)]
    return out


VERSE_ANSWERS = [(70.6, 71.7), (77.8, 78.9), (85.0, 86.1), (92.2, 93.4)]
FINAL_AHS = [(266.3225, 266.96), (268.0225, 269.53), (269.8425, 270.32),
             (270.8025, 272.4025), (273.2825, 273.88), (274.2425, 276.3025)]


def chord_spans(rhythm_notes, t0, t1):
    """Split [t0, t1) at the rhythm guitar's chord changes: (start, end, root), root being B2, A2 or E3.
    Short gaps between hits carry the chord before them; slivers under 60 ms join their neighbour."""
    roots = {}
    for n in rhythm_notes:
        roots[n["t"]] = min(roots.get(n["t"], 127), n["midi"])
    marks = [(t, m) for t, m in sorted(roots.items()) if m % 12 in (11, 9, 4)]
    before = [m for t, m in marks if t <= t0]
    spans = [[t0, before[-1] if before else 47]]
    for t, m in marks:
        if t0 < t < t1 and m % 12 != spans[-1][1] % 12:
            spans.append([t, m])
    out = []
    for i, (a, m) in enumerate(spans):
        b = spans[i + 1][0] if i + 1 < len(spans) else t1
        root = {11: 47, 9: 45, 4: 52}[m % 12]
        if out and b - a < 0.06:
            out[-1][1] = b
        else:
            out.append([a, b, root])
    return out


def arrange_backing_vocals(data, beats, downbeats, duration, rhythm_notes):
    """Extract gang backing vocals ('Thunder!' chants and '(ah-ah, ah-ah-ah)' harmonies) into ten, alto, sop.

    Uses stereo side energy (vS) and S/M ratio to isolate wide gang vocals from Brian Johnson's center-panned lead vocal,
    rejecting short lead-bleed blips in verses and anchoring pitches to clean in-key harmony.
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
    # 1. Intro & Thunder! (8.5s .. 63.2s): NO lead vocal; everything in vocals.wav is the real
    #    Bars 5-16 "(ah-ah, ah-ah-ah)" falsetto build (9.1-29.3s) and Bars 17-35 "Thunder!" chants!
    # 2. Rest of song (>= 63.2s): require genuine wide stereo gang backing (elevated vS AND S/M ratio)
    #    so center-panned lead vocal sibilants/reverb never trigger false blips in verses or bridge.
    t_arr = np.arange(T) * hop
    t_thunder_start = float(downbeats[16]) - 0.04  # Bar 17 (29.26s): first "Thunder!" + drums
    ratio = vS_rms / (vM_rms + 1e-6)
    ratio_sm = ndimage.uniform_filter1d(ratio, size=19)
    vS_sm = ndimage.uniform_filter1d(vS_rms, size=15)

    is_intro_backing = (t_arr >= 8.5) & (t_arr < 63.2) & ((vM_rms >= 0.015) | (vS_rms >= 0.010))
    is_later_backing = (t_arr >= 63.2) & (
        ((vS_sm >= 0.032) & (ratio_sm >= 0.33)) |
        ((vS_sm >= 0.044) & (ratio_sm >= 0.28))
    )
    # Exclude main guitar solo region
    backing_mask = (is_intro_backing | is_later_backing) & ~((t_arr >= 190.0) & (t_arr < 206.0))
    # Close tiny gaps (< 100ms) and remove tiny blips (< 120ms)
    backing_mask = ndimage.binary_closing(backing_mask, structure=np.ones(10))
    backing_mask = ndimage.binary_opening(backing_mask, structure=np.ones(12))

    # Build onset-segmented backing vocal syllables from vS_flux (+ vM_flux in intro)
    env = np.where(t_arr < 63.2, 0.55 * vM_rms + 0.45 * vS_rms, vS_rms)
    flux = np.where(t_arr < 63.2, 0.55 * vM_flux + 0.45 * vS_flux, vS_flux)
    env_ref = float(np.percentile(env[backing_mask], 90)) if np.any(backing_mask) else 0.05
    flux_thr = float(np.percentile(flux[backing_mask], 70)) if np.any(backing_mask) else 0.005

    # Combined salience (Side + Mid in intro, Side-heavy later so lead pitch doesn't leak in!)
    sal_comb = np.where(
        (t_arr < 63.2)[:, None],
        0.5 * sal_M + 0.5 * sal_S,
        0.85 * sal_S + 0.15 * sal_M
    )

    # Split backing_mask into contiguous islands and group closely-spaced syllables (<= 0.45s gap)
    # into phrases so we can reject isolated single-blip bleed (< 0.45s total phrase duration).
    edges = np.flatnonzero(np.diff(backing_mask.astype(np.int8), prepend=0, append=0))
    raw_islands = list(zip(edges[0::2], edges[1::2]))
    phrases = []
    for a, b in raw_islands:
        if phrases and (a - phrases[-1][-1][1]) * hop <= 0.45:
            phrases[-1].append((a, b))
        else:
            phrases.append([(a, b)])

    out = {"ten": [], "alto": [], "sop": []}

    def pick_pitch_in_key(seg_sal, phrase_sal, lo_m, hi_m, fallback, pcs=VOX_HARMONY_PCS):
        """Pick the strongest in-key pitch in [lo_m, hi_m], gently stabilized by phrase consensus."""
        i0 = max(0, lo_m - int(vox_notes[0]))
        i1 = min(K, hi_m - int(vox_notes[0]) + 1)
        vec = 0.85 * seg_sal[:, i0:i1].mean(axis=0) + 0.15 * phrase_sal[i0:i1]
        in_key_mask = np.array([((lo_m + j) % 12) in pcs for j in range(len(vec))], dtype=bool)
        vec_k = np.where(in_key_mask, vec, -1.0)
        if vec_k.max() <= 1e-6:
            return fallback
        return int(lo_m + int(np.argmax(vec_k)))

    vox_pcs = VOX_HARMONY_PCS | {7}  # Allow G (7) for shouted downward inflections & blues harmony; still excludes C/F/A#

    for ph in phrases:
        ph_active_dur = sum((b - a) * hop for a, b in ph)
        if ph_active_dur < 0.45:
            continue
        ph_frames = np.concatenate([np.arange(a, b) for a, b in ph])
        phrase_sal = sal_comb[ph_frames].mean(axis=0)

        for a, b in ph:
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
                vel_base = float(np.clip(0.32 + 0.56 * (loc_env / (env_ref + 1e-8)), 0.30, 0.94))

                seg_sal = sal_comb[l:r]
                t_mid = t0 + 0.5 * dur

                if t0 < t_thunder_start:
                    # Intro Bars 5-16 "(ah-ah, ah-ah-ah)" falsetto fade-in:
                    # sop tracks the real falsetto peak (G#5/A5/B5/C#6/D6), alto doubles cleanly an octave below.
                    p_sop = pick_pitch_in_key(seg_sal, phrase_sal, 78, 86, 81, pcs=VOX_HARMONY_PCS)
                    p_alto = p_sop - 12
                    fade = float(np.clip((t0 - 8.5) / 14.0, 0.45, 1.0))
                    out["sop"].append(event(t0, dur, p_sop, vel_base * 0.85 * fade))
                    out["alto"].append(event(t0, dur, p_alto, vel_base * 0.65 * fade))
                else:
                    # Full gang "Thunder!" shouts, Verse 1 "(thunder)" answers, Chorus 3, It's Alright, Final Chorus
                    p_sop = pick_pitch_in_key(seg_sal, phrase_sal, 74, 86, 81, pcs=vox_pcs)
                    p_alto = pick_pitch_in_key(seg_sal, phrase_sal, 62, 74, p_sop - 12, pcs=vox_pcs)
                    p_ten = pick_pitch_in_key(seg_sal, phrase_sal, 54, 62, 59, pcs=VOX_HARMONY_PCS)
                    hi_e = float(seg_sal[:, (vox_notes >= 74) & (vox_notes <= 86)].mean())
                    lo_e = float(seg_sal[:, (vox_notes >= 47) & (vox_notes <= 64)].mean())
                    out["ten"].append(event(t0, dur, p_ten, vel_base * 0.88))
                    out["alto"].append(event(t0, dur, p_alto, vel_base * 0.82))
                    if hi_e >= 0.35 * max(lo_e, 1e-6) or t_mid >= 207.0:
                        out["sop"].append(event(t0, dur, p_sop, vel_base * 0.78))

    # Before the first verse the chant has no sung pitch to transcribe: the A4/A5 salience is the "ah" vowel's
    # resonance, and the voices' own rate is a 115-185 Hz spread. Replace it with a low B octave on the beat grid.
    for vid in out:
        out[vid] = [n for n in out[vid] if n["t"] >= 63.2]
    # After that only the verse 1 "(thunder)" answers and the final gang "ah"s are the gang's; the stem shows no
    # separate backing pitch elsewhere (the width is the lead's and the asides'). Both follow the guitar's root.
    later, out["alto"], out["ten"], out["sop"] = out["ten"], [], [], []
    for n in later:
        t, end = n["t"], n["t"] + n["dur"]
        for a, b in VERSE_ANSWERS:
            if a <= t < b:
                out["ten"].append(event(t, n["dur"], 47, n["vel"]))
                out["alto"].append(event(t, n["dur"], 59, n["vel"] * 0.93))
        for a, b in FINAL_AHS:
            t0, t1 = max(t, a), min(end, b)
            if t1 - t0 < 0.06:
                continue
            for p0, p1, root in chord_spans(rhythm_notes, t0, t1):
                out["ten"].append(event(p0, p1 - p0, root, n["vel"]))
                out["alto"].append(event(p0, p1 - p0, root + 12, n["vel"] * 0.93))
    for start, end, kind, vel in chant_events(downbeats):
        out["ten"].append(event(start, end - start, 47, vel * 0.88))
        out["alto"].append(event(start, end - start, 59, vel * 0.82))

    # The third valve doubles the octave, quieter: a crowd, not a harmony.
    out["sop"] = [event(n["t"], n["dur"], n["midi"], n["vel"] * 0.7) for n in out["alto"]]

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
    rhythm_part = arrange_rhythm_guitar(data, beats, downbeats, duration)
    riff_part, riff_bars = arrange_riff_guitar(data, beats, downbeats, duration, rhythm_notes=rhythm_part)
    solo_part = arrange_solo_guitar(data, downbeats, duration)
    vox_parts = arrange_backing_vocals(data, beats, downbeats, duration, rhythm_notes=rhythm_part)

    all_parts = {
        "bd": (drum_parts["bd"], "Multi-band low-frequency flux peak detection on 24 kHz drums stem."),
        "snare": (drum_parts["snare"], "Multi-band mid-crack flux peak detection on 24 kHz drums stem."),
        "cym": (drum_parts["cym"], "High-band air flux detection (including quiet intro quarter-note pulse) on 24 kHz drums stem."),
        "cb": (bass_part, "Autocorrelation-guided harmonic comb Viterbi ridge with 8th-note flux re-attack splitting on bass stem."),
        "riff": (riff_part, "Published B-string hammer-on/pull-off tab templates aligned to tracked beat grid and stem-verified on stereo-unmixed right guitar channel, plus upper-register chord-riff hooks."),
        "rhythm": (rhythm_part, "Power-chord template Viterbi tracker with strum-flux onset segmentation on left/mid guitar channels."),
        "solo": (solo_part, "High-register monophonic harmonic-comb Viterbi ridge tracking the main guitar solo (Bars 106-116) and finale lead flurry (Bars 157-162)."),
        "ten": (vox_parts["ten"], "Gang chant on the rhythm guitar's root, low octave: beat grid to bar 35, then the verse 1 answers and final 'ah's from the stem's onsets."),
        "alto": (vox_parts["alto"], "Gang chant an octave above ten."),
        "sop": (vox_parts["sop"], "Quiet unison double of the backing alto."),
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
