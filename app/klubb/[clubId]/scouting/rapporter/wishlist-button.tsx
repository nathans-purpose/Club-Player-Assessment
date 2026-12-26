"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setOnWishlist } from "../actions";

const small =
  "inline-flex min-h-9 items-center justify-center rounded-lg border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-muted disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-primary-ink";

/** The sporting director puts a player on Önskelista (or takes them off). */
export function WishlistButton({ clubId, playerId, on = true }: { clubId: string; playerId: string; on?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        className={small}
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const result = await setOnWishlist(clubId, playerId, on);
            if (!result.ok) setError(result.message);
            else router.refresh();
          })
        }
      >
        {on ? "Lägg på önskelistan" : "Ta bort från önskelistan"}
      </button>
      {error && (
        <span role="alert" className="text-xs text-danger">
          {error}
        </span>
      )}
    </span>
  );
}
