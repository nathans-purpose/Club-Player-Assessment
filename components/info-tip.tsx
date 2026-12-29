"use client";

import { createPortal } from "react-dom";
import { trackInfoOpen } from "@/components/usage/usage-tracker";
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";

const noSubscribe = () => () => {};

/**
 * A small "i" that explains a card. The text pops up on hover or keyboard
 * focus, and a press or tap pins it (phones have no hover). Esc or a tap
 * outside closes it. The icon is faded until hovered, so explanations that
 * people read once stay out of the way. With "Redigera texter" on, an admin
 * presses the icon to open the text and edit it there.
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
  // Counted as read once it has stayed open a moment (a mouse passing by doesn't count).
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => trackInfoOpen(label), 700);
    return () => window.clearTimeout(timer);
  }, [open, label]);
  const button = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<CSSProperties>();
  // The pop-up lives at the end of the page, which exists only in the browser.
  const mounted = useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );

  // The pop-up is placed against the window, at the end of the page, so a
  // card that clips or scrolls its content (the tiles on Hem) or has a glass
  // backdrop never cuts it off.
  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      const r = button.current?.getBoundingClientRect();
      if (!r) return;
      const width = Math.min(288, window.innerWidth - 32);
      const wanted = align === "left" ? r.left + 12 : r.right - 12 - width;
      const left = Math.max(16, Math.min(wanted, window.innerWidth - 16 - width));
      setPlace({ top: r.bottom - 8, left, width });
    };
    update();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [open, align]);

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
      const target = e.target as Node;
      if (!wrap.current?.contains(target) && !pop.current?.contains(target)) setPinned(false);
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
        ref={button}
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
            open
              ? "border-primary bg-primary text-on-primary"
              : "border-muted text-muted opacity-50 transition-opacity group-hover/info:border-foreground group-hover/info:text-foreground group-hover/info:opacity-100 group-focus-visible/info:opacity-100"
          }`}
        >
          i
        </span>
      </button>
      {mounted &&
        createPortal(
          <div
            ref={pop}
            id={id}
            role="note"
            hidden={!open}
            style={place}
            onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(true)}
            onPointerLeave={(e) => e.pointerType === "mouse" && setHovered(false)}
            className="fixed z-50 rounded-lg border border-border bg-surface p-3 text-left text-sm font-normal text-foreground shadow-lg"
          >
            {children}
          </div>,
          document.body,
        )}
    </div>
  );
}

/**
 * A short line with the explanation behind a faded "i", e.g. "Inga poster
 * ännu." with how to add them in the pop-up.
 */
export function InfoLine({
  text,
  info,
  label = "Förklaring",
  className = "",
}: {
  text: ReactNode;
  info: ReactNode;
  label?: string;
  className?: string;
}) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <p>{text}</p>
      <InfoTip label={label}>{info}</InfoTip>
    </div>
  );
}
