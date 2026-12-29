"use client";

import { useActionState } from "react";
import { InviteOutcomes } from "@/components/invite-outcomes";
import { renewInviteLogin, type RenewLoginState } from "./actions";

/** "Nytt lösenord" on a waiting invitation; the new details show right below. */
export function RenewLogin({ clubId, inviteId, label }: { clubId: string; inviteId: string; label: string }) {
  const [state, action, pending] = useActionState<RenewLoginState>(renewInviteLogin.bind(null, clubId, inviteId), {
    status: "idle",
  });
  return (
    <div className="flex flex-col gap-2">
      {state.status !== "done" && (
        <form action={action}>
          <button
            type="submit"
            disabled={pending}
            className="min-h-11 rounded-lg border border-border bg-surface px-4 font-medium hover:bg-surface-muted disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-primary-ink"
          >
            {pending ? "Skapar …" : label}
          </button>
        </form>
      )}
      {state.status === "error" && (
        <p role="alert" className="text-sm text-danger">
          Det gick inte. Inbjudan kan ha gått ut.
        </p>
      )}
      {state.outcome && <InviteOutcomes outcomes={[state.outcome]} />}
    </div>
  );
}
