"use client";

import { useActionState, useState } from "react";
import { signInWithEmail, signInWithGoogle, type MagicLinkState } from "./actions";

export type LoginCopy = {
  google: string;
  or: string;
  emailLabel: string;
  emailPlaceholder: string;
  passwordLabel: string;
  showPassword: string;
  hidePassword: string;
  signIn: string;
  signingIn: string;
  sendLink: string;
  sendLinkInstead: string;
  firstTime: string;
  sending: string;
  sentTitle: string;
  sentBody: string;
  otherAddress: string;
};

const FIELD =
  "min-h-12 w-full rounded-xl border border-border bg-surface px-3.5 text-base transition-colors placeholder:text-muted/70 hover:border-primary-ink/40 focus-visible:border-primary-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";

/**
 * Email and password, nothing more. A wrong password offers an emailed
 * sign-in link instead (people without a password, or who forgot it); an
 * empty password sends that link straight away. People coming from an
 * invitation usually have no password yet, and a broken link needs a new one,
 * so then (`offerLink`) the link button shows from the start.
 */
export function LoginForm({
  next,
  google,
  offerLink,
  copy,
}: {
  next: string;
  google: boolean;
  offerLink: boolean;
  copy: LoginCopy;
}) {
  const [state, formAction, pending] = useActionState<MagicLinkState, FormData>(signInWithEmail, {
    status: "idle",
  });
  // Which submit button was pressed, so only that one shows it is working.
  const [intent, setIntent] = useState<"password" | "link">("password");
  const [showPassword, setShowPassword] = useState(false);
  // "Använd en annan adress" goes back to the form from the sent state.
  const [dismissed, setDismissed] = useState<MagicLinkState | null>(null);

  if (state.status === "sent" && dismissed !== state) {
    return (
      <div role="status" className="flex flex-col items-center gap-3 py-2 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/12 text-primary-ink">
          <MailIcon />
        </span>
        <p className="text-lg font-semibold">{copy.sentTitle}</p>
        <p className="text-muted">
          {copy.sentBody.split("{email}")[0]}
          <span className="font-medium text-foreground">{state.email}</span>
          {copy.sentBody.split("{email}")[1]}
        </p>
        <button
          type="button"
          onClick={() => setDismissed(state)}
          className="mt-1 text-sm font-medium text-primary-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
        >
          {copy.otherAddress}
        </button>
      </div>
    );
  }

  const error = state.status === "error" && dismissed !== state ? state : null;
  const linkButton = (label: string, className: string) => (
    <button
      type="submit"
      name="intent"
      value="link"
      onClick={() => setIntent("link")}
      disabled={pending}
      className={className}
    >
      {pending && intent === "link" ? copy.sending : label}
    </button>
  );

  return (
    <div className="flex flex-col gap-5">
      {google && (
        <>
          <form action={signInWithGoogle}>
            <input type="hidden" name="next" value={next} />
            <button
              type="submit"
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 font-medium transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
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

      <form action={formAction} className="flex flex-col gap-4" noValidate>
        <input type="hidden" name="next" value={next} />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="email" className="text-sm font-medium">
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
            aria-invalid={error?.field === "email"}
            aria-describedby={error ? "login-error" : undefined}
            className={FIELD}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="password" className="text-sm font-medium">
            {copy.passwordLabel}
          </label>
          <div className="relative">
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              aria-invalid={error?.field === "password"}
              aria-describedby={error ? "login-error" : undefined}
              className={`${FIELD} pr-12`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((shown) => !shown)}
              aria-label={showPassword ? copy.hidePassword : copy.showPassword}
              aria-pressed={showPassword}
              className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-muted hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-ink"
            >
              <EyeIcon off={showPassword} />
            </button>
          </div>
        </div>

        {error && (
          <div id="login-error" className="flex flex-col gap-3 rounded-xl border border-danger/30 bg-danger/8 p-3.5">
            <p role="alert" className="text-sm text-danger">
              {error.message}
            </p>
            {error.field === "password" &&
              linkButton(
                copy.sendLinkInstead,
                "min-h-11 rounded-lg border border-border bg-surface px-4 text-sm font-semibold transition-colors hover:bg-surface-muted disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink",
              )}
          </div>
        )}

        <button
          type="submit"
          name="intent"
          value="password"
          onClick={() => setIntent("password")}
          disabled={pending}
          className="mt-1 min-h-12 rounded-xl bg-primary px-4 font-semibold text-on-primary shadow-sm transition hover:opacity-90 active:scale-[0.99] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
        >
          {pending && intent === "password" ? copy.signingIn : copy.signIn}
        </button>

        {offerLink && error?.field !== "password" && (
          <div className="flex flex-col items-center text-sm">
            <span className="text-muted">{copy.firstTime}</span>
            {linkButton(
              copy.sendLink,
              "-mt-2 inline-flex min-h-11 items-center px-2 font-semibold text-primary-ink hover:underline disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink",
            )}
          </div>
        )}
      </form>
    </div>
  );
}

function EyeIcon({ off }: { off: boolean }) {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
      {off && <path d="M4 4l16 16" />}
    </svg>
  );
}

function MailIcon() {
  return (
    <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="M3.5 6.5l8.5 6 8.5-6" />
    </svg>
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
