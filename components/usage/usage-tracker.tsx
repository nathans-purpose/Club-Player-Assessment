"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { appPage, sitePageLabel } from "@/lib/usage/paths";

// Counts pages and the time spent on them (TJ, 2026-12-29). See
// app/api/matning/route.ts for what is kept. Nothing is stored in the browser.

const ENDPOINT = "/api/matning";

function send(body: unknown) {
  const json = JSON.stringify(body);
  if (navigator.sendBeacon?.(ENDPOINT, new Blob([json], { type: "application/json" }))) return;
  void fetch(ENDPOINT, { method: "POST", body: json, keepalive: true, headers: { "content-type": "application/json" } });
}

/** A site event: Kontakta oss opened or sent, Logga in opened. */
export function trackSiteEvent(name: "contact_open" | "contact_sent" | "login_open") {
  send({ kind: "event", name });
}

/** An i-text opened, named by its page and its label ("Trupp · Om sidan"). */
export function trackInfoOpen(label: string) {
  const path = window.location.pathname;
  const page = appPage(path);
  const where = page ? page.section : sitePageLabel(path);
  send({ kind: "info", path, tip: `${where} · ${label}`.slice(0, 80) });
}

export function UsageTracker() {
  const pathname = usePathname();

  useEffect(() => {
    let id: string | null = null;
    let scope: "site" | "app" = "site";
    let shownMs = 0;
    let since = document.visibilityState === "visible" ? performance.now() : null;
    let sentMs = -1;
    let done = false;

    fetch(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "view", path: pathname, referrer: document.referrer, width: window.innerWidth }),
      keepalive: true,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((r: { id: string | null; scope?: "site" | "app" } | null) => {
        id = r?.id ?? null;
        scope = r?.scope ?? "site";
        // Left the page before the answer came: send its time now.
        if (done) report();
      })
      .catch(() => undefined);

    // Time counts only while the page is on screen.
    // Sent when the tab is hidden too, since a phone may close it without
    // telling the page; the server keeps the longest time.
    const report = () => {
      const ms = Math.round(shownMs);
      if (id && ms > sentMs) {
        sentMs = ms;
        send({ kind: "time", id, scope, ms });
      }
    };
    const finish = () => {
      if (since !== null) shownMs += performance.now() - since;
      since = null;
      done = true;
      report();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        if (since !== null) shownMs += performance.now() - since;
        since = null;
        report();
      } else if (since === null) {
        since = performance.now();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", finish);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", finish);
      finish();
    };
  }, [pathname]);

  return null;
}
