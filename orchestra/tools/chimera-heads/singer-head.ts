// CHIMERA's 3D head for the Fart Orchestra's singers: wearHead (src/rig/head.ts), Anatomy3D and VoiceModel, with `three`
// the page's own. The engine's tables are read when the head's modules load, so they load after initChimera.
import { initChimera } from "./wasm/chimera.ts";

export async function loadHead(wasm: string | BufferSource) {
  await initChimera(wasm);
  const [{ wearHead, HEAD_LOOKS }, { Anatomy3D, REST_ARTIC }, { VoiceModel }, { PRESETS }] = await Promise.all([
    import("./rig/head.ts"), import("./ui/render/anatomy3d.ts"), import("./ui/analysis.ts"), import("./ui/body.ts"),
  ]);
  return { wearHead, HEAD_LOOKS, Anatomy3D, REST_ARTIC, VoiceModel, BODIES: PRESETS };
}
export { initChimera };
