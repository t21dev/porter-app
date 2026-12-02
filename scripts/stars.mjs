// SPDX-License-Identifier: AGPL-3.0-or-later
// Writes src/stars.json with the repository's star count, so the page shows
// it from the first paint. The Worker's /api/stars (worker/index.js) keeps it
// fresh in the browser afterwards. GITHUB_TOKEN, when set, lifts GitHub's
// limit for anonymous requests; without it, or if GitHub doesn't answer,
// the last committed count is kept.
import { readFile, writeFile } from "node:fs/promises";

const REPO = "t21dev/porter-app";
const OUT = new URL("../src/stars.json", import.meta.url);

async function main() {
  const headers = { "User-Agent": "t21-landing-build", Accept: "application/vnd.github+json" };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(`https://api.github.com/repos/${REPO}`, { headers });
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
  const { stargazers_count: stars } = await res.json();
  if (typeof stars !== "number") throw new Error("GitHub sent no star count");
  await writeFile(OUT, JSON.stringify({ stars }, null, 2) + "\n");
  console.log(`stars: ${stars}`);
}

main().catch(async (err) => {
  try {
    await readFile(OUT);
    console.warn(`stars: ${err.message}; keeping the committed count`);
  } catch {
    await writeFile(OUT, JSON.stringify({ stars: null }, null, 2) + "\n");
    console.warn(`stars: ${err.message}; no count until the next build`);
  }
});
