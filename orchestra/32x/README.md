# Daisy Bell on the Sega 32X

An NTSC cartridge that sings all 51 notes of Harry Dacre’s 1892 chorus. Open
`build/DaisyBell.32x` in PicoDrive. It starts automatically and repeats after
a short breath. The highlight follows the current syllable and the tandem
pedals advance with the notes.

## Build

Use Python 3.10+, Make, and GNU binutils for m68k and SuperH. The tested
tool prefixes come from Debian’s `binutils-m68k-linux-gnu` and
`binutils-sh4-linux-gnu` (2.44). The assembler targets the original SH-2 in
big-endian mode. Override `MD` and `SH` on the make command line if needed.

From this directory, point `MARSDEV` at a [MarsDev](https://github.com/andwn/marsdev)
source checkout. Only the standard Sega MARS initialisation block is used.
The packer checks its SHA-256 before copying it from the SDK example.

```sh
git clone https://github.com/andwn/marsdev.git build/marsdev
git -C build/marsdev checkout 3318d3f39823154b24ce48bfa5d8fe6e3f6cde3f
export MARSDEV="$PWD/build/marsdev"
make test
```

The tests check the header and checksum, tile maps, complete score, loop
marker and fixed-point headroom. To measure the actual emulated performance,
use the Linux x86-64 PicoDrive libretro core with its default settings.

```sh
python3 capture.py /path/to/picodrive_libretro.so
python3 check_audio.py
```

The capture writes stereo audio and six screenshots in `build/`. The pitch
check estimates the fundamental by autocorrelation at three points in each
note and checks the median against the score within half a semitone. It
doesn’t assess pronunciation. Try listening with the lyrics hidden first.

## Where the voice comes from

[CHIMERA’s vowel calibration](https://github.com/jamesondh/chimera-vocal-synth/blob/1061b9872ef02d9d1be41ee0794a6487559ceb20/crates/chimera/src/phonetics/vowelTargets.generated.json)
provides the first four resonances of each male vowel. The pitches, durations
and tempo follow [its demo song](https://github.com/jamesondh/chimera-vocal-synth/blob/1061b9872ef02d9d1be41ee0794a6487559ceb20/crates/chimera/src/phonetics/songs.rs#L64-L83).
Thanks to Jameson Hodge for CHIMERA ([MIT licence](../tools/chimera-heads/CHIMERA-LICENSE)).

* [song.py](song.py) pairs each note with a hand-written pronunciation.
  [voice.py](voice.py) plans vowel transitions, consonant bursts, pitch slides,
  vibrato and breaths. Every 6 ms it emits 36 bytes of controls. The ROM
  contains no recorded voice, sampled vowels or rendered audio.
* [singer.s](singer.s) runs on the master SH-2. A phase accumulator triggers
  glottal impulses. A pseudorandom source supplies breath and frication.
  Four parallel two-pole filters shape this excitation. Each section uses
  three Q14 coefficients and two signed 16-bit history samples. After
  96 samples the next control frame takes over. The PWM FIFO clocks the
  output at approximately 16 kHz, with the same voice on both channels.
  The second SH-2 is idle.
* [stage.s](stage.s) runs on the 68000. It reads the current cue through
  COMM12, draws the next tile map off screen and flips it in vertical blank.
  [screen.py](screen.py) draws the pages and shares tiles across the song.

This is a single-voice formant synthesiser. CHIMERA’s nonlinear airway
simulation stays off the console. Consonants are approximate, especially
across fast changes. The target is NTSC and testing so far is in emulation.
