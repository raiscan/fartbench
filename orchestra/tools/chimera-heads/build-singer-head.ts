// bun build-singer-head.ts <out> : CHIMERA's 3D head as one ES module, `three` left to the page (its cdnjs URL)
const out = process.argv[2], THREE = "https://cdnjs.cloudflare.com/ajax/libs/three.js/0.160.0/three.module.min.js";
const r = await Bun.build({
  entrypoints: ["src/singer-head.ts"], target: "browser", format: "esm", minify: true, external: [THREE],
  plugins: [{ name: "page", setup(b) {
    b.onResolve({ filter: /^three$/ }, () => ({ path: THREE, external: true }));
    b.onResolve({ filter: /\?url$/ }, (a) => ({ path: a.path, namespace: "wasmurl" }));
    b.onLoad({ filter: /.*/, namespace: "wasmurl" }, () => ({ contents: "export default 'media/chimera.wasm';", loader: "js" }));
  } }],
});
if (!r.success) { console.error(r.logs); process.exit(1); }
const licence = (await Bun.file(process.argv[3]).text()).trim().split("\n").map((l) => ` * ${l}`.trimEnd()).join("\n");
const head = `/*! CHIMERA 3D head and engine interface (https://github.com/jamesondh/chimera-vocal-synth, commit 1061b98), adapted and bundled for the Fart Orchestra by orchestra/tools/chimera-heads/.\n${licence}\n */\n`;
for (const o of r.outputs) { await Bun.write(out, head + (await o.text())); console.log(out, Bun.file(out).size); }
