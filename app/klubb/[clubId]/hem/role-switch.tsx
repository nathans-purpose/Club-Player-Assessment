"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

// Beside "Hem" for a member with several roles (TJ, 2026-12-25): the role
// whose Hem is shown, and a button to switch to another role's Hem. The
// choice is kept on this device (a cookie the page reads), so Hem opens on
// the same role next time.

import { ROLE_COOKIE } from "@/lib/home/summary";

/** Keeps the chosen role for a year, for this club's pages only. */
function rememberRole(clubId: string, area: string) {
  document.cookie = `${ROLE_COOKIE}-${clubId}=${area}; path=/klubb/${clubId}; max-age=31536000; samesite=lax`;
}

export function RoleSwitch({
  clubId,
  current,
  roles,
  labels,
}: {
  clubId: string;
  current: string;
  roles: { area: string; name: string }[];
  labels: { button: string; heading: string };
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const listId = useId();
  const currentName = roles.find((r) => r.area === current)?.name ?? roles[0]?.name;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const remember = (area: string) => {
    rememberRole(clubId, area);
    setOpen(false);
  };

  return (
    <div ref={box} className="relative flex items-center gap-1.5">
      <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-sm font-medium" data-testid="home-role">
        {currentName}
      </span>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={labels.button}
        title={labels.button}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex size-9 items-center justify-center rounded-full text-primary-ink hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink max-sm:size-11"
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M7 4 3 8l4 4" />
          <path d="M3 8h13" />
          <path d="m17 20 4-4-4-4" />
          <path d="M21 16H8" />
        </svg>
      </button>
      {open && (
        <div id={listId} className="absolute top-full left-0 z-30 mt-1.5 min-w-56 rounded-2xl border border-border bg-surface p-1.5 shadow-xl">
          <p className="px-2.5 pt-1 pb-1.5 text-xs font-medium text-muted">{labels.heading}</p>
          <ul>
            {roles.map((r) => (
              <li key={r.area}>
                <Link
                  href={`/klubb/${clubId}/hem?roll=${r.area}`}
                  onClick={() => remember(r.area)}
                  aria-current={r.area === current ? "true" : undefined}
                  className="flex min-h-11 items-center justify-between gap-3 rounded-xl px-2.5 text-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink aria-[current]:font-semibold"
                >
                  {r.name}
                  {r.area === current && (
                    <svg viewBox="0 0 24 24" className="size-4 text-primary-ink" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M5 12l5 5L20 7" />
                    </svg>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
