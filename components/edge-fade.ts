"use client";

import { useEffect, type RefObject } from "react";

/**
 * A row that scrolls sideways fades out at the edge where more is hidden,
 * instead of being cut off sharply (TJ, 2026-12-30: the tab rows on a phone,
 * squeezed in beside the Meddelanden and Notiser icons). Marks the element
 * with data-fade-start / data-fade-end; `.edge-fade` in globals.css draws it.
 */
export function useEdgeFade(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      el.toggleAttribute("data-fade-start", max > 1 && el.scrollLeft > 1);
      el.toggleAttribute("data-fade-end", max > 1 && el.scrollLeft < max - 1);
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const resize = new ResizeObserver(update);
    resize.observe(el);
    if (el.firstElementChild) resize.observe(el.firstElementChild);
    return () => {
      el.removeEventListener("scroll", update);
      resize.disconnect();
    };
  }, [ref]);
}
