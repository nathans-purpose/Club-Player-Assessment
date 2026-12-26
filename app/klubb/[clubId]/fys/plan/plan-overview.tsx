"use client";

import Link from "next/link";
import { useState } from "react";
import { TrainingPitch } from "@/components/training-pitch";
import {
  FOCUS_COLORS,
  FOCUS_LABELS,
  FOCUSES,
  minutesByFocus,
  timeline,
  totalMinutes,
  viewOf,
  whenLabel,
  type TrainingPlan,
} from "@/lib/training-plan/model";
import { PlanCalendarDialog } from "./plan-calendar";

/**
 * The Träningsplan tab opens on the plans made (TJ, 2026-12-26): coming ones
 * first, then earlier ones. Nytt pass opens the calendar to pick a day.
 */
export function PlanOverview({
  clubId,
  plans,
  today,
  canWrite,
}: {
  clubId: string;
  plans: TrainingPlan[];
  today: string;
  canWrite: boolean;
}) {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const coming = plans
    .filter((p) => p.heldOn >= today)
    .sort((a, b) =>
      (a.heldOn + (a.startsAt ?? "")).localeCompare(
        b.heldOn + (b.startsAt ?? ""),
      ),
    );
  const earlier = plans
    .filter((p) => p.heldOn < today)
    .sort((a, b) =>
      (b.heldOn + (b.startsAt ?? "")).localeCompare(
        a.heldOn + (a.startsAt ?? ""),
      ),
    );

  return (
    <div className="flex flex-col gap-4" data-testid="plan-overview">
      <div className="flex items-center gap-2">
        <h2 className="mr-auto text-xl font-bold">Träningsplaner</h2>
        <button
          type="button"
          onClick={() => setCalendarOpen(true)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
        >
          ＋ Nytt pass
        </button>
      </div>
      <Section title="Kommande" plans={coming} clubId={clubId} />
      <Section title="Tidigare" plans={earlier} clubId={clubId} />
      <PlanCalendarDialog
        open={calendarOpen}
        clubId={clubId}
        today={today}
        canWrite={canWrite}
        onClose={() => setCalendarOpen(false)}
      />
    </div>
  );
}

function Section({
  title,
  plans,
  clubId,
}: {
  title: string;
  plans: TrainingPlan[];
  clubId: string;
}) {
  if (plans.length === 0) return null;
  return (
    <section className="flex flex-col gap-2" aria-label={title}>
      <h3 className="text-[11px] font-semibold tracking-wide text-muted uppercase">
        {title}
      </h3>
      <ul className="grid grid-cols-1 gap-(--home-gap,0.75rem) sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {plans.map((p) => (
          <li key={p.id} className="flex">
            <PlanCard plan={p} clubId={clubId} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function PlanCard({ plan, clubId }: { plan: TrainingPlan; clubId: string }) {
  const parts = timeline(plan.parts);
  const first = parts[0];
  const total = totalMinutes(plan.parts);
  const byFocus = minutesByFocus(plan.parts);
  return (
    <Link
      href={`/klubb/${clubId}/fys/plan?pass=${plan.id}`}
      className="card flex w-full items-center gap-3 p-3 hover:brightness-[0.98] focus-visible:outline-2 focus-visible:outline-primary-ink"
    >
      <span className="block h-14 w-[5.5rem] shrink-0 overflow-hidden rounded-lg">
        <TrainingPitch
          view={viewOf(first ?? { exercises: [] })}
          exercises={first?.exercises ?? []}
          labels={false}
          decorative
        />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-xs text-muted tabular-nums">
          {whenLabel(plan)}
        </span>
        <span className="truncate font-semibold">
          {plan.title || "Pass utan namn"}
        </span>
        <span className="flex items-center gap-2 text-xs text-muted">
          <span className="tabular-nums">
            {total} min · {parts.length} {parts.length === 1 ? "del" : "delar"}
          </span>
          {total > 0 && (
            <span
              className="flex h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-surface-muted"
              role="img"
              aria-label={FOCUSES.filter((f) => byFocus[f])
                .map((f) => `${FOCUS_LABELS[f]} ${byFocus[f]} min`)
                .join(", ")}
            >
              {FOCUSES.map((f) =>
                byFocus[f] ? (
                  <span
                    key={f}
                    style={{
                      width: `${(byFocus[f] / total) * 100}%`,
                      background: FOCUS_COLORS[f],
                    }}
                  />
                ) : null,
              )}
            </span>
          )}
        </span>
      </span>
    </Link>
  );
}
