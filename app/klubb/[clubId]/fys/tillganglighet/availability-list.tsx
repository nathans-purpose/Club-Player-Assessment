"use client";

import { useState, useTransition } from "react";
import { AVAILABILITY, AVAILABILITY_LABELS, type Availability } from "@/lib/staff-tabs/fitness";
import { card } from "../../spelide/ui";
import { setAvailability } from "../actions";

const SELECTED: Record<Availability, string> = {
  available: "aria-pressed:bg-scale-high aria-pressed:border-scale-high",
  limited: "aria-pressed:bg-scale-mid aria-pressed:border-scale-mid",
  unavailable: "aria-pressed:bg-scale-low aria-pressed:border-scale-low",
};

export function AvailabilityList({
  clubId,
  readOnly,
  players,
}: {
  clubId: string;
  readOnly: boolean;
  players: { id: string; name: string; status: Availability }[];
}) {
  const [status, setStatus] = useState(() => new Map(players.map((p) => [p.id, p.status])));
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();

  function choose(id: string, value: Availability) {
    const before = status.get(id)!;
    setStatus((cur) => new Map(cur).set(id, value));
    setError(null);
    start(async () => {
      const result = await setAvailability(clubId, id, value);
      if (!result.ok) {
        setStatus((cur) => new Map(cur).set(id, before));
        setError(result.message);
      }
    });
  }

  return (
    <section aria-labelledby="availability" className={card}>
      <h2 id="availability" className="sr-only">
        Spelarnas status
      </h2>
      {readOnly && <p className="mb-2 text-sm text-muted">Medicinskt ansvarig och admins ändrar statusen.</p>}
      <p role="alert" className="text-sm text-danger">
        {error}
      </p>
      {players.length === 0 ? (
        <p>Laget har inga spelare än.</p>
      ) : (
        <ul className="divide-y divide-border">
          {players.map((p) => (
            <li key={p.id} className="py-3">
              <p className="font-semibold">{p.name}</p>
              <div role="group" aria-label={`${p.name}: status`} className="mt-2 grid grid-cols-3 gap-2">
                {AVAILABILITY.map((a) => (
                  <button
                    key={a}
                    type="button"
                    aria-pressed={status.get(p.id) === a}
                    disabled={readOnly}
                    onClick={() => choose(p.id, a)}
                    className={`min-h-11 rounded-lg border border-border bg-surface px-2 text-sm aria-pressed:font-bold disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-primary-ink ${SELECTED[a]}`}
                  >
                    {AVAILABILITY_LABELS[a]}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
