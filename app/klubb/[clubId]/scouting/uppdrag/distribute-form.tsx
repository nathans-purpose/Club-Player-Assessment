"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { distributeAssignment } from "../actions";

type Scout = { userId: string; name: string; area: string | null };

/** The head scout picks one or more scouts and adds a short instruction. */
export function DistributeForm({ clubId, id, scouts, me }: { clubId: string; id: string; scouts: Scout[]; me: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function send(userIds: string[]) {
    setError(null);
    start(async () => {
      const result = await distributeAssignment(clubId, id, userIds, note);
      if (!result.ok) setError(result.message);
      else {
        setChosen([]);
        setNote("");
        setOpen(false);
        router.refresh();
      }
    });
  }

  const canTakeSelf = scouts.some((s) => s.userId === me);
  if (!open) {
    return (
      <div className="mt-2 flex flex-wrap justify-end gap-2">
        {canTakeSelf && (
          <button
            type="button"
            disabled={pending}
            onClick={() => send([me])}
            className="inline-flex min-h-10 items-center rounded-lg border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-muted disabled:opacity-60"
          >
            Ta själv
          </button>
        )}
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex min-h-10 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:opacity-90"
        >
          Fördela …
        </button>
        {error && (
          <p role="alert" className="w-full text-sm text-danger">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <form
      className="mt-2 flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        send(chosen);
      }}
    >
      <fieldset>
        <legend className="text-sm text-muted">Fördela till</legend>
        {scouts.length === 0 && <p className="text-sm text-muted">Ingen i rekryteringsteamet än.</p>}
        {scouts.map((s) => (
          <label key={s.userId} className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-[var(--primary)]"
              checked={chosen.includes(s.userId)}
              onChange={(e) => setChosen((c) => (e.target.checked ? [...c, s.userId] : c.filter((x) => x !== s.userId)))}
            />
            <span className="font-medium">{s.userId === me ? `${s.name} (du)` : s.name}</span>
            {s.area && <span className="text-muted">· {s.area}</span>}
          </label>
        ))}
      </fieldset>
      <label className="sr-only" htmlFor={`note-${id}`}>
        Instruktion till scouterna
      </label>
      <input
        id={`note-${id}`}
        className="min-h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary-ink"
        placeholder="Kort instruktion, till exempel vem som tar vad (valfritt)"
        maxLength={500}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="inline-flex min-h-10 items-center rounded-lg border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-muted"
        >
          Avbryt
        </button>
        <button
          type="submit"
          disabled={pending || chosen.length === 0}
          className="inline-flex min-h-10 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:opacity-90 disabled:opacity-60"
        >
          Fördela
        </button>
      </div>
    </form>
  );
}
