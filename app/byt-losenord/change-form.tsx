"use client";

import { useActionState } from "react";
import { chooseOwnPassword, type ChangePasswordState } from "./actions";

const input =
  "min-h-11 rounded-lg border border-border bg-surface px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";

export function ChangePasswordForm({ email, minLength }: { email: string; minLength: number }) {
  const [state, formAction, pending] = useActionState<ChangePasswordState, FormData>(chooseOwnPassword, {
    status: "idle",
  });

  return (
    <form action={formAction} className="card flex flex-col gap-2 p-5" noValidate>
      {/* Lets password managers save the new password under the right address. */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <label htmlFor="password" className="font-medium">
        Nytt lösenord
      </label>
      <input
        id="password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        autoFocus
        aria-describedby="password-hint"
        aria-invalid={state.status === "error"}
        className={input}
      />
      <p id="password-hint" className="text-sm text-muted">
        Minst {minLength} tecken.
      </p>
      <label htmlFor="confirm" className="mt-2 font-medium">
        Upprepa lösenordet
      </label>
      <input
        id="confirm"
        name="confirm"
        type="password"
        autoComplete="new-password"
        required
        aria-invalid={state.status === "error"}
        className={input}
      />
      {state.status === "error" && (
        <p role="alert" className="text-sm text-danger">
          {state.message}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="mt-3 min-h-11 rounded-lg bg-primary px-4 font-semibold text-on-primary hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
      >
        {pending ? "Sparar …" : "Spara och fortsätt"}
      </button>
    </form>
  );
}
