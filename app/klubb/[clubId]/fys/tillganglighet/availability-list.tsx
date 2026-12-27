"use client";

import { useState, useTransition } from "react";
import {
  AVAILABILITY,
  AVAILABILITY_LABELS,
  type Availability,
} from "@/lib/staff-tabs/fitness";
import { card } from "../../spelide/ui";
import { setAvailability } from "../actions";
import { shortDate } from "./dates";

const SELECTED: Record<Availability, string> = {
  available: "aria-pressed:bg-scale-high aria-pressed:border-scale-high",
  limited: "aria-pressed:bg-scale-mid aria-pressed:border-scale-mid",
  unavailable: "aria-pressed:bg-scale-low aria-pressed:border-scale-low",
};

export type AvailabilityRow = {
  id: string;
  name: string;
  status: Availability;
  expectedBack: string | null;
};

export function AvailabilityList({
  clubId,
  readOnly,
  players,
  selectedId,
  onSelect,
  away,
  onAway,
}: {
  clubId: string;
  readOnly: boolean;
  players: AvailabilityRow[];
  /** Medical staff pick a player to see their injuries; others to add an absence. */
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  /** Players away today for a holiday, studies and the like, with what to show (e.g. "Semester till 3 jan"). */
  away?: ReadonlyMap<string, string>;
  /** Ej spelbar or Begränsad pressed: open the absence card for the player (TJ, 2026-12-26). */
  onAway?: (id: string) => void;
}) {
  const [status, setStatus] = useState(
    () => new Map(players.map((p) => [p.id, p.status])),
  );
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();

  function choose(p: AvailabilityRow, value: Availability) {
    if (value !== "available") onAway?.(p.id);
    // Without the right to set the medical status, the press only opens the absence card.
    if (readOnly) return;
    const before = status.get(p.id)!;
    setStatus((cur) => new Map(cur).set(p.id, value));
    setError(null);
    start(async () => {
      const result = await setAvailability(clubId, p.id, value, p.expectedBack);
      if (!result.ok) {
        setStatus((cur) => new Map(cur).set(p.id, before));
        setError(result.message);
      }
    });
  }

  return (
    <section aria-labelledby="availability" className={card}>
      <h2 id="availability" className="sr-only">
        Spelarnas status
      </h2>
      <p role="alert" className="text-sm text-danger">
        {error}
      </p>
      {players.length === 0 ? (
        <p>Laget har inga spelare än.</p>
      ) : (
        <ul className="divide-y divide-border">
          {players.map((p) => {
            const current = status.get(p.id)!;
            const absent = away?.get(p.id) ?? null;
            const shown: Availability =
              current === "available" && absent ? "unavailable" : current;
            const back =
              current !== "available" && p.expectedBack
                ? `Tillbaka ca ${shortDate(p.expectedBack)}`
                : absent;
            return (
              <li
                key={p.id}
                className={`${onSelect ? "flex items-center justify-between gap-2 py-1.5 max-sm:flex-col max-sm:items-stretch" : "py-3"} ${selectedId === p.id ? "-mx-2 rounded-lg bg-surface-muted px-2" : ""}`}
              >
                <div
                  className={
                    onSelect
                      ? "min-w-0 max-sm:flex max-sm:items-baseline max-sm:justify-between max-sm:gap-2"
                      : "flex items-baseline justify-between gap-2"
                  }
                >
                  {onSelect ? (
                    <button
                      type="button"
                      onClick={() => onSelect(p.id)}
                      aria-current={selectedId === p.id ? "true" : undefined}
                      className="block max-w-full truncate text-left font-semibold underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-primary-ink"
                    >
                      {p.name}
                    </button>
                  ) : (
                    <p className="font-semibold">{p.name}</p>
                  )}
                  {back && (
                    <span
                      className={`shrink-0 text-muted ${onSelect ? "block text-xs" : "text-sm"}`}
                    >
                      {back}
                    </span>
                  )}
                </div>
                <div
                  role="group"
                  aria-label={`${p.name}: status`}
                  className={
                    onSelect
                      ? "grid shrink-0 grid-cols-3 gap-1"
                      : "mt-2 grid grid-cols-3 gap-2"
                  }
                >
                  {AVAILABILITY.map((a) => (
                    <button
                      key={a}
                      type="button"
                      aria-pressed={shown === a}
                      disabled={readOnly && !(onAway && a !== "available")}
                      onClick={() => choose(p, a)}
                      className={`${onSelect ? "min-h-9 px-1.5 text-xs" : "min-h-11 px-2 text-sm"} rounded-lg border border-border bg-surface aria-pressed:font-bold disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-primary-ink ${SELECTED[a]}`}
                    >
                      {AVAILABILITY_LABELS[a]}
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
