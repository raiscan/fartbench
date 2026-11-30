# CHIMERA guest heads

`web/chimera-heads.js` + `web/media/chimera.wasm` are CHIMERA's own midsagittal renderer (`src/ui/render/anatomy.ts`, its glow pass) and engine geometry, MIT, © 2026 Jameson Hodge (see CHIMERA-LICENSE), driven by the articulator tracks from `tools/chimera.ts`.

Rebuild, from a CHIMERA checkout at commit 1061b98:

    cp orchestra-heads.ts <chimera>/src/ && cp build-orchestra-heads.ts <chimera>/
    cd <chimera> && cargo build -p chimera-wasm --release --target wasm32-unknown-unknown
    bun build-orchestra-heads.ts <repo>/orchestra/web/chimera-heads.js
    cp target/wasm32-unknown-unknown/release/chimera_wasm.wasm <repo>/orchestra/web/media/chimera.wasm

(then re-add the licence header at the top of chimera-heads.js)
