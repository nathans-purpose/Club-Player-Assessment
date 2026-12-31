"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { MENU_KEY as KEY, MENU_PLACE_KEY as PLACE_KEY, PHONE_MENU_KEY } from "@/lib/boot-scripts";

// The side menu on a computer is a narrow row of icons. It opens over the page
// while the mouse is on it (or keyboard focus is in it, or it is pressed on a
// touch screen) and closes again when the mouse leaves. On the first page of a
// visit it starts open for a few seconds, so the names are seen once. It can
// also be kept open ("Håll menyn öppen"); the page then makes room for it.
// The choice is stored on this device and applied before the first paint by
// MENU_SCRIPT (lib/boot-scripts.ts, run from app/layout.tsx), so the page never jumps when it loads.

// Where the menu sits on a computer (TJ, 2026-12-28): down the left side (the
// standard) or as a row of icons in the middle of the top bar.
export type MenuPlace = "left" | "top";
const INTRO_KEY = "menu-intro-seen";
const INTRO_MS = 3000;
const LEAVE_MS = 150;

const listeners = new Set<() => void>();
const isPinned = () => document.documentElement.dataset.menu === "pinned";
function setPinned(pinned: boolean) {
  if (pinned) document.documentElement.dataset.menu = "pinned";
  else delete document.documentElement.dataset.menu;
  try {
    if (pinned) localStorage.setItem(KEY, "pinned");
    else localStorage.removeItem(KEY);
  } catch {
    // Storage off: the choice lasts until the page reloads.
  }
  listeners.forEach((l) => l());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const placeOf = (): MenuPlace => (document.documentElement.dataset.menuPlace === "top" ? "top" : "left");
export function setMenuPlace(place: MenuPlace) {
  if (place === "top") document.documentElement.dataset.menuPlace = "top";
  else delete document.documentElement.dataset.menuPlace;
  try {
    if (place === "top") localStorage.setItem(PLACE_KEY, "top");
    else localStorage.removeItem(PLACE_KEY);
  } catch {
    // Storage off: the choice lasts until the page reloads.
  }
  listeners.forEach((l) => l());
}
/** Where the menu sits on this device: "left" or "top". */
export function useMenuPlace(): MenuPlace {
  return useSyncExternalStore(subscribe, placeOf, () => "left");
}

/** A switch for the gear menu: "Meny överst" on or off (only on a computer, where the side menu is). */
export function MenuPlaceToggle({ label, className = "" }: { label: string; className?: string }) {
  const top = useMenuPlace() === "top";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={top}
      onClick={(e) => {
        // Keep the menu open so the change can be seen.
        e.stopPropagation();
        setMenuPlace(top ? "left" : "top");
      }}
      className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink ${className}`}
    >
      <span className="flex-1">{label}</span>
      <span
        aria-hidden="true"
        className={`relative h-6 w-10 rounded-full border border-border transition-colors ${top ? "bg-primary" : "bg-surface-muted"}`}
      >
        <span
          className={`absolute top-0.5 size-[1.125rem] rounded-full bg-surface shadow transition-[left] ${top ? "left-[1.125rem]" : "left-0.5"}`}
        />
      </span>
    </button>
  );
}

// What the Meny button opens on a phone or tablet (TJ, 2026-12-31): the whole
// menu at once (the standard), or first the narrow bar of symbols whose arrow
// opens the whole menu (PR 83). TJ paused the narrow bar while deciding how it
// should work, so it is a choice on this device and its code stays.
export type PhoneMenu = "full" | "quick";
const phoneMenuOf = (): PhoneMenu => {
  try {
    return localStorage.getItem(PHONE_MENU_KEY) === "quick" ? "quick" : "full";
  } catch {
    return "full";
  }
};
export function setPhoneMenu(choice: PhoneMenu) {
  try {
    if (choice === "quick") localStorage.setItem(PHONE_MENU_KEY, "quick");
    else localStorage.removeItem(PHONE_MENU_KEY);
  } catch {
    // Storage off: the standard (whole menu) stays.
  }
  listeners.forEach((l) => l());
}
/** What the Meny button opens on this device: "full" (standard) or "quick" (narrow bar first). */
export function usePhoneMenu(): PhoneMenu {
  return useSyncExternalStore(subscribe, phoneMenuOf, () => "full");
}

/** A switch for the phone's menu: "Smal meny först" on or off (only where the Meny button is). */
export function PhoneMenuToggle({ label, className = "" }: { label: string; className?: string }) {
  const quick = usePhoneMenu() === "quick";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={quick}
      onClick={(e) => {
        e.stopPropagation();
        setPhoneMenu(quick ? "full" : "quick");
      }}
      className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink ${className}`}
    >
      <span className="flex-1">{label}</span>
      <span
        aria-hidden="true"
        className={`relative h-6 w-10 rounded-full border border-border transition-colors ${quick ? "bg-primary" : "bg-surface-muted"}`}
      >
        <span
          className={`absolute top-0.5 size-[1.125rem] rounded-full bg-surface shadow transition-[left] ${quick ? "left-[1.125rem]" : "left-0.5"}`}
        />
      </span>
    </button>
  );
}

export type SideRailCopy = { pin: string; unpin: string };

export function SideRail({ children, copy }: { children: ReactNode; copy: SideRailCopy }) {
  const pinned = useSyncExternalStore(subscribe, isPinned, () => false);
  const [open, setOpen] = useState(false);
  const [byTouch, setByTouch] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const hovering = useRef(false);
  const leaveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const swallowClick = useRef(false);

  // First page of a visit: open for a moment, then fold away to the icons.
  useEffect(() => {
    let seen = true;
    try {
      seen = sessionStorage.getItem(INTRO_KEY) === "1";
      sessionStorage.setItem(INTRO_KEY, "1");
    } catch {
      // Storage off: no introduction.
    }
    if (seen || isPinned()) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads this device's storage, only known after mount
    setOpen(true);
    const timer = setTimeout(() => {
      if (!hovering.current && !panel.current?.contains(document.activeElement)) setOpen(false);
    }, INTRO_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      // While the mouse rests on the menu it stays open; Escape is for keyboard and touch.
      if (e.key === "Escape" && !hovering.current) setOpen(false);
    };
    // A touch outside the menu closes it.
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" && !panel.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  const expanded = pinned || open;

  return (
    <aside className="club-rail hidden shrink-0 lg:block">
      <div
        ref={panel}
        data-open={open ? "" : undefined}
        className="club-rail-panel glass rounded-[1.25rem] sticky top-[4.75rem] z-30 ml-3 flex h-[calc(100dvh-5.5rem)] flex-col overflow-x-hidden overflow-y-auto px-2 py-4"
        onPointerEnter={(e) => {
          if (e.pointerType !== "mouse") return;
          hovering.current = true;
          clearTimeout(leaveTimer.current);
          setOpen(true);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType !== "mouse") return;
          hovering.current = false;
          clearTimeout(leaveTimer.current);
          leaveTimer.current = setTimeout(() => {
            if (!panel.current?.contains(document.activeElement) || !document.activeElement?.matches(":focus-visible"))
              setOpen(false);
          }, LEAVE_MS);
        }}
        onPointerDown={(e) => {
          // On a touch screen the first press opens the menu instead of following a link.
          if (e.pointerType !== "mouse" && !expanded) {
            swallowClick.current = true;
            setByTouch(true);
            setOpen(true);
          }
        }}
        onClickCapture={(e) => {
          if (swallowClick.current) {
            swallowClick.current = false;
            e.preventDefault();
            e.stopPropagation();
          } else if (byTouch && (e.target as Element).closest("a")) {
            // A press on a link on a touch screen leads to another page: fold away again.
            setOpen(false);
            setByTouch(false);
          }
        }}
        onFocus={(e) => {
          if (e.target.matches(":focus-visible")) setOpen(true);
        }}
        onBlur={(e) => {
          if (!hovering.current && !panel.current?.contains(e.relatedTarget as Node)) setOpen(false);
        }}
      >
        {children}
        <button
          type="button"
          aria-pressed={pinned}
          onClick={() => {
            setPinned(!pinned);
            if (pinned) setOpen(false);
          }}
          className="mt-2 flex min-h-11 shrink-0 items-center gap-3 overflow-hidden rounded-2xl px-1.5 text-sm font-medium text-muted hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
        >
          <span className="icon-tile size-9 !text-muted" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
              <path d="M9 4.5v15" />
              <path d={pinned ? "M15.5 9.5L13 12l2.5 2.5" : "M13 9.5l2.5 2.5L13 14.5"} />
            </svg>
          </span>
          <span className="rail-label whitespace-nowrap">{pinned ? copy.unpin : copy.pin}</span>
        </button>
      </div>
    </aside>
  );
}
