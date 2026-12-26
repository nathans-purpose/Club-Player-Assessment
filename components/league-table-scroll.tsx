"use client";

import { useEffect, useRef, type ReactNode } from "react";

// The table on Hem (TJ, 2026-12-26): it fills its whole card, as many rows as
// fit, with the own team in view. The rest of the table is a scroll away, and
// a few seconds after the scrolling stops it glides back to the own team.

/** How long the table waits after the last scroll before it goes back. */
export const TABLE_RETURN_MS = 4000;

export function LeagueTableScroll({ children, label, className = "" }: { children: ReactNode; label: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer: number | undefined;
    let hovered = false;
    // While the table glides back on its own, its scrolling isn't someone's.
    let gliding = 0;

    // Where the own row sits in the middle of the box; the browser stops at
    // the table's ends, so a team near the bottom simply sits lower.
    const target = () => {
      const row = el.querySelector<HTMLElement>("[data-own]");
      if (!row) return 0;
      const head = el.querySelector("thead")?.getBoundingClientRect().height ?? 0;
      const top = row.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop;
      const middle = top - head - (el.clientHeight - head - row.offsetHeight) / 2;
      return Math.round(Math.min(Math.max(0, middle), el.scrollHeight - el.clientHeight));
    };
    const settle = (smooth: boolean) => el.scrollTo({ top: target(), behavior: smooth && !reduced.matches ? "smooth" : "auto" });
    const later = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        // Someone reading with the pointer on the table keeps it where it is.
        if (hovered) return later();
        timer = undefined;
        gliding = performance.now() + 1000;
        settle(true);
      }, TABLE_RETURN_MS);
    };

    settle(false);
    const onScroll = () => {
      if (performance.now() < gliding) return;
      if (Math.abs(el.scrollTop - target()) > 2) later();
    };
    const enter = () => {
      hovered = true;
    };
    const leave = () => {
      hovered = false;
    };
    // The card changes height with the window: keep the own team in view.
    const resize = new ResizeObserver(() => {
      if (timer === undefined) settle(false);
    });
    resize.observe(el);
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("pointerenter", enter);
    el.addEventListener("pointerleave", leave);
    return () => {
      window.clearTimeout(timer);
      resize.disconnect();
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("pointerenter", enter);
      el.removeEventListener("pointerleave", leave);
    };
  }, []);

  return (
    <div
      ref={box}
      data-testid="home-table-scroll"
      // Scrollable with the keyboard too.
      tabIndex={0}
      role="region"
      aria-label={label}
      className={`overflow-x-hidden overflow-y-auto overscroll-contain rounded-lg focus-visible:outline-2 focus-visible:outline-primary-ink [scrollbar-width:thin] ${className}`}
    >
      {children}
    </div>
  );
}
