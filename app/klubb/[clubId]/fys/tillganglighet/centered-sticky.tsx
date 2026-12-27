"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

/**
 * The card on the right of Tillgänglighet (TJ, 2026-12-27): on a wide screen
 * it follows the page as it scrolls and stays in the middle of the window, so
 * the player's name is always in view. A card taller than the window sticks
 * near the top instead. On a phone it sits under the list, as before.
 */
export function CenteredSticky({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(16);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const place = () =>
      setTop(
        Math.max(16, Math.round((window.innerHeight - el.offsetHeight) / 2)),
      );
    place();
    const watch = new ResizeObserver(place);
    watch.observe(el);
    window.addEventListener("resize", place);
    return () => {
      watch.disconnect();
      window.removeEventListener("resize", place);
    };
  }, []);

  return (
    <div ref={box} className="lg:sticky" style={{ top }}>
      {children}
    </div>
  );
}
