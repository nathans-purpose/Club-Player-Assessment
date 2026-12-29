"use client";

import { useActionState } from "react";
import { claimClubInvite, type ClaimState } from "./actions";

export function ClaimForm({ token, submit }: { token: string; submit: string }) {
  const [state, action, pending] = useActionState<ClaimState>(() => claimClubInvite(token), { status: "idle" });
  return (
    <form action={action} className="flex flex-col gap-3">
      {state.status === "error" && (
        <p role="alert" className="text-danger">
          {state.message}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 rounded-lg bg-primary px-4 font-semibold text-on-primary hover:opacity-90 disabled:opacity-60"
      >
        {pending ? "Öppnar …" : submit}
      </button>
    </form>
  );
}
