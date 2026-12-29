"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** As long as the browser keeps a page (lib/navigation/keep-page.ts): loaded again after that, while the person is using the app. */
const REFRESH_MS = 300_000;
/** A pause between pages, so a click of the person's own never waits behind a long queue. */
const STEP_MS = 120;
/** After a save, pages are loaded again once things are quiet, not once per save. */
const SETTLE_MS = 4000;

/**
 * Loads the person's menu pages in the background once they are in the club
 * (TJ, 2026-12-29: load everything the first time, then every click is at
 * once). Each page keeps its content in the browser for five minutes, so a
 * click shows it without asking the server. Pages emptied by a save or a
 * switch of team or season come back once things are quiet; all of them are
 * loaded again every five minutes while the person is using the app, and when
 * they come back to the window. Nothing is loaded for an idle or hidden
 * window, so an open tab left alone costs nothing.
 */
export function WarmPages({ hrefs }: { hrefs: string[] }) {
  const router = useRouter();
  const key = hrefs.join("|");

  useEffect(() => {
    // Connections that save data, or a slow line, aren't spent on pages that may never be opened.
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (connection?.saveData || /2g/.test(connection?.effectiveType ?? "")) return;

    let stopped = false;
    let last = 0;
    let active = Date.now();
    const emptied = new Set<string>();
    let settle: ReturnType<typeof setTimeout> | undefined;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const later = (fn: () => void, ms: number) => {
      const id = setTimeout(() => {
        timers.delete(id);
        fn();
      }, ms);
      timers.add(id);
    };
    const visible = () => document.visibilityState === "visible";

    const load = (list: string[]) =>
      list.forEach((href, i) =>
        later(() => {
          if (stopped || !visible()) return;
          // A page already loaded and still fresh is not asked for again.
          router.prefetch(href, { kind: "full", onInvalidate: () => emptiedOne(href) });
        }, i * STEP_MS),
      );

    const emptiedOne = (href: string) => {
      emptied.add(href);
      clearTimeout(settle);
      settle = setTimeout(() => {
        const list = hrefs.filter((h) => emptied.has(h));
        emptied.clear();
        load(list);
      }, SETTLE_MS);
    };

    const all = () => {
      if (stopped || !visible()) return;
      last = Date.now();
      load(hrefs);
    };

    // First the page the person is on settles, then the rest comes in the background.
    later(all, 800);
    const every = setInterval(() => {
      if (Date.now() - active < REFRESH_MS) all();
    }, REFRESH_MS);
    const touch = () => {
      active = Date.now();
    };
    const back = () => {
      if (visible() && Date.now() - last > 60_000) all();
    };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("pointerdown", touch, { passive: true });
    window.addEventListener("keydown", touch);
    return () => {
      stopped = true;
      clearInterval(every);
      clearTimeout(settle);
      timers.forEach(clearTimeout);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", touch);
    };
    // hrefs is compared by its contents (key).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, router]);

  return null;
}
