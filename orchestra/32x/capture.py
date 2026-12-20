"""Run a 32X ROM in a local PicoDrive libretro core and record its output."""

import ctypes as c
from pathlib import Path
import struct
import sys
import wave
import zlib


class Game(c.Structure):
    _fields_ = [("path", c.c_char_p), ("data", c.c_void_p), ("size", c.c_size_t), ("meta", c.c_char_p)]


class AV(c.Structure):
    _fields_ = [
        ("w", c.c_uint),
        ("h", c.c_uint),
        ("mw", c.c_uint),
        ("mh", c.c_uint),
        ("aspect", c.c_float),
        ("fps", c.c_double),
        ("rate", c.c_double),
    ]


def screenshot(data, width, height, pitch):
    def chunk(name, payload):
        return (
            struct.pack(">I", len(payload))
            + name
            + payload
            + struct.pack(">I", zlib.crc32(name + payload))
        )

    rgb = bytearray()
    for y in range(height):
        rgb.append(0)
        for (pixel,) in struct.iter_unpack("<H", c.string_at(data + pitch * y, width * 2)):
            rgb.extend(
                ((pixel >> 11) * 255 // 31, ((pixel >> 5) & 63) * 255 // 63, (pixel & 31) * 255 // 31)
            )
    header = struct.pack(">2I5B", width, height, 8, 2, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", header)
        + chunk(b"IDAT", zlib.compress(rgb))
        + chunk(b"IEND", b"")
    )


def record(library, rom, seconds, video_sink=None):
    core = c.CDLL(str(library.resolve()))
    ptr, uint, size = c.c_void_p, c.c_uint, c.c_size_t
    folder = bytes(rom.resolve().parent)
    audio = bytearray()

    @c.CFUNCTYPE(c.c_bool, uint, ptr)
    def environment(cmd, data):
        if cmd in (9, 31):  # system and save directories
            c.cast(data, c.POINTER(c.c_char_p))[0] = folder
            return True
        if cmd == 10:
            return uint.from_address(data).value == 2  # RGB565
        return False

    @c.CFUNCTYPE(None, ptr, uint, uint, size)
    def video(data, w, h, pitch):
        if data and video_sink and frame % 4 == 0:
            video_sink(frame, data, w, h, pitch)
        if data and frame in (60, 180, 420, 900, 1500, 1950):
            rom.with_suffix(f".{frame}.png").write_bytes(screenshot(data, w, h, pitch))

    @c.CFUNCTYPE(size, ptr, size)
    def batch(data, n):
        audio.extend(c.string_at(data, 4 * n))
        return n

    sample = c.CFUNCTYPE(None, c.c_short, c.c_short)(
        lambda left, right: audio.extend(struct.pack("<hh", left, right))
    )
    poll = c.CFUNCTYPE(None)(lambda: None)
    state = c.CFUNCTYPE(c.c_int16, uint, uint, uint, uint)(lambda *args: 0)
    core.retro_set_environment(environment)
    core.retro_set_video_refresh(video)
    core.retro_set_audio_sample(sample)
    core.retro_set_audio_sample_batch(batch)
    core.retro_set_input_poll(poll)
    core.retro_set_input_state(state)
    core.retro_init()
    buf = c.create_string_buffer(rom.read_bytes())
    game = Game(bytes(rom.resolve()), c.addressof(buf), len(buf) - 1, None)
    core.retro_load_game.restype = c.c_bool
    if not core.retro_load_game(c.byref(game)):
        raise RuntimeError("PicoDrive failed to load cartridge")
    info = AV()
    core.retro_get_system_av_info(c.byref(info))
    print(info.w, info.h, info.fps, info.rate)
    for frame in range(round(info.fps * seconds)):
        core.retro_run()
    core.retro_unload_game()
    core.retro_deinit()
    with wave.open(str(rom.with_suffix(".wav")), "wb") as output:
        output.setparams((2, 2, round(info.rate), 0, "NONE", ""))
        output.writeframes(audio)


if __name__ == "__main__":
    record(
        Path(sys.argv[1]), Path("build/DaisyBell.32x"), float(sys.argv[2]) if len(sys.argv) > 2 else 36
    )
