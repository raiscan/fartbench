"""Harry Dacre, Daisy Bell (1892). One row per lyric cue, one tuple per note.
Pitch and duration follow CHIMERA's demo in songs.rs, male register.
A leading + joins the previous syllable. The final field uses the vowel and
gesture keys in voice.py. Adjacent vowels make a diphthong.
"""

LINES = [
    [("DAI", 54, 3, "dEI"), ("+SY", 51, 3, "zi"), ("DAI", 47, 3, "dEI"), ("+SY", 42, 3, "zi")],
    [("GIVE", 44, 1, "gIv"), ("ME", 46, 1, "mi"), ("YOUR", 47, 1, "yOR")],
    [("AN", 44, 2, "An"), ("+SWER", 47, 1, "sR"), ("DO", 42, 6, "dU")],
    [("I'M", 49, 3, "aIm"), ("HALF", 54, 3, "haf"), ("CRA", 51, 3, "krEI"), ("+ZY", 47, 3, "zi")],
    [("ALL", 44, 1, "Ol"), ("FOR", 46, 1, "fOR"), ("THE", 47, 1, "D@")],
    [("LOVE", 49, 2, "lVv"), ("OF", 51, 1, "Vv"), ("YOU", 49, 5, "yU")],
    [("IT", 51, 1, "It"), ("WON'T", 52, 1, "wont"), ("BE", 51, 1, "bi"), ("A", 49, 1, "@")],
    [("STYL", 54, 2, "staIl"), ("+ISH", 51, 1, "IS"), ("MAR", 49, 1, "mAr"), ("+RIAGE", 47, 4, "rIj")],
    [("I", 49, 1, "aI"), ("CAN'T", 51, 2, "kAnt"), ("AF", 47, 1, "@f"), ("+FORD", 44, 2, "fORd")],
    [("A", 47, 1, "@"), ("CAR", 44, 1, "kA"), ("+RIAGE", 42, 4, "rIj")],
    [("BUT", 42, 1, "bVt"), ("YOU'LL", 47, 2, "yUl"), ("LOOK", 51, 1, "luk"), ("SWEET", 49, 2, "swit")],
    [("UP", 42, 1, "Vp"), ("+ON", 47, 2, "an"), ("THE", 51, 1, "D@"), ("SEAT", 49, 1, "sit")],
    [
        ("OF", 51, 1, "Vv"),
        ("A", 52, 1, "@"),
        ("BI", 54, 1, "baI"),
        ("+CY", 51, 1, "sI"),
        ("+CLE", 47, 1, "k@l"),
    ],
    [("BUILT", 49, 2, "bIlt"), ("FOR", 42, 1, "fOR"), ("TWO", 47, 6, "tU")],
]
SONG = sum(LINES, [])
