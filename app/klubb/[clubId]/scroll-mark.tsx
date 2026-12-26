"use client";

import { useEffect } from "react";

/**
 * Marks the page as scrolled (html[data-scrolled]) so the top bar, which has
 * no background of its own, gets its glass only while content is under it.
 */
export function ScrollMark() {
  useEffect(() => {
    const root = document.documentElement;
    const update = () => root.toggleAttribute("data-scrolled", window.scrollY > 4);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => {
      window.removeEventListener("scroll", update);
      root.removeAttribute("data-scrolled");
    };
  }, []);
  return null;
}
