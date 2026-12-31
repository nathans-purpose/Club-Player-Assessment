"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";

// What the start page's rolling pictures share (the computer and the phone):
// they start when they scroll into view, change every few seconds, rest
// while the pointer or the keyboard is on them, never roll with reduced
// motion, and step with faint arrows or a swipe.

const VIEW_MS = 6000;
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function useRotation(
  count: number,
  box: RefObject<HTMLElement | null>,
  viewMs: number = VIEW_MS,
  /** Stops the rolling while true, e.g. while one device is zoomed in. */
  hold: boolean = false,
) {
  const [index, setIndex] = useState(0);
  // Bumped on every change, so the timer starts over after an arrow press.
  const [run, setRun] = useState(0);
  const [seen, setSeen] = useState(false);
  const [resting, setResting] = useState(false);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
  const touch = useRef<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setSeen(true);
          observer.disconnect();
        }
      },
      { threshold: 0.25 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [box]);

  const running = seen && !resting && !reducedMotion && !hold;
  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => setIndex((i) => (i + 1) % count), viewMs);
    return () => window.clearTimeout(timer);
  }, [running, index, run, count, viewMs]);

  const go = (i: number) => {
    setIndex((i + count) % count);
    setRun((r) => r + 1);
  };

  /** Props for the area that rests under the pointer or focus. */
  const restProps = {
    onPointerEnter: (e: React.PointerEvent) => e.pointerType === "mouse" && setResting(true),
    onPointerLeave: (e: React.PointerEvent) => e.pointerType === "mouse" && setResting(false),
    onFocus: () => setResting(true),
    onBlur: (e: React.FocusEvent<HTMLElement>) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setResting(false);
    },
  };

  /** Props for the picture itself: a sideways swipe steps. */
  const swipeProps = {
    onTouchStart: (e: React.TouchEvent) => {
      touch.current = e.touches[0].clientX;
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const start = touch.current;
      touch.current = null;
      if (start === null) return;
      const dx = e.changedTouches[0].clientX - start;
      if (Math.abs(dx) > 40) go(index + (dx < 0 ? 1 : -1));
    },
  };

  return { index, go, restProps, swipeProps };
}

/** A barely visible arrow beside a device (TJ, 2026-12-29). */
export function SlideArrow({
  dir,
  onClick,
  className = "",
}: {
  dir: "left" | "right";
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={dir === "left" ? "Föregående bild" : "Nästa bild"}
      className={`area-arrow absolute top-[45%] flex h-14 w-11 -translate-y-1/2 items-center justify-center ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        className="h-7 w-7 sm:h-9 sm:w-9"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={dir === "left" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
      </svg>
    </button>
  );
}
