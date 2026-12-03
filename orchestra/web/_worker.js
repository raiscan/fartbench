// Cloudflare Pages advanced-mode worker: per-song link previews.
// Crawlers don't run JS, so "/?song=<id>" gets that song's <title>, description, og:* and twitter:* tags
// rewritten into the static index.html. The data is previews.json; unknown or missing ids get index.html as is.
// _routes.json limits this worker to "/"; every other path is served straight from the static assets.

const META = {
  'meta[name="description"]': "description",
  'meta[property="og:title"]': "title",
  'meta[property="og:description"]': "description",
  'meta[property="og:url"]': "url",
  'meta[property="og:image"]': "image",
  'meta[property="og:image:alt"]': "imageAlt",
  'meta[name="twitter:title"]': "title",
  'meta[name="twitter:description"]': "description",
  'meta[name="twitter:image"]': "image",
};

// The tags for one song, with absolute URLs, or null when the id isn't in previews.json.
export function previewTags(previews, id) {
  const p = id && Object.hasOwn(previews.songs ?? {}, id) ? previews.songs[id] : null;
  if (!p) return null;
  const origin = previews.origin;
  return { ...p, url: `${origin}/?song=${encodeURIComponent(id)}`, image: new URL(p.image, origin).href };
}

export function rewrite(response, tags) {
  const headers = new Headers(response.headers);
  headers.delete("etag"); // the static file's ETag describes the un-rewritten bytes
  headers.delete("content-length");
  const out = new HTMLRewriter()
    .on("head > title", { element(el) { el.setInnerContent(tags.title); } })
    .on('link[rel="artifact-thumbnail"]', { element(el) { el.setAttribute("href", tags.image); } });
  for (const [selector, key] of Object.entries(META)) out.on(selector, { element(el) { el.setAttribute("content", tags[key]); } });
  return out.transform(new Response(response.body, { status: response.status, statusText: response.statusText, headers }));
}

export default {
  async fetch(request, env) {
    const response = await env.ASSETS.fetch(request);
    const url = new URL(request.url);
    const id = url.searchParams.get("song");
    if (url.pathname !== "/" || !id || response.status !== 200 || !(response.headers.get("content-type") ?? "").includes("text/html")) return response;
    let tags = null;
    try {
      const previews = await env.ASSETS.fetch(new URL("/previews.json", url)).then((r) => (r.ok ? r.json() : null));
      tags = previews && previewTags(previews, id);
    } catch {}
    return tags ? rewrite(response, tags) : response;
  },
};
