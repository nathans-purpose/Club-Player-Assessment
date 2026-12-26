"use client";

import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { viewSeason } from "./season-actions";

export type PickerSeason = { id: string; label: string; isActive: boolean };

export type SeasonPickerCopy = {
  season: string;
  label: string;
  current: string;
  closed: string;
  hint: string;
  /** Shown while the team has only its first season. */
  onlyOne: string;
};

/** A calendar: the season picker goes back in time. */
function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </svg>
  );
}

/**
 * The top bar's season chip: always says which season is on screen. Opens a
 * list of the team's seasons; a closed one opens read-only.
 */
export function SeasonPicker({
  clubId,
  seasons,
  viewedId,
  copy,
}: {
  clubId: string;
  seasons: PickerSeason[];
  viewedId: string;
  copy: SeasonPickerCopy;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const pathname = usePathname();
  const viewed = seasons.find((s) => s.id === viewedId);
  const past = viewed ? !viewed.isActive : false;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onPointer = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  if (!viewed) return null;
  const chip = `${copy.season} ${viewed.label}`;
  // A calendar and the year: always a button, so it is clear that earlier
  // seasons open here, even before there are any.
  return (
    <div ref={wrap} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`${copy.label}: ${chip}`}
        title={copy.label}
        onClick={() => setOpen((o) => !o)}
        data-testid="season-chip"
        data-past={past ? "true" : undefined}
        className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary-ink ${
          past
            ? "border-amber-300 bg-amber-50 font-semibold text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200"
            : "border-transparent text-muted hover:border-border hover:bg-surface-muted"
        }`}
      >
        <CalendarIcon />
        <span className="sr-only">{copy.season} </span>
        {viewed.label}
      </button>
      <div
        id={panelId}
        hidden={!open}
        className="absolute right-0 top-full z-50 mt-1 w-64 rounded-2xl border border-border bg-surface p-1.5 shadow-xl"
      >
        <ul className="flex flex-col gap-0.5">
          {seasons.map((s) => (
            <li key={s.id}>
              <form action={viewSeason.bind(null, clubId, s.isActive ? null : s.id, pathname)}>
                <button
                  type="submit"
                  aria-current={s.id === viewedId ? "true" : undefined}
                  className="flex min-h-11 w-full items-center justify-between rounded-lg px-3 text-left text-sm hover:bg-surface-muted aria-[current=true]:bg-primary/10 aria-[current=true]:font-semibold focus-visible:outline-2 focus-visible:outline-primary-ink"
                >
                  <span>{s.label}</span>
                  <span className="rounded-full bg-surface-muted px-2 py-0.5 text-xs font-normal text-muted">
                    {s.isActive ? copy.current : copy.closed}
                  </span>
                </button>
              </form>
            </li>
          ))}
        </ul>
        <p className="px-3 py-2 text-xs text-muted">{seasons.length < 2 ? copy.onlyOne : copy.hint}</p>
      </div>
    </div>
  );
}
