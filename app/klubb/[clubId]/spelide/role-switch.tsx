"use client";

import { useRouter } from "next/navigation";
import { ROLE_COOKIE } from "@/lib/home/summary";

// For someone with roles in several areas (say head coach and board):
// Identitet lets them fill in one role's part at a time (TJ, 2026-12-26).
// The choice is the same as "Byt roll" on Hem, kept on this device, so Hem
// and Identitet always show the same role.

function choose(clubId: string, area: string) {
  document.cookie = `${ROLE_COOKIE}-${clubId}=${area}; path=/klubb/${clubId}; max-age=31536000; samesite=lax`;
}

/** The roles side by side; the one in use is marked. */
export function IdentityRoleSwitch({
  clubId,
  current,
  choices,
  label,
}: {
  clubId: string;
  current: string;
  choices: { area: string; name: string }[];
  label: string;
}) {
  const router = useRouter();
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap items-center gap-1 rounded-full bg-surface-muted p-1" data-testid="idea-role-switch">
      <span className="px-2 text-xs font-medium text-muted">{label}</span>
      {choices.map((c) => (
        <button
          key={c.area}
          type="button"
          aria-pressed={c.area === current}
          onClick={() => {
            if (c.area === current) return;
            choose(clubId, c.area);
            router.refresh();
          }}
          className="inline-flex min-h-9 items-center rounded-full px-3 text-sm font-medium hover:bg-surface focus-visible:outline-2 focus-visible:outline-primary-ink aria-pressed:bg-surface aria-pressed:font-semibold aria-pressed:shadow-sm max-sm:min-h-11"
        >
          {c.name}
        </button>
      ))}
    </div>
  );
}

/** A link-like button on a part another of the person's roles fills in: "Fyll i som Styrelse". */
export function FillInAs({ clubId, area, name }: { clubId: string; area: string; name: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => {
        choose(clubId, area);
        router.refresh();
      }}
      className="-my-2 inline-flex min-h-11 items-center font-medium text-primary-ink underline underline-offset-2"
    >
      Fyll i som {name}
    </button>
  );
}
