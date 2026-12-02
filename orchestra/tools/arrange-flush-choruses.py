#!/usr/bin/env python3
"""Can't Flush This: instrument choruses and the "Stop … plumber time!" break.

    python orchestra/tools/arrange-flush-choruses.py SOURCE_SCORE OUT_SCORE \
        [--control IN_CONTROL OUT_CONTROL] [--source-align IN_JSON OUT_JSON]

SOURCE_SCORE is the transcribed score this pass starts from (orchestra/songs/cant-flush-this at c36fcc0),
OUT_SCORE the directory to write (normally orchestra/songs/cant-flush-this). The pass is deterministic and
always rebuilds from SOURCE_SCORE, so running it twice gives the same files.

1. The break. The source plays straight through "Stop, plumber-time!" (bar 60). Three bars are inserted at
   the bar-60 downbeat (T1). Everything at or after T2 (bar 60, beat 3.75, just before the verse pickup "Now")
   moves 3 bars later. The new bars 60-63 are:
     bar 60  "Stop!" on the downbeat with a tutti stab, then the band is dead silent;
     bar 61  silence; "plum-ber" on beats 4 and 4½ as the pickup;
     bar 62  "TIME!" on the downbeat: crash and the band slam back in on the riff from the top
             (the transcribed bar 61); the horns play the hook;
     bar 63  the transcribed answer bar 62 up to beat 3.75, then the verse resumes as before.
2. The chorus-2 "(Stop. Plumber!)" (bar 40) gets the same idea without moving time: a stab on the bar-40
   downbeat, the drums drop out under "Stop. Plumber!", and the band slams back in on bar 41 with a crash.
3. Instrument choruses, built up across the song (all on the 133.14 BPM grid, in A minor):
     - the soprano hook valve becomes a two-voice horn section: the riff an octave above the keys' riff
       double, in diatonic thirds, staccato, at the transcribed riff attacks;
     - the hook figure "Can't flush this" (G–E–C, the median vocal-stem pitches of the hook words, two
       octaves up with a third below) where the band takes the hook;
     - the keys double their riff an octave higher from chorus 2;
     - crashes on chorus downbeats, snare fills into the next section, claps (snare flams) on 2 and 4
       in the last chorus and the outro;
     - the outro becomes an instrumental chorus that ends on a tutti button.
   Chorus 1: unison horns on the riff bars, one crash, a fill.
   Chorus 2: horns in thirds on the riff bars, keys octave double, crashes every two bars, fill into the stop.
   Chorus 3: horns in thirds on every riff note, keys octave double, crashes, claps, the instrumental hook
   in its last bar. Outro: everything plus the hook figure every other bar and the final button.
Notes added here carry "src": "arrangement"; every other note is the transcription, moved only by the break.
"""
import argparse
import copy
import json
import re
from pathlib import Path

BPM = 133.14
BEAT = 60 / BPM
BAR = 4 * BEAT
ORIGIN = 0.9  # bar 1 downbeat (drum stem)
INSERT = 3 * BAR


def tb(bar, beat=1.0):
    """Time of `bar` (1-based), `beat` (1-based, fractional) on the source grid."""
    return ORIGIN + (bar - 1) * BAR + (beat - 1) * BEAT


T1 = tb(60)          # "Stop!" downbeat; the inserted bars start here
T2 = tb(60, 3.75)    # the source resumes here, 2 bars later
GAP_END = T2 + INSERT
BAND = ["bd", "snare", "cym", "cb", "pno"]
A_MINOR = [9, 11, 0, 2, 4, 5, 7]  # pitch classes A B C D E F G


def third_above(midi):
    pc = midi % 12
    k = A_MINOR.index(pc)
    up = A_MINOR[(k + 2) % 7]
    return midi + (up - pc) % 12


def warp(t):
    if t < T1 - 0.03:
        return t
    if t >= T2:
        return t + INSERT
    return None


def new_bar(old_bar):
    """Bar number after the break for a source bar."""
    return old_bar + 3 if old_bar >= 61 else old_bar


def nt(bar, beat=1.0):
    """Time of `bar`, `beat` on the NEW grid (bars after 63 are source bars + 3)."""
    return tb(bar, beat)


def note(t, dur, midi, vel, **extra):
    return dict(t=round(t, 4), dur=round(dur, 4), midi=midi, vel=round(min(1.0, max(0.05, vel)), 3), src="arrangement", **extra)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("source", type=Path)
    ap.add_argument("out", type=Path)
    ap.add_argument("--control", nargs=2, type=Path, metavar=("IN", "OUT"),
                    help="private flush-vocal-control.json to warp onto the new timeline")
    ap.add_argument("--source-align", nargs=2, type=Path, metavar=("IN", "OUT"),
                    help="private source CTC alignment (align-flush.py) to warp for check-flush-sync.py")
    args = ap.parse_args()
    src, out = args.source, args.out
    parts = {p.stem: json.loads(p.read_text()) for p in sorted((src / "parts").glob("*.json"))}
    form = json.loads((src / "data/form.json").read_text())
    roster = json.loads((src / "data/roster.json").read_text())
    voices = json.loads((src / "data/voices.json").read_text())
    notes = {k: v["notes"] for k, v in parts.items()}

    # ---------------------------------------------------------------- 1. the break: move the source
    moved = {}
    for pid, ns in notes.items():
        res = []
        for n in ns:
            t = warp(n["t"])
            if t is None:
                continue
            m = dict(n, t=round(t, 4))
            if n["t"] < T1 and n["t"] + n["dur"] > T1 - 0.02:  # nothing rings into the stop
                m["dur"] = round(max(0.03, T1 - 0.02 - n["t"]), 4)
            res.append(m)
        if pid in BAND:  # new bars 62-63 (to beat 3.75): the transcribed riff and answer bars 61-62, one bar later
            res += [dict(n, t=round(n["t"] + BAR, 4)) for n in ns if tb(61) - 0.03 <= n["t"] < tb(62, 3.75)]
        moved[pid] = res
    notes = moved
    # The keys' top fills (B5 and above, six transcribed notes) click: the shipped mix already reached -0.5 dBTP
    # on one of them. Keep their pitch and timing; cap the velocity.
    for n in notes["pno"]:
        if (n["midi"] or 0) >= 83 and n["vel"] > 0.75:
            n["vel"] = 0.75
    riff = sorted((n for n in notes["pno"] if n.get("art") == "riff"), key=lambda n: n["t"])

    def riff_in(bar0, bar1, odd_only=False, first4=False):
        """Transcribed riff attacks (keys register) in NEW bars [bar0, bar1]."""
        sel = []
        for b in range(bar0, bar1 + 1):
            if odd_only and b % 2 == 0:  # before the break the riff starts on odd bars
                continue
            ns = [n for n in riff if nt(b) - 0.06 <= n["t"] < nt(b + 1) - 0.06]
            sel += ns[:4] if first4 else ns
        return sel

    add = {k: [] for k in notes}

    def horns(ns, thirds=True, vel=0.8, dur=0.2):
        for n in ns:
            lo = n["midi"] + 12
            v = vel * (0.55 + 0.45 * n["vel"])  # follow the source dynamics (the outro fade)
            add["sop"].append(note(n["t"], min(dur, n["dur"]), lo, v))
            if thirds:
                add["sop"].append(note(n["t"], min(dur, n["dur"]), third_above(lo), v * 0.85))

    def keys_octave(ns, vel=0.45):
        for n in ns:
            add["pno"].append(note(n["t"], n["dur"], n["midi"] + 12, vel * n["vel"]))

    def crash(t, vel=0.9, dur=0.45):
        add["cym"].append(note(t, dur, None, vel, art="roll"))

    def fill(bar, beat=4.0, n=4, v0=0.55, v1=0.95):
        for k in range(n):
            add["snare"].append(note(nt(bar, beat + k * 0.25), 0.085, None, v0 + (v1 - v0) * k / max(1, n - 1)))

    HOOK = [(3.5, 0.2, 79, 76), (4.0, 0.2, 76, 72), (4.5, 0.34, 72, 69)]  # G–E–C over E–C–A

    def hook(bar, vel=0.85):
        for beat, d, hi, lo in HOOK:
            add["sop"].append(note(nt(bar, beat), d, hi, vel))
            add["sop"].append(note(nt(bar, beat), d, lo, vel * 0.85))

    def claps(bar0, bar1, vel=0.6):
        for b in range(bar0, bar1 + 1):
            for beat in (2, 4):
                t = nt(b, beat)
                if any(abs(n["t"] - t) < 0.06 for n in notes["snare"]):
                    add["snare"].append(note(t - 0.022, 0.05, None, vel))

    def stab(t, vel=0.95, horns_chord=(69, 72, 76), keys_chord=(57, 60, 64, 69), bass=33, dur=0.24):
        for m in horns_chord:
            add["sop"].append(note(t, dur, m, vel))
        for m in keys_chord:
            add["pno"].append(note(t, dur, m, vel * 0.8))
        if bass:
            add["cb"].append(note(t, dur + 0.06, bass, vel))
        add["bd"].append(note(t, 0.105, None, vel))
        add["snare"].append(note(t, 0.085, None, vel))
        crash(t, vel, 0.55)

    def clear(pids, t0, t1):
        for pid in pids:
            notes[pid] = [n for n in notes[pid] if not (t0 <= n["t"] < t1)]

    # The soprano valve becomes the horn section (it only doubled the alto an octave up, about 20 dB under the mix).
    notes["sop"] = []

    # ---- chorus 1 (bars 17-20): unison horns on the riff bars, a crash, a fill into verse 2
    horns(riff_in(17, 20, odd_only=True, first4=True), thirds=False, vel=0.7)
    crash(nt(17), 0.8)
    fill(20, 4.0, 4, 0.5, 0.85)

    # ---- chorus 2 (bars 35-39): horns in thirds on the riff bars, keys octave, crashes, fill into the stop
    horns(riff_in(35, 39, odd_only=True), vel=0.8)
    keys_octave(riff_in(35, 39))
    for b in (35, 37, 39):
        crash(nt(b), 0.85)
    fill(39, 4.0, 4, 0.55, 0.95)
    # bar 40 "(Stop. Plumber!)": stab on the downbeat, the band drops out, slams back on bar 41
    clear(BAND, nt(40) + 0.12, nt(41) - 0.03)
    stab(nt(40), 0.9, horns_chord=(67, 71, 74), keys_chord=(55, 59, 62, 67), bass=None)  # G: the answer bar's chord
    crash(nt(41), 0.95)
    horns(riff_in(41, 41, first4=True), thirds=True, vel=0.75)

    # ---- chorus 3 (bars 49-52): horns in thirds on every riff note, keys octave, crashes, claps, the hook
    horns(riff_in(49, 52), vel=0.85)
    keys_octave(riff_in(49, 52), 0.5)
    for b in (49, 51):
        crash(nt(b), 0.9)
    claps(49, 52)
    hook(52, 0.9)

    # ---- the break (new bars 60-63)
    stab(nt(60), 1.0, dur=0.2)              # STOP!
    crash(nt(62), 1.0, 0.6)                 # TIME!
    add["bd"].append(note(nt(62), 0.105, None, 1.0))
    add["snare"].append(note(nt(62), 0.085, None, 1.0))
    horns(riff_in(62, 62, first4=True), vel=0.9)
    keys_octave(riff_in(62, 63), 0.5)
    hook(62, 0.95)                          # the band takes the hook
    horns(riff_in(63, 63), vel=0.8)
    # the rap valve doubles the calls: Stop!  plum-ber  TIME!
    for beat_t, d, m in ((nt(60), 0.26, 64), (nt(61, 4), 0.2, 60), (nt(61, 4.5), 0.18, 61), (nt(62), 0.4, 64)):
        add["rap"].append(note(beat_t, d, m, 0.96))

    # ---- outro (source bars 71-80 → new 73-82): the instrumental chorus and a button
    o0, o1 = new_bar(71), new_bar(80)
    horns(riff_in(o0, o1), vel=0.85)
    keys_octave(riff_in(o0, o1), 0.5)
    for b in (o0, o0 + 4, o0 + 8):
        crash(nt(b), 0.9)
    claps(o0, o1)
    for b in range(o0 + 1, o1 + 1, 2):
        riffv = [n["vel"] for n in riff_in(b, b)] or [0.7]
        hook(b, 0.85 * (0.55 + 0.45 * sum(riffv) / len(riffv)))
    fill(o1, 4.0, 4, 0.45, 0.75)
    end = nt(o1 + 1)
    clear(list(notes), end - 0.03, 1e9)  # the source's last stray notes; the button ends the song
    stab(end, 0.8, dur=0.5)

    for pid in notes:
        notes[pid] = sorted(notes[pid] + add[pid], key=lambda n: (n["t"], n.get("midi") or 0))

    # ---------------------------------------------------------------- the lyrics and sections
    words = form["lyrics"]
    stop_i = next(i for i, w in enumerate(words) if w["text"] == "Stop," and w["label"] == "ANGELIC BRIDGE")
    assert words[stop_i + 1]["text"] == "plumber-time!"
    new_words, origin = [], []
    for i, w in enumerate(words):
        if i in (stop_i, stop_i + 1):
            continue
        t = warp(w["t"])
        assert t is not None, w
        new_words.append(dict(w, t=round(t, 4)))
        origin.append(i)
    line, label, phrase = "Stop, plumber time!", "PLUMBER TIME", words[stop_i]["phrase"]
    brk = [
        dict(t=round(nt(60), 4), dur=0.3, text="Stop,", phrase=phrase, line=line, label=label),
        dict(t=round(nt(61, 4), 4), dur=0.4, text="plumber", phrase=phrase, line=line, label=label),
        dict(t=round(nt(62), 4), dur=0.45, text="time!", phrase=phrase, line=line, label=label),
    ]
    new_words[stop_i:stop_i] = brk
    origin[stop_i:stop_i] = [None, None, None]
    form["lyrics"] = new_words

    def wt(t):
        w = warp(t)
        return round(w if w is not None else t, 4)

    secs = []
    for s in form["sections"]:
        s = copy.deepcopy(s)
        if s["name"] == "Angelic Bridge":
            # The Stop/plumber camera cue (from the lyric times) covers bars 60-61; the new section starts after
            # the bar-61 downbeat so the band camera's bar count frames the full band on the bar-62 slam.
            s["end"] = round(nt(61) + 0.05, 4)
            s["sourceWindows"] = [w for w in s["sourceWindows"] if w[0] < stop_i]
            secs.append(s)
            secs.append(dict(name="Plumber Time", start=round(nt(61) + 0.05, 4), end=round(GAP_END, 4),
                             lyricStart=stop_i, sourceWindows=[[stop_i, round(nt(60) - 0.25, 4), round(nt(62, 2.2), 4)]]))
            continue
        if s["start"] >= T1:
            s["start"] = round(GAP_END, 4) if s["start"] < T2 else wt(s["start"])
            s["end"] = wt(s["end"])
            s["lyricStart"] += 1
            s["sourceWindows"] = [[w[0] + 1, wt(w[1]) if w[1] >= T2 else round(GAP_END - 0.25, 4), wt(w[2])]
                                  for w in s["sourceWindows"]]
        secs.append(s)
    form["sections"] = secs

    # ---------------------------------------------------------------- roster and voices
    for m in roster["members"]:
        if m["id"] == "sop":
            m.update(name="Horn section", section="brass", range=[55, 84],
                     voice={"preset": "reveille", "swell": 0.02})
    voices["sop"] = {
        # the One-Winged Angel trumpet's fitted voice, with a fast swell for staccato stabs
        "spec": {"preset": "reveille", "pressure": 0.974, "tension": 0.732, "wetness": 0.139, "flutter": 0.533,
                 "cheeks": 0.206, "breath": 0.181, "potency": 0.332, "room": 0.05, "decay": 0.18, "surface": 2,
                 "swell": 0.02, "stealth": 0, "clench": 0},
        "gain": HORN_GAIN,
    }

    # ---------------------------------------------------------------- write
    for pid, p in parts.items():
        p["notes"] = notes[pid]
        if pid == "sop":
            p["range"] = [55, 84]
            p["method"] = ("Arrangement, not transcription: a two-voice horn section on the transcribed riff attacks "
                           "(an octave above the keys, diatonic thirds) and the hook figure G–E–C from the vocal stem's "
                           "median hook pitches. Written by tools/arrange-flush-choruses.py.")
        (out / "parts" / f"{pid}.json").write_text(json.dumps(p, indent=1, ensure_ascii=False) + "\n")
    (out / "data/form.json").write_text(json.dumps(form, indent=1, ensure_ascii=False) + "\n")
    (out / "data/roster.json").write_text(json.dumps(roster, indent=2, ensure_ascii=False) + "\n")
    (out / "data/voices.json").write_text(json.dumps(voices, indent=2, ensure_ascii=False) + "\n")
    added = {k: len(v) for k, v in add.items() if v}
    print(f"break: T1 {T1:.4f} s, T2 {T2:.4f} s, +{INSERT:.4f} s; song end {secs[-1]['end']} s")
    print("added notes:", added, "| sop (horns) total", len(notes["sop"]))

    # ---------------------------------------------------------------- private timelines
    if args.control:
        c = json.loads(args.control[0].read_text())
        hop, frames = c["hop"], c["frames"]
        n_new = len(frames) + round(INSERT / hop)
        silent = [0.0, 0.0, 0.0, 0.0]
        stop_old = words[stop_i]["t"], words[stop_i + 1]["t"], words[stop_i + 1]["t"] + words[stop_i + 1]["dur"]
        # new word spans ← source spans (Stop | plum-ber | time), stretched linearly
        spans = [((brk[0]["t"], brk[0]["t"] + brk[0]["dur"]), (stop_old[0], stop_old[0] + words[stop_i]["dur"])),
                 ((brk[1]["t"], brk[1]["t"] + brk[1]["dur"]), (stop_old[1], stop_old[1] + 0.6 * (stop_old[2] - stop_old[1]))),
                 ((brk[2]["t"], brk[2]["t"] + brk[2]["dur"]), (stop_old[1] + 0.6 * (stop_old[2] - stop_old[1]), stop_old[2]))]
        res = []
        for k in range(n_new):
            t = k * hop
            if t < T1 - 0.03:
                src_t = t
            elif t >= GAP_END:
                src_t = t - INSERT
            else:
                src_t = next((o0 + (t - n0) / (n1 - n0) * (o1 - o0) for (n0, n1), (o0, o1) in spans if n0 <= t < n1), None)
            j = None if src_t is None else round(src_t / hop)
            res.append(frames[j] if j is not None and 0 <= j < len(frames) else silent)
        args.control[1].write_text(json.dumps(dict(c, frames=res)))
        print(f"control: {len(frames)} → {len(res)} frames")
    if args.source_align:
        rows = json.loads(args.source_align[0].read_text())
        res = []
        for i, (w, o) in enumerate(zip(new_words, origin)):
            if o is None:  # re-timed words have no source performance: compare against the cue
                r = dict(index=i, text=w["text"], section="Plumber Time", voice="source", t=w["t"], restructured=True)
            else:
                r = dict(rows[o], index=i, t=round(wt(rows[o]["t"]), 4))
                for k in ("end",):
                    if k in r:
                        r[k] = wt(r[k])
            res.append(r)
        args.source_align[1].write_text(json.dumps(res, indent=2) + "\n")


HORN_GAIN = 0.5

if __name__ == "__main__":
    main()
