import { expect, test } from "bun:test";
import { createHash } from "node:crypto";

test("the shared CHIMERA engine has a content-addressed Pages cache entry", async () => {
  const web = new URL("../web/", import.meta.url);
  const { CHIMERA_WASM_URL } = await import(new URL("chimera-wasm.js", web).href);
  const bytes = await Bun.file(new URL(CHIMERA_WASM_URL)).bytes();
  const digest = createHash("sha256").update(bytes).digest("hex");
  const path = `/media/chimera/${digest.slice(0, 16)}/chimera.wasm.bin`;
  expect(CHIMERA_WASM_URL).toBe(new URL(path.slice(1), web).href);
  expect(WebAssembly.validate(bytes)).toBe(true);

  const headers = await Bun.file(new URL("_headers", web)).text();
  expect(headers).toContain("/media/chimera/:build/chimera.wasm.bin\n  Content-Type: application/wasm\n  Cache-Control: public, max-age=31536000, immutable");
  const redirects = await Bun.file(new URL("_redirects", web)).text();
  expect(redirects).toContain(`/media/chimera.wasm ${path} 302`);
});
