// What the usage counting stores for a page: never ids or names, only the
// kind of page, so totals can be added up per tab and sub-tab.

import { MENU_ALSO, MENU_LABELS, MENU_PATHS, type MenuItem } from "@/lib/navigation/menu";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Public pages of the website whose visitors are counted. */
export const PUBLIC_SITE_PAGES = ["/", "/valkommen", "/sa-fungerar-det", "/logga-in", "/integritet", "/villkor"] as const;

export type AppPage = { clubId: string; section: string; page: string };

/**
 * /klubb/<club>/trupp/lagbild → { section: "trupp", page: "trupp/lagbild" }.
 * Ids in the path (players, meetings …) become ":id". Null outside a club.
 */
export function appPage(pathname: string): AppPage | null {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] !== "klubb" || !parts[1] || !UUID.test(parts[1])) return null;
  const rest = parts.slice(2).map((p) => (UUID.test(p) || /^\d+$/.test(p) ? ":id" : p.toLowerCase().slice(0, 40)));
  const section = rest[0] ?? "hem";
  return { clubId: parts[1], section, page: (rest.length ? rest : ["hem"]).slice(0, 3).join("/") };
}

/** A counted public page, or null for everything else (the app, admin pages, invitations). */
export function sitePage(pathname: string): string | null {
  const clean = pathname.replace(/\/+$/, "") || "/";
  return (PUBLIC_SITE_PAGES as readonly string[]).includes(clean) ? (clean === "/valkommen" ? "/" : clean) : null;
}

/** Phone, tablet or computer, from the browser's own description. */
export function deviceOf(userAgent: string, width: number): "mobile" | "tablet" | "desktop" {
  if (/iPad|Tablet/i.test(userAgent) || (/Android/i.test(userAgent) && !/Mobile/i.test(userAgent))) return "tablet";
  if (/Mobi|iPhone|Android/i.test(userAgent) || width < 640) return "mobile";
  return "desktop";
}

const SECTION_LABELS: Record<string, string> = Object.fromEntries([
  ...(Object.keys(MENU_PATHS) as MenuItem[]).map((item) => [MENU_PATHS[item], MENU_LABELS[item]]),
  ...(Object.entries(MENU_ALSO) as [MenuItem, readonly string[]][]).flatMap(([item, paths]) =>
    paths.map((p) => [p, MENU_LABELS[item]]),
  ),
  ["installningar", "Inställningar"],
  ["oversikt", "Hem"],
  ["ny-sasong", "Säsong"],
]);

/** "trupp" → "Trupp"; unknown sections keep their own word, capitalised. */
export function sectionLabel(section: string): string {
  return SECTION_LABELS[section] ?? section.charAt(0).toUpperCase() + section.slice(1).replace(/-/g, " ");
}

/** "trupp/lagbild" → "Trupp › Lagbild". */
export function pageLabel(page: string): string {
  const [first, ...rest] = page.split("/");
  return [sectionLabel(first), ...rest.filter((p) => p !== ":id").map((p) => p.charAt(0).toUpperCase() + p.slice(1).replace(/-/g, " "))].join(" › ");
}

const SITE_LABELS: Record<string, string> = {
  "/": "Startsidan",
  "/sa-fungerar-det": "Så fungerar det",
  "/logga-in": "Logga in",
  "/integritet": "Integritet",
  "/villkor": "Villkor",
};

export const sitePageLabel = (path: string) => SITE_LABELS[path] ?? path;

/** "www.google.com" → "Google"; empty → "Direkt". */
export function referrerLabel(host: string): string {
  const h = host.replace(/^www\./, "").replace(/^m\./, "").replace(/^l\./, "");
  if (!h) return "Direkt";
  const known: [RegExp, string][] = [
    [/google\./, "Google"],
    [/bing\./, "Bing"],
    [/duckduckgo\./, "DuckDuckGo"],
    [/instagram\./, "Instagram"],
    [/facebook\.|fb\./, "Facebook"],
    [/linkedin\./, "LinkedIn"],
    [/t\.co$|twitter\.|x\.com/, "X"],
    [/tiktok\./, "TikTok"],
  ];
  return known.find(([re]) => re.test(h))?.[1] ?? h;
}
