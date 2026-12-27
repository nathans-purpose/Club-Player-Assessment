"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { AssessmentMode as Mode } from "@/lib/assessment/mode";
import { setAssessmentMode } from "./actions";

const OPTIONS: { mode: Mode; label: string }[] = [
  { mode: "position", label: "Per position" },
  { mode: "all", label: "Alla punkter" },
  { mode: "custom", label: "Egen lista" },
];

const segments = "inline-flex max-w-full flex-wrap overflow-hidden rounded-lg border border-border bg-surface";
const segment =
  "min-h-11 border-r border-border px-4 text-sm font-medium last:border-r-0 hover:bg-surface-muted aria-pressed:bg-primary aria-pressed:font-semibold aria-pressed:text-on-primary disabled:cursor-not-allowed disabled:hover:bg-transparent focus-visible:relative focus-visible:outline-2 focus-visible:outline-primary-ink";

/** Per position (requirement profile), all attributes or the team's own list. Saved at once. */
export function ModeChooser({ clubId, current, canEdit }: { clubId: string; current: Mode | null; canEdit: boolean }) {
  const [mode, setMode] = useState<Mode | null>(current);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function choose(next: Mode) {
    if (next === mode) return;
    const before = mode;
    setMode(next);
    setError(null);
    startTransition(async () => {
      const result = await setAssessmentMode(clubId, next);
      if (!result.ok) {
        setMode(before);
        setError(result.message);
      } else router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label="Hur spelarna bedöms" className={segments}>
        {OPTIONS.map((o) => (
          <button
            key={o.mode}
            type="button"
            aria-pressed={mode === o.mode}
            disabled={!canEdit || pending}
            onClick={() => choose(o.mode)}
            className={segment}
          >
            {o.label}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
