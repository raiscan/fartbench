// Link-preview thumbnail: render-mode screenshot at 1200x630.  bun orchestra/tools/og-shot.ts 72 og.png [song] [extra query]
// (then JPEG it to web/og.jpg, or web/og/<song>.jpg for another song; the previews are listed in web/previews.json)
import { chromium } from "playwright-core";
import { existsSync, readdirSync } from "node:fs";
import { join, extname } from "node:path";
import { homedir } from "node:os";
const WEB = join(import.meta.dir, "..", "web"), T = +(process.argv[2] || 72), OUT = process.argv[3] || "og.png", SONG = process.argv[4] || "", EXTRA = process.argv[5] || "";
const MIME: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".jpg": "image/jpeg", ".png": "image/png", ".css": "text/css", ".txt": "text/plain" };
const server = Bun.serve({ port: 0, fetch(req) { let p = decodeURIComponent(new URL(req.url).pathname); if (p.endsWith("/")) p += "index.html"; const f = join(WEB, p); if (!f.startsWith(WEB) || !existsSync(f)) return new Response("nope", { status: 404 }); return new Response(Bun.file(f), { headers: { "content-type": MIME[extname(f)] || "application/octet-stream" } }); } });
const dir = join(homedir(), ".cache/ms-playwright"), chrome = readdirSync(dir).filter(d => d.startsWith("chromium-")).sort().map(d => join(dir, d, "chrome-linux64/chrome")).filter(existsSync).pop();
const browser = await chromium.launch({ executablePath: chrome, args: "--mute-audio --use-angle=vulkan --enable-features=Vulkan --ignore-gpu-blocklist --enable-gpu-rasterization --disable-vulkan-surface --hide-scrollbars --force-color-profile=srgb".split(" ") });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.goto(`http://127.0.0.1:${server.port}/?render&ts=1${SONG ? `&song=${SONG}` : ""}${EXTRA ? `&${EXTRA}` : ""}`); await page.waitForFunction(() => (window as any).__orchestra?.renderStep, null, { timeout: 90000 }); await page.waitForTimeout(1500);
const k1 = Math.round((T + 1.5) * 60);
await page.evaluate(([a, b]) => { const o = (window as any).__orchestra; for (let k = a; k <= b; k++) o.renderStep(k, 60, 1.5); }, [k1 - 900, k1]);
await page.screenshot({ path: OUT }); await browser.close(); server.stop(true);
