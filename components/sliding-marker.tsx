"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

// The marking of the current page in a menu or a row of tabs is one shape that
// glides from the old button to the new one (TJ, 2026-12-26), instead of one
// button losing its colour and another getting it at once. It moves as soon as
// the button is pressed, before the next page has arrived, so the press is
// answered at once.

type Box = { x: number; y: number; w: number; h: number };

// Where each marker last stood. Tabs that live in a page (Trupp's) are built
// anew on every page, so the new row starts its marker where the old one was.
const lastBox = new Map<string, Box>();

const same = (a: Box, b: Box) =>
  Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.w - b.w) < 0.5 && Math.abs(a.h - b.h) < 0.5;

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * The page a pressed link leads to, until that page is on screen. Lets a menu
 * mark the new button at once instead of when the server has answered.
 */
export function usePendingHref() {
  const pathname = usePathname();
  const search = useSearchParams();
  const at = `${pathname}?${search?.toString() ?? ""}`;
  const [pending, setPending] = useState<{ href: string; from: string } | null>(null);
  // A new page (or the same page again) ends the wait.
  const current = pending && pending.from === at ? pending.href : null;
  return {
    pending: current,
    /** For a link's onClick: only plain clicks that stay in this tab. */
    press(e: React.MouseEvent<HTMLAnchorElement>, href: string) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      setPending({ href, from: at });
    },
  };
}

/**
 * A shape placed under the element inside its parent (the menu or the row of
 * tabs) that has `data-marker-active`. `id` names it, so a row of tabs that is built again on
 * the next page glides on from where the last one stood.
 */
export function SlidingMarker({
  id,
  className,
  watch,
}: {
  id: string;
  className: string;
  /** Anything that changes when another button is marked. */
  watch: unknown;
}) {
  const marker = useRef<HTMLSpanElement>(null);
  const placed = useRef(false);

  useIsoLayoutEffect(() => {
    const el = marker.current;
    const box = el?.parentElement;
    if (!box || !el) return;

    const place = (glide: boolean) => {
      const target = box.querySelector<HTMLElement>("[data-marker-active]");
      if (!target || target.offsetParent === null) {
        el.style.opacity = "0";
        delete box.dataset.markerReady;
        return;
      }
      const outer = box.getBoundingClientRect();
      const inner = target.getBoundingClientRect();
      const next: Box = {
        x: inner.left - outer.left + box.scrollLeft - box.clientLeft,
        y: inner.top - outer.top + box.scrollTop - box.clientTop,
        w: inner.width,
        h: inner.height,
      };
      const prev = lastBox.get(id);
      // Nothing moved (a resize elsewhere): leave a glide that is under way alone.
      if (placed.current && !glide && prev && same(prev, next)) return;
      const from = placed.current ? null : prev;
      const set = (b: Box) => {
        el.style.transform = `translate(${b.x}px, ${b.y}px)`;
        el.style.width = `${b.w}px`;
        el.style.height = `${b.h}px`;
      };
      if (from && !same(from, next)) {
        // A new row: start where the last one stood, then glide.
        el.dataset.glide = "off";
        set(from);
        void el.offsetWidth;
        el.dataset.glide = "on";
      } else {
        el.dataset.glide = glide ? "on" : "off";
      }
      set(next);
      el.style.opacity = "1";
      box.dataset.markerReady = "";
      placed.current = true;
      lastBox.set(id, next);
    };

    place(placed.current);
    // The menu folding to icons, an item's pages opening, names showing on
    // hover: follow without gliding, so the marker never lags behind.
    const observer = new ResizeObserver(() => place(false));
    observer.observe(box);
    for (const child of box.querySelectorAll("li")) observer.observe(child);
    return () => observer.disconnect();
  }, [watch, id]);

  return <span ref={marker} aria-hidden="true" data-glide="off" className={`sliding-marker ${className}`} style={{ opacity: 0 }} />;
}
