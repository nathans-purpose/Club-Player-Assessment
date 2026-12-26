"use client";

import { useRouter } from "next/navigation";
import { ROLE_COOKIE } from "@/lib/home/summary";

const small =
  "inline-flex min-h-9 items-center justify-center rounded-lg border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink";

/**
 * For someone on both sides of Rapporter: switch between the sporting
 * director's side and the recruitment team's. Where a Hem role fits, it
 * switches the Hem role too, so the two always agree.
 */
export function SideSwitch({ clubId, to, area, label }: { clubId: string; to: "director" | "team"; area: string | null; label: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className={small}
      onClick={() => {
        const scope = `path=/klubb/${clubId}; samesite=lax`;
        if (area) {
          document.cookie = `${ROLE_COOKIE}-${clubId}=${area}; ${scope}; max-age=31536000`;
          document.cookie = `rapporter-vy-${clubId}=; ${scope}; max-age=0`;
        } else {
          document.cookie = `rapporter-vy-${clubId}=${to}; ${scope}; max-age=31536000`;
        }
        router.refresh();
      }}
    >
      {label}
    </button>
  );
}
