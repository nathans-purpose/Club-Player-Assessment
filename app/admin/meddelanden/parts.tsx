"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { findPeople, markConversationRead, sendSupportReply, startConversation, type PersonHit, type SupportFormState } from "../actions";
import { btnPrimary, input } from "../ui";

/** Opening a conversation marks Regia's side as read; new answers come in by themselves. */
export function AdminRead({ id, unread }: { id: string; unread: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (unread) void markConversationRead(id).then(() => router.refresh());
  }, [id, unread, router]);
  useEffect(() => {
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 20000);
    return () => window.clearInterval(t);
  }, [router]);
  return null;
}

/** Till: search by name or club; shows names and clubs, never an address. */
function PersonPicker({ initial }: { initial: PersonHit | null }) {
  const [chosen, setChosen] = useState<PersonHit | null>(initial);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<PersonHit[]>([]);
  useEffect(() => {
    if (chosen) return;
    const q = query.trim();
    let live = true;
    const t = window.setTimeout(() => {
      if (q.length < 2) {
        setHits([]);
        return;
      }
      void findPeople(q).then((r) => live && setHits(r));
    }, 200);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [query, chosen]);

  if (chosen) {
    return (
      <div className="flex min-h-11 items-center gap-3 rounded-lg border border-border bg-surface px-3" data-testid="support-to">
        <input type="hidden" name="to" value={chosen.userId} />
        <span className="min-w-0 flex-1 truncate">
          <span className="font-semibold">{chosen.name}</span>
          {chosen.clubs.length > 0 && <span className="text-sm text-muted"> · {chosen.clubs.join(", ")}</span>}
        </span>
        <button type="button" onClick={() => setChosen(null)} className="text-sm font-medium text-primary-ink hover:underline">
          Byt
        </button>
      </div>
    );
  }
  return (
    <div className="relative">
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Sök på namn eller förening"
        className={input}
        aria-label="Till"
        autoComplete="off"
        data-testid="support-search"
      />
      {hits.length > 0 && (
        <ul className="card absolute inset-x-0 top-full z-10 mt-1 max-h-72 overflow-y-auto p-1" role="listbox">
          {hits.map((h) => (
            <li key={h.userId}>
              <button
                type="button"
                role="option"
                aria-selected={false}
                onClick={() => setChosen(h)}
                className="flex min-h-11 w-full flex-col items-start justify-center rounded-lg px-3 py-1.5 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
              >
                <span className="font-medium">{h.name}</span>
                <span className="text-xs text-muted">{h.clubs.length ? h.clubs.join(", ") : "Ingen förening än"}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {query.trim().length >= 2 && hits.length === 0 && <p className="mt-1 text-sm text-muted">Ingen träff än.</p>}
    </div>
  );
}

export function NewConversationForm({
  to,
  subject,
  report,
  request,
  about,
}: {
  to: PersonHit | null;
  subject: string;
  report: string | null;
  request: string | null;
  /** "Gäller felanmälan …" shown above the text. */
  about: string | null;
}) {
  const [state, action, pending] = useActionState<SupportFormState, FormData>(startConversation, { status: "idle" });
  return (
    <form action={action} className="flex flex-1 flex-col gap-3.5 p-5" data-testid="support-new">
      <h2 className="text-lg font-bold">Nytt meddelande</h2>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-muted">Till</span>
        <PersonPicker initial={to} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-muted">Ämne</span>
        <input name="subject" required maxLength={120} defaultValue={subject} className={input} autoComplete="off" />
      </label>
      {about && <p className="rounded-lg bg-surface-muted px-3 py-2 text-sm text-muted">{about}</p>}
      {report && <input type="hidden" name="report" value={report} />}
      {request && <input type="hidden" name="request" value={request} />}
      <label className="flex flex-1 flex-col gap-1.5">
        <span className="text-sm font-medium text-muted">Meddelande</span>
        <textarea name="body" required maxLength={4000} rows={7} className={`${input} min-h-40 flex-1 py-2.5`} />
      </label>
      {state.status === "error" && (
        <p role="alert" className="text-sm text-danger">
          {state.message}
        </p>
      )}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={`${btnPrimary} ml-auto`}>
          {pending ? "Skickar …" : "Skicka"}
        </button>
      </div>
    </form>
  );
}

export function AdminReply({ id }: { id: string }) {
  const [state, action, pending] = useActionState<SupportFormState, FormData>(sendSupportReply, { status: "idle" });
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!pending && state.status === "idle" && box.current) box.current.value = "";
  }, [pending, state]);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2 border-t border-border p-3">
      <input type="hidden" name="id" value={id} />
      {state.status === "error" && (
        <p role="alert" className="w-full text-sm text-danger">
          {state.message}
        </p>
      )}
      <textarea
        ref={box}
        name="body"
        required
        maxLength={4000}
        rows={2}
        placeholder="Skriv ett svar"
        aria-label="Svar"
        className={`${input} min-w-0 flex-1 py-2.5`}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit();
        }}
      />
      <button type="submit" disabled={pending} className={btnPrimary}>
        {pending ? "Skickar …" : "Skicka"}
      </button>
    </form>
  );
}
