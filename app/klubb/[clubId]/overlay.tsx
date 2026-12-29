"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, type ReactNode } from "react";

const KEY = "regia-last-page";
const isLayer = (path: string) => /\/klubb\/[^/]+\/(meddelanden|notiser)\/?$/.test(path);

/**
 * Remembers that one came from a page of the club, so closing the layer can
 * step back to it.
 */
export function RouteMemory() {
  const path = usePathname();
  const search = useSearchParams();
  useEffect(() => {
    if (isLayer(path)) return;
    const q = search.toString();
    sessionStorage.setItem(KEY, q ? `${path}?${q}` : path);
  }, [path, search]);
  return null;
}

/**
 * Meddelanden and Notiser open as a layer over the page one is on (TJ,
 * 2026-12-28): the page fades behind it, and closing it (×, Esc or a press
 * beside it) goes back to the same place on the same page.
 */
/**
 * Shows the layer only while the address is Meddelanden or Notiser: going
 * back, or on to another page, leaves the slot's last content in place in
 * this version of Next, so the address decides.
 */
export function OverlayGate({ children }: { children: ReactNode }) {
  const path = usePathname();
  return isLayer(path) ? <>{children}</> : null;
}

export function Overlay({ children, label, size = "large" }: { children: ReactNode; label: string; size?: "large" | "small" }) {
  const router = useRouter();
  const panel = useRef<HTMLDivElement>(null);
  const close = useCallback(() => {
    // The page underneath is the step before in the history (links inside the layer replace the address).
    if (sessionStorage.getItem(KEY)) router.back();
    else router.replace(`${/^\/klubb\/[^/]+/.exec(window.location.pathname)?.[0] ?? ""}/hem`, { scroll: false });
  }, [router]);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const esc = (e: KeyboardEvent) => {
      // A list open inside (the @ list, the paper clip) closes first.
      if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector("[data-overlay-popup]")) close();
    };
    document.addEventListener("keydown", esc);
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", esc);
      document.documentElement.style.overflow = overflow;
      before?.focus?.({ preventScroll: true });
    };
  }, [close]);
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center sm:p-6" data-testid="page-overlay">
      <button
        type="button"
        aria-label="Stäng"
        tabIndex={-1}
        className="overlay-fade absolute inset-0 cursor-default bg-black/35 backdrop-blur-[3px]"
        onClick={close}
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={`overlay-pop relative flex flex-col overflow-hidden bg-background shadow-2xl outline-none max-sm:h-dvh max-sm:w-full sm:rounded-3xl ${
          size === "large" ? "sm:h-[min(48rem,calc(100dvh-3rem))] sm:w-[min(72rem,100%)]" : "sm:max-h-[min(40rem,calc(100dvh-3rem))] sm:w-[min(36rem,100%)]"
        }`}
      >
        <button
          type="button"
          onClick={close}
          aria-label="Stäng"
          data-testid="overlay-close"
          className="absolute top-2.5 right-2.5 z-10 grid size-11 place-items-center rounded-full bg-surface/80 text-xl text-muted shadow-sm hover:bg-surface hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary-ink"
        >
          ×
        </button>
        {children}
      </div>
    </div>
  );
}
