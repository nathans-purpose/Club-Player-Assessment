"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { RecipientOption } from "@/lib/staff-tabs/submissions";
import { forwardSubmission } from "../actions";

const small =
  "inline-flex min-h-9 items-center justify-center rounded-lg border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-muted disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-primary-ink";
const primary =
  "inline-flex min-h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";

/** Pass a report on to others in the club, for example from the sporting director to the head coach. */
export function ForwardForm({ clubId, submissionId, options }: { clubId: string; submissionId: string; options: RecipientOption[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [to, setTo] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  if (options.length === 0) return null;
  if (!open) {
    return (
      <button type="button" className={small} onClick={() => setOpen(true)}>
        Skicka vidare
      </button>
    );
  }
  return (
    <form
      className="flex w-full flex-col gap-2 rounded-lg border border-border bg-surface-muted/40 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        const roleIds = options.filter((o) => to.includes(o.key)).flatMap((o) => o.roleIds);
        if (roleIds.length === 0) {
          setError("Välj vem som ska få den.");
          return;
        }
        start(async () => {
          const result = await forwardSubmission(clubId, submissionId, roleIds);
          if (!result.ok) {
            setError(result.message);
            return;
          }
          setTo([]);
          setOpen(false);
          router.refresh();
        });
      }}
    >
      <fieldset>
        <legend className="mb-1 text-xs font-medium text-muted">Skicka vidare till</legend>
        <div className="flex flex-wrap gap-2">
          {options.map((o) => {
            const on = to.includes(o.key);
            return (
              <label
                key={o.key}
                className={`inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-full border px-3 text-sm focus-within:outline-2 focus-within:outline-primary-ink ${
                  on ? "border-primary bg-primary/10 font-semibold" : "border-border bg-surface"
                }`}
              >
                <input type="checkbox" checked={on} onChange={() => setTo((l) => (on ? l.filter((k) => k !== o.key) : [...l, o.key]))} />
                {o.label}
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className={primary} disabled={pending}>
          Skicka vidare
        </button>
        <button type="button" className={small} onClick={() => setOpen(false)} disabled={pending}>
          Avbryt
        </button>
        {error && (
          <span role="alert" className="text-xs text-danger">
            {error}
          </span>
        )}
      </div>
    </form>
  );
}
