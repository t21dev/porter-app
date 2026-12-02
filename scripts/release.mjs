// Fetches the latest GitHub release at build time and writes src/release.json,
// so download buttons link straight to the real files and the page shows real
// sizes. It also writes public/latest.json, which the app's update check asks
// first (src-tauri/src/updater.rs in porter-app): the site has no request
// limit, unlike GitHub's API. If GitHub is unreachable, the last committed
// files are kept.
import { readFile, writeFile } from "node:fs/promises";

const REPO = "t21dev/porter-app";
const OUT = new URL("../src/release.json", import.meta.url);
const LATEST = new URL("../public/latest.json", import.meta.url);

// Which asset is which download. First match wins.
const PICK = [
  ["windows", /_x64-setup\.exe$/],
  ["windowsMsi", /_x64_en-US\.msi$/],
  ["windowsPortable", /_x64_portable\.zip$/],
  ["macArm", /_aarch64\.dmg$/],
  ["macIntel", /_x64\.dmg$/],
  ["appimage", /\.AppImage$/],
  ["deb", /\.deb$/],
  ["rpm", /\.rpm$/],
  ["flatpak", /\.flatpak$/],
  ["checksums", /^SHA256SUMS\.txt$/],
];

async function main() {
  const headers = { "User-Agent": "porter-landing-build", Accept: "application/vnd.github+json" };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers });
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
  const rel = await res.json();
  const assets = {};
  for (const [key, re] of PICK) {
    const a = rel.assets.find((x) => re.test(x.name));
    if (a) assets[key] = { name: a.name, url: a.browser_download_url, size: a.size };
  }
  const data = {
    version: rel.tag_name.replace(/^v/, ""),
    date: rel.published_at.slice(0, 10),
    page: rel.html_url,
    assets,
  };
  await writeFile(OUT, JSON.stringify(data, null, 2) + "\n");
  // The release notes, without the checksums note the release workflow appends.
  const notes = (rel.body ?? "").split("\n## SHA-256 checksums")[0].trim();
  const latest = { version: data.version, published: data.date, url: rel.html_url, notes };
  await writeFile(LATEST, JSON.stringify(latest, null, 2) + "\n");
  console.log(`release: v${data.version} (${Object.keys(assets).length} downloads)`);
}

main().catch(async (err) => {
  try {
    await readFile(OUT);
    console.warn(`release: ${err.message}; keeping the committed release.json`);
  } catch {
    console.error(`release: ${err.message} and no release.json to fall back on`);
    process.exit(1);
  }
});
