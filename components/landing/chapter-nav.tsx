"use client";

import { useEffect, useState } from "react";

// The row of chapters on Så fungerar det (TJ, 2026-12-31): it stays under the
// menu while the page scrolls and marks the chapter being read.

export function ChapterNav({
  chapters,
  label,
  endId,
}: {
  chapters: { id: string; title: string; short?: string }[];
  label: string;
  /** The part after the chapters: once it fills the top of the window the row fades away, so it never lies over it. */
  endId?: string;
}) {
  const [current, setCurrent] = useState(chapters[0]?.id ?? "");
  const [ended, setEnded] = useState(false);

  useEffect(() => {
    const end = endId ? document.getElementById(endId) : null;
    if (!end) return;
    const observer = new IntersectionObserver(
      ([e]) => setEnded(e.isIntersecting || e.boundingClientRect.top < 0),
      {
        rootMargin: "0px 0px -65% 0px",
      },
    );
    observer.observe(end);
    return () => observer.disconnect();
  }, [endId]);

  useEffect(() => {
    const seen = new Map<string, boolean>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set(e.target.id, e.isIntersecting);
        const first = chapters.find((c) => seen.get(c.id));
        if (first) setCurrent(first.id);
      },
      // A chapter counts while it crosses the middle band of the window.
      { rootMargin: "-40% 0px -50% 0px" },
    );
    for (const c of chapters) {
      const el = document.getElementById(c.id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [chapters]);

  return (
    <nav
      aria-label={label}
      className={`sticky top-[4.25rem] z-20 flex justify-center transition-opacity duration-500 sm:top-[4.5rem] ${ended ? "pointer-events-none opacity-0" : ""}`}
      inert={ended}
    >
      <ol className="glass flex max-w-full gap-1 rounded-2xl p-1.5 text-sm font-medium">
        {chapters.map((c, i) => {
          const active = c.id === current;
          return (
            <li key={c.id} className="min-w-0">
              <a
                href={`#${c.id}`}
                aria-current={active ? "step" : undefined}
                className={`flex min-h-11 items-center gap-2 rounded-xl px-2.5 whitespace-nowrap transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink sm:px-4 ${
                  active
                    ? "bg-primary text-on-primary"
                    : "text-muted hover:text-foreground"
                }`}
              >
                <span className="num opacity-60">{i + 1}</span>
                <span className="max-sm:hidden">{c.title}</span>
                <span className="sm:hidden">{c.short ?? c.title}</span>
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
