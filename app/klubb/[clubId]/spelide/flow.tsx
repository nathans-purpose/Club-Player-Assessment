import Link from "next/link";

import { IDEA_PARTS, PART_LABELS, PART_SLUGS, type Part } from "@/lib/playing-idea/staff";

// A member's way through Identitet: only the parts their role fills in, one
// page after the other. A coach goes through how the team plays, formation and
// roles, the requirement profile the players are assessed on, and the physical
// profile; the board through its line, goals and finance; the sporting
// director through the squad. Every answer saves as it is given, so each page
// ends with "Spara och fortsätt" to the next one and "Spara och stäng" out.

export type FlowStep = { key: string; label: string };

/** The coach's three pages, the only way through while the club is set up in Kom igång. */
export const GAME_FLOW: FlowStep[] = [
  { key: "spelet", label: "Spelet" },
  { key: "planen", label: "Formation och roller" },
  { key: "kravprofil", label: "Kravprofil" },
];

/** The pages of the given parts, in the order the overview shows them. */
export function flowSteps(parts: readonly Part[], onboarding = false): FlowStep[] {
  if (onboarding) return GAME_FLOW;
  return IDEA_PARTS.filter((p) => parts.includes(p)).flatMap((part) =>
    part === "game" ? GAME_FLOW : [{ key: PART_SLUGS[part], label: PART_LABELS[part] }],
  );
}

/** Kom igång's own next step from `?next=`, never an outside address. */
export function onboardingNextFrom(clubId: string, next: unknown): string | null {
  return typeof next === "string" && next.startsWith(`/kom-igang/${clubId}/`) ? next : null;
}

export function flowHref(clubId: string, step: string, onboardingNext: string | null) {
  const path = `/klubb/${clubId}/spelide/${step}`;
  return onboardingNext ? `${path}?next=${encodeURIComponent(onboardingNext)}` : path;
}

/** "← Identitet", or back to Kom igång's Identitet step while the club is being set up. */
export function FlowBack({ clubId, onboardingNext }: { clubId: string; onboardingNext: string | null }) {
  return (
    <Link
      href={onboardingNext ? `/kom-igang/${clubId}/spelide` : `/klubb/${clubId}/spelide`}
      className="inline-flex min-h-11 items-center text-sm underline"
    >
      {onboardingNext ? "← Kom igång" : "← Identitet"}
    </Link>
  );
}

/** The three pages as numbered steps, so it is clear where you are and what comes next. */
export function FlowTrail({
  clubId,
  steps,
  current,
  onboardingNext,
}: {
  clubId: string;
  steps: FlowStep[];
  current: string;
  onboardingNext: string | null;
}) {
  const at = steps.findIndex((s) => s.key === current);
  // A page outside the member's own parts is only read: no steps to follow.
  if (at < 0 || steps.length < 2) return null;
  return (
    <nav aria-label="Din del steg för steg">
      <ol className="flex flex-wrap items-center gap-x-1 gap-y-2 text-sm">
        {steps.map((step, i) => {
          const state = i < at ? "done" : i === at ? "current" : "todo";
          return (
            <li key={step.key} className="flex items-center gap-1">
              {i > 0 && (
                <span aria-hidden="true" className="px-1 text-muted">
                  ›
                </span>
              )}
              <Link
                href={flowHref(clubId, step.key, onboardingNext)}
                aria-current={state === "current" ? "step" : undefined}
                className={`inline-flex min-h-11 items-center gap-2 rounded-full px-3 ${
                  state === "current"
                    ? "bg-primary font-semibold text-on-primary"
                    : "border border-border bg-surface hover:bg-surface-muted"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`flex h-5 w-5 items-center justify-center rounded-full text-xs font-bold ${
                    state === "current" ? "bg-on-primary text-primary" : state === "done" ? "bg-primary text-on-primary" : "bg-surface-muted"
                  }`}
                >
                  {state === "done" ? "✓" : i + 1}
                </span>
                {/* On a phone only the current step is named, so the steps fit on one line. */}
                <span className={state === "current" ? "" : "sr-only sm:not-sr-only"}>{step.label}</span>
                {state === "done" && <span className="sr-only"> (klart)</span>}
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
