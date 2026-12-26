"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { ReplyAudience } from "@/lib/staff-tabs/submissions";
import { replySubmission } from "../actions";

const small =
  "inline-flex min-h-9 items-center justify-center rounded-lg border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-muted disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-primary-ink";
const primary =
  "inline-flex min-h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";

/** The sporting director answers a report and picks who gets the answer. */
export function ReplyForm({ clubId, submissionId, senderName }: { clubId: string; submissionId: string; senderName: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [audience, setAudience] = useState<ReplyAudience>("sender");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!open) {
    return (
      <button type="button" className={small} onClick={() => setOpen(true)}>
        Svara
      </button>
    );
  }
  const name = `reply-${submissionId}`;
  return (
    <form
      className="flex w-full flex-col gap-2 rounded-lg border border-border bg-surface-muted/40 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const result = await replySubmission(clubId, { submissionId, audience, message });
          if (!result.ok) {
            setError(result.message);
            return;
          }
          setMessage("");
          setOpen(false);
          router.refresh();
        });
      }}
    >
      <label className="flex flex-col gap-1 text-xs font-medium text-muted">
        Ditt svar
        <textarea
          className="min-h-20 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary-ink"
          value={message}
          maxLength={2000}
          required
          autoFocus
          onChange={(e) => setMessage(e.target.value)}
        />
      </label>
      <fieldset className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <legend className="mb-1 text-xs font-medium text-muted">Vem får svaret?</legend>
        <label className="inline-flex min-h-9 items-center gap-2">
          <input type="radio" name={name} checked={audience === "sender"} onChange={() => setAudience("sender")} />
          Bara {senderName}
        </label>
        <label className="inline-flex min-h-9 items-center gap-2">
          <input type="radio" name={name} checked={audience === "team"} onChange={() => setAudience("team")} />
          Hela rekryteringsteamet
        </label>
      </fieldset>
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className={primary} disabled={pending}>
          Skicka svaret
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
