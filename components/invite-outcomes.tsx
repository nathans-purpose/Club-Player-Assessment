"use client";

import { CopyButton } from "@/components/copy-button";
import { mailtoHref } from "@/lib/invites";
import type { InviteOutcome } from "@/lib/invite-outcome";

const primary =
  "flex min-h-11 items-center rounded-lg bg-primary px-4 font-semibold text-on-primary hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";
const quiet =
  "min-h-11 rounded-lg border border-border bg-surface px-4 font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink";

/**
 * The sign-in details right after an invitation (TJ, 2026-12-29: a temporary
 * password instead of a link). Regia sends no email, so the inviter copies
 * the text or opens it in their own mail program. The password is shown only
 * here, this once.
 */
export function InviteOutcomes({ outcomes }: { outcomes: InviteOutcome[] }) {
  if (outcomes.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2" aria-label="Inloggningsuppgifter att skicka">
      {outcomes.map((o) => (
        <li key={o.email} className="card flex flex-col gap-3 p-4" data-testid="invite-outcome">
          <div className="min-w-0">
            <p className="truncate font-medium">{o.email}</p>
            {o.kind === "temporary" && (
              <p className="mt-1 text-sm">
                <span className="text-muted">Tillfälligt lösenord </span>
                <span className="num rounded-md bg-surface-muted px-2 py-0.5 font-mono font-semibold tracking-wide" data-testid="temp-password">
                  {o.password}
                </span>
                <span className="text-muted"> · fungerar en gång, till {o.expires}</span>
              </p>
            )}
            {o.kind === "existing" && (
              <p className="mt-1 text-sm text-muted">Har redan ett konto (eller ett tillfälligt lösenord) och kommer in nästa gång hen loggar in.</p>
            )}
            {o.kind === "unavailable" && (
              <p className="mt-1 text-sm text-danger">
                Inget tillfälligt lösenord kunde skapas just nu. Inbjudan är sparad; försök igen med Nytt lösenord.
              </p>
            )}
          </div>
          {o.kind !== "unavailable" && (
            <div className="flex flex-wrap gap-2">
              <CopyButton value={o.message} label="Kopiera text" copiedLabel="Kopierad!" className={quiet} />
              <a href={mailtoHref(o.email, o.subject, o.message)} className={primary}>
                Skicka e-post
              </a>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
