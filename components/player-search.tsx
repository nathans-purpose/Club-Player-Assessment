"use client";

import { useState } from "react";

export type PresenceFilter = "all" | "here" | "away";

/**
 * Search and filter for a list of players by presence (TJ, 2026-12-26):
 * a search field for name or shirt number, and Alla / På plats / Borta.
 * Used by Närvaro in Träningsplan and on the Närvaro tab.
 */
export function usePlayerSearch<
  T extends { name: string; shirtNumber?: string | number | null },
>(players: T[], isAway: (p: NoInfer<T>) => boolean) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<PresenceFilter>("all");
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const away = players.filter(isAway).length;
  const shown = players.filter((p) => {
    if (filter === "here" && isAway(p)) return false;
    if (filter === "away" && !isAway(p)) return false;
    const text = `${p.name} ${p.shirtNumber ?? ""}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
  return {
    shown,
    controls: (
      <PlayerSearch
        query={query}
        onQuery={setQuery}
        filter={filter}
        onFilter={setFilter}
        counts={{ all: players.length, here: players.length - away, away }}
      />
    ),
  };
}

const FILTERS: { key: PresenceFilter; label: string }[] = [
  { key: "all", label: "Alla" },
  { key: "here", label: "På plats" },
  { key: "away", label: "Borta" },
];

export function PlayerSearch({
  query,
  onQuery,
  filter,
  onFilter,
  counts,
}: {
  query: string;
  onQuery: (q: string) => void;
  filter: PresenceFilter;
  onFilter: (f: PresenceFilter) => void;
  counts: Record<PresenceFilter, number>;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex min-h-11 min-w-[12rem] flex-1 items-center gap-2 rounded-full border border-border bg-surface px-3 focus-within:outline-2 focus-within:outline-primary-ink">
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
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Sök namn eller nummer"
          className="min-w-0 flex-1 bg-transparent text-sm outline-none"
        />
      </label>
      <div
        role="group"
        aria-label="Visa"
        className="inline-flex gap-0.5 rounded-xl bg-surface-muted p-0.5"
      >
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={filter === f.key}
            onClick={() => onFilter(f.key)}
            className="min-h-9 rounded-lg px-3 text-sm font-medium text-muted hover:text-foreground aria-pressed:bg-surface aria-pressed:text-primary-ink aria-pressed:shadow-sm"
          >
            {f.label}{" "}
            <span className="tabular-nums opacity-70">{counts[f.key]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
