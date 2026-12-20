| 68000 at cartridge offset 0800. MARS bootstrap has cleared VRAM.
        .text

        .equ control,0xc00004
        .equ data,0xc00000
        .equ comm,0xa15120
        bra.w start
        nop
error:  bra.s error
        .org 12
        rte
        .org 18
        rte
start:  move.w #0x2700,%sr
        lea control,%a1
        lea data,%a2
        lea regs(%pc),%a0
        moveq #18,%d1
init:   move.w (%a0)+,(%a1)
        dbra %d1,init

        lea 0x881000,%a0
        move.l #0xc0000000,(%a1)
        moveq #15,%d1
palette:
        move.w (%a0)+,(%a2)
        dbra %d1,palette
        move.l #0x40000000,(%a1)
        move.w (%a0)+,%d1
tiles:  move.w (%a0)+,(%a2)
        dbra %d1,tiles
        move.b #0,0xa15107
master: cmpi.l #0x4d5f4f4b,comm
        bne.s master
slave:  cmpi.l #0x535f4f4b,comm+4
        bne.s slave
        ori.w #0x8000,0xa15100
        clr.w comm+12
        clr.l comm
        moveq #-1,%d7
        moveq #0,%d6
poll:   move.w comm+12,%d0
        cmp.w %d7,%d0
        beq.s poll
        move.w %d0,%d7
        mulu.w #3584,%d0
        lea (%a0,%d0.l),%a3
        move.l #0x40000003,%d2
        move.w #0x8230,%d3
        tst.w %d6
        beq.s load
        move.l #0x60000003,%d2
        move.w #0x8238,%d3
load:   move.l %d2,(%a1)
        move.w #1791,%d1
page:   move.w (%a3)+,(%a2)
        dbra %d1,page
vblank: move.w (%a1),%d0
        btst #3,%d0
        beq.s vblank
        move.w %d3,(%a1)
        move.w #0x8144,(%a1)
        not.w %d6
        bra.s poll

regs:   .word 0x8004,0x8104,0x8230,0x8328,0x8405,0x855e,0x8600,0x8700
        .word 0x8800,0x8900,0x8a00,0x8b00,0x8c81,0x8d2e,0x8e00,0x8f02
        .word 0x9001,0x9100,0x9200
