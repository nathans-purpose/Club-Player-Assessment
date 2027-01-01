"use client";

// The link between the site and Regia's iPhone app (ios/ in this repository).
// The app shows the site's pages in a web view and names itself "RegiaApp/…"
// in the browser name. It listens on window.webkit.messageHandlers.regia;
// in an ordinary browser that doesn't exist and these components do nothing.

import { useEffect } from "react";
import { useParams, usePathname } from "next/navigation";
import type { NavGroups } from "@/app/klubb/[clubId]/club-nav";

type Handler = { postMessage(body: unknown): void };

/** How many of the person's pages the app shows as tabs; the rest go under "Mer". */
export const APP_TAB_COUNT = 4;

function appHandler(): Handler | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { webkit?: { messageHandlers?: Record<string, Handler | undefined> } };
  return w.webkit?.messageHandlers?.regia ?? null;
}

/** The page under `pathname` among `paths`: the longest match wins. */
function owner(paths: string[], pathname: string): string | undefined {
  return paths
    .filter((p) => pathname === p || pathname.startsWith(`${p}/`))
    .sort((a, b) => b.length - a.length)[0];
}

/**
 * On every page: marks the page as shown in the app (`<html data-regia-app>`,
 * for styles that only apply there) and tells the app which page is open,
 * so it can drop its tabs when the person has signed out.
 */
export function AppPageBridge() {
  const pathname = usePathname();
  useEffect(() => {
    const app = appHandler();
    if (!app) return;
    document.documentElement.dataset.regiaApp = "";
    app.postMessage({ type: "page", path: pathname });
  }, [pathname]);
  return null;
}

/**
 * In the club's phone menu: sends the person's pages, in their own order, to
 * the app. The first ones become the app's tabs. A link to a page that is
 * another tab's opens in that tab instead of inside this one.
 */
export function AppMenuBridge({ groups }: { groups: NavGroups }) {
  const { clubId } = useParams<{ clubId: string }>();
  const entries = [...groups.sections.flatMap((s) => s.links), ...groups.more].map((l) => ({
    item: l.item,
    label: l.label,
    path: `/klubb/${clubId}/${l.path}`,
    badge: l.badge ?? null,
  }));
  const key = JSON.stringify(entries);

  useEffect(() => {
    const app = appHandler();
    if (!app) return;
    const list: typeof entries = JSON.parse(key);
    const tabs = list.slice(0, APP_TAB_COUNT);
    app.postMessage({ type: "menu", clubId, tabs, more: list.slice(APP_TAB_COUNT) });

    const tabPaths = tabs.map((t) => t.path);
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement) || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      const target = owner(tabPaths, url.pathname);
      if (!target || target === owner(tabPaths, location.pathname)) return;
      e.preventDefault();
      e.stopPropagation();
      app.postMessage({ type: "open", path: url.pathname + url.search + url.hash });
    };
    // Capture, so this runs before Next's own link handling.
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [clubId, key]);

  return null;
}
