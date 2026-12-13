/** Approved post-login destinations (PRD §8: no open redirects). */
const ALLOWED_PREFIXES = [
  "/", "/live", "/upcoming", "/results", "/games", "/crews", "/players", "/rankings", "/tournaments",
  "/watch", "/predict", "/dashboard", "/notifications", "/profile", "/settings",
];

export function safeNext(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.includes("\\") || /[\u0000-\u001f]/.test(next)) {
    return fallback;
  }
  let url: URL;
  try {
    url = new URL(next, "https://arena.invalid");
  } catch {
    return fallback;
  }
  if (url.origin !== "https://arena.invalid") return fallback;
  const ok = ALLOWED_PREFIXES.some((p) => (p === "/" ? url.pathname === "/" : url.pathname === p || url.pathname.startsWith(p + "/")));
  return ok ? url.pathname + url.search : fallback;
}
