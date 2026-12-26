"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { EditorPlayer } from "./plan-editor";

/**
 * Närvaro for one session (TJ, 2026-12-26): a pop-up where the coach ticks
 * who is there. When most come it is quicker to start with everyone and tick
 * off the few who are away; when few come, start with nobody and tick them.
 * Players who are not available (injured) start as away.
 */
export function AttendanceDialog({
  open,
  players,
  absent,
  canWrite,
  onClose,
  onChange,
}: {
  open: boolean;
  players: EditorPlayer[];
  absent: string[];
  canWrite: boolean;
  onClose: () => void;
  onChange: (absent: string[]) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const away = new Set(absent);
  const here = players.filter((p) => !away.has(p.id)).length;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "here" | "away">("all");
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = players.filter((p) => {
    if (filter === "here" && away.has(p.id)) return false;
    if (filter === "away" && !away.has(p.id)) return false;
    const text = `${p.name} ${p.shirtNumber ?? ""}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
  const FILTERS = [
    { key: "all", label: "Alla", n: players.length },
    { key: "here", label: "På plats", n: here },
    { key: "away", label: "Borta", n: players.length - here },
  ] as const;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  // Never leave the modal open over the next page.
  useEffect(() => () => ref.current?.close(), []);

  const toggle = (id: string) =>
    onChange(away.has(id) ? absent.filter((a) => a !== id) : [...absent, id]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-2xl border border-border bg-surface p-0 text-foreground shadow-2xl backdrop:bg-black/40"
      data-testid="attendance-dialog"
    >
      <div className="flex max-h-[80dvh] flex-col">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <h2 id={titleId} className="text-lg font-bold">
            Närvaro
          </h2>
          <span className="text-sm text-muted tabular-nums">
            {here} av {players.length} på plats
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Stäng"
            className="ml-auto size-11 rounded-full text-xl hover:bg-surface-muted"
          >
            ×
          </button>
        </div>
        {canWrite && (
          <div className="flex flex-wrap items-center gap-2 px-4 pt-3 text-sm">
            <span className="text-muted">Börja med</span>
            <button
              type="button"
              className="min-h-11 rounded-full bg-surface-muted px-3 font-medium hover:brightness-95"
              onClick={() =>
                onChange(players.filter((p) => p.unavailable).map((p) => p.id))
              }
            >
              Alla på plats
            </button>
            <button
              type="button"
              className="min-h-11 rounded-full bg-surface-muted px-3 font-medium hover:brightness-95"
              onClick={() => onChange(players.map((p) => p.id))}
            >
              Ingen på plats
            </button>
          </div>
        )}
        {/* Search and filter (TJ, 2026-12-26). */}
        <div className="flex flex-col gap-2 px-4 pt-3">
          <label className="flex min-h-11 items-center gap-2 rounded-full border border-border bg-surface px-3 focus-within:outline-2 focus-within:outline-primary-ink">
            <svg
              viewBox="0 0 20 20"
              className="size-4 shrink-0 text-muted"
              aria-hidden="true"
            >
              <circle
                cx="8.5"
                cy="8.5"
                r="5.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              />
              <path
                d="M13 13l4.5 4.5"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
            <span className="sr-only">Sök spelare</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Sök namn eller nummer"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none"
            />
          </label>
          <div
            role="group"
            aria-label="Visa"
            className="inline-flex gap-0.5 self-start rounded-xl bg-surface-muted p-0.5"
          >
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                aria-pressed={filter === f.key}
                onClick={() => setFilter(f.key)}
                className="min-h-9 rounded-lg px-3 text-sm font-medium text-muted hover:text-foreground aria-pressed:bg-surface aria-pressed:text-primary-ink aria-pressed:shadow-sm"
              >
                {f.label} <span className="tabular-nums opacity-70">{f.n}</span>
              </button>
            ))}
          </div>
        </div>
        <ul className="flex min-h-[12rem] flex-col overflow-y-auto px-2 py-2">
          {shown.length === 0 && (
            <li className="px-2 py-3 text-sm text-muted">Ingen spelare</li>
          )}
          {shown.map((p) => {
            const there = !away.has(p.id);
            return (
              <li key={p.id}>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 hover:bg-surface-muted">
                  <input
                    type="checkbox"
                    checked={there}
                    disabled={!canWrite}
                    onChange={() => toggle(p.id)}
                    className="size-5 accent-[var(--primary)]"
                  />
                  <span className="w-7 text-right text-sm text-muted tabular-nums">
                    {p.shirtNumber ?? ""}
                  </span>
                  <span
                    className={`flex-1 ${there ? "" : "text-muted line-through"}`}
                  >
                    {p.name}
                  </span>
                  {p.unavailable && (
                    <span className="flex items-center gap-1 text-xs text-danger">
                      <span
                        className="size-2 rounded-full bg-danger"
                        aria-hidden="true"
                      />
                      Ej tillgänglig
                    </span>
                  )}
                </label>
              </li>
            );
          })}
        </ul>
        <div className="border-t border-border px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 w-full rounded-full bg-primary font-semibold text-on-primary hover:opacity-90"
          >
            Klar
          </button>
        </div>
      </div>
    </dialog>
  );
}
