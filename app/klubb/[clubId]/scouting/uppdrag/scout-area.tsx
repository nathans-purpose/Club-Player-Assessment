"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setScoutArea } from "../actions";

/** A scout's area, edited in place by the head scout. */
export function ScoutArea({ clubId, userId, name, area }: { clubId: string; userId: string; name: string; area: string | null }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(area ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!editing) {
    return (
      <span className="block text-sm text-muted">
        {area ?? "Inget område"}{" "}
        <button type="button" className="ml-1 font-semibold text-primary-ink hover:underline" onClick={() => setEditing(true)} aria-label={`Ändra område för ${name}`}>
          Ändra
        </button>
      </span>
    );
  }
  return (
    <form
      className="mt-1 flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const result = await setScoutArea(clubId, userId, value);
          if (!result.ok) setError(result.message);
          else {
            setEditing(false);
            router.refresh();
          }
        });
      }}
    >
      <input
        aria-label={`Område för ${name}`}
        className="min-h-9 min-w-0 flex-1 rounded-lg border border-border bg-surface px-2 text-sm"
        placeholder="T.ex. Uppland, U19-serier"
        maxLength={80}
        value={value}
        autoFocus
        onChange={(e) => setValue(e.target.value)}
      />
      <button type="submit" disabled={pending} className="min-h-9 rounded-lg bg-primary px-3 text-sm font-semibold text-on-primary disabled:opacity-60">
        Spara
      </button>
      <button type="button" className="min-h-9 px-2 text-sm" onClick={() => { setEditing(false); setValue(area ?? ""); }}>
        Avbryt
      </button>
      {error && <span role="alert" className="w-full text-sm text-danger">{error}</span>}
    </form>
  );
}
