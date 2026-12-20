"""Compile timed phonetic gestures to SH-2 control frames. No audio input."""

import math
import re
import struct
from song import SONG

RATE = 16000
HOP = 96
BPM = 175
FRAME = struct.Struct(">Ihh12hI")

# Adult male formants from CHIMERA 1061b98, vowelTargets.generated.json
# (the measured 'formants' field). See ../tools/chimera-heads/CHIMERA-LICENSE.
VOWELS = {
    "i": (337, 2225, 2901, 3909),
    "I": (424, 2031, 2603, 3750),  # i ɪ
    "E": (570, 1768, 2551, 3739),
    "A": (623, 1714, 2597, 3819),  # ɛ æ
    "a": (731, 1337, 2541, 3988),
    "O": (625, 1010, 2443, 3951),  # ɑ ɔ
    "o": (496, 915, 2308, 3789),
    "U": (378, 997, 2238, 3732),  # o u
    "V": (622, 1212, 2394, 3814),
    "@": (503, 1456, 2344, 3595),  # ʌ ə
    "R": (463, 1362, 1820, 3216),
    "u": (467, 1126, 2284, 3715),  # ɝ ʊ
}
# Duration in ms, pulse strength, aspiration, and four resonance centres.
GESTURES = {
    "d": (74, 0.56, 0.78, (280, 1780, 3200, 4500)),
    "t": (74, 0, 0.84, (600, 2200, 3900, 5100)),
    "k": (85, 0, 0.86, (500, 1700, 2500, 3900)),
    "g": (76, 0.48, 0.88, (260, 1580, 2300, 3400)),
    "p": (55, 0, 0.32, (400, 850, 1800, 3300)),
    "b": (72, 0.46, 0.8, (350, 900, 2000, 3600)),
    "s": (104, 0, 1.0, (900, 3200, 5100, 6500)),
    "z": (109, 0.8, 0.38, (260, 2200, 4100, 5650)),
    "S": (95, 0, 0.9, (500, 1950, 2800, 4100)),
    "j": (162, 0.16, 1.15, (300, 1750, 2650, 3900)),
    "v": (74, 0.35, 0.4, (285, 1300, 2600, 4300)),
    "f": (110, 0, 0.85, (700, 1550, 3500, 5600)),
    "m": (82, 0.65, 0.02, (260, 950, 2200, 3100)),
    "n": (80, 0.65, 0.02, (290, 1700, 2600, 3500)),
    "l": (67, 0.65, 0.01, (380, 1100, 2700, 3600)),
    "r": (66, 0.68, 0.01, (390, 1270, 1650, 3200)),
    "y": (77, 0.68, 0.01, (260, 2380, 3010, 3800)),
    "w": (63, 0.62, 0.01, (275, 730, 2150, 3450)),
    "h": (135, 0, 0.6, VOWELS["A"]),
    "D": (52, 0.47, 0.23, (270, 1550, 2900, 4800)),
}


def segments(phones, length):
    vowels = "".join(VOWELS)
    onset, vowel, coda = re.fullmatch(rf"([^{vowels}]*)([{vowels}]+)([^{vowels}]*)", phones).groups()
    consonants = sum(GESTURES[c][0] for c in onset + coda)
    scale = min(1, length * 0.62 / max(1, consonants))
    held = length - scale * consonants
    for c in onset:
        yield c, GESTURES[c][0] * scale
    if len(vowel) == 2:
        tail = min(260, 0.39 * held)
        yield vowel[0], held - tail
        yield vowel[1], tail
    else:
        yield vowel, held
    for c in coda:
        yield c, GESTURES[c][0] * scale


def target(c, t, duration):
    # Relative amplitudes alternate in sign for the parallel vocal resonators.
    if c in VOWELS:
        return VOWELS[c], (75, 105, 145, 220), (1, -0.54, 0.27, -0.13), 1, 0.012
    _, pulse, noise, centres = GESTURES[c]
    if c in "mn":
        return centres, (90, 150, 260, 300), (1, -0.12, 0.09, -0.04), pulse, noise
    if c in "lrwyh":
        return centres, (100, 135, 180, 250), (1, -0.5, 0.23, -0.1), pulse, noise
    if c in "dgb" and t < duration * 0.55:
        return centres, (100, 230, 280, 330), (0.65, -0.1, 0.07, -0.03), pulse, 0.01
    if c in "dtkgpb":
        noise *= 0 if t < duration * 0.5 else math.exp(-(t - duration * 0.5) / 14)
    if c == "z":
        return centres, (90, 180, 350, 500), (0.86, -0.23, 0.39, -0.37), pulse, noise
    if c in "vD":
        return centres, (85, 350, 570, 780), (0.81, -0.2, 0.36, -0.44), pulse, noise
    return centres, (120, 350, 570, 780), (0.24, -0.37, 0.88, -0.79), pulse, noise


def score():
    # Interpolate in acoustic space before quantising the stable pole pairs.
    previous = SONG[0][1]
    state = None
    beat = 0
    frame = 0
    for cue, (_, midi, beats, phones) in enumerate(SONG):
        beat += beats
        end = round(beat * 60 / BPM * RATE / HOP)
        start = frame
        length = (end - start) * HOP * 1000 / RATE
        # Breathe between phrases and carry the vowel through split words.
        if cue in (9, 19, 27, 34, 50):
            release = 190
        elif cue + 1 < len(SONG) and SONG[cue + 1][0].startswith("+"):
            release = 6
        else:
            release = 24
        offset = 0
        for c, duration in segments(phones, length - release):
            stop = start + round((offset + duration) * RATE / (HOP * 1000))
            while frame < stop:
                ms = (frame - start) * HOP * 1000 / RATE
                freq, width, levels, pulse, noise = target(c, ms - offset, duration)
                wanted = freq + width + levels
                if state is None:
                    state = wanted
                speed = 0.21 if c in VOWELS or c in "lrwy" else 0.65
                state = [a + speed * (b - a) for a, b in zip(state, wanted)]
                note = midi + (previous - midi) * max(0, 1 - ms / 65) ** 2
                note += 0.18 * min(1, ms / 340) * math.sin(2 * math.pi * 5.3 * ms / 1000)
                hz = 440 * 2 ** ((note - 69) / 12)
                env = min(1, (ms + 5) / 23, (length - release - ms) / 52)
                env *= 0.89 + 0.11 * math.sin(math.pi * ms / length)
                coeff = []
                for f, b, g in zip(state[:4], state[4:8], state[8:]):
                    angle = math.tau * f / RATE
                    radius = math.exp(-math.pi * b / RATE)
                    coeff.extend(
                        round(x * 16384)
                        for x in (2 * radius * math.cos(angle), -(radius**2), g * math.sin(angle))
                    )
                yield FRAME.pack(
                    round(hz * 2**32 / RATE),
                    round(5200 * pulse * env * (150 / hz) ** 0.45),
                    round(4600 * noise * env),
                    *coeff,
                    cue,
                )
                frame += 1
            offset += duration
        while frame < end:
            yield FRAME.pack(1, 0, 0, *coeff, cue)
            frame += 1
        previous = midi
    for _ in range(250):
        yield FRAME.pack(1, 0, 0, *coeff, len(SONG) - 1)
    yield bytes(FRAME.size)  # zero phase increment rewinds the song
