"use client";

import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";

// Ekonomi's overview fits the window without scrolling (TJ, 2026-12-25): the
// budget on top, the latest entries below in the room that is left. When the
// budget has more rows than fit, a small blinking arrow under it opens the
// whole budget, which then scrolls inside the card.

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function BudgetFold({ children, openLabel, closeLabel }: { children: ReactNode; openLabel: string; closeLabel: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);

  useIsoLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const check = () => setCut(el.scrollHeight > el.clientHeight + 2);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="finance-budget relative flex min-h-0 flex-col" data-fold-open={open ? "" : undefined}>
      <div ref={box} id="finance-budget-rows" className={`min-h-0 ${open ? "overflow-y-auto pr-1" : `overflow-hidden ${cut ? "finance-cut" : ""}`}`}>
        {children}
      </div>
      {(cut || open) && (
        <div className="flex shrink-0 justify-center pt-0.5">
          <button
            type="button"
            onClick={() => {
              setOpen(!open);
              box.current?.scrollTo({ top: 0 });
            }}
            aria-expanded={open}
            aria-controls="finance-budget-rows"
            aria-label={open ? closeLabel : openLabel}
            title={open ? closeLabel : openLabel}
            className={`inline-grid size-8 place-items-center rounded-full text-muted hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary-ink ${open ? "" : "quick-more"}`}
          >
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              className={`size-5 ${open ? "rotate-180" : ""}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 5v13M6 12l6 6 6-6" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}

/** A list that shows only the items that fit whole in its height; the rest wait in Poster. */
export function FitList({ children, className = "" }: { children: ReactNode; className?: string }) {
  const list = useRef<HTMLUListElement>(null);

  useIsoLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const fit = () => {
      const items = [...el.children] as HTMLElement[];
      items.forEach((i) => (i.style.visibility = ""));
      const bottom = el.getBoundingClientRect().bottom;
      items.forEach((i) => {
        if (i.getBoundingClientRect().bottom > bottom + 1) i.style.visibility = "hidden";
      });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <ul ref={list} className={`min-h-0 overflow-hidden ${className}`}>
      {children}
    </ul>
  );
}
