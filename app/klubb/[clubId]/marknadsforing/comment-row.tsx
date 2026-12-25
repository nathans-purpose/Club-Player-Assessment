"use client";

import { useState, useTransition } from "react";
import { replyToComment, setCommentHidden } from "./actions";

type Row = { id: string; author: string; body: string; when: string; hidden: boolean; reply: string | null; test: boolean };

/** One comment: who wrote it and when, the club's reply if there is one, else a field to answer in. */
export function CommentRow({ clubId, handle, comment }: { clubId: string; handle: string; comment: Row }) {
  const [replying, setReplying] = useState(false);
  const [text, setText] = useState(`@${comment.author} `);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const letters = comment.author.replace(/^testkonto\./, "").slice(0, 2).toUpperCase();

  const send = () =>
    start(async () => {
      setError(null);
      const data = new FormData();
      data.set("reply", text);
      const result = await replyToComment(clubId, comment.id, data);
      if (!result.ok) return setError(result.message);
      setReplying(false);
    });
  const toggleHidden = () =>
    start(async () => {
      setError(null);
      const result = await setCommentHidden(clubId, comment.id, !comment.hidden);
      if (!result.ok) setError(result.message);
    });

  const isNew = !comment.reply && !comment.hidden;
  return (
    <li className="flex flex-col gap-1.5">
      <div
        className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 ${
          isNew ? "border-[color-mix(in_srgb,var(--primary)_40%,var(--border))] bg-[color-mix(in_srgb,var(--primary)_6%,var(--surface))]" : "border-border bg-surface"
        } ${comment.hidden ? "opacity-60" : ""}`}
      >
        <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-muted text-[10px] font-bold text-muted">
          {letters}
        </span>
        <div className="min-w-0 flex-1 text-sm leading-snug">
          <b>{comment.author}</b>
          <span className="ml-1.5 text-xs text-muted">
            {comment.when}
            {comment.hidden ? " · dold" : ""}
          </span>
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{comment.body}</p>
        </div>
        <div className="flex shrink-0 gap-3 text-xs font-semibold text-primary-ink">
          {!comment.reply && !comment.hidden && (
            <button type="button" onClick={() => setReplying((r) => !r)} className="min-h-6 hover:underline">
              Svara
            </button>
          )}
          <button type="button" onClick={toggleHidden} disabled={pending} className="min-h-6 hover:underline disabled:opacity-60">
            {comment.hidden ? "Visa" : "Dölj"}
          </button>
        </div>
      </div>
      {comment.reply && (
        <p className="ml-9 rounded-xl border border-border bg-surface px-3 py-2 text-sm">
          <b className="mr-1">{handle}</b>
          <span className="whitespace-pre-wrap">{comment.reply}</span>
        </p>
      )}
      {replying && (
        <form
          className="ml-9 flex items-center gap-2 rounded-xl border-[1.5px] border-primary bg-surface p-1.5 pl-3"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <label className="sr-only" htmlFor={`reply-${comment.id}`}>
            Svar till {comment.author}
          </label>
          <input
            id={`reply-${comment.id}`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={2200}
            autoFocus
            className="min-h-9 flex-1 bg-transparent text-sm outline-none"
          />
          <button
            type="submit"
            disabled={pending}
            className="inline-flex min-h-9 items-center rounded-lg bg-primary px-3 text-sm font-semibold text-on-primary hover:opacity-90 disabled:opacity-60"
          >
            {comment.test ? "Svara (test)" : "Svara"}
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="ml-9 text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </li>
  );
}
