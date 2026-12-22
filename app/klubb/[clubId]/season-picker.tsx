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
};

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
  // In the top bar beside the team's name the year is enough; the full words are for screen readers.
  // With only one season there is nothing to pick: the chip just says where you are.
  if (seasons.length < 2) {
    return (
      <span className="inline-flex min-h-9 items-center px-1 text-sm text-muted" data-testid="season-chip">
        <span className="sr-only">{copy.season} </span>
        {viewed.label}
      </span>
    );
  }
  return (
    <div ref={wrap} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`${copy.label}: ${chip}`}
        onClick={() => setOpen((o) => !o)}
        data-testid="season-chip"
        className={`inline-flex min-h-11 items-center gap-1 rounded-full border px-2.5 text-sm focus-visible:outline-2 focus-visible:outline-primary-ink ${
          past
            ? "border-amber-300 bg-amber-50 font-semibold text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200"
            : "border-transparent text-muted hover:border-border hover:bg-surface-muted"
        }`}
      >
        {viewed.label}
        <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4" fill="currentColor">
          <path d="M5.3 7.3a1 1 0 011.4 0L10 10.6l3.3-3.3a1 1 0 111.4 1.4l-4 4a1 1 0 01-1.4 0l-4-4a1 1 0 010-1.4z" />
        </svg>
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
        <p className="px-3 py-2 text-xs text-muted">{copy.hint}</p>
      </div>
    </div>
  );
}
