"use client";

// Small controls shared by Matcher, Fys and Scouting.

import { segment, segments } from "./spelide/ui";

/** A row of numbered buttons, e.g. 1–5 or 1–10. Pressing the chosen one again clears it. */
export function Scale({
  value,
  onChange,
  max,
  label,
  disabled,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  max: number;
  label: string;
  disabled?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className={`${segments} w-full flex-nowrap! sm:w-auto`}>
      {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
        <button
          key={n}
          type="button"
          aria-pressed={value === n}
          disabled={disabled}
          onClick={() => onChange(value === n ? null : n)}
          className={`${segment} min-w-0 flex-1 px-0! sm:min-w-9 sm:flex-none`}
        >
          {n}
        </button>
      ))}
    </div>
  );
}

/** One choice among a few, shown as segments. */
export function Choice<T extends string>({
  value,
  options,
  onChange,
  label,
  disabled,
  wrap,
}: {
  value: T | null;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
  disabled?: boolean;
  /** Let long option lists wrap on narrow screens instead of keeping one row. */
  wrap?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className={wrap ? segments : `${segments} shrink-0 flex-nowrap!`}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          disabled={disabled}
          onClick={() => onChange(o.value)}
          className={segment}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Status({ state, saved, error }: { state: "idle" | "saving" | "saved" | "error"; saved: string; error: string | null }) {
  return (
    <p role="status" aria-live="polite" className={`text-sm ${state === "error" ? "text-danger" : "text-muted"}`}>
      {state === "saving" ? "Sparar …" : state === "saved" ? saved : state === "error" ? error : ""}
    </p>
  );
}
