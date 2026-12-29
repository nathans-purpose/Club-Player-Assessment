"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ComponentProps, type ReactNode, type Ref } from "react";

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

type LayerSize = "large" | "small";

/*
 * The layer opens the moment its icon is pressed (TJ, 2026-12-29: switches
 * must feel like an iPhone). The page behind fades and the empty panel rises
 * at once; its content fills in when the server has answered (about half a
 * second). The real layer then takes over without rising a second time.
 */
type Pending = { size: LayerSize; label: string; href: string } | null;
let pending: Pending = null;
let shownEmpty = false;
const listeners = new Set<() => void>();
const setPending = (next: Pending) => {
  pending = next;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** A top-bar link that opens Meddelanden or Notiser as a layer, showing it at once. */
export function LayerLink({ size, label, ...props }: ComponentProps<typeof Link> & { size: LayerSize; label: string }) {
  return (
    <Link
      {...props}
      onClick={(e) => {
        props.onClick?.(e);
        // A new tab or window opens the page itself.
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        if (isLayer(window.location.pathname)) return;
        setPending({ size, label, href: String(props.href) });
      }}
    />
  );
}

/** The empty layer shown from the press until the real one arrives. */
export function PendingLayer() {
  const path = usePathname();
  const now = useSyncExternalStore(subscribe, () => pending, () => null);
  useEffect(() => {
    if (!now) return;
    // Arrived (or went elsewhere): the real layer, if any, takes over.
    if (path === now.href || !path.startsWith("/klubb/")) {
      if (path !== now.href) shownEmpty = false;
      setPending(null);
      return;
    }
    shownEmpty = true;
    // Never left hanging if the server doesn't answer.
    const id = window.setTimeout(() => setPending(null), 15000);
    return () => window.clearTimeout(id);
  }, [path, now]);
  if (!now || path === now.href) return null;
  return (
    <LayerFrame label={now.label} size={now.size} onClose={() => setPending(null)} testId="page-overlay-pending">
      <div className="flex flex-1 flex-col gap-3 p-6" aria-hidden>
        <div className="skeleton h-6 w-40 rounded-lg" />
        <div className="skeleton h-14 rounded-2xl" />
        <div className="skeleton h-14 rounded-2xl" />
        <div className="skeleton h-14 w-4/5 rounded-2xl" />
      </div>
    </LayerFrame>
  );
}

function LayerFrame({
  children,
  label,
  size,
  onClose,
  enter = true,
  leaving = false,
  panel,
  testId = "page-overlay",
}: {
  children: ReactNode;
  label: string;
  size: LayerSize;
  onClose: () => void;
  enter?: boolean;
  leaving?: boolean;
  panel?: Ref<HTMLDivElement>;
  testId?: string;
}) {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center sm:p-6" data-testid={testId}>
      <button
        type="button"
        aria-label="Stäng"
        tabIndex={-1}
        className={`absolute inset-0 cursor-default bg-black/35 backdrop-blur-[3px] ${leaving ? "overlay-fade-out" : enter ? "overlay-fade" : ""}`}
        onClick={onClose}
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={`relative flex flex-col overflow-hidden bg-background shadow-2xl outline-none max-sm:h-dvh max-sm:w-full sm:rounded-3xl ${
          leaving ? "overlay-pop-out" : enter ? "overlay-pop" : ""
        } ${size === "large" ? "sm:h-[min(48rem,calc(100dvh-3rem))] sm:w-[min(72rem,100%)]" : "sm:max-h-[min(40rem,calc(100dvh-3rem))] sm:w-[min(36rem,100%)]"}`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Stäng"
          data-testid={testId === "page-overlay" ? "overlay-close" : `${testId}-close`}
          className="absolute top-2.5 right-2.5 z-10 grid size-11 place-items-center rounded-full bg-surface/80 text-xl text-muted shadow-sm hover:bg-surface hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary-ink"
        >
          ×
        </button>
        {children}
      </div>
    </div>
  );
}

/** How long the layer takes to fade away when closed (matches .overlay-*-out). */
const LEAVE_MS = 160;

export function Overlay({ children, label, size = "large" }: { children: ReactNode; label: string; size?: LayerSize }) {
  const router = useRouter();
  const panel = useRef<HTMLDivElement>(null);
  // Already risen as the empty layer: don't rise again.
  const [enter] = useState(() => {
    const fresh = !shownEmpty;
    shownEmpty = false;
    return fresh;
  });
  const [leaving, setLeaving] = useState(false);
  const close = useCallback(() => {
    setLeaving(true);
    // It fades first, then the page underneath is the step before in the history
    // (links inside the layer replace the address).
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(
      () => {
        if (sessionStorage.getItem(KEY)) router.back();
        else router.replace(`${/^\/klubb\/[^/]+/.exec(window.location.pathname)?.[0] ?? ""}/hem`, { scroll: false });
      },
      reduce ? 0 : LEAVE_MS,
    );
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
    <LayerFrame label={label} size={size} onClose={close} enter={enter} leaving={leaving} panel={panel}>
      {children}
    </LayerFrame>
  );
}
