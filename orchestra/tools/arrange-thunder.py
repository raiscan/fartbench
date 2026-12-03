#!/usr/bin/env python3
"""Build the Thunderstruck band score (11 parts) from private stem analysis and beat-grid.json.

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

# How far the riff sits under its intro level (dB) up to each bar: the contrast of its notes' harmonics between the
# slots where they are played and not, on the guitars stem. Where the chords hide it the estimate is only a ceiling,
# and the riff is kept 4-8 dB above it so that it can still be heard.
RIFF_LEVELS = [(60, -4), (84, -5.5), (90, -4.5), (98, -6), (106, -3.5), (114, -11), (124, -4), (148, -7.5), (156, -6.5)]

OUTRO_RIFF = [
    ([280.11, 280.38, 280.64, 280.91, 281.16, 281.43, 281.69, 281.93, 282.18, 282.42, 282.67, 282.93, 283.2, 283.46, 283.73, 284.0], 284.27),
    ([284.28, 284.55, 284.83, 285.13, 285.43, 285.74, 286.05, 286.36, 286.67, 286.98, 287.3, 287.63, 287.97, 288.31, 288.65, 289.0], 289.28),
]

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

VOX_HARMONY_PCS = {11, 1, 2, 4, 6, 8, 9}  # B, C#, D, E, F#, G#, A (clean rock backing harmony)


def write_json(path: Path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(content, indent=1, ensure_ascii=False) + "\n")


def event(t, dur, midi, vel, art=None, bend=None, gain=None):
    d = {
        "t": round(float(t), 4),
        "dur": round(float(dur), 4),
        "midi": None if midi is None else int(midi),
        "vel": round(float(np.clip(vel, 0.05, 1.0)), 3),
    }
    if art:
        d["art"] = art
    if gain:  # times the velocity, without its pressure
        d["gain"] = gain
    if bend:  # (position 0..1, semitones) points along the note
        d["bend"] = [[round(x, 3), round(y, 2)] for x, y in bend]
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


def arrange_riff_guitar(data, beats, downbeats, duration):
    """Dedicated bright, cutting riff guitar: hammer-on/pull-off riff, the whole song long."""
    hop = float(data["hop"])
    notes_axis = data["riff_notes"]    # MIDI 52..79
    sal = data["riff_sal"]             # (T, K) from unmixed gR_clean (>215Hz)
    flux_5ms = data["gR_flux_5ms"]     # 5 ms onset flux of gR_hi
    env_5ms = data["gR_env_5ms"]       # 5 ms RMS envelope of gR_hi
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

        # Confirm hammer-on riff bar: continuous Bars 1-52 (>=0.55)
        if bar_i < 52 and best_score >= 0.55:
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

    # 2. Bars 53-156: Angus's B1/B2 riff carries on under the verses, choruses, bridge and solo (the published tab
    # repeats it 39 + 35 times). A template correlation on the guitars stem finds B1 in odd bars and B2 in even bars
    # throughout, plainly in bars 61-89, 99-106 and 115-124 and faintly under the chords elsewhere. The chords hide
    # its onsets, so these bars keep the intro's groove on the beat grid. Bar 90 is the stop.
    for bar_i in range(52, 156):
        if bar_i == 89 or bar_i in riff_bars:
            continue
        riff_bars.add(bar_i)
        tmpl = RIFF_TEMPLATES["B1" if bar_i % 2 == 0 else "B2"]
        bar = bar_i + 1
        level = next(db for last, db in RIFF_LEVELS if bar <= last)
        level = 0.92 * 10 ** (level / 20)
        for idx_s, fret in enumerate(tmpl):
            tb0, tb1 = float(beats[bar_i * 4 + idx_s // 4]), float(beats[bar_i * 4 + idx_s // 4 + 1])
            t0 = tb0 + (idx_s % 4) / 4 * (tb1 - tb0) + (0.018 if idx_s % 2 else 0.008)
            vel = level * (0.87 if fret == 0 else 1.04 if idx_s in (0, 8) else 1.0)
            riff_notes.append(event(t0, min(0.172, (tb1 - tb0) / 4 + 0.006), 59 + fret, vel, art="riff"))

    # 3. The outro: the riff twice over the held last chord, slowing down, with an open B between fretted notes.
    # Fretted onsets read off the stem.
    for onsets, end in OUTRO_RIFF:
        for k, (t0, fret) in enumerate(zip(onsets, RIFF_TEMPLATES["B1"][::2] + RIFF_TEMPLATES["B2"][::2])):
            t1 = onsets[k + 1] if k + 1 < len(onsets) else end
            mid = (t0 + t1) / 2
            riff_notes.append(event(t0, mid - t0 + 0.006, 59 + fret, 0.9, art="riff"))
            riff_notes.append(event(mid, t1 - mid + 0.006, 59, 0.78, art="riff"))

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


DOUBLES_FROM = 66  # the bar after the first chorus


def arrange_riff_double(riff, downbeats, side):
    """A backup for the riff from the first chorus's end: the same notes a few milliseconds and cents off, so the
    two of them, one in each channel, roughen it without smearing."""
    start, out = float(downbeats[DOUBLES_FROM - 1]) - 0.02, []
    for k, n in enumerate(n for n in riff if n["t"] >= start):
        late = 0.004 * side + 0.003 * float(np.sin(k * 12.9898 + side * 78.233))
        cents = 5 * side + 4 * float(np.sin(k * 4.1 + side))
        out.append(event(n["t"] + late, n["dur"], n["midi"], n["vel"], art="riff", bend=[(0, cents / 100), (1, cents / 100)]))
    return out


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


# The end of verse 1 ("Sound of the drums" to "tore me apart", bars 53-60): both guitars strike ringing power chords, a
# two-bar figure, "baaah, bum. baah baah bum": the user's two takes tapped on web/local/stroke-tap.html, reconciled
# (their starts agreed to a sixteenth; the lengths are their middle, each "bum" short).
# (bar of the two, sixteenth, length in sixteenths, chord)
STROKES = [(0, 0, 5, "B5"), (0, 7, 2, "E5"), (1, 1, 2, "B5"), (1, 4, 2, "A5"), (1, 8, 2, "E5")]
STROKE_BARS = (52, 60)


def arrange_strokes(downbeats, side):
    """The chords for one guitar: side 0 is the rhythm guitar, -1 and 1 its doubles, a few milliseconds and cents off."""
    out = []
    for bar in range(*STROKE_BARS):
        sixteenth = (downbeats[bar + 1] - downbeats[bar]) / 16
        for k, (of, at, length, chord) in enumerate(STROKES):
            if of != (bar - STROKE_BARS[0]) % 2:
                continue
            t = downbeats[bar] + at * sixteenth + 0.005 * side + 0.003 * float(np.sin(bar * 5.1 + k * 12.9898 + side))
            cents = (6 * side + 3 * float(np.sin(k + bar))) / 100
            for vi, m in enumerate(CHORD_VOICINGS[chord][1]):
                out.append(event(t, length * sixteenth - 0.012, m, (0.95, 0.85, 0.8)[vi], bend=[(0, cents), (1, cents)] if side else None, gain=0.6 if side else 0.95))
    return out


def with_strokes(notes, downbeats, side):
    """The part with the strokes in place of whatever it played through those bars."""
    a, b = (float(downbeats[k]) - 0.03 for k in STROKE_BARS)
    kept = []
    for n in notes:
        if a <= n["t"] < b:
            continue
        if n["t"] < a < n["t"] + n["dur"]:
            n = {**n, "dur": round(max(0.06, a - n["t"]), 4)}
        kept.append(n)
    return sorted(kept + arrange_strokes(downbeats, side), key=lambda n: (n["t"], n["midi"]))


# The solo (bars 107-114) and the fills through the calls after it (bars 115-123), as (time, length, MIDI, bend in
# semitones): the pitches and bends of a published tab (skyminds.net, "Thunderstruck"), each note placed by a
# dynamic-programming alignment of the tab to the guitars stem's harmonic ridges and attacks.
SOLO = [
    (191.429, 0.341, 64, 0), (191.429, 0.341, 68, 0), (191.771, 0.416, 64, 0), (191.771, 0.416, 68, 0), (192.187, 1.088, 59, 0), (193.275, 0.789, 61, 0),
    (193.275, 0.789, 64, 0), (193.275, 0.789, 69, 0), (194.064, 0.469, 59, 0), (194.064, 0.469, 64, 0), (194.064, 0.469, 68, 0), (194.533, 0.437, 64, 2),
    (194.971, 0.245, 71, 0), (195.216, 0.085, 69, 0), (195.301, 0.149, 66, 0), (195.451, 0.085, 64, 0), (195.536, 0.085, 66, 0), (195.621, 0.171, 62, 0),
    (195.792, 0.629, 59, 0), (196.421, 0.405, 54, 0), (196.827, 0.789, 57, 0), (197.616, 0.64, 59, 0), (198.256, 0.405, 59, 2), (198.661, 0.224, 59, 0),
    (198.885, 0.085, 62, 0), (198.971, 0.085, 64, 0), (199.056, 0.192, 66, 0), (199.248, 0.085, 64, 0), (199.333, 0.085, 62, 0), (199.419, 0.235, 66, 0),
    (199.653, 0.085, 64, 0), (199.739, 0.085, 62, 0), (199.824, 0.192, 59, 0), (200.016, 0.085, 66, 0), (200.101, 0.085, 64, 0), (200.187, 0.085, 62, 0),
    (200.272, 0.256, 59, 0), (200.528, 0.405, 62, 2), (200.933, 0.245, 62, 0), (201.179, 0.789, 59, 0), (201.968, 0.405, 81, 2), (202.373, 0.107, 81, 0),
    (202.48, 0.085, 78, 0), (202.565, 0.267, 76, 2), (202.832, 0.149, 76, 0), (202.981, 0.096, 74, 0), (203.077, 0.277, 76, 2), (203.355, 0.128, 81, 0),
    (203.483, 0.085, 78, 0), (203.568, 0.085, 76, 0), (203.653, 0.085, 77, 0), (203.739, 0.16, 76, 0), (203.899, 0.107, 74, 0), (204.005, 0.107, 71, 0),
    (204.112, 0.32, 74, 2), (204.432, 0.352, 74, 2), (204.784, 0.6, 74, 2),
]


SCOOP = 2.4  # semitones, from C#5 up; nothing at D4

# The bent lead over the last choruses (4:12-4:39), not in the tab: start, end and pitch (MIDI, over time) of each note,
# read off the moving ridge that stands out of the chords' steady partials on the guitars stem.
LEAD = [
    (252.20, 252.34, [78]), (252.35, 252.49, [74.1, 74.5]), (252.50, 252.84, [75.8, 76.2, 76.2]), (252.85, 252.98, [74.3, 74.7]),
    (252.99, 253.74, [71.1, 71.2, 72.2, 71, 72.2, 71, 72.6, 71, 72.9, 71]), (253.75, 254.08, [71.3, 69.5, 66.5, 64.5]),
    (255.74, 256.50, [74.3, 75.2, 76, 76.3, 76.6, 77.4, 77.4]), (256.52, 256.67, [74.1]), (256.68, 256.76, [69]), (256.77, 256.88, [71]),
    (257.00, 257.48, [73.5, 74.1, 74.1, 73.7, 73.2]), (257.49, 257.55, [71]), (257.56, 257.83, [69]), (257.84, 258.02, [71.3]), (258.12, 258.32, [71.4]),
    (259.27, 260.06, [78, 80.2, 80.6, 80.9, 81.1, 81.3]), (260.10, 260.25, [78]), (260.26, 260.39, [77.2]), (260.40, 260.60, [76.1]),
    (260.62, 260.76, [74.2]), (260.77, 260.92, [75.2, 76]), (260.94, 261.28, [76.1]), (261.30, 261.65, [75.9]), (261.66, 261.90, [74.1, 73.9, 75.2]),
    (262.04, 262.22, [74.5, 75.3, 74]), (263.22, 263.86, [78.1]), (264.08, 264.72, [76.4, 77.2, 77.8, 78, 78]), (264.75, 265.36, [76.3, 76.9, 77.6, 77.9, 78.3]),
    (265.40, 265.60, [76.6, 77.4]), (265.65, 265.85, [78]), (265.86, 266.08, [81]), (266.10, 266.40, [78]), (266.44, 266.61, [77.2, 77.8]), (266.62, 266.69, [81]),
    (266.70, 266.84, [77.3]), (266.85, 266.92, [81]), (266.93, 267.05, [78]), (267.06, 267.14, [81]), (267.50, 267.60, [77.2]), (267.62, 267.82, [78]),
    (268.34, 268.43, [74.5, 75]), (268.44, 268.94, [71.5, 71.2, 71.1]), (268.95, 269.18, [74.2, 74.4, 75.4]), (269.24, 269.42, [76.3]), (269.48, 269.71, [77.7, 77.2, 76, 76]),
    (269.72, 269.81, [74.4]), (269.82, 269.99, [71.1]), (270.00, 270.09, [76.2]), (270.10, 270.17, [78]), (270.18, 270.24, [81]), (270.25, 270.37, [76.2]),
    (270.38, 270.71, [74.2, 74.4, 74.9, 74.2, 74.9, 74.2]), (270.72, 270.82, [70.3]), (270.84, 270.96, [76.4]), (270.97, 271.11, [77.5, 77.8]), (271.12, 271.26, [81.1]),
    (271.28, 271.40, [76.5]), (271.45, 271.56, [77.6]), (271.57, 271.66, [81]), (271.68, 271.94, [77.1, 77.5, 78.1]), (271.95, 272.25, [77.6, 78]),
    (273.10, 273.18, [83.1]), (273.19, 273.25, [80.3]), (273.26, 273.31, [81]), (273.32, 273.39, [78.2]), (273.40, 273.46, [81]), (273.47, 273.55, [82.2]),
    (273.56, 273.68, [83.3]), (273.69, 273.78, [81]), (273.80, 273.88, [78.1]), (273.90, 274.00, [81.5]), (274.01, 274.16, [83.1]), (274.32, 274.43, [81]),
    (274.44, 274.51, [83.1]), (274.52, 274.78, [78.1]), (275.00, 275.26, [82.7, 83]), (275.32, 275.45, [79]), (275.46, 275.90, [83.2, 82.6, 83.4, 82.5, 83.2, 82]),
    (275.97, 276.06, [78]), (276.07, 276.80, [86, 86.3, 87.8, 88.3, 88.5, 88.5, 88.6]), (276.82, 277.06, [86.3, 87.4, 87]), (277.07, 277.23, [83.3]),
    (277.24, 277.35, [81.1]), (277.36, 277.53, [78.1]), (277.54, 277.78, [76.6, 77.1, 76.4, 76.3]), (277.79, 277.95, [74.6]), (278.06, 278.21, [76.1]),
    (278.22, 278.34, [71.1]), (278.38, 278.49, [74.4]), (278.50, 278.88, [76.6, 77.4, 77.7, 77.7]), (279.00, 279.30, [77.1, 77.7, 78]),
]

# The lead guitar's answer in each of the four calls after the solo, as (beat, beats, MIDI, bend): the "ah" tune an
# octave up, with its long notes on the "ah"s' beats (3 to 7 of the two bars).
FILL = [(2.5, 0.5, 59, 0), (3, 0.5, 62, 0), (3.5, 0.5, 59, 0), (4, 1, 62, 0), (5, 0.5, 64, 0), (5.5, 0.5, 62, 0),
        (6, 1, 64, 2), (7, 0.5, 64, 0), (7.5, 0.5, 62, 0), (8, 0.5, 59, 0)]
FILL_END = 221.95  # the last call's closing note rings to here


def on_grid(notes, beats):
    """The bent lead's notes moved to the sixteenths, in order (32nds only where the runs are faster): each start's
    nearest slot over the whole line, by dynamic programming. The readings scatter by up to half a sixteenth."""
    slots = np.interp(np.arange(0, len(beats) - 1, 1 / 8), np.arange(len(beats)), beats)
    lo, hi = np.searchsorted(slots, [notes[0][0] - 0.3, notes[-1][0] + 0.3])
    slots, odd = slots[lo:hi], np.arange(lo, hi) % 2
    cost = np.abs(slots - notes[0][0]) + 0.025 * odd
    back = []
    for n in notes[1:]:
        best = np.minimum.accumulate(cost)
        arg = np.array([int(np.argmin(cost[: k + 1])) for k in range(len(cost))])
        back.append(np.r_[0, arg[:-1]])
        cost = np.r_[np.inf, best[:-1]] + np.abs(slots - n[0]) + 0.025 * odd
    path = [int(np.argmin(cost))]
    for b in reversed(back):
        path.append(int(b[path[-1]]))
    starts = [float(slots[k]) for k in reversed(path)]
    out = []
    for k, (a, b, pitch) in enumerate(notes):
        following = k + 1 < len(notes)
        joined = following and notes[k + 1][0] - b < 0.06
        end = starts[k + 1] - 0.01 if joined else min(starts[k] + b - a, starts[k + 1] - 0.01 if following else np.inf)
        out.append((starts[k] - 0.01, end - 0.01, pitch))  # the valve speaks about 10 ms after its note starts
    return out


LEAD_BIAS = 0.1  # the ridge reads a tenth of a semitone sharp: the median of the single-pitch notes' readings


def in_tune(line):
    """A bent-lead note's pitch line, in tune: every point it rests on (a single pitch, the start and end of a bend, the
    turns of a shake) on the nearest semitone, and only the points passing between them, in the middle of a bend, left
    where the ridge read them. The ridge scatters by up to half a semitone, so read literally the held notes sound out."""
    q = [p - LEAD_BIAS for p in line]
    out = []
    for i, p in enumerate(q):
        passing = 0 < i < len(q) - 1 and (q[i - 1] < p < q[i + 1] or q[i - 1] > p > q[i + 1]) and abs(q[i + 1] - q[i - 1]) > 0.6
        out.append(p if passing else float(round(p)))
    return out


def arrange_solo_guitar(downbeats, beats):
    """Angus Young's lead guitar solo, then the fills on the beat grid; bends rise over the first half of the note,
    and long notes shake."""
    def beat(bar, b):
        bar, b = bar + int(b // 4), b % 4
        return float(downbeats[bar - 1] + (downbeats[bar] - downbeats[bar - 1]) * b / 4)

    notes = list(SOLO)
    for bar in (115, 117, 119, 121):
        notes += [(beat(bar, b), beat(bar, b + n) - beat(bar, b) - 0.02, midi, up) for b, n, midi, up in FILL]
    t, _, midi, up = notes[-1]
    notes[-1] = (t, FILL_END - t, midi, up)
    def sound(t, dur, midi, bend, gain=None):
        """High up the valve speaks flat, by about 2.4 semitones rising away with a 45 ms time constant: on short notes that is
        most of the note, so the pitch starts as much higher. The gap closes as it speaks."""
        xs = sorted({0.0, 1.0, *(x for x, _ in bend), *(min(1.0, k / dur) for k in (0.015, 0.03, 0.05, 0.075, 0.1, 0.14, 0.18))})
        curve = [(x, float(np.interp(x, [q for q, _ in bend], [v for _, v in bend])) + SCOOP * float(np.clip((midi - 62) / 11, 0, 1) * np.exp(-x * dur / 0.045))) for x in xs]
        return event(t, dur, midi, 0.92, art="solo", bend=curve, gain=gain)

    out = []
    for t, dur, midi, up in notes:
        bend = [(0, 0), (0.5, up), (1, up)] if up else [(0, 0), (1, 0)]
        if not up and dur >= 0.6:  # vibrato at 5.5 Hz after a quarter second
            k = np.arange(0, dur - 0.25, 1 / 22)
            bend = [(0, 0), *(((0.25 + x) / dur, 0.35 * float(np.sin(2 * np.pi * 5.5 * x))) for x in k)]
        out.append(sound(t, dur, midi, bend))
    for a, b, pitch in on_grid(LEAD, beats):
        line = in_tune(pitch * 2 if len(pitch) == 1 else pitch)
        midi = round(line[0])
        out.append(sound(a, b - a, midi, [(k / (len(line) - 1), p - midi) for k, p in enumerate(line)]))
    return out


def chant_events(downbeats):
    """(start, end, kind, velocity) of the gang chant up to bar 35: five quarter-note "ah"s from beat 4, every two
    bars (bars 5-28, the last six after a "Thun-der!", growing to the last), four bare "Thun-der!"s, and the calls after
    the solo and in the last chorus. `kind` is "thunder" or the "ah"'s place in its call, 0-4."""
    def beat(bar, b):  # 1-based bar, 0-based beat that may run past the bar
        bar, b = bar + b // 4, b % 4
        return float(downbeats[bar - 1] + (downbeats[bar] - downbeats[bar - 1]) * b / 4)

    out = []
    for bar in [*range(5, 36, 2), 115, 117, 119, 121, 149, 151, 153]:
        if 17 <= bar < 36:
            out += [(beat(bar, k), beat(bar, k + 1) - 0.03, "thunder", 0.8) for k in (0, 1)]
        if bar <= 27 or bar > 100:
            swell = min(0.7, 0.25 + 0.45 * (bar - 5) / 22)
            out += [(beat(bar, 3 + k), beat(bar, 4 + k) - 0.04, k, swell) for k in range(5)]
    return out


CALL_NOTES = [50, 50, 52, 54, 52]  # D3 D3 E3 F#3 E3, from the guide vocal (chimera-rock.ts has the bends)


# The same bends as the singers', as semitones from D3 (chimera-rock.ts, CALL and ANSWER)
CALL_BENDS = [
    [(0, -3.5), (0.12, -0.3), (0.2, 0), (0.5, 0), (0.6, -2), (0.7, -4), (0.9, -3.4)],
    [(0, -1.6), (0.1, -0.3), (0.25, 0), (1, 0.2)],
    [(0, 1.2), (0.17, 2), (0.5, 2), (0.65, 0.2), (0.8, -0.3), (1, 0)],
    [(0, 0.8), (0.1, 2), (0.3, 2.5), (0.5, 3.7), (0.7, 3.8), (0.95, 2.9)],
    [(0, 2.5), (0.2, 1.8), (0.33, 0.5), (0.5, -1.8), (0.7, -3.5), (1, -4.7)],
]


def arrange_rasp(downbeats):
    """A raspy fart behind the gang, on the "ah" calls' own notes and bends."""
    return [event(a, b - a, 50, 0.35 + 0.75 * vel, bend=CALL_BENDS[kind])
            for a, b, kind, vel in chant_events(downbeats) if kind != "thunder"]


VERSE_ANSWERS = [(70.6, 71.7), (77.8, 78.9), (85.0, 86.1), (92.2, 93.4)]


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
    # resonance, and the voices' own rate is a 115-185 Hz spread. Replace it with the guide vocal's notes on the beat grid.
    for vid in out:
        out[vid] = [n for n in out[vid] if n["t"] >= 63.2]
    # After that only the verse 1 "(thunder)" answers and the later calls are the gang's; the stem shows no
    # separate backing pitch elsewhere (the width is the lead's and the asides').
    later, out["alto"], out["ten"], out["sop"] = out["ten"], [], [], []
    for n in later:
        t = n["t"]
        for a, b in VERSE_ANSWERS:
            if a <= t < b:
                out["ten"].append(event(t, n["dur"], 45, n["vel"]))
                out["alto"].append(event(t, n["dur"], 57, n["vel"] * 0.93))
    for start, end, kind, vel in chant_events(downbeats):
        note = 45 if kind == "thunder" else CALL_NOTES[kind]
        out["ten"].append(event(start, end - start, note, vel * 0.88))
        out["alto"].append(event(start, end - start, note + 12, vel * 0.82))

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
    riff_part, riff_bars = arrange_riff_guitar(data, beats, downbeats, duration)
    solo_part = arrange_solo_guitar(downbeats, beats)
    vox_parts = arrange_backing_vocals(data, beats, downbeats, duration, rhythm_notes=rhythm_part)

    rasp_part = arrange_rasp(downbeats)

    all_parts = {
        "bd": (drum_parts["bd"], "Multi-band low-frequency flux peak detection on 24 kHz drums stem."),
        "snare": (drum_parts["snare"], "Multi-band mid-crack flux peak detection on 24 kHz drums stem."),
        "cym": (drum_parts["cym"], "High-band air flux detection (including quiet intro quarter-note pulse) on 24 kHz drums stem."),
        "cb": (bass_part, "Autocorrelation-guided harmonic comb Viterbi ridge with 8th-note flux re-attack splitting on bass stem."),
        "riff": (riff_part, "Published B-string hammer-on/pull-off tab templates aligned to tracked beat grid and stem-verified on stereo-unmixed right guitar channel to bar 52, then continued on the grid to bar 156, with the slowing outro."),
        "riff2": (with_strokes(arrange_riff_double(riff_part, downbeats, -1), downbeats, -1), "Power chords in bars 53-60 with the rhythm guitar; the riff from bar 66, a rougher double for the left channel."),
        "riff3": (with_strokes(arrange_riff_double(riff_part, downbeats, 1), downbeats, 1), "Power chords in bars 53-60 with the rhythm guitar; the riff from bar 66, a rougher double for the right channel."),
        "rhythm": (with_strokes(rhythm_part, downbeats, 0), "Power-chord template Viterbi tracker with strum-flux onset segmentation on left/mid guitar channels; bars 53-60 a two-bar figure of ringing power chords (STROKES)."),
        "solo": (solo_part, "Published tab pitches and bends for the main solo (Bars 107-114) aligned to the guitars stem; the fills to Bar 123 on the beat grid, with the \"ah\" calls; the bent lead of 252-279 s off the stem's ridge."),
        "ten": (vox_parts["ten"], "Gang chant on the rhythm guitar's root, low octave: beat grid to bar 35, then the verse 1 answers and final 'ah's from the stem's onsets."),
        "alto": (vox_parts["alto"], "Gang chant an octave above ten."),
        "rasp": (rasp_part, "The gang's 'ah' calls on the beat grid, with the guide vocal's notes and bends."),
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
