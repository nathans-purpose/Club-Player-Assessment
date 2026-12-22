"use client";

import { PITCH_VIEW_HINTS, PITCH_VIEW_LABELS, PITCH_VIEWS, type PitchView } from "@/lib/tactics/phases";

/** Med boll / Utan boll / Sammanlagt / Båda. `small` fits the compact Taktik toolbar. */
export function PitchViewToggle({
  value,
  onChange,
  small = false,
  label = "Visa planen",
}: {
  value: PitchView;
  onChange: (view: PitchView) => void;
  small?: boolean;
  label?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`inline-flex rounded-lg bg-surface-muted p-0.5 ${small ? "gap-0.5" : "gap-1"}`}
      data-pitch-view={value}
    >
      {PITCH_VIEWS.map((view) => (
        <button
          key={view}
          type="button"
          aria-pressed={value === view}
          title={PITCH_VIEW_HINTS[view]}
          onClick={() => onChange(view)}
          className={`rounded font-semibold ${
            small ? "min-h-7 px-1.5 text-[11px]" : "min-h-11 px-3 text-sm"
          } ${value === view ? "bg-surface text-primary-ink shadow-sm" : "text-muted hover:text-foreground"}`}
        >
          {PITCH_VIEW_LABELS[view]}
        </button>
      ))}
    </div>
  );
}
