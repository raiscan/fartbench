"""Check the packed ROM and the numerical headroom of the SH-2 loop."""

from pathlib import Path
import struct
import unittest

from song import SONG
from voice import FRAME, HOP, score


class Cartridge(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rom = Path("build/DaisyBell.32x").read_bytes()

    def test_header(self):
        self.assertEqual(len(self.rom), 524288)
        self.assertEqual(self.rom[256:264], b"SEGA 32X")
        checksum = sum(x for (x,) in struct.iter_unpack(">H", self.rom[512:])) & 65535
        self.assertEqual(checksum, int.from_bytes(self.rom[0x18E:0x190], "big"))
        src, dest, size, master, slave = struct.unpack_from(">5I", self.rom, 0x3D4)
        self.assertEqual((src, dest, master, slave), (0x40000, 0, 0x6000240, 0x6000244))
        self.assertLess(size, 0x3D000)
        stream = b"".join(score())
        self.assertEqual(self.rom[src + 1024 : src + 1024 + len(stream)], stream)
        self.assertLessEqual(1024 + len(stream), size)

    def test_lyrics(self):
        self.assertEqual(len(SONG), 51)
        self.assertEqual(sum(n[2] for n in SONG), 96)
        tiles = (int.from_bytes(self.rom[0x1020:0x1022], "big") + 1) // 16
        pages = 0x1022 + tiles * 32
        self.assertLessEqual(tiles * 32, 0xA000)
        unique = set()
        for cue in range(len(SONG)):
            page = self.rom[pages + 3584 * cue : pages + 3584 * (cue + 1)]
            self.assertLess(max(struct.unpack(">1792H", page)), tiles)
            unique.add(page)
        self.assertEqual(len(unique), len(SONG))

    def test_fixed_point(self):
        # Mirror muls.w, addc and the Q14 round/shift without wrapping.
        # Reject excursions before narrowing the state to signed 16 bits.
        phase = seed = 1
        y = [0] * 4
        z = y[:]
        peak = 0
        peak_state = 0
        cues = []
        for record in score():
            step, pulse, noise, *poles, cue = FRAME.unpack(record)
            if not step:
                self.assertEqual(record, bytes(36))
                break
            if not cues or cues[-1] != cue:
                cues.append(cue)
            for _ in range(HOP):
                phase = (phase + step) & 0xFFFFFFFF
                seed = (seed * 1664525 + 1013904223) & 0xFFFFFFFF
                excitation = (((seed >> 16) ^ 32768) - 32768) * noise >> 16
                if phase < step:
                    excitation += pulse
                for i in range(4):
                    a, b, g = poles[3 * i : 3 * i + 3]
                    z[i], y[i] = y[i], (a * y[i] + b * z[i] + g * excitation + 8192) >> 14
                peak_state = max(peak_state, *map(abs, y))
                peak = max(peak, abs(sum(y) >> 4))
        else:
            self.fail("no loop marker")
        self.assertEqual(cues, list(range(51)))
        self.assertLess(peak_state, 32768)
        self.assertGreater(peak, 400)
        self.assertLessEqual(peak, 718)


if __name__ == "__main__":
    unittest.main()
