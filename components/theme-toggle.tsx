"use client";

import { useSyncExternalStore } from "react";
import { THEME_KEY as KEY } from "@/lib/boot-scripts";

// Light or dark mode, chosen per device. Light is the default; the choice is
// kept in localStorage and set on <html data-theme> before the first paint by
// THEME_SCRIPT (lib/boot-scripts.ts, run from app/layout.tsx), so the page never flashes the other mode.

export type ThemeMode = "light" | "dark";

const listeners = new Set<() => void>();

function current(): ThemeMode {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function setMode(mode: ThemeMode) {
  if (mode === "dark") document.documentElement.dataset.theme = "dark";
  else delete document.documentElement.dataset.theme;
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    // Private mode or storage off: the choice lasts until the page reloads.
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** A switch for the account menu: "Mörkt läge" on or off. */
export function ThemeToggle({ label, className = "" }: { label: string; className?: string }) {
  const mode = useSyncExternalStore(subscribe, current, () => "light" as ThemeMode);
  const dark = mode === "dark";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      onClick={(e) => {
        // Keep the menu open so the change can be seen.
        e.stopPropagation();
        setMode(dark ? "light" : "dark");
      }}
      className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink ${className}`}
    >
      <span className="flex-1">{label}</span>
      <span
        aria-hidden="true"
        className={`relative h-6 w-10 rounded-full border border-border transition-colors ${dark ? "bg-primary" : "bg-surface-muted"}`}
      >
        <span
          className={`absolute top-0.5 size-[1.125rem] rounded-full bg-surface shadow transition-[left] ${dark ? "left-[1.125rem]" : "left-0.5"}`}
        />
      </span>
    </button>
  );
}

/**
 * A small round moon/sun button for the public pages' top menu (TJ,
 * 2027-01-01: right of Logga in, discreet but clearly there). Faded until the
 * pointer or keyboard focus is on it.
 */
export function ThemeIconButton({
  label,
  toDark,
  toLight,
  className = "",
}: {
  label: string;
  toDark: string;
  toLight: string;
  className?: string;
}) {
  const mode = useSyncExternalStore(subscribe, current, () => "light" as ThemeMode);
  const dark = mode === "dark";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label={label}
      title={dark ? toLight : toDark}
      onClick={() => setMode(dark ? "light" : "dark")}
      className={`site-link inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-transparent opacity-60 transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        className="h-[1.05rem] w-[1.05rem]"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {dark ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
          </>
        ) : (
          <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
        )}
      </svg>
    </button>
  );
}
