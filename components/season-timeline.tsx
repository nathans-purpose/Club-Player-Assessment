import { DATE_LABELS, monthLabel, timeline, type DateKind, type SeasonDate } from "@/lib/season/calendar";

// The season drawn as one bar: preseason and league as coloured stretches,
// each key date as a marker, and today as a line. Months along the bottom.

const MARK_STYLE: Record<DateKind, string> = {
  preseason_start: "bg-scale-mid",
  cup_start: "bg-foreground",
  cup_match: "bg-foreground",
  league_start: "bg-primary",
  league_end: "bg-primary",
};

const LEGEND: Partial<Record<DateKind, string>> = { preseason_start: "Försäsong", cup_match: "Cup", league_start: "Serien" };

export function SeasonTimeline({ dates, today, compact = false }: { dates: readonly SeasonDate[]; today: string; compact?: boolean }) {
  const t = timeline(dates, today);
  if (!t) {
    return (
      <div className="flex h-16 items-center justify-center rounded-lg border border-dashed border-border text-sm text-muted">
        Välj månader så ritas säsongen upp här.
      </div>
    );
  }
  const every = Math.ceil(t.months.length / (compact ? 6 : 12));
  const kinds = [...new Set(dates.map((d) => (d.kind === "cup_start" ? "cup_match" : d.kind === "league_end" ? "league_start" : d.kind)))];
  return (
    <figure className="flex flex-col gap-1">
      <div className="relative h-8">
        <div className="absolute inset-x-0 top-3 h-2 rounded-full bg-surface-muted" />
        {t.segments.map((s) => (
          <div
            key={s.kind}
            className={`absolute top-3 h-2 rounded-full ${s.kind === "preseason" ? "bg-scale-mid/70" : "bg-primary/70"}`}
            style={{ left: `${s.from * 100}%`, width: `${Math.max(0.5, (s.to - s.from) * 100)}%` }}
          />
        ))}
        {t.marks.map((m, i) => (
          <span
            key={`${m.kind}-${i}`}
            title={m.label}
            className={`absolute top-2 size-4 -translate-x-1/2 rounded-full border-2 border-surface ${MARK_STYLE[m.kind]}`}
            style={{ left: `${m.at * 100}%` }}
          >
            <span className="sr-only">{m.label}</span>
          </span>
        ))}
        {t.today !== null && (
          <span className="absolute top-0 h-8 w-0.5 -translate-x-1/2 bg-danger" style={{ left: `${t.today * 100}%` }} title="I dag">
            <span className="sr-only">I dag</span>
          </span>
        )}
      </div>
      <div className="relative h-4 text-[11px] text-muted" aria-hidden="true">
        {t.months.map((m, i) =>
          i % every === 0 ? (
            <span key={m} className="absolute" style={{ left: `${(i / t.months.length) * 100}%` }}>
              {monthLabel(m, true).replace(/ \d{4}$/, "")}
            </span>
          ) : null,
        )}
      </div>
      {!compact && (
        <figcaption className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
          {kinds.map((k) => (
            <span key={k} className="inline-flex items-center gap-1">
              <span className={`size-2.5 rounded-full ${MARK_STYLE[k]}`} aria-hidden="true" />
              {LEGEND[k] ?? DATE_LABELS[k]}
            </span>
          ))}
          {t.today !== null && (
            <span className="inline-flex items-center gap-1">
              <span className="h-3 w-0.5 bg-danger" aria-hidden="true" />I dag
            </span>
          )}
        </figcaption>
      )}
    </figure>
  );
}
