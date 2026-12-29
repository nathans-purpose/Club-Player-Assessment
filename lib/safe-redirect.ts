const BASE = "https://regia.invalid";

/** Only allow redirects to paths on this site, never to another origin. */
export function safeNextPath(next: string | null | undefined, fallback = "/"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return fallback;
  // Browsers drop tabs and line breaks and read "\" as "/", so "/\t/x.com" or
  // "/\x.com" would lead to another site. Refuse them outright.
  if (/[\\\u0000-\u001f\u007f]/.test(next)) return fallback;
  try {
    const url = new URL(next, BASE);
    return url.origin === BASE ? next : fallback;
  } catch {
    return fallback;
  }
}
