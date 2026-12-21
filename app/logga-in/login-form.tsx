"use client";

import { useActionState, useState } from "react";
import { signInWithEmail, signInWithGoogle, type MagicLinkState } from "./actions";

export type LoginCopy = {
  google: string;
  or: string;
  emailLabel: string;
  emailPlaceholder: string;
  passwordLabel: string;
  passwordHint: string;
  signIn: string;
  signingIn: string;
  sendLink: string;
  sending: string;
  sentTitle: string;
  sentBody: string;
};

export function LoginForm({ next, google, copy }: { next: string; google: boolean; copy: LoginCopy }) {
  const [state, formAction, pending] = useActionState<MagicLinkState, FormData>(signInWithEmail, {
    status: "idle",
  });
  // Which submit button was pressed, so only that one shows it is working.
  const [intent, setIntent] = useState<"password" | "link">("password");

  if (state.status === "sent") {
    return (
      <div role="status" className="rounded-lg border border-border bg-surface-muted p-4">
        <p className="font-semibold">{copy.sentTitle}</p>
        <p className="mt-1 text-muted">{copy.sentBody.replace("{email}", state.email ?? "")}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {google && (
        <>
          <form action={signInWithGoogle}>
            <input type="hidden" name="next" value={next} />
            <button
              type="submit"
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-border bg-surface px-4 font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
            >
              <GoogleIcon />
              {copy.google}
            </button>
          </form>

          <div className="flex items-center gap-3 text-sm text-muted" aria-hidden="true">
            <span className="h-px flex-1 bg-border" />
            {copy.or}
            <span className="h-px flex-1 bg-border" />
          </div>
        </>
      )}

      <form action={formAction} className="flex flex-col gap-2" noValidate>
        <input type="hidden" name="next" value={next} />
        <label htmlFor="email" className="font-medium">
          {copy.emailLabel}
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={state.email}
          placeholder={copy.emailPlaceholder}
          aria-invalid={state.status === "error"}
          aria-describedby={state.status === "error" ? "email-error" : undefined}
          className="min-h-11 rounded-lg border border-border bg-surface px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
        />

        <label htmlFor="password" className="mt-2 font-medium">
          {copy.passwordLabel}
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          aria-describedby={state.status === "error" ? "password-hint email-error" : "password-hint"}
          className="min-h-11 rounded-lg border border-border bg-surface px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
        />
        <p id="password-hint" className="text-sm text-muted">
          {copy.passwordHint}
        </p>
        {state.status === "error" && (
          <p id="email-error" role="alert" className="text-sm text-danger">
            {state.message}
          </p>
        )}
        <button
          type="submit"
          name="intent"
          value="password"
          onClick={() => setIntent("password")}
          disabled={pending}
          className="mt-2 min-h-11 rounded-lg bg-primary px-4 font-semibold text-on-primary hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
        >
          {pending && intent === "password" ? copy.signingIn : copy.signIn}
        </button>
        <button
          type="submit"
          name="intent"
          value="link"
          onClick={() => setIntent("link")}
          disabled={pending}
          className="min-h-11 rounded-lg border border-border bg-surface px-4 font-medium hover:bg-surface-muted disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
        >
          {pending && intent === "link" ? copy.sending : copy.sendLink}
        </button>
      </form>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
