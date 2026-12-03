# CHIMERA guest heads

`web/chimera-heads.js` + `web/media/chimera.wasm` are CHIMERA's own midsagittal renderer (`src/ui/render/anatomy.ts`, its glow pass) and engine geometry, MIT, © 2026 Jameson Hodge (see CHIMERA-LICENSE), driven by the articulator tracks from `tools/chimera.ts`.

Rebuild, from a CHIMERA checkout at commit 1061b98:

    cp orchestra-heads.ts <chimera>/src/ && cp build-orchestra-heads.ts <chimera>/
    cd <chimera> && cargo build -p chimera-wasm --release --target wasm32-unknown-unknown
    bun build-orchestra-heads.ts <repo>/orchestra/web/chimera-heads.js
    cp target/wasm32-unknown-unknown/release/chimera_wasm.wasm <repo>/orchestra/web/media/chimera.wasm

(then re-add the licence header at the top of chimera-heads.js)

# The singers' 3D head

`web/rig/chimera-head.js` (used by `web/rig/singer.js`, Thunderstruck only) is CHIMERA's 3D head worn by its body rig (`src/rig/head.ts`'s `wearHead`, `Anatomy3D`, `VoiceModel`, `initChimera`; same licence), with `three` left to the page: one instance, r160 from cdnjs. `singer-head.patch` is what we changed:

- `beams3d.ts` rewritten: one instanced draw per head with a width per segment; display colours whatever the renderer's output or tone mapping; fog to black; line widths from the renderer's size by themselves; hidden only by what's more than 26 head cm nearer (the original ignored depth); finer and dimmer when the head is small on the screen; the blues tinted by the singer's accent.
- `head.ts`: the skin is fitted once per mesh and voice, and figures cloned from the rig share it; the file's shared arrays are copied first; `lite`; `update(…, draw = false)` only carries the head; the hairline round the head for hats; the chin keeps its place (the relaxation from the rim up no longer takes the face).
- `anatomy3d.ts`: rest shapes shared per voice model; `drawing.lite` leaves out the airway, larynx, velum, epiglottis and the tongue's surface; the eyes and nose in a paler shade than the grid.

Rebuild, from a CHIMERA checkout at commit 1061b98 (the wasm as above):

    cp singer-head.ts <chimera>/src/ && cp build-singer-head.ts <chimera>/
    cd <chimera> && patch -p1 < <repo>/orchestra/tools/chimera-heads/singer-head.patch
    bun build-singer-head.ts <repo>/orchestra/web/rig/chimera-head.js <repo>/orchestra/tools/chimera-heads/CHIMERA-LICENSE
