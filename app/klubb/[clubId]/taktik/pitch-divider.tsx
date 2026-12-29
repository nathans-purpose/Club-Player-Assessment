"use client";

import { useCallback, useEffect, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type RefObject } from "react";

/** The pitch column's width when nobody has dragged the divider (as before the divider). */
export const PITCH_MIN = 296;
/**
 * Where the bar starts for everyone who hasn't moved it (TJ's choice, 2026-12-29):
 * the pitch as big as the window's height allows with the bench still under it.
 * On TJ's 1512 × 982 screen that is a column of about 400 px. A few pixels to spare.
 */
const STANDARD_SLACK = 5;
/** The table keeps at least this much, in rem: position, role, ability and player still fit. */
const TABLE_MIN_REM = 33.5;
/** The divider's own column, the same as the gap between tiles. */
const DIVIDER = 12;
/** Height the sticky pitch card needs besides the pitch when the bench sits under it. */
const RESERVED_STACKED = 360;
/** The same with the bench beside the pitch: only the top bar and the view buttons. */
const RESERVED_SIDE = 260;
/** Width of the bench column beside the pitch, plus its gap. */
const SIDE = 212;
/** Padding of the pitch card, left plus right. */
const CARD_PADDING = 16;
const KEY = "taktik-pitch-width";
const CHANGED = "taktik-pitch-width";

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}
/** The width this browser chose, or 0 when it hasn't moved the bar. */
const savedWidth = () => Number(window.localStorage.getItem(KEY)) || 0;

/** Pitch width over height (68 × 100 m, standing). */
const PITCH_RATIO = 0.68;

/**
 * How wide the pitch column is on a desktop. The divider can make it wider up to
 * where the pitch would no longer fit the window's height, and never so far that
 * the table gets narrower than its four main columns. Remembered per browser.
 */
export function usePitchWidth(container: RefObject<HTMLElement | null>) {
  const saved = useSyncExternalStore(subscribe, savedWidth, () => 0);
  // While the divider is being dragged; saved when it is let go.
  const [live, setLive] = useState<number | null>(null);
  const [bounds, setBounds] = useState({ container: 0, height: 0, rem: 16 });

  useEffect(() => {
    const el = container.current;
    if (!el) return;
    const measure = () => {
      // The app's text size follows the window, so the table's needs do too.
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const next = { container: el.clientWidth, height: window.innerHeight, rem };
      setBounds((b) => (b.container === next.container && b.height === next.height && b.rem === next.rem ? b : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [container]);

  // The pitch stands, so the window's height decides how big it can get. With the
  // bench under it, less height is left; with the bench beside it, almost all.
  const stackedCap = Math.max(0, Math.floor((bounds.height - RESERVED_STACKED) * PITCH_RATIO));
  const tallCap = Math.max(0, Math.floor((bounds.height - RESERVED_SIDE) * PITCH_RATIO));
  const max = Math.floor(Math.max(PITCH_MIN, Math.min(bounds.container - DIVIDER - TABLE_MIN_REM * bounds.rem, tallCap + SIDE + CARD_PADDING)));
  const standard = Math.min(max, Math.max(PITCH_MIN, stackedCap + CARD_PADDING + STANDARD_SLACK));
  const width = Math.min(Math.max(live ?? (saved || standard), PITCH_MIN), max);
  const stacked = Math.min(width - CARD_PADDING, stackedCap);
  const beside = Math.min(width - CARD_PADDING - SIDE, tallCap);
  const side = width > PITCH_MIN && beside > stacked;

  const set = useCallback((next: number, save = true) => {
    const value = Math.round(Math.max(PITCH_MIN, next));
    if (!save) return setLive(value);
    window.localStorage.setItem(KEY, String(value));
    window.dispatchEvent(new Event(CHANGED));
    setLive(null);
  }, []);
  /** Back to the standard width (and it follows the window again). */
  const reset = useCallback(() => {
    window.localStorage.removeItem(KEY);
    window.dispatchEvent(new Event(CHANGED));
    setLive(null);
  }, []);

  return {
    width,
    max,
    /** The pitch's width in pixels once widened. */
    pitchWidth: Math.max(224, side ? beside : stacked),
    /** The bench (and hints) sit beside the pitch instead of under it. */
    side,
    widened: width > PITCH_MIN,
    standard,
    reset,
    canResize: max > PITCH_MIN,
    set,
  };
}

/**
 * The bar between the pitch and the table: drag it (mouse, finger or pen) or use
 * the arrow keys. A double click goes back to the standard size.
 */
export function PitchDivider({
  width,
  max,
  label,
  onChange,
  onReset,
}: {
  width: number;
  max: number;
  label: string;
  onChange: (width: number, save?: boolean) => void;
  onReset: () => void;
}) {
  const [dragging, setDragging] = useState(false);

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = width;
    let last = startWidth;
    setDragging(true);
    const clamp = (w: number) => Math.min(Math.max(w, PITCH_MIN), max);
    const onMove = (ev: PointerEvent) => {
      last = clamp(startWidth + ev.clientX - startX);
      onChange(last, false);
    };
    const onEnd = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
      document.body.style.removeProperty("cursor");
      document.body.style.removeProperty("user-select");
      setDragging(false);
      onChange(last);
    };
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const step = e.shiftKey ? 80 : 24;
    const next =
      e.key === "ArrowRight" ? width + step : e.key === "ArrowLeft" ? width - step : e.key === "Home" ? PITCH_MIN : e.key === "End" ? max : null;
    if (next === null) return;
    e.preventDefault();
    onChange(Math.min(Math.max(next, PITCH_MIN), max));
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      title={label}
      aria-valuemin={PITCH_MIN}
      aria-valuemax={max}
      aria-valuenow={width}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      onDoubleClick={onReset}
      data-testid="pitch-divider"
      className="group/divider relative hidden cursor-col-resize touch-none justify-center outline-none lg:flex"
    >
      {/* A wider grip area than the visible line. */}
      <span aria-hidden="true" className="absolute inset-y-0 -inset-x-1.5" />
      <span
        aria-hidden="true"
        className={`absolute inset-y-2 w-px rounded-full transition-colors ${
          dragging ? "bg-primary-ink" : "bg-transparent group-hover/divider:bg-border group-focus-visible/divider:bg-primary-ink"
        }`}
      />
      <span
        aria-hidden="true"
        className={`sticky top-[calc(50dvh-1.5rem)] mt-40 flex h-12 w-2.5 items-center justify-center self-start rounded-full border shadow-sm transition-colors ${
          dragging
            ? "border-primary-ink bg-primary text-on-primary"
            : "border-border bg-surface text-muted group-hover/divider:border-primary-ink group-hover/divider:text-primary-ink group-focus-visible/divider:border-primary-ink group-focus-visible/divider:text-primary-ink"
        }`}
      >
        <svg viewBox="0 0 4 14" className="h-3.5 w-1" aria-hidden="true">
          {[1, 7, 13].map((y) => (
            <circle key={y} cx="2" cy={y} r="1" fill="currentColor" />
          ))}
        </svg>
      </span>
    </div>
  );
}
