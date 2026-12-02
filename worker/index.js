// SPDX-License-Identifier: AGPL-3.0-or-later
// The site is static files (env.ASSETS). This Worker only answers /api/stars
// (wrangler.jsonc sends nothing else here): the repository's star count from
// GitHub's API, kept in Cloudflare's cache for an hour, so visitors never
// reach GitHub and its request limit. GITHUB_TOKEN is a Worker secret
// (`npx wrangler secret put GITHUB_TOKEN`); it needs no permissions, it only
// lifts the limit for anonymous requests.

const REPO = "t21dev/porter-app";
const FRESH_FOR = 3600;

const json = (body, maxAge) =>
  new Response(JSON.stringify(body), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": `public, max-age=${maxAge}`,
      "X-Robots-Tag": "noindex",
    },
  });

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/stars") return env.ASSETS.fetch(request);

    const cache = caches.default;
    const key = new Request(`${url.origin}/api/stars`);
    const hit = await cache.match(key);
    if (hit) return hit;

    const headers = { "User-Agent": "t21-landing", Accept: "application/vnd.github+json" };
    if (env.GITHUB_TOKEN) headers.Authorization = `Bearer ${env.GITHUB_TOKEN}`;
    let stars = null;
    try {
      const gh = await fetch(`https://api.github.com/repos/${REPO}`, { headers });
      if (gh.ok) stars = (await gh.json()).stargazers_count;
    } catch {
      // GitHub unreachable: the page keeps the count it was built with.
    }
    if (typeof stars !== "number") return json({ stars: null }, 60);

    const res = json({ stars }, FRESH_FOR);
    ctx.waitUntil(cache.put(key, res.clone()));
    return res;
  },
};
