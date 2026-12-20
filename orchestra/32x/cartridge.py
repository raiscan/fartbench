"""Pack a big-endian 32X cartridge. Supply MarsDev for the standard MARS boot block."""

import hashlib
import os
from pathlib import Path
import re
import struct
from screen import graphics
from voice import score

OUT = Path("build")
SIZE = 512 * 1024
SH = 0x40000


def bootstrap():
    path = Path(os.environ["MARSDEV"]) / "examples/32x-skeleton/md_src/md_start.s"
    text = path.read_text().split("_mars_startup_blob:", 1)[1]
    # Only the fixed 0x3f0..0x7ff MARS initialisation block is needed.
    text = "\n".join(re.findall(r"^\s*dc\.w[ \t]+(.+)$", text, re.M))
    block = bytes.fromhex("".join(re.findall(r"0x([0-9A-F]{4})", text)[:520]))
    if (
        hashlib.sha256(block).hexdigest()
        != "1560453ebb511bfbec67be147c0c067f926c4012659bf8bf65d9478ae2ac7103"
    ):
        raise ValueError("Unexpected MARS bootstrap. See README for tested MarsDev revision.")
    return block


def cartridge():
    rom = bytearray(SIZE)
    rom[:256] = struct.pack(">64I", 0x1000000, *([0x3F0] * 63))
    rom[256:512] = b" " * 256
    title = b"DAISY BELL / CHIMERA 32X"
    struct.pack_into(
        ">16s16s48s48s14sH16s4I",
        rom,
        256,
        b"SEGA 32X        ",
        b"(C)OPEN 2026.DEC",
        title.ljust(48),
        title.ljust(48),
        b"GM 00000000-00",
        0,
        b"J".ljust(16),
        0,
        SIZE - 1,
        0xFF0000,
        0xFFFFFF,
    )
    rom[0x1F0:0x1F2] = b"JU"
    for i in range(46):
        struct.pack_into(">HI", rom, 0x200 + i * 6, 0x4EF9, 0x880800 + {0: 0, 26: 12, 28: 18}.get(i, 6))
    image = (OUT / "singer.bin").read_bytes() + b"".join(score())
    image += bytes(-len(image) % 16)
    assert len(image) < 0x3D000
    struct.pack_into(
        ">16s8I",
        rom,
        0x3C0,
        b"DAISY BELL      ",
        0,
        SH,
        0,
        len(image),
        0x6000240,
        0x6000244,
        0x6000000,
        0x6000120,
    )
    rom[SH : SH + len(image)] = image
    rom[0x3F0:0x800] = bootstrap()
    stage = (OUT / "stage.bin").read_bytes()
    assert len(stage) <= 0x800
    rom[0x800 : 0x800 + len(stage)] = stage
    art = graphics()
    assert len(art) <= SH - 0x1000
    rom[0x1000 : 0x1000 + len(art)] = art
    assert len(rom) == SIZE
    checksum = sum(w for (w,) in struct.iter_unpack(">H", rom[512:])) & 65535
    struct.pack_into(">H", rom, 0x18E, checksum)
    return rom


if __name__ == "__main__":
    (OUT / "DaisyBell.32x").write_bytes(cartridge())
