"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setReplyRead, setSubmissionRead } from "../actions";

const small =
  "inline-flex min-h-9 items-center justify-center rounded-lg border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-muted disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-primary-ink";

/** The sporting director marks one report (or with id null, all unread) read, or one unread again; with reply, a receiver does the same for replies. */
export function ReadButton({
  clubId,
  id,
  read,
  label,
  reply = false,
}: {
  clubId: string;
  id: string | null;
  read: boolean;
  label: string;
  /** Marks a reply from the sporting director, for the signed-in person only. */
  reply?: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        className={small}
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const result = await (reply ? setReplyRead : setSubmissionRead)(clubId, id, read);
            if (!result.ok) setError(result.message);
            else router.refresh();
          })
        }
      >
        {label}
      </button>
      {error && (
        <span role="alert" className="text-xs text-danger">
          {error}
        </span>
      )}
    </span>
  );
}
