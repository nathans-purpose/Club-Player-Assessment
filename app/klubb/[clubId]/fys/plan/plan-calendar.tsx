"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { dayTitle, monthTitle, shiftMonth } from "@/lib/calendar/month";
import { EVENT_COLORS } from "@/lib/home/calendar";
import type {
  PlanCalendarDay,
  PlanCalendarMonth,
} from "@/lib/training-plan/calendar";
import { createTrainingPlan, loadTrainingPlanMonth } from "./actions";

const WEEKDAYS = ["Mån", "Tis", "Ons", "Tor", "Fre", "Lör", "Sön"];
const LEGEND = [
  { label: "Träning", color: EVENT_COLORS.training },
  { label: "Match", color: EVENT_COLORS.match },
  { label: "Möte", color: EVENT_COLORS.meeting },
];

/**
 * Nytt pass (TJ, 2026-12-26): a small calendar pops up with what Kalender
 * shows (trainings, matches, meetings) and the plans already made. Press a
 * day to make a plan for it, or to open the one that is there.
 */
export function PlanCalendarDialog({
  open,
  clubId,
  today,
  canWrite,
  onClose,
}: {
  open: boolean;
  clubId: string;
  today: string;
  canWrite: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [months, setMonths] = useState<Record<string, PlanCalendarMonth>>({});
  const [selected, setSelected] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [loading, startLoading] = useTransition();
  const [creating, startCreating] = useTransition();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);
  useEffect(() => () => ref.current?.close(), []);

  // Each month is read once, when it is first shown.
  useEffect(() => {
    if (!open || months[month]) return;
    startLoading(async () => {
      const data = await loadTrainingPlanMonth(clubId, month);
      if (data) setMonths((m) => ({ ...m, [month]: data }));
      else setError("Kalendern gick inte att läsa. Försök igen.");
    });
  }, [open, month, months, clubId]);

  const data = months[month];
  const day = data?.weeks
    .flatMap((w) => w.days)
    .find((d) => d.date === selected);

  function go(n: number) {
    const next = shiftMonth(month, n);
    setMonth(next);
    setSelected(next === today.slice(0, 7) ? today : `${next}-01`);
  }

  function create(d: PlanCalendarDay) {
    const training = d.events.find(
      (e) => e.kind === "training" && e.time && !e.cancelled,
    );
    setError(null);
    startCreating(async () => {
      const result = await createTrainingPlan(
        clubId,
        d.date,
        undefined,
        training?.time ?? null,
      );
      if (!result.ok) {
        setError(result.message);
        return;
      }
      onClose();
      router.push(`/klubb/${clubId}/fys/plan?pass=${result.id}`);
    });
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto w-[min(46rem,calc(100vw-1rem))] rounded-2xl border border-border bg-surface p-0 text-foreground shadow-2xl backdrop:bg-black/40"
      data-testid="plan-calendar"
    >
      <div className="flex max-h-[90dvh] flex-col">
        <div className="flex items-center gap-1 border-b border-border px-3 py-2">
          <h2
            id={titleId}
            className="mr-auto pl-1 text-lg font-bold whitespace-nowrap"
          >
            Välj dag
          </h2>
          <button
            type="button"
            onClick={() => go(-1)}
            aria-label="Föregående månad"
            className="size-10 shrink-0 rounded-full text-xl hover:bg-surface-muted sm:size-11"
          >
            ‹
          </button>
          <span
            className="min-w-[7.5rem] text-center font-semibold whitespace-nowrap capitalize sm:min-w-[8.5rem]"
            aria-live="polite"
          >
            {monthTitle(month)}
          </span>
          <button
            type="button"
            onClick={() => go(1)}
            aria-label="Nästa månad"
            className="size-10 shrink-0 rounded-full text-xl hover:bg-surface-muted sm:size-11"
          >
            ›
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Stäng"
            className="ml-1 size-10 shrink-0 rounded-full sm:size-11 text-xl hover:bg-surface-muted"
          >
            ×
          </button>
        </div>

        <div className="overflow-y-auto px-2 pt-2 sm:px-3">
          <div
            role="grid"
            aria-label={monthTitle(month)}
            aria-busy={loading || !data}
            className={`grid grid-cols-7 gap-1 transition-opacity ${loading ? "opacity-60" : ""}`}
          >
            <div role="row" className="contents">
              {WEEKDAYS.map((w) => (
                <span
                  key={w}
                  role="columnheader"
                  className="pb-0.5 text-center text-[11px] font-semibold tracking-wide text-muted uppercase"
                >
                  {w}
                </span>
              ))}
            </div>
            {(data?.weeks ?? []).map((w) => (
              <div key={w.number} role="row" className="contents">
                {w.days.map((d) => (
                  <DayCell
                    key={d.date}
                    day={d}
                    inMonth={d.date.startsWith(month)}
                    selected={d.date === selected}
                    onPick={() => setSelected(d.date)}
                  />
                ))}
              </div>
            ))}
            {!data &&
              Array.from({ length: 35 }, (_, i) => (
                <span
                  key={i}
                  className="h-14 rounded-xl bg-surface-muted/60 sm:h-[4.75rem]"
                  aria-hidden
                />
              ))}
          </div>
          <ul className="flex flex-wrap gap-x-3 gap-y-1 px-1 py-2 text-xs text-muted">
            {LEGEND.map((l) => (
              <li key={l.label} className="flex items-center gap-1">
                <span
                  className="size-2 rounded-full"
                  style={{ background: l.color }}
                />
                {l.label}
              </li>
            ))}
            <li className="flex items-center gap-1">
              <span className="size-2 rounded-sm bg-foreground" />
              Träningsplan
            </li>
          </ul>
        </div>

        <div
          className="flex flex-col gap-2 border-t border-border px-4 py-3"
          data-testid="plan-calendar-day"
        >
          <p className="font-semibold first-letter:uppercase">
            {dayTitle(selected)}
          </p>
          {day && day.events.length > 0 && (
            <ul className="flex flex-col gap-0.5 text-sm">
              {day.events.map((e) => (
                <li
                  key={e.key}
                  className={`flex items-center gap-2 ${e.cancelled ? "line-through opacity-70" : ""}`}
                >
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{
                      background: EVENT_COLORS[e.kind],
                      opacity: e.planned ? 0.5 : 1,
                    }}
                  />
                  {e.time && (
                    <span className="text-muted tabular-nums">{e.time}</span>
                  )}
                  <span className="truncate">{e.detail || e.title}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-2">
            {day?.plans.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  onClose();
                  router.push(`/klubb/${clubId}/fys/plan?pass=${p.id}`);
                }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-surface-muted px-4 text-sm font-medium hover:brightness-95"
              >
                ✎ Öppna {p.title || "passet"}
                <span className="text-muted tabular-nums">
                  {[p.startsAt, p.minutes ? `${p.minutes} min` : null]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </button>
            ))}
            {canWrite && day && (
              <button
                type="button"
                disabled={creating}
                onClick={() => create(day)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary hover:opacity-90 disabled:opacity-50"
              >
                ＋ {day.plans.length ? "Ett pass till" : "Skapa pass"}
              </button>
            )}
          </div>
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
        </div>
      </div>
    </dialog>
  );
}

function DayCell({
  day,
  inMonth,
  selected,
  onPick,
}: {
  day: PlanCalendarDay;
  inMonth: boolean;
  selected: boolean;
  onPick: () => void;
}) {
  const n = Number(day.date.slice(8, 10));
  const chips = [
    ...day.plans.map((p) => ({
      key: p.id,
      plan: true,
      color: "",
      text: p.title || "Pass",
      time: p.startsAt,
      planned: false,
      cancelled: false,
    })),
    ...day.events.map((e) => ({
      key: e.key,
      plan: false,
      color: EVENT_COLORS[e.kind],
      text: e.title,
      time: e.time,
      planned: e.planned,
      cancelled: e.cancelled,
    })),
  ];
  const shown = chips.slice(0, 3);
  const label = [
    dayTitle(day.date),
    day.plans.length
      ? `${day.plans.length} ${day.plans.length === 1 ? "träningsplan" : "träningsplaner"}`
      : null,
    ...day.events.map((e) => e.detail || e.title),
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <button
      type="button"
      role="gridcell"
      aria-selected={selected}
      aria-current={day.isToday ? "date" : undefined}
      aria-label={label}
      data-date={day.date}
      onClick={onPick}
      className={`flex h-14 min-w-0 flex-col gap-0.5 overflow-hidden rounded-xl p-1 text-left focus-visible:outline-2 focus-visible:outline-primary-ink sm:h-[4.75rem] ${
        inMonth ? "bg-surface-muted/50" : "bg-surface-muted/20"
      } ${selected ? "ring-2 ring-primary" : "hover:bg-surface-muted"}`}
    >
      <span
        className={`px-0.5 text-xs leading-none tabular-nums ${
          day.isToday
            ? "font-bold text-primary-ink"
            : inMonth
              ? "font-semibold"
              : "text-muted"
        } ${day.isPast && !day.isToday ? "opacity-60" : ""}`}
      >
        {n}
      </span>
      {/* Phone: dots. */}
      <span className="flex flex-wrap gap-0.5 px-0.5 sm:hidden" aria-hidden>
        {chips
          .slice(0, 4)
          .map((c) =>
            c.plan ? (
              <span key={c.key} className="size-2 rounded-sm bg-foreground" />
            ) : (
              <span
                key={c.key}
                className="size-1.5 rounded-full"
                style={{ background: c.color, opacity: c.planned ? 0.5 : 1 }}
              />
            ),
          )}
      </span>
      <span className="flex min-h-0 flex-col gap-0.5 max-sm:hidden" aria-hidden>
        {shown.map((c) => (
          <span
            key={c.key}
            className={`block truncate rounded-md px-1 py-px text-[10.5px] leading-tight font-medium ${
              c.plan
                ? "bg-foreground text-surface"
                : `border-l-[3px] ${c.planned ? "border border-dashed border-border" : ""}`
            } ${c.cancelled ? "line-through opacity-70" : ""}`}
            style={
              c.plan
                ? undefined
                : {
                    borderLeftColor: c.color,
                    background: c.planned
                      ? "transparent"
                      : `color-mix(in srgb, ${c.color} 14%, transparent)`,
                  }
            }
          >
            {c.plan && "✎ "}
            {c.time && <span className="opacity-70">{c.time} </span>}
            {c.text}
          </span>
        ))}
      </span>
    </button>
  );
}
