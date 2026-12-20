"""Draw the songbook in 4-bit Mega Drive tiles. Reuse patterns across pages."""

from math import cos, sin, tau
from struct import pack
from song import LINES, SONG

# Mega Drive BGR, three bits per component.
PALETTE = (
    0x222,
    0x422,
    0x642,
    0x862,
    0xA84,
    0xECA,
    0xCEE,
    0x4CE,
    0x28E,
    0x46C,
    0x4C8,
    0x6A4,
    0x662,
    0x444,
    0x888,
    0xEEE,
)
FONT = dict(
    zip(
        "ABCDEFGHIJKLMNOPQRSTUVWXYZ32'- ",
        [
            "0e11111f111111",
            "1e11111e11111e",
            "0f10101010100f",
            "1e11111111111e",
            "1f10101e10101f",
            "1f10101e101010",
            "0f10101711110f",
            "1111111f111111",
            "0e04040404040e",
            "0702020212120c",
            "11121418141211",
            "1010101010101f",
            "111b1515111111",
            "11191513111111",
            "0e11111111110e",
            "1e11111e101010",
            "0e11111115120d",
            "1e11111e141211",
            "0f10100e01011e",
            "1f040404040404",
            "1111111111110e",
            "11111111110a04",
            "11111115151b11",
            "11110a040a1111",
            "11110a04040404",
            "1f01020408101f",
            "1e01010e01011e",
            "0e11010204081f",
            "04040800000000",
            "0000001f000000",
            "00000000000000",
        ],
    )
)


class Page:
    def __init__(self):
        self.rows = [bytearray([1] * 320) for _ in range(224)]

    def box(self, x, y, w, h, ink):
        assert 0 <= x <= x + w <= 320 and 0 <= y <= y + h <= 224
        for row in self.rows[y : y + h]:
            row[x : x + w] = bytes([ink]) * w

    def line(self, x, y, u, v, ink, width=1):
        n = max(abs(u - x), abs(v - y), 1)
        for i in range(n + 1):
            self.box(round(x + (u - x) * i / n), round(y + (v - y) * i / n), width, width, ink)

    def text(self, s, y, ink, scale=1, accent=range(0)):
        x = (320 - (6 * len(s) - 1) * scale) // 2
        for i, c in enumerate(s):
            for j, bits in enumerate(bytes.fromhex(FONT[c])):
                for k in range(5):
                    if bits & (16 >> k):
                        self.box(
                            x + scale * (6 * i + k),
                            y + scale * j,
                            scale,
                            scale,
                            7 if i in accent else ink,
                        )

    def ring(self, x, y, r, ink, width=1):
        for i in range(240):
            self.box(
                x + round(cos(tau * i / 240) * r), y + round(sin(tau * i / 240) * r), width, width, ink
            )

    def flower(self, x, y, r):
        self.line(x, y, x, 124, 11)
        self.line(x, y + 10, x - 4, y + 7, 10, 2)
        self.line(x, y + 14, x + 4, y + 10, 11, 2)
        for i in range(8):
            self.line(x, y, x + round(r * cos(tau * i / 8)), y + round(r * sin(tau * i / 8)), 6, 2)
        self.box(x - 1, y - 1, 4, 4, 7)

    def bicycle(self, step):
        self.box(0, 125, 320, 2, 12)
        for x in (90, 229):
            for i in range(10):
                a = (i + step / 4) * tau / 10
                self.line(x, 104, x + round(18 * cos(a)), 104 + round(18 * sin(a)), 3)
            self.ring(x, 104, 19, 6, 2)
            self.ring(x, 104, 17, 4)
        for x, y, u, v in [
            (90, 104, 125, 106),
            (90, 104, 111, 77),
            (111, 77, 212, 77),
            (124, 106, 174, 106),
            (125, 106, 161, 77),
            (174, 106, 214, 81),
            (211, 73, 229, 104),
        ]:
            self.line(x, y, u, v, 8, 3)
        for x in (125, 175):
            self.line(x - 14, 77, x - 1, 106, 8, 3)
            self.line(x - 12, 78, x - 16, 68, 5, 2)
            self.box(x - 25, 66, 18, 4, 6)
            self.ring(x, 107, 7, 7, 2)
            for i in (0, 2):
                a = tau * (step + i) / 4
                u, v = x + round(10 * cos(a)), 107 + round(10 * sin(a))
                self.line(x, 107, u, v, 6, 2)
                self.box(u - 3, v, 8, 2, 7)
        self.line(213, 76, 208, 63, 5, 2)
        self.box(203, 62, 16, 3, 6)
        self.box(217, 64, 3, 5, 6)
        self.box(221, 75, 4, 4, 7)
        self.box(144, 70, 18, 3, 5)
        self.box(144, 72, 3, 5, 5)
        for x, y, r in [
            (15, 105, 4),
            (33, 89, 7),
            (55, 102, 5),
            (264, 101, 5),
            (283, 90, 7),
            (303, 105, 4),
        ]:
            self.flower(x, y, r)

    def draw(self, cue):
        self.text("C H I M E R A   -   3 2 X", 10, 5)
        self.box(16, 13, 55, 1, 3)
        self.box(249, 13, 55, 1, 3)
        self.text("DAISY BELL", 28, 3, 3)
        self.text("DAISY BELL", 25, 6, 3)
        self.bicycle(cue % 4)
        index = 0
        for line in LINES:
            lyric = ""
            accent = range(0)
            for syllable, *_ in line:
                if lyric and not syllable.startswith("+"):
                    lyric += " "
                start = len(lyric)
                lyric += syllable.lstrip("+")
                if index == cue:
                    accent = range(start, len(lyric))
                index += 1
            if accent:
                self.text(lyric, 142, 6, 2, accent)
                break
        self.box(0, 169, 320, 55, 0)
        for y in range(180, 211, 7):
            self.box(16, y, 288, 1, 1)
        beat = 0
        for i, (_, note, duration, _) in enumerate(SONG):
            y = 207 - 2 * (note - 42)
            self.box(16 + beat * 3, y, 3 * duration - 1, 3, 7 if i == cue else 10 if i < cue else 4)
            beat += duration


def graphics():
    tiles = {bytes(32): 0}
    pages = bytearray()
    for cue in range(len(SONG)):
        page = Page()
        page.draw(cue)
        for y in range(0, 224, 8):
            for x in range(0, 320, 8):
                tile = bytes(
                    row[i] * 16 + row[i + 1] for row in page.rows[y : y + 8] for i in range(x, x + 8, 2)
                )
                pages.extend(pack(">H", tiles.setdefault(tile, len(tiles))))
            pages.extend(bytes(48))  # H40 uses a 64-cell name table
    assert len(tiles) * 32 <= 0xA000, "patterns overlap plane B"
    return pack(">17H", *PALETTE, len(tiles) * 16 - 1) + b"".join(tiles) + pages
