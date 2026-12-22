"use client";

import { useEffect } from "react";

/**
 * On a phone the short introduction under a page's heading shows one line
 * (app/globals.css, .club-page). Pressing it shows the rest. One listener
 * covers every page, so the pages themselves need no change.
 */
export function PhoneIntroToggle() {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element | null;
      const intro = target?.closest?.(".club-page main h1 + p.max-w-prose");
      if (!intro || !window.matchMedia("(max-width: 639.98px)").matches) return;
      intro.toggleAttribute("data-open");
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return null;
}
