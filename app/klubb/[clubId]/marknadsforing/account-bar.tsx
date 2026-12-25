"use client";

import { useState, useTransition } from "react";
import { saveAccount } from "./actions";

/**
 * The club's Instagram account at the top right, and that it is a test. In
 * test mode only the name is kept, for the preview; nothing is sent to it.
 */
export function AccountBar({ clubId, handle, test }: { clubId: string; handle: string | null; test: boolean }) {
  const [editing, setEditing] = useState(!handle);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!editing && handle)
    return (
      <div className="ml-auto flex flex-wrap items-center gap-2">
        {test && (
          <span
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--scale-mid)_22%,var(--surface))] px-3 text-xs font-semibold"
            title="Inget publiceras på Instagram förrän den riktiga kopplingen är klar."
          >
            <span aria-hidden="true" className="size-2 rounded-full bg-[var(--scale-mid)]" />
            Testläge: inget publiceras på riktigt
          </span>
        )}
        <span className="inline-flex min-h-9 items-center gap-2 rounded-full bg-surface-muted px-3 text-sm">
          <span aria-hidden="true" className="size-2 rounded-full bg-primary" />@{handle}
          <button type="button" onClick={() => setEditing(true)} className="text-xs font-semibold text-primary-ink underline-offset-2 hover:underline">
            Ändra
          </button>
        </span>
      </div>
    );

  return (
    <form
      className="ml-auto flex flex-wrap items-center gap-2"
      action={(data) =>
        start(async () => {
          setError(null);
          const result = await saveAccount(clubId, data);
          if (!result.ok) return setError(result.message);
          setEditing(false);
        })
      }
    >
      <label className="flex items-center gap-2 text-sm font-medium">
        Klubbens Instagram
        <span className="flex min-h-10 items-center rounded-xl border border-border bg-surface pl-3 focus-within:outline-2 focus-within:outline-primary-ink">
          <span aria-hidden="true" className="text-muted">
            @
          </span>
          <input
            name="handle"
            defaultValue={handle ?? ""}
            required
            maxLength={60}
            autoComplete="off"
            placeholder="klubbensnamn"
            className="min-h-10 w-40 bg-transparent pr-3 pl-0.5 text-sm outline-none"
          />
        </span>
      </label>
      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-10 items-center rounded-xl bg-primary px-3 text-sm font-semibold text-on-primary hover:opacity-90 disabled:opacity-60"
      >
        Spara
      </button>
      {handle && (
        <button type="button" onClick={() => setEditing(false)} className="min-h-10 px-1 text-sm font-semibold text-muted">
          Avbryt
        </button>
      )}
      {error ? (
        <p role="alert" className="w-full text-right text-xs font-medium text-danger">
          {error}
        </p>
      ) : (
        <p className="w-full text-right text-xs text-muted">Testläge: bara namnet sparas, inget publiceras på Instagram.</p>
      )}
    </form>
  );
}
