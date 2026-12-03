// Link previews: _worker.js rewrites index.html's head for "/?song=<id>" (bun test orchestra/tools/previews.test.js).
import { test, expect } from "bun:test";
import { join } from "node:path";
import { existsSync } from "node:fs";
import worker from "../web/_worker.js";
import { SONGS, DEFAULT_SONG } from "../web/songs.js";

const WEB = join(import.meta.dir, "..", "web");
const previews = await Bun.file(join(WEB, "previews.json")).json();
const env = { ASSETS: { fetch: async (req) => {
  const u = new URL(typeof req === "string" ? req : req.url ?? req);
  const f = Bun.file(join(WEB, u.pathname === "/" ? "index.html" : u.pathname));
  if (!(await f.exists())) return new Response("nope", { status: 404 });
  return new Response(f, { headers: { "content-type": u.pathname.endsWith(".json") ? "application/json" : "text/html; charset=utf-8", etag: '"x"' } });
} } };
const get = (path) => worker.fetch(new Request(`https://www.shrillfarttonic.com${path}`), env).then((r) => r.text());
const head = (html) => html.slice(0, html.indexOf("<style>"));
const tag = (html, attr, key) => html.match(new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`))?.[1];
const original = await Bun.file(join(WEB, "index.html")).text();

test("every non-default song has a preview and an image of its own", () => {
  for (const id of Object.keys(SONGS).filter((id) => id !== DEFAULT_SONG)) {
    const p = previews.songs[id];
    expect(p?.title).toContain(SONGS[id].title);
    expect(existsSync(join(WEB, p.image))).toBe(true);
  }
});

for (const id of Object.keys(previews.songs)) test(`/?song=${id} carries its own tags`, async () => {
  const html = await get(`/?v2=1&song=${id}&x=1`), p = previews.songs[id];
  const decode = (s) => s?.replaceAll("&#39;", "'").replaceAll("&quot;", '"').replaceAll("&amp;", "&");
  expect(decode(html.match(/<title>(.*?)<\/title>/)[1])).toBe(p.title);
  for (const [a, k] of [["name", "description"], ["property", "og:description"], ["name", "twitter:description"]]) expect(decode(tag(html, a, k))).toBe(p.description);
  for (const [a, k] of [["property", "og:title"], ["name", "twitter:title"]]) expect(decode(tag(html, a, k))).toBe(p.title);
  for (const [a, k] of [["property", "og:image"], ["name", "twitter:image"]]) expect(tag(html, a, k)).toBe(`https://shrillfarttonic.com${p.image}`);
  expect(tag(html, "property", "og:url")).toBe(`https://shrillfarttonic.com/?song=${id}`);
  expect(decode(tag(html, "property", "og:image:alt"))).toBe(p.imageAlt);
  expect(html.slice(html.indexOf("<style>"))).toBe(original.slice(original.indexOf("<style>"))); // the rest is untouched
});

test("no song, the default song or an unknown song serves index.html unchanged", async () => {
  for (const q of ["/", `/?song=${DEFAULT_SONG}`, "/?song=nope", "/?song=__proto__", "/?song=toString"]) expect(await get(q)).toBe(original);
});
