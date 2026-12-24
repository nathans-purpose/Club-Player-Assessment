"use client";

import { useActionState } from "react";
import { refreshTables, type RefreshState } from "./actions";

export function RefreshButton({ clubId, label, pendingLabel }: { clubId: string; label: string; pendingLabel: string }) {
  const [state, action, pending] = useActionState<RefreshState>(refreshTables.bind(null, clubId), { status: "idle" });
  return (
    <form action={action} className="flex items-center gap-2">
      <p role="status" className={`text-xs ${state.status === "error" ? "text-danger" : "text-muted"}`}>
        {!pending && state.message}
      </p>
      <button
        type="submit"
        disabled={pending}
        className="glass inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-medium hover:bg-surface-muted disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-primary-ink"
      >
        <span aria-hidden="true">↻</span> {pending ? pendingLabel : label}
      </button>
    </form>
  );
}
