const out = process.argv[2];
const r = await Bun.build({
  entrypoints: ["src/orchestra-heads.ts"], target: "browser", format: "esm", minify: true,
  plugins: [{ name: "wasm-url", setup(b) {
    b.onResolve({ filter: /\?url$/ }, (a) => ({ path: a.path, namespace: "wasmurl" }));
    b.onLoad({ filter: /.*/, namespace: "wasmurl" }, () => ({ contents: "export default 'media/chimera.wasm';", loader: "js" }));
  } }],
});
if (!r.success) { console.error(r.logs); process.exit(1); }
for (const o of r.outputs) { await Bun.write(out, o); console.log(o.path, o.size); }
