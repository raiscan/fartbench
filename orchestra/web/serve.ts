// Local preview of the performance page (ES modules and binary traces need http, not file://).
// Usage: bun orchestra/web/serve.ts [port]   → http://127.0.0.1:8740/
import { join, normalize } from "node:path";
const root = import.meta.dir, port = Number(process.argv[2] ?? 8740);
const server = Bun.serve({
  hostname: "127.0.0.1", port,
  async fetch(req) {
    let path = decodeURIComponent(new URL(req.url).pathname);
    if (path.endsWith("/")) path += "index.html";
    const file = Bun.file(normalize(join(root, path)));
    if (!normalize(join(root, path)).startsWith(root) || !(await file.exists())) return new Response("not found", { status: 404 });
    return new Response(file);
  },
});
console.log(`Shrillfarttonic Orcharsetra: http://127.0.0.1:${server.port}/  (auditions: /audition.html, A/B: /local/ab.html)`);
