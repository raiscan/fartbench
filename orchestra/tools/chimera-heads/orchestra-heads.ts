// Fart Orchestra guest heads: CHIMERA's own midsagittal renderer (src/ui/render/anatomy.ts) and glow,
// driven by articulator frames recorded with `chimera render notes --artic`. No audio, no React.
import { initChimera } from "./wasm/chimera.ts";

export async function loadHeads(wasmUrl: string) {
  await initChimera(wasmUrl);
  const { VoiceModel } = await import("./ui/analysis.ts");
  const { AnatomyRenderer } = await import("./ui/render/anatomy.ts");
  const { Glow } = await import("./ui/render/vector.ts");
  const models: Record<string, any> = {};
  const model = (body: string) => (models[body] ||= new VoiceModel(body === "female" ? { female: 1, child: 0 } : { female: 0, child: 0 }, 48000));
  return function makeHead(body: string, canvas: HTMLCanvasElement, cssW: number, cssH: number) {
    const ctx = canvas.getContext("2d")!, r = new AnatomyRenderer(), glow = new Glow(2, 0.75, 4), m = model(body);
    const dpr = canvas.width / cssW;
    r.resize(cssW, cssH);
    const view = { pressure: false, particles: false, grid: false, calipers: false };
    return {
      renderer: r,
      draw(a: any, dt: number) {
        const f = m.frame(a);
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = "#000"; ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        r.face.update(null, dt);
        r.draw(ctx, m, f, a, null, view, { hover: null, drag: null, dt, formants: [], slots: [], info: [] });
        glow.apply(canvas, ctx, dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      },
    };
  };
}
