"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

/**
 * A small "i" that explains a card. The text pops up on hover or keyboard
 * focus, and a press or tap pins it (phones have no hover). Esc or a tap
 * outside closes it. The text stays in the page for screen readers.
 */
export function InfoTip({
  label,
  children,
  align = "left",
}: {
  /** What the button is called, e.g. "Om planen". */
  label: string;
  children: ReactNode;
  /** Which way the pop-up opens from the icon. */
  align?: "left" | "right";
}) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const id = useId();
  const open = pinned || hovered || focused;

  useEffect(() => {
    if (!open) return;
    const close = () => {
      setPinned(false);
      setHovered(false);
      setFocused(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    const onPointer = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setPinned(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <div
      ref={wrap}
      className="relative inline-flex"
      onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setHovered(false)}
    >
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setPinned((p) => !p)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        // A 44 px target around a small icon.
        className="group/info -m-3 flex size-11 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:-outline-offset-8 focus-visible:outline-primary-ink"
      >
        <span
          aria-hidden="true"
          className={`flex size-[1.125rem] items-center justify-center rounded-full border text-[11px] font-bold italic leading-none ${
            open ? "border-primary bg-primary text-on-primary" : "border-muted text-muted group-hover/info:border-foreground group-hover/info:text-foreground"
          }`}
        >
          i
        </span>
      </button>
      <div
        id={id}
        role="note"
        hidden={!open}
        className={`absolute top-full z-40 mt-1 w-72 max-w-[calc(100vw-2rem)] rounded-lg border border-border bg-surface p-3 text-left text-sm font-normal text-foreground shadow-lg ${
          align === "left" ? "left-0" : "right-0"
        }`}
      >
        {children}
      </div>
    </div>
  );
}
