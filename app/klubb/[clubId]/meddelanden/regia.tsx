"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { OPEN_REPORT_EVENT } from "@/components/error-report/report-button";
import { answerRegia, markRegiaRead } from "@/lib/support/actions";

// Meddelanden från Regia (TJ, 2026-12-29), the person's side: answer while the
// case is open; once closed, a new matter goes through Felanmälan.

export function MarkRegiaRead({ clubId, id, unread }: { clubId: string; id: string; unread: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (unread) void markRegiaRead(clubId, id).then(() => router.refresh());
  }, [clubId, id, unread, router]);
  return null;
}

export function RegiaReply({ clubId, id }: { clubId: string; id: string }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const send = () =>
    start(async () => {
      setError(null);
      const r = await answerRegia(clubId, id, text);
      if (!r.ok) {
        setError(r.message);
        if (r.closed) router.refresh();
        return;
      }
      setText("");
      router.refresh();
    });
  return (
    <form
      className="flex flex-col gap-1.5 border-t border-border p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) send();
      }}
    >
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex items-end gap-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (text.trim()) send();
            }
          }}
          rows={1}
          maxLength={4000}
          placeholder="Svara Regia"
          aria-label="Svara Regia"
          className="max-h-40 min-h-11 w-full resize-none rounded-xl border border-border bg-surface px-3 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-primary-ink"
          data-testid="regia-reply"
        />
        <button
          type="submit"
          disabled={pending || !text.trim()}
          className="inline-flex min-h-11 items-center rounded-full bg-primary px-4 text-sm font-semibold text-on-primary hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink disabled:opacity-50"
        >
          {pending ? "Skickar …" : "Skicka"}
        </button>
      </div>
    </form>
  );
}

/** Shown instead of the answer box once the case is closed. */
export function RegiaClosed() {
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-border bg-surface-muted/60 p-4 text-sm max-sm:flex-col max-sm:items-stretch" data-testid="regia-closed">
      <p className="min-w-0 flex-1">
        <span className="font-semibold">Ärendet är stängt.</span> Har du en ny fråga, gör en felanmälan.
      </p>
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event(OPEN_REPORT_EVENT))}
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-danger/40 bg-surface px-4 font-semibold text-danger hover:bg-danger/5 focus-visible:outline-2 focus-visible:outline-primary-ink"
      >
        Gör en felanmälan
      </button>
    </div>
  );
}
