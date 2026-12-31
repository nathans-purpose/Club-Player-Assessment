"use client";

import { useEffect, useState } from "react";

// The soft arrow under the start page's logo (TJ, 2026-12-31): it fades away
// as soon as the visitor scrolls, and comes back at the top. If nothing
// happens for ten seconds after the page has loaded, a short "Läs mer"
// appears just above it. A moving mouse alone does not count as doing
// something; a scroll, a wheel turn, a touch, a key or a click does.

const IDLE_MS = 10_000;

export function ScrollHint({ label, href }: { label: string; href: string }) {
  const [scrolled, setScrolled] = useState(false);
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    let timer = window.setTimeout(() => setIdle(true), IDLE_MS);
    const acted = () => {
      window.clearTimeout(timer);
      timer = 0;
    };
    const events = ["scroll", "wheel", "touchstart", "keydown", "pointerdown"] as const;
    for (const e of events) window.addEventListener(e, acted, { passive: true, once: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.clearTimeout(timer);
      for (const e of events) window.removeEventListener(e, acted);
    };
  }, []);

  return (
    <div
      className="scroll-hint-wrap absolute bottom-8 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1"
      data-hidden={scrolled ? "" : undefined}
    >
      <span
        className="scroll-hint-text text-sm font-medium text-muted"
        data-shown={idle && !scrolled ? "" : undefined}
        aria-hidden="true"
      >
        {label}
      </span>
      <a
        href={href}
        aria-label={label}
        tabIndex={scrolled ? -1 : undefined}
        className="scroll-hint inline-flex h-12 w-12 items-center justify-center rounded-full text-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary-ink"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-7 w-7"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </a>
    </div>
  );
}
