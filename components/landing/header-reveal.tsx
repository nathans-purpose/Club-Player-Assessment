"use client";

import { useEffect, useState, type ReactNode } from "react";

/**
 * Keeps the public menu at the top of the window while the page scrolls.
 * With `reveal` it is hidden until the visitor first scrolls, clicks,
 * touches or presses a key (TJ, 2026-12-29), and then fades in. It shows at
 * once when the page opens part-way down (a link to #kontakt) and whenever
 * one of its links gets keyboard focus. Without JavaScript it is always shown
 * (see the .site-header rule in app/globals.css).
 */
export function HeaderReveal({ reveal, children }: { reveal: boolean; children: ReactNode }) {
  const [shown, setShown] = useState(!reveal);

  useEffect(() => {
    if (!reveal) return;
    const show = () => setShown(true);
    if (window.scrollY > 0 || window.location.hash) {
      // Opened part-way down the page: nothing to wait for.
      const frame = requestAnimationFrame(show);
      return () => cancelAnimationFrame(frame);
    }
    const events = ["scroll", "wheel", "pointerdown", "touchstart", "keydown"] as const;
    const opts = { passive: true, once: true } as const;
    for (const e of events) window.addEventListener(e, show, opts);
    return () => {
      for (const e of events) window.removeEventListener(e, show);
    };
  }, [reveal]);

  return (
    <header
      className="site-header fixed inset-x-0 top-0 z-30"
      data-hidden={shown ? undefined : ""}
    >
      {children}
    </header>
  );
}
