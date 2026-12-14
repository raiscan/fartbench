"""Harmonic reduction of the bass and backing stems. One chord per bar, / for half-bars."""

from bisect import bisect_right


TRIADS = {
    'Cm': (48, 51, 55), 'Eb': (51, 55, 58), 'Fm': (41, 44, 48), 'Gm': (43, 46, 50),
    'G': (43, 47, 50), 'Ab': (44, 48, 51), 'Bb': (46, 50, 53),
}
VERSE = 'Cm Cm Ab Ab Bb Bb Cm Cm'
RIFF = 'Cm Cm Ab Ab Fm Fm'
WAVES = 'Fm Fm Cm Cm Ab Ab Bb Bb'
WINGS = 'Eb Bb Ab Ab Cm Bb Ab Ab'
LOST = 'Cm Ab Cm Eb Fm Fm Bb Bb'
REFRAIN = 'Ab Ab Cm Cm Bb Bb Gm Gm Ab Ab Cm Cm Bb Bb'
BRIDGE = 'Cm Cm Ab Bb Cm Cm Ab Bb'
SCALES = 'Cm Cm Gm Ab/Bb Cm Cm Gm Ab/Bb'
FILL = 'Ab/Cm Bb/Cm Ab Bb Cm/Ab Bb/Cm Gm Ab/Bb'
SOLO = 'Cm Cm Ab Ab Bb Bb Cm Cm'
PROGRESSION = [
    'Cm Cm Cm Cm Bb Bb Ab Gm Cm Cm Cm Cm Ab Ab Gm G',
    RIFF+' Ab Bb', RIFF+' Gm G', VERSE+' '+VERSE, VERSE, WAVES, WINGS+' '+LOST,
    REFRAIN, BRIDGE+' '+BRIDGE+' Cm Cm', VERSE, VERSE, WAVES, WINGS, LOST, REFRAIN,
    BRIDGE+' '+BRIDGE+' Cm',
    'Bb Cm Bb Cm Bb Cm Cm Ab Ab Cm Bb Cm Ab Cm Cm Ab Ab Ab',
    SCALES, FILL, SCALES, FILL, 'Cm Cm Ab Ab Cm Cm Cm Ab Gm G',
    SOLO+' '+SOLO, WAVES, WINGS+' Cm Ab Cm Eb', 'Fm Fm Cm Bb',
    'Ab Ab Cm Cm Bb Bb Gm Ab/Bb Ab Ab Cm Cm Bb Bb Cm Cm',
    'Cm Cm Ab Ab Bb Bb Eb Eb Cm Cm Ab Ab Bb Bb G G',
    REFRAIN, RIFF+' Ab Bb '+RIFF+' Gm G', 'Cm Cm Eb Eb Fm Fm', 'Gm Gm Gm Gm Fm Bb Cm Cm',
]


class Harmony:
    def __init__(self, chart):
        self.starts = []
        self.chords = []
        for k, ((start, name), line) in enumerate(zip(chart.sections, PROGRESSION, strict=True)):
            stop = chart.sections[k+1][0] if k+1 < len(chart.sections) else chart.end
            bar = 4 * chart.ppq
            if len(line.split()) != (stop-start+bar-1)//bar:
                raise ValueError(f'Check bar count for {name}')
            for i, symbol in enumerate(line.split()):
                chords = symbol.split('/')
                for j, chord in enumerate(chords):
                    self.starts.append(start + bar*i + j*bar//len(chords))
                    self.chords.append(TRIADS[chord])

    def at(self, tick):
        return self.chords[max(0, bisect_right(self.starts, tick)-1)]


def cast(i):
    """Unison answers on the way up, the full seven only at the peaks."""
    singers = ['flame-body']
    chorus = 20 <= i <= 23 or 41 <= i <= 44 or i >= 55
    whoa = 45 <= i <= 50
    if chorus or whoa or i in (13, 15, 16, 18, 19, 34, 36, 37, 39, 40, 52, 53, 54):
        singers.append('flame-scream')
    if chorus or whoa or i in (19, 40, 53, 54):
        singers.append('flame-crown')
    if chorus or whoa or i in (16, 37, 51, 52, 53, 54):
        singers.append('flame-root')
    if i in (13, 16, 23, 34, 37, 40, 43, 44, 48, 49, 50, 54) or i >= 55:
        singers.extend(['flame-west', 'flame-east'])
    return singers


# Voicings for the refrain. The lead reaches C5 on the change to Ab, so
# the outside voices land on Ab4 and Eb5. The top line holds across repeated
# syllables and resolves to the fifth on the higher ending of the last chorus.
OUTSIDE = [
    ([60, 63, 65, 68, 68, 68, 67, 62, 63], [67, 70, 74, 75, 75, 75, 74, 68, 72]),
    ([60, 60, 62, 62, 62, 63, 62, 60, 62], [67, 67, 70, 70, 70, 70, 70, 67, 70]),
    ([58, 62, 65, 68, 68, 68, 68, 63, 60, 63, 63, 63, 60, 63],
     [67, 70, 74, 75, 75, 75, 75, 72, 68, 72, 72, 72, 68, 72]),
    ([55, 60, 62, 62, 62, 60, 62, 62, 62, 60, 55], [67, 67, 70, 70, 70, 67, 70, 70, 70, 67, 67]),
    ([55, 60, 62, 62, 62, 60, 63, 63, 63, 67, 67], [67, 67, 70, 70, 70, 67, 72, 72, 72, 74, 75]),
]


def choir(i, j, midi, chord):
    """Write the counterlines into the vocal valve score, in MIDI pitches."""
    if i == 58:
        line = 4
    else:
        line = next((i-first for first in (20, 41, 55) if first <= i < first+4), None)
    if line is not None:
        lower, upper = (voice[j] for voice in OUTSIDE[line])
    else:
        # Outside the refrain, prefer common chord tones through the lead's
        # passing notes. Keep the upper part in range on the long melismas.
        pitches = [p + shift for p in chord for shift in (0, 12, 24, 36)]
        lower = max(p for p in pitches if p <= midi-3)
        upper = min(p for p in pitches if p >= midi+3)
        if upper > 79:
            upper = max(p for p in pitches if p <= 79)
    return dict(lower=lower, upper=upper, root=chord[0])
