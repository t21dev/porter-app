/**
 * clsx-style joining plus Tailwind conflict resolution, from the `cn` package.
 * Token colours (`text-subtle`, `bg-free/10`) and arbitrary sizes need no
 * config. The default tables read `shadow-float` as a shadow colour, so it
 * would not replace `shadow-xs` in a merge. Nothing merges shadows today; if
 * that changes, use createCn from "cn/config" with
 * { extend: { theme: { shadow: ["float"] } } } (about 15 KB more).
 */
export { cn } from "cn"


/** What identifies a port row: TCP and UDP can share a number (DNS on 53). */
export function portKey(p: { port: number; protocol: string }): string {
  return `${p.port}/${p.protocol}`;
}
