! One SH-2 owns the entire acoustic loop and feeds both PWM outputs.
! The BIOS copies this image into SDRAM at 06000000.
        .text
        .set ram,0x06000000
        .rept 2
        .long ram+0x240,ram+0x3f000,ram+0x240,ram+0x3f000
        .rept 68
        .long ram+0x244
        .endr
        .endr
        .org 0x240
        bra start
        nop
idle:   bra idle                ! second SH-2 parks here
        nop

start:  mov.l comm,r1
        mov.l ready,r2
wait:   mov.l @r1,r0
        cmp/eq r2,r0
        bt wait                 ! 68K clears M_OK after VDP setup
        mov.l cache,r1
        mov #17,r0
        mov.b r0,@r1            ! purge and enable instruction/data cache
        mov.l pwm,r13
        mov.l period,r0
        mov.w r0,@(2,r13)
        mov #5,r0
        mov.w r0,@r13
        add #8,r13              ! mono width register, bit 15 means FIFO full

rewind: mov.l stream,r14
        mov #1,r11              ! Q0.32 glottal phase
        mov #1,r10              ! aspiration PRNG
        mov.l history,r12
        mov #0,r0
        mov.l r0,@r12
        mov.l r0,@(4,r12)
        mov.l r0,@(8,r12)
        mov.l r0,@(12,r12)
frame:  mov.l @r14,r5
        tst r5,r5
        bt rewind
        mov.l cue,r1
        mov.l @(32,r14),r0
        mov.w r0,@r1
        mov #96,r9
sample:
        mov.l multiplier,r0
        mul.l r0,r10
        mov.l increment,r1
        sts macl,r10
        add r1,r10
        swap.w r10,r1
        mov.w @(6,r14),r0
        muls.w r1,r0
        clrt
        addc r5,r11
        sts macl,r8
        swap.w r8,r8
        exts.w r8,r8
        bf filtered
        mov.w @(4,r14),r0       ! periodic closure impulse at phase wrap
        add r0,r8

! Four parallel all-pole sections. r6 reads Q14 a,b,g triples. r4
! addresses signed y[-1], y[-2]. Keep the summed output in r7.
filtered:
        mov r14,r6
        add #8,r6
        mov r12,r4
        mov #0,r7
        mov #4,r3
pole:   mov.w @r6+,r1
        mov.w @r4,r2
        muls.w r1,r2
        mov.w @r6+,r1
        mov.w @(2,r4),r0
        add #2,r4
        mov.w r2,@r4
        add #-2,r4
        sts macl,r2
        muls.w r0,r1
        mov.w @r6+,r1
        sts macl,r0
        muls.w r1,r8
        add r2,r0
        sts macl,r1
        add r1,r0
        mov.w half,r1
        add r1,r0
        shll2 r0
        swap.w r0,r0
        exts.w r0,r0
        mov.w r0,@r4
        add r0,r7
        dt r3
        bf/s pole
        add #4,r4

        shar r7
        shar r7
        shar r7
        shar r7
        mov.l midpoint,r1
        add r1,r7
        mov #1,r1
        cmp/gt r1,r7
        bt positive
        mov r1,r7
positive:
        mov.l ceiling,r1
        cmp/gt r1,r7
        bf write
        mov r1,r7
write:  mov.w @r13,r0
        cmp/pz r0
        bf write
        mov.w r7,@r13
        dt r9
        bf sample
        bra frame
        add #36,r14

        .align 2
comm:   .long 0x20004020
ready:  .ascii "M_OK"
cue:    .long 0x2000402c
cache:  .long 0xfffffe92
pwm:    .long 0x20004030
period: .long 1439             ! NTSC SH-2 clock / (1439 - 1)
midpoint: .long 719
ceiling: .long 1437
multiplier: .long 1664525
increment: .long 1013904223
history: .long ram+0x3d000
stream: .long ram+0x400
half:   .word 8192
        .org 0x400
