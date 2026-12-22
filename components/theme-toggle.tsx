"use client";

import { useSyncExternalStore } from "react";

// Light or dark mode, chosen per device. Light is the default; the choice is
// kept in localStorage and set on <html data-theme> before the first paint by
// THEME_SCRIPT (in app/layout.tsx), so the page never flashes the other mode.

const KEY = "theme";
export type ThemeMode = "light" | "dark";

/** Runs in <head> before the page paints. Kept tiny and free of user data. */
export const THEME_SCRIPT = `try{if(localStorage.getItem("${KEY}")==="dark")document.documentElement.dataset.theme="dark"}catch(e){}`;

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
