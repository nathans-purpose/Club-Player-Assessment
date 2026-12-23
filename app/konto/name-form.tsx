"use client";

import { useActionState } from "react";
import { MAX_NAME_LENGTH } from "@/lib/profile";
import { setName, type NameState } from "./actions";

export type NameCopy = {
  label: string;
  hint: string;
  save: string;
  saving: string;
  saved: string;
};

/** "Vad ska du kallas?": the name others see. With `next`, goes on there once saved. */
export function NameForm({ name, next, copy }: { name: string; next?: string; copy: NameCopy }) {
  const [state, formAction, pending] = useActionState<NameState, FormData>(setName, { status: "idle", name });

  return (
    <form action={formAction} className="flex flex-col gap-2" noValidate>
      {next && <input type="hidden" name="next" value={next} />}
      <label htmlFor="name" className="font-medium">
        {copy.label}
      </label>
      <input
        id="name"
        name="name"
        type="text"
        autoComplete="name"
        required
        maxLength={MAX_NAME_LENGTH}
        defaultValue={state.name ?? name}
        aria-describedby={state.status === "error" ? "name-hint name-error" : "name-hint"}
        aria-invalid={state.status === "error"}
        className="min-h-11 rounded-lg border border-border bg-surface px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
      />
      <p id="name-hint" className="text-sm text-muted">
        {copy.hint}
      </p>
      {state.status === "error" && (
        <p id="name-error" role="alert" className="text-sm text-danger">
          {state.message}
        </p>
      )}
      {state.status === "saved" && (
        <p role="status" className="text-sm font-medium">
          {copy.saved}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="mt-2 min-h-11 self-start rounded-lg bg-primary px-4 font-semibold text-on-primary hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
      >
        {pending ? copy.saving : copy.save}
      </button>
    </form>
  );
}
