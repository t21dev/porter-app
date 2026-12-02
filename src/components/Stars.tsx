// SPDX-License-Identifier: AGPL-3.0-or-later
// The GitHub star count: the number the site was built with (src/stars.json,
// scripts/stars.mjs), then the Worker's fresher /api/stars once the page runs.
import { useEffect, useState } from "react";
import built from "../stars.json";

let fresh: Promise<number | null> | undefined;

/** One request per page, however many places show the count. */
function freshStars(): Promise<number | null> {
  fresh ??= fetch("/api/stars")
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => (typeof d?.stars === "number" ? d.stars : null))
    .catch(() => null);
  return fresh;
}

export function useStars(): number | null {
  const [stars, setStars] = useState<number | null>(built.stars);
  useEffect(() => {
    let live = true;
    freshStars().then((n) => {
      if (live && n !== null) setStars(n);
    });
    return () => {
      live = false;
    };
  }, []);
  return stars;
}

/** As GitHub shows it: 842, 1.2k, 12.3k, 123k, 1.2M. Rounded down, so 999,999 is 999k, never "1000k". */
export function formatStars(n: number): string {
  for (const [size, unit] of [
    [1e9, "B"],
    [1e6, "M"],
    [1e3, "k"],
  ] as const) {
    if (n >= size) {
      // Whole numbers first: (2300 / 1000) * 10 is 22.999…, 2300 * 10 / 1000 is 23.
      const tenths = Math.floor((n * 10) / size);
      const shown = tenths < 1000 ? tenths / 10 : Math.floor(n / size);
      return `${shown}${unit}`;
    }
  }
  return String(n);
}

/** "1,234 stars" for labels and tooltips. */
export function starsText(n: number): string {
  return `${n.toLocaleString("en-US")} ${n === 1 ? "star" : "stars"}`;
}

/** The label for a link to the repository: "Plugged on GitHub, 1,234 stars". */
export function repoLabel(name: string, stars: number | null): string {
  return stars ? `${name} on GitHub, ${starsText(stars)}` : `${name} on GitHub`;
}

/** A star and the count. Nothing before there is a count, or at none: a "0" badge reads as unused. */
export function StarCount({ stars }: { stars: number | null }) {
  if (!stars) return null;
  return (
    <span className="stars" title={`${starsText(stars)} on GitHub`} aria-hidden="true">
      <svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true">
        <path d="M8 .25a.75.75 0 0 1 .67.42l1.88 3.81 4.2.61a.75.75 0 0 1 .42 1.28l-3.04 2.96.72 4.19a.75.75 0 0 1-1.09.79L8 12.33l-3.76 1.98a.75.75 0 0 1-1.09-.79l.72-4.19L.83 6.37a.75.75 0 0 1 .42-1.28l4.2-.61L7.33.67A.75.75 0 0 1 8 .25Z" />
      </svg>
      {formatStars(stars)}
    </span>
  );
}
