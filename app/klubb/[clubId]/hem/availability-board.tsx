"use client";

import { useState, useTransition } from "react";
import { AVAILABILITY, AVAILABILITY_LABELS, type Availability } from "@/lib/staff-tabs/fitness";
import { BLOCK_GROUPS, BLOCK_LABELS, type BlockGroup } from "@/lib/home/roles";
import { setAvailability } from "../fys/actions";

// The Medicinskt ansvarig's squad on Hem (TJ, 2026-12-25): every player with
// three small buttons, so a status is changed straight from Hem. Grouped by
// part of the team; the list scrolls inside the card when it doesn't fit.

const SHORT: Record<Availability, string> = { available: "Spelbar", limited: "Osäker", unavailable: "Borta" };
const ON: Record<Availability, string> = {
  available: "aria-pressed:bg-scale-high aria-pressed:border-scale-high aria-pressed:text-on-scale",
  limited: "aria-pressed:bg-scale-mid aria-pressed:border-scale-mid aria-pressed:text-on-scale",
  unavailable: "aria-pressed:bg-scale-low aria-pressed:border-scale-low aria-pressed:text-on-scale",
};

export function AvailabilityBoard({
  clubId,
  canEdit,
  players,
}: {
  clubId: string;
  canEdit: boolean;
  /** expectedBack: kept when the status changes between Osäker and Borta, so a return date set under Tillgänglighet isn't lost. */
  players: { id: string; name: string; block: BlockGroup | null; status: Availability; expectedBack: string | null }[];
}) {
  const [status, setStatus] = useState(() => new Map(players.map((p) => [p.id, p.status])));
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();

  function choose(id: string, value: Availability) {
    const before = status.get(id)!;
    if (before === value) return;
    setStatus((cur) => new Map(cur).set(id, value));
    setError(null);
    start(async () => {
      const result = await setAvailability(clubId, id, value, players.find((p) => p.id === id)?.expectedBack ?? null);
      if (!result.ok) {
        setStatus((cur) => new Map(cur).set(id, before));
        setError(result.message);
      }
    });
  }

  const count = (s: Availability) => [...status.values()].filter((x) => x === s).length;
  const groups = [...BLOCK_GROUPS, null].map((block) => ({ block, players: players.filter((p) => p.block === block) })).filter((g) => g.players.length);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        {AVAILABILITY.map((a) => (
          <span key={a} className="flex items-baseline gap-1.5">
            <span className={`num text-2xl leading-none ${a === "available" ? "text-primary-ink" : a === "unavailable" ? "text-danger" : ""}`}>{count(a)}</span>
            <span className="text-[13px] text-muted">{SHORT[a].toLowerCase()}</span>
          </span>
        ))}
      </div>
      <p role="alert" className="text-sm text-danger empty:hidden">
        {error}
      </p>
      {players.length === 0 ? (
        <p className="flex flex-1 items-center rounded-xl bg-surface-muted p-3 text-sm text-muted">Laget har inga spelare än.</p>
      ) : (
        <div
          className="-mx-1 min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-1 [scrollbar-width:thin] focus-visible:outline-2 focus-visible:outline-primary-ink"
          tabIndex={0}
          aria-label="Truppens status"
        >
          {groups.map((g) => (
            <section key={g.block ?? "none"} aria-label={g.block ? BLOCK_LABELS[g.block] : "Utan position"}>
              <p className="sticky top-0 z-[1] bg-surface/90 pt-1.5 pb-0.5 text-xs font-medium text-muted backdrop-blur-sm">
                {g.block ? BLOCK_LABELS[g.block] : "Utan position"}
              </p>
              <ul>
                {g.players.map((p) => (
                  <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-border py-1 last:border-b-0">
                    <span className="truncate text-sm">{p.name}</span>
                    <span role="group" aria-label={`${p.name}: status`} className="flex gap-1">
                      {AVAILABILITY.map((a) => (
                        <button
                          key={a}
                          type="button"
                          aria-pressed={status.get(p.id) === a}
                          aria-label={`${p.name}: ${AVAILABILITY_LABELS[a]}`}
                          title={AVAILABILITY_LABELS[a]}
                          disabled={!canEdit}
                          onClick={() => choose(p.id, a)}
                          className={`min-h-7 rounded-md border border-border bg-surface px-1.5 text-xs font-medium hover:bg-surface-muted aria-pressed:font-semibold disabled:cursor-default max-sm:min-h-9 focus-visible:outline-2 focus-visible:outline-primary-ink ${ON[a]}`}
                        >
                          {SHORT[a]}
                        </button>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
