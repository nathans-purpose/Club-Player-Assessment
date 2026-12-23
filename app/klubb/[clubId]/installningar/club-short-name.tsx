"use client";

import { useActionState, useState } from "react";
import { saveShortName, type ShortNameState } from "./actions";

type Copy = Record<"title" | "nameLabel" | "label" | "hint" | "save" | "saving" | "saved", string>;

/** Optional short name such as SFC, shown instead of the club's name in match titles. */
export function ClubShortName({
  clubId,
  clubName,
  initial,
  copy,
}: {
  clubId: string;
  clubName: string;
  initial: string | null;
  copy: Copy;
}) {
  const [state, action, pending] = useActionState<ShortNameState, FormData>(saveShortName.bind(null, clubId), {
    status: "idle",
  });
  // Controlled, because React resets uncontrolled fields after a form action.
  const [value, setValue] = useState(initial ?? "");

  return (
    <form action={action} aria-label={copy.title} className="flex flex-col gap-4 card p-4">
      <h2 className="text-lg font-semibold">{copy.title}</h2>
      <p className="text-sm">
        <span className="text-muted">{copy.nameLabel}: </span>
        <span className="font-medium">{clubName}</span>
      </p>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">{copy.label}</span>
        <input
          name="shortName"
          value={value}
          onChange={(e) => setValue(e.target.value.toLocaleUpperCase("sv"))}
          maxLength={5}
          autoComplete="off"
          aria-describedby="short-name-hint"
          className="min-h-11 w-32 rounded-lg border border-border bg-surface px-3 font-semibold uppercase tracking-wide"
        />
        <span id="short-name-hint" className="text-sm text-muted">
          {copy.hint}
        </span>
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 font-semibold text-on-primary hover:opacity-90 disabled:opacity-60"
        >
          {pending ? copy.saving : copy.save}
        </button>
        <p role="status" className="text-sm">
          {!pending && state.status === "saved" && copy.saved}
        </p>
      </div>
      {state.status === "error" && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm">
          {state.message}
        </p>
      )}
    </form>
  );
}
