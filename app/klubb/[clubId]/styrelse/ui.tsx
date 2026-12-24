import type { ReactNode } from "react";
import type { DecisionStatus } from "@/lib/board/model";
import { STATUS_LABELS } from "@/lib/board/model";

// Shared looks for Styrelse's pages.

export const field =
  "min-h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary-ink";
export const area =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-primary-ink";
export const label = "flex flex-col gap-1 text-xs font-medium text-muted";
export const buttonPrimary =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";
export const buttonQuiet =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink";
export const linkButton =
  "inline-flex min-h-10 items-center text-sm font-semibold text-primary-ink hover:underline focus-visible:outline-2 focus-visible:outline-primary-ink";

const TONES: Record<DecisionStatus | "late" | "dropped", string> = {
  not_started: "bg-surface-muted text-muted",
  in_progress: "bg-[color-mix(in_srgb,var(--scale-mid)_32%,var(--surface))] text-[#6b5310] dark:text-[#f1d48a]",
  done: "bg-[color-mix(in_srgb,var(--scale-high)_30%,var(--surface))] text-primary-ink",
  late: "bg-[color-mix(in_srgb,var(--scale-low)_24%,var(--surface))] text-danger",
  dropped: "bg-surface-muted text-muted line-through",
};

export function StatusPill({ status }: { status: DecisionStatus | "late" | "dropped" }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${TONES[status]}`}>{STATUS_LABELS[status]}</span>;
}

export function LockPill({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-muted px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-muted">
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-3" fill="none" stroke="currentColor" strokeWidth="2.2">
        <rect x="5" y="11" width="14" height="10" rx="2" />
        <path d="M8 11V8a4 4 0 018 0v3" />
      </svg>
      {children}
    </span>
  );
}

export function Initials({ name }: { name: string }) {
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  return (
    <span aria-hidden="true" className="mr-2 inline-grid size-7 shrink-0 place-items-center rounded-full bg-tile text-[11px] font-semibold text-primary-ink">
      {letters}
    </span>
  );
}

export const decisionIcon = (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 shrink-0 text-primary-ink" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 11l2.5 2.5L16 9" />
    <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
  </svg>
);
