#!/usr/bin/env python3
"""Make the valve score from the Neversoft & JohnieCanine chart and the private Opus stems."""
import argparse
import json
import re
import subprocess
from collections import defaultdict
from pathlib import Path
from zipfile import ZipFile

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
SONG = ROOT / 'songs/through-the-fire-and-flames'


class Chart:
    def __init__(self, archive):
        self.zip = ZipFile(archive)
        source = self.read('notes.chart').decode('utf-8-sig').replace('\r', '')
        blocks = dict(re.findall(r'\[(\w+)\]\n\{(.*?)\}', source, re.S))
        self.ppq = int(re.search(r'Resolution = (\d+)', blocks['Song'])[1])
        # Integrate the tempo in milli-BPM. Even within one bar the tempo can change four times.
        ticks, rates = np.array(re.findall(r'(\d+) = B (\d+)', blocks['SyncTrack']), dtype=int).T
        self.ticks = ticks
        self.slope = 60000 / (self.ppq * rates)
        self.seconds = np.r_[0, np.cumsum(np.diff(ticks) * self.slope[:-1])]
        self.tracks = {}
        for name in ('Single', 'DoubleBass', 'Drums'):
            hits = defaultdict(dict)
            for tick, lane, sustain in re.findall(r'(\d+) = N (\d+) (\d+)', blocks['Expert' + name]):
                if int(lane) < 5 or name == 'Drums':
                    hits[int(tick)][int(lane)] = int(sustain)
            self.tracks[name] = dict(sorted(hits.items()))
        self.sections = []
        self.phrases = []
        for tick, event in re.findall(r'(\d+) = E "(.*?)"', blocks['Events']):
            tick = int(tick)
            if event.startswith('section '):
                self.sections.append((tick, event[8:].strip()))
            elif event == 'phrase_start':
                syllables = []
            elif event.startswith('lyric '):
                syllables.append((tick, event[6:]))
            elif event == 'phrase_end':
                self.phrases.append((syllables, tick))
            elif event == 'music_end':
                self.end = tick
        self.duration = int(re.search(rb'song_length = (\d+)', self.read('song.ini'))[1]) / 1000

    def info(self, name):
        item, = [entry for entry in self.zip.infolist() if entry.filename.rsplit('/', 1)[-1] == name]
        return item

    def read(self, name):
        return self.zip.read(self.info(name))

    def time(self, tick):
        i = np.searchsorted(self.ticks, tick, side='right') - 1
        return self.seconds[i] + (tick - self.ticks[i]) * self.slope[i]


# A chart supplies onsets, articulation and relative fret motion, never absolute pitches.
# Inspect the mid and side separately. The tapped intro is clearest in the sides, the lead
# vocal and the solo guitars are much louder down the middle.
FPS = 80
SR = 12000
KEY = (0, 2, 3, 5, 7, 8, 10)


def analyse(chart, name):
    from scipy.fft import rfft
    from scipy.ndimage import maximum_filter1d
    pcm = subprocess.check_output([
        'ffmpeg', '-v', 'error', '-i', 'pipe:0', '-ac', '2', '-ar', str(SR), '-f', 'f32le', 'pipe:1'
    ], input=chart.read(name + '.opus'))
    x = np.frombuffer(pcm, dtype='<f4').reshape(-1, 2)
    hop = SR // FPS
    width = 1536 if name == 'bass' else 840
    nfft = 4096
    window = np.hanning(width).astype('f')
    notes = 440 * 2 ** ((np.arange(96)-69) / 12)
    harmonics = np.arange(1, 11 if name == 'bass' else 8)
    f = notes[:, None] * harmonics
    bins = np.minimum(np.rint(f * nfft / SR).astype(int), nfft//2)
    weights = (f < SR * .48) * harmonics ** (-.52)
    # Contrast with the gaps between the harmonics to reject subharmonic candidates.
    gaps = np.minimum(np.rint((f - notes[:, None] * .5) * nfft / SR).astype(int), nfft//2)
    channels = [x.mean(1)]
    if name != 'bass':
        channels.append(.5 * (x[:, 0] - x[:, 1]))
    parts = []
    for signal in channels:
        frames = np.lib.stride_tricks.sliding_window_view(np.pad(signal, width//2), width)[::hop]
        out = []
        for i in range(0, len(frames), 256):
            block = frames[i:i+256]
            mag = abs(rfft(block * window, nfft, axis=1)) * (4/width)
            # Follow small tuning deviations, especially in the upper partials of distorted guitars.
            peaks = maximum_filter1d(mag, 5, axis=1)
            upper = maximum_filter1d(mag, 13, axis=1)
            peaks[:, 370:] = upper[:, 370:]
            comb = (peaks[:, bins] ** .7 - .56 * peaks[:, gaps] ** .7) * weights
            out.append(np.column_stack((comb.sum(2), np.sqrt((block**2).mean(1)))).astype('f'))
        parts.append(np.concatenate(out))
    return np.stack(parts)


def analyse_stems(chart, cache):
    result = {}
    for stem in ('bass', 'guitar', 'song'):
        crc = chart.info(stem + '.opus').CRC
        path = cache / f'{stem}-{crc:08x}-{SR}-{FPS}-comb.npy'
        if not path.exists():
            np.save(path, analyse(chart, stem))
        result[stem] = np.load(path)
    return result


def sec(value):
    return round(float(value), 4)


def note(t, duration, midi, vel, **extras):
    return dict(t=sec(t), dur=sec(max(.03, duration)), midi=None if midi is None else int(midi),
                vel=round(float(np.clip(vel, .08, 1)), 3), **extras)


def drums(c):
    kit = dict(bd=[], snare=[], cym=[])
    # Two idle bars on the chart. A floor rumble and four count-in taps cue the first hammer-on.
    for beat in range(4, 8):
        kit['cym'].append(note(c.time(beat * c.ppq), .055, None, .29 + .085 * (beat-4)))
    for tick, lanes in c.tracks['Drums'].items():
        t = c.time(tick)
        accent = tick % (4*c.ppq) == 0
        if 0 in lanes or 32 in lanes:
            kit['bd'].append(note(t, .094, None, 1 if accent else .78 if 32 in lanes else .92))
        if 1 in lanes:
            kit['snare'].append(note(t, .087, None, .92 if tick % (c.ppq // 2) == 0 else .67))
        # Lanes 66..68 mark the corresponding colour as a cymbal. Unmarked hits are toms.
        cym = [k for k in (2, 3, 4) if k+64 in lanes]
        if cym:
            kit['cym'].append(note(t, .065, None, .99 if 4 in cym else .8 if 3 in cym else .62))
        if 1 not in lanes and any(k in lanes and k+64 not in lanes for k in (2, 3, 4)):
            kit['snare'].append(note(t, .077, None, .7, art='tom'))
    return kit


def notes_in(chart, name):
    ticks = list(chart.tracks[name])
    times = chart.time(np.array(ticks+[chart.end]))
    for i, tick in enumerate(ticks):
        yield tick, times[i], times[i+1]-times[i], chart.tracks[name][tick]


def sample(x, a, b):
    lo = round(a * FPS)
    return x[lo:max(lo+1, round(b * FPS))]


def bass(c, track):
    notes = [note(.08, 2.14, 36, .54, bend=[[0, -7], [.74, 0], [1, 12]])]
    for tick, t, gap, lanes in notes_in(c, 'DoubleBass'):
        spectrum = sample(track, t+.022, t+min(.155, gap*.88)).mean(0)
        candidates = np.arange(28, 51)
        in_key = np.isin(candidates % 12, KEY)
        salience = spectrum[candidates] * np.where(in_key, 1, .81)
        pitch = candidates[salience.argmax()]
        section = sample(track, t, t+gap)[:, -1]
        rings = np.flatnonzero(section > .018)
        if not len(rings):
            continue
        stop = min(.98 * gap, (rings[-1]+1)/FPS)
        notes.append(note(t, stop, pitch, .83 + .11*(tick % c.ppq == 0)))
    return notes


def form(c):
    markers = [(0, 'The Awakening'), *c.sections]
    sections = [dict(name=name, start=sec(c.time(tick)),
                     end=sec(c.time(markers[k+1][0])) if k+1 < len(markers) else c.duration)
                for k, (tick, name) in enumerate(markers)]
    beats = [sec(t) for t in c.time(np.arange(0, c.end + c.ppq, c.ppq))]
    words = []
    for i, (syllables, end) in enumerate(c.phrases):
        chorus = 20 <= i <= 23 or 41 <= i <= 50 or i >= 55
        phrase = []
        text, starts = '', []
        for j, (tick, token) in enumerate(syllables):
            text += token.rstrip('-=')
            starts.append(sec(c.time(tick)))
            if token.endswith(('-', '=')):
                continue
            stop = c.time(syllables[j+1][0] if j+1 < len(syllables) else end)
            phrase.append(dict(t=starts[0], dur=sec(stop-starts[0]), text=text, starts=starts, phrase=i+1,
                               voice='flame-lead', label='DRAGONFORCE · CHIMERA',
                               **{'with': ['flame-body'] + (['flame-scream'] if chorus else [])}))
            text, starts = '', []
        line = ' '.join(w['text'] for w in phrase)
        words.extend(dict(w, line=line) for w in phrase)
    return dict(bpm=200, barOrigin=dict(bar=1, time=0), beats=beats, downbeats=beats[::4],
                sections=sections, lyrics=words)


# Melody taken down from the centre of song.opus, checking the three statements of the
# refrain against each other. Hex digits count semitones up from C4, one per chart syllable.
REFRAIN = ['37accca57', '335557537', '37acccc7577757', '03555355530']
TUNE = [
    '7775357', '3357530', '55535575', '357530',
    '77753537', '0357530', '55553555357530',
    '777535577', '0357530', '55553575', '3357530',
    '578575887', '577530', '788758875a',
    'a35733a', 'aaa87305', '777755257033', '733335', '7733a7', '58888753a',
    *REFRAIN,
    '7775357', '3357530', '5553537553', '3577530',
    '777555337', '3357530', '55553335775', '3557530',
    '578575887', '577530', '788758875a',
    'a35733a', 'aaa87305', '7777552570303', '7733335', '7733a7', '58888888ac5',
    *REFRAIN,
    'f', 'a', 'f', 'f', 'a', 'f',
    '0377377530', '0232252227', '0353377333380', '3233578b',
    *REFRAIN[:3], '035553777ac',
]
# Longer melismas. Times are fractions of the chart's held syllable.
HOLDS = {
    13: [(0, 70), (.38, 74)], 34: [(0, 70), (.38, 74)],
    40: [(0, 72), (.52, 70)],
    45: [(0, 75), (.32, 74), (.67, 72)],
    46: [(0, 67), (.32, 65), (.67, 63)],
    47: [(0, 75), (.15, 74), (.29, 75), (.43, 72)],
    48: [(0, 75), (.32, 74), (.67, 72)],
    49: [(0, 67), (.32, 65), (.67, 63)],
    50: [(0, 75), (.15, 74), (.29, 75), (.43, 77), (.57, 75)],
}


def vocals(c):
    result = []
    for i, ((syllables, end), tune) in enumerate(zip(c.phrases, TUNE, strict=True)):
        for j, ((tick, _), p) in enumerate(zip(syllables, tune, strict=True)):
            last = j == len(tune)-1
            t = c.time(tick)
            length = c.time(end if last else syllables[j+1][0]) - t
            run = HOLDS.get(i) if last else None
            run = run or [(0, 60+int(p, 16))]
            for (start, midi), (stop, _) in zip(run, run[1:] + [(1, None)]):
                result.append(note(t+start*length, (stop-start)*length, midi, .8 if last else .7))
    return result


def write_score(path, value):
    path.parent.mkdir(exist_ok=True, parents=True)
    if 'notes' in value:
        # One line per event, like a score. Keep dense 200 BPM runs diffable.
        notes = value['notes']
        header = {k: v for k, v in value.items() if k != 'notes'}
        prefix = json.dumps(header, indent=2, ensure_ascii=False)[:-2]
        body = ',\n'.join('    ' + json.dumps(n, ensure_ascii=False) for n in notes)
        text = prefix + ',\n  "notes": [\n' + body + '\n  ]\n}'
    else:
        text = json.dumps(value, indent=2, ensure_ascii=False)
    path.write_text(text + '\n', encoding='utf-8')


def write_part(member, notes):
    pitches = [n['midi'] for n in notes if n['midi'] is not None]
    bounds = [min(pitches), max(pitches)] if pitches else None
    write_score(SONG / 'parts' / f'{member}.json', dict(id=member, range=bounds, notes=notes))
    return bounds


# The top line sometimes flips octaves in the spectrum. Penalise improbable leaps
# and use the chart hand positions to decide among competing harmonics. A new
# section can start in a completely different register.
def follow_line(hits, stem, lo, hi, centre):
    pitches = np.arange(lo, hi+1)
    distance = pitches[:, None] - pitches[None, :]
    step = np.abs(distance)
    move = .06 * step + .15 * np.maximum(0, step-5)
    move += .052 * np.maximum(0, step-9)**2
    bias = .5 * (~np.isin(pitches % 12, KEY)) + .006 * ((pitches-centre)**2)
    score, last, back = 0, None, []
    for tick, t, gap, lanes in hits:
        lane = min(lanes)
        window = sample(stem, t+min(.014, .25*gap), t+min(.19, gap*.96)).mean(0)
        salience = window[pitches]
        # The comb's strongest hit is worth ~3.5 points. A colour change is
        # evidence of a step but may also be a hand reset or an open string.
        value = 3.5 * salience / max(.035, salience.max()) - bias
        if last is not None:
            change = lane - last
            if change:
                penalty = np.where(distance * change > 0, 0, np.where(step == 0, 1.31, .84))
                penalty += .09 * np.abs(step-1.85*abs(change))
            else:
                penalty = .88 * (step != 0)
            choices = score[None, :] - (move + penalty)
            back.append(choices.argmax(1))
            value += choices.max(1)
        last, score = lane, value
    path = [score.argmax()]
    for links in reversed(back):
        path.append(links[path[-1]])
    return pitches[path[::-1]]


def power_chord(out, t, length, pitch, vel):
    out.append(note(t, length, pitch, vel))
    out.append(note(t+.003, length, pitch+7, vel*.72))


def guitars(c, tracks, low):
    mid, side = tracks['guitar']
    main = mid + .35*side
    out = dict(ember=[], frost=[], rhythm=[], pno=[])
    # Bass and rhythm lock together under the solo, opening up the fast low
    # pedal notes to leave space for the double kick. The other two play leads.
    for n in low[1:]:
        t, p = n['t'], n['midi']
        root = 41 + (p-41) % 12
        long = n['dur'] > .25
        if long or n['dur'] > .11 or t < 222:
            power_chord(out['rhythm'], t, n['dur'] * (.97 if long else .86), root, .71 if long else .61)
        else:
            out['rhythm'].append(note(t, n['dur']*.89, root, .67))
        if long:
            out['pno'].append(note(t, n['dur'], root+19, .56))

    # The hammered figure has a G3 pedal on the intervening sixteenths. Eight
    # statements agree on its upper voice, except the last bar's turnaround.
    # The third above it is audible in the sides. Start it quietly and bring
    # it up when the bass changes chord in bar five.
    hammer = [60,62,63,60,62,63,65,63,67,63,65,62,63,60,62,58]
    turn = [67,65,63,60,58,60,63,65,67,70,72,70,67,65,63,65]
    scale = [p for p in range(30,108) if p % 12 in KEY]
    single = list(notes_in(c, 'Single'))
    for k, (start, _) in enumerate(c.sections):
        stop = c.sections[k+1][0] if k+1 < len(c.sections) else c.end
        hits = [h for h in single if start <= h[0] < stop]
        if k == 0:
            for i, (_, t, gap, _) in enumerate(hits):
                pitch = turn[i-240] if i >= 240 else 55 if i%2 else hammer[(i//2)%16]
                out['ember'].append(note(t, gap+.011, pitch, .78 if pitch == 55 else .97))
                if i % 2 == 0 or i >= 240:
                    harmony = scale[scale.index(pitch)+2]
                    out['frost'].append(note(t+.006, gap*1.1, harmony, .42 if i < 64 else .55))
            continue

        backing = k in (3,4,5,6,7,9,10,11,12,13,14,27,28)
        # During these passages the chart switches from palm-muted riffs back
        # to a high melody. The instrument closest to the mic moves to centre.
        reg = (41, 67, 51) if backing else (52, 88, 68)
        if k in (1,2,17,19,21,29):
            reg = (53, 78, 64)
        if k in (24,25,26,30,31):
            reg = (57, 92, 76)
        pitches = follow_line(hits, main, *reg)
        for i, ((tick, t, gap, lanes), p) in enumerate(zip(hits, pitches)):
            hold = max(lanes.values())
            length = min(gap+.009, c.time(tick+hold)-t+.045 if hold else .23)
            vel = .95 if tick % c.ppq == 0 else .83 if tick % (c.ppq // 2) == 0 else .75
            centre = sample(mid, t+.018, t+.068)[..., -1].mean()
            wide = sample(side, t+.018, t+.068)[..., -1].mean()
            if k == 16:
                # Synth Death's fast figure moves to the keyboard, including
                # the last run where the guitarist picks it up in unison.
                if len(lanes) == 1:
                    out['pno'].append(note(t, length, p, vel))
                    if t > 237.6:
                        out['frost'].append(note(t+.005, length, p-12, vel*.69))
                continue
            if centre+wide < .012:
                continue
            blocked = backing and centre < 1.8 * wide
            if blocked:
                # The rhythm part has the roots already. One player chops
                # the chart accents and the other answers with the fifth.
                out['ember'].append(note(t, length, p, vel*.77))
                if len(lanes) > 1:
                    out['frost'].append(note(t+.004, length, p+7, vel*.72))
                continue

            # Trade fours on the bridges. Give each soloist their own chair.
            left = k not in (2,15,19,20,23) and not (k in (8,29) and (tick-start)//(16*c.ppq) % 2)
            lead, other = ('ember', 'frost') if left else ('frost', 'ember')
            if k == 31 and i < 64:
                p = [82, 74, 79, 74][i%4]
            if tick == 691260:
                p, length = 84, 1.43
            bend = {}
            if length > .23:
                bend = dict(bend=[[0,-.85],[.12,0],[.6,.15],[.82,0],[1,-.28]])
            if tick == 691260:
                bend = dict(bend=[[0,-5],[.1,0],[.47,0],[.75,-12],[1,-24]])
            out[lead].append(note(t, length, p, vel, **bend))
            if k in (2,8,15,21,26,29,30,31) or len(lanes) > 1:
                degree = scale.index(int(p)) if p in scale else np.searchsorted(scale, p)
                interval = -2 if p >= 72 or k in (26,31) else 2
                out[other].append(note(t+.004, length, scale[degree+interval], vel*(.94 if k == 26 else .74), **bend))
    return out


# The timbres start from the fitted rock voices. Shorter valves on the kit leave
# gaps between the kicks. Give the two soloists different reed and cheek settings.
PLAYERS = {
    'ember': ('Ember · Lead', 'strings', 'guitar', 'riff', .79,
              dict(pressure=.945, tension=.73, cheeks=.17, flutter=.115, decay=.055, bend=0)),
    'frost': ('Frost · Lead', 'strings', 'guitar', 'solo', .82,
              dict(pressure=.892, tension=.685, cheeks=.41, flutter=.12, potency=.66, bend=0)),
    'rhythm': ('Rhythm guitar', 'strings', 'guitar', 'rhythm', .758,
               dict(breath=.115, flutter=.19, wetness=.16, decay=.16, surface=0)),
    'pno': ('Crystal keys', 'keys', 'song', 'sop', 1.18,
            dict(pressure=.86, breath=.11, cheeks=.32, swell=.009, decay=.3, surface=0)),
    'cb': ('Bass', 'strings', 'bass', 'cb', 1.07, dict(pressure=.69, decay=.19)),
    'bd': ('Double kick', 'percussion', 'drums', 'bd', 1.64, dict(duration=.099, decay=.64)),
    'snare': ('Snare & toms', 'percussion', 'drums', 'snare', 1.74, dict(duration=.085, wetness=.31)),
    'cym': ('Hats & crashes', 'percussion', 'drums', 'cym', .693, dict(duration=.065)),
    'cantus': ('Vocal valve', 'choir', 'song', 'alto', .34, dict(breath=.16, flutter=.13, swell=.018)),
}


def arrange(c, stems):
    low = bass(c, stems['bass'][0])
    parts = {**drums(c), **guitars(c, stems, low), 'cb': low, 'cantus': vocals(c)}
    rock = json.loads((ROOT / 'songs/thunderstruck/data/voices.json').read_text())
    members, voices = [], {}
    for member, (name, section, stem, source, gain, changes) in PLAYERS.items():
        notes = sorted(parts[member], key=lambda n: n['t'])
        spec = {**rock[source]['spec'], **changes}
        voices[member] = dict(spec=spec, gain=gain)
        bounds = write_part(member, notes)
        members.append(dict(id=member, name=name, section=section, range=bounds,
                            voice=dict(preset=spec['preset']), stem=stem))
        print(member, len(notes), bounds)
    write_score(SONG / 'data/roster.json', dict(members=members))
    write_score(SONG / 'data/voices.json', voices)
    write_score(SONG / 'data/form.json', form(c))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    parser.add_argument('cache', type=Path, help='Private work directory for harmonic analysis')
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    chart = Chart(args.archive)
    arrange(chart, analyse_stems(chart, args.cache))
