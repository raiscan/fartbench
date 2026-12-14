// Offline video render of the stage page: headless Chromium steps the page's virtual clock one frame at a time
// (index.html ?render: every tile and card redrawn every frame, canvases at ts× resolution, CSS transitions on
// the same clock), each frame is captured and piped to ffmpeg. Nothing is real-time, so every frame is complete.
//
//   bun orchestra/tools/record.ts --out <file.mkv> [--w 1920 --h 1080 --dpr 2 --ts 2] [--from F --to F]
//        [--song <id>] [--stage-only] [--fps 60] [--pre 1.5] [--tail 3] [--warm 12] [--crf 12]
//
// --from/--to are video frame numbers (for chunked parallel renders; the clock is pre-run --warm seconds before
// --from so the camera, heat and ripple state match a straight run). Without them the whole video is rendered.
// The result is video only; the caller muxes the master mix (see orchestra/VIDEO.md).
import { chromium } from "playwright-core";
import { existsSync, readdirSync } from "node:fs";
import { join, extname } from "node:path";
import { songOption } from "./song-paths.ts";
import { homedir } from "node:os";

const args = process.argv.slice(2), arg = (k: string, d?: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const W = +arg("--w", "1920")!, H = +arg("--h", "1080")!, DPR = +arg("--dpr", "2")!, TS = +arg("--ts", String(DPR))!;
const FPS = +arg("--fps", "60")!, PRE = +arg("--pre", "1.5")!, TAIL = +arg("--tail", "3")!, WARM = +arg("--warm", "12")!;
const CRF = arg("--crf", "12")!, OUT = arg("--out");
if (!OUT) { console.error("--out <file> is required"); process.exit(2); }

const WEB = join(import.meta.dir, "..", "web");
const MIME: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".bin": "application/octet-stream", ".txt": "text/plain", ".jpg": "image/jpeg", ".png": "image/png", ".css": "text/css" };
const server = Bun.serve({
  hostname: "127.0.0.1", port: 0,
  fetch(req) {
    let p = decodeURIComponent(new URL(req.url).pathname); if (p.endsWith("/")) p += "index.html";
    const f = join(WEB, p); if (!f.startsWith(WEB) || !existsSync(f)) return new Response("nope", { status: 404 });
    return new Response(Bun.file(f), { headers: { "content-type": MIME[extname(f)] || "application/octet-stream" } });
  },
});

const chromeDir = join(homedir(), ".cache/ms-playwright");
const chrome = process.env.CHROME || readdirSync(chromeDir).filter((d) => d.startsWith("chromium-")).sort().map((d) => join(chromeDir, d, "chrome-linux64/chrome")).filter(existsSync).pop();
const browser = await chromium.launch({
  executablePath: chrome,
  args: (process.env.CHROME_ARGS || "--use-angle=vulkan --enable-features=Vulkan --ignore-gpu-blocklist --enable-gpu-rasterization --disable-vulkan-surface").split(" ").concat(["--mute-audio", "--hide-scrollbars", "--force-color-profile=srgb"]),
});
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: DPR, isMobile: W < 700, hasTouch: W < 700 });
const errors: string[] = []; page.on("pageerror", (e) => errors.push(e.message));
const query = new URLSearchParams({ render: "", ts: String(TS) });
if (songOption[1]) query.set("song", songOption[1]);
if (args.includes("--stage-only")) query.set("stage", "1");
await page.goto(`http://127.0.0.1:${server.port}/?${query}`, { waitUntil: "load" });
await page.waitForFunction(() => (window as any).__orchestra?.renderStep, null, { timeout: 60000 });
await page.waitForTimeout(1500); // fonts, CHIMERA wasm heads
const info = await page.evaluate(() => {
  const gl = document.createElement("canvas").getContext("webgl2") as WebGL2RenderingContext;
  const ext = gl && gl.getExtension("WEBGL_debug_renderer_info");
  return { gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "?", duration: (document.querySelector("#scrubber") as any)?.getAttribute("aria-valuemax") };
});
const duration = await page.evaluate(() => { const o = (window as any).__orchestra; const was = o.getTime(); o.seek(1e9); const d = o.getTime(); o.seek(was); return d; });
const total = Math.ceil((PRE + duration + TAIL) * FPS);
const from = +arg("--from", "0")!, to = Math.min(total, +arg("--to", String(total))!);
console.error(`gpu: ${info.gpu}; ${W}x${H}@${DPR} ts ${TS}; video ${total} frames (${(total / FPS).toFixed(2)} s, pre ${PRE} s); chunk ${from}..${to}`);

// Pre-run the clock up to `from` (no capture) so all smoothed state matches a straight run
const warm0 = Math.max(0, from - Math.round(WARM * FPS));
await page.evaluate(([a, b, fps, pre]) => { const o = (window as any).__orchestra; for (let k = a; k < b; k++) o.renderStep(k, fps, pre); }, [warm0, from, FPS, PRE]);

const ff = Bun.spawn({
  cmd: ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "png", "-i", "-",
    "-c:v", "libx264", "-preset", "slow", "-crf", CRF, "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
    "-threads", process.env.X264_THREADS || "8", "-x264-params", "keyint=120:min-keyint=60", OUT],
  stdin: "pipe", stdout: "inherit", stderr: "inherit",
});
const cdp = await page.context().newCDPSession(page);
const t0 = performance.now();
for (let k = from; k < to; k++) {
  await page.evaluate(([kk, fps, pre]) => (window as any).__orchestra.renderStep(kk, fps, pre), [k, FPS, PRE]);
  const { data } = await cdp.send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true, fromSurface: true, captureBeyondViewport: false, clip: { x: 0, y: 0, width: W, height: H, scale: DPR } });
  ff.stdin.write(Buffer.from(data, "base64"));
  if ((k - from) % 300 === 299 || k === to - 1) {
    const done = k - from + 1, rate = done / ((performance.now() - t0) / 1000);
    console.error(`${OUT}: ${done}/${to - from} frames, ${rate.toFixed(2)} fps, eta ${((to - from - done) / rate / 60).toFixed(1)} min`);
  }
}
ff.stdin.end(); const code = await ff.exited;
await browser.close(); server.stop(true);
if (errors.length) console.error("page errors:", errors.slice(0, 5));
process.exit(code || (errors.length ? 1 : 0));
