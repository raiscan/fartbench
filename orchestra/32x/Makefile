SH ?= sh4-linux-gnu-
MD ?= m68k-linux-gnu-
ROM = build/DaisyBell.32x

all: $(ROM)

build:
	mkdir -p $@

build/stage.bin: stage.s | build
	$(MD)as -m68000 -o build/stage.o $<
	$(MD)objcopy -O binary build/stage.o $@

build/singer.bin: singer.s | build
	$(SH)as --isa=sh2 --big -o build/singer.o $<
	$(SH)objcopy -O binary build/singer.o $@

$(ROM): build/stage.bin build/singer.bin cartridge.py voice.py song.py screen.py
	python3 cartridge.py

.PHONY: all test
test: $(ROM)
	python3 test.py
