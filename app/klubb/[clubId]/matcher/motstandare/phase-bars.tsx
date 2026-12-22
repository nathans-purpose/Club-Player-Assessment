// How they played over the match, one bar per row (tempo, build-up,
// defending, formation). Used in the live overview and in the report.

import { PHASE_LABELS } from "@/lib/opponent-scouting/model";
import type { ReportSummary } from "@/lib/opponent-scouting/summary";

export function PhaseBars({
  phases,
  length,
  halfMinutes,
  now,
}: {
  phases: ReportSummary["phases"];
  length: number;
  halfMinutes: number;
  /** In the live view: minutes since kick-off, so the bars stop at the clock. */
  now?: number;
}) {
  const end = now !== undefined ? Math.max(now, 1) : length;
  const pct = (m: number) => `${(Math.min(m, end) / length) * 100}%`;
  return (
    <div className="flex flex-col gap-2">
      {phases.map(({ category, segments }) => (
        <div key={category} className="flex items-center gap-2">
          <span className="w-20 shrink-0 text-xs font-semibold text-muted">{PHASE_LABELS[category]}</span>
          <div
            className="relative h-8 flex-1 overflow-hidden rounded-md bg-surface-muted"
            role="img"
            aria-label={`${PHASE_LABELS[category]}: ${segments.map((s) => `${s.label} från ${s.minute}`).join(", ")}`}
          >
            {segments.map((s, i) =>
              s.from >= end ? null : (
                <div
                  key={i}
                  title={`${s.label} från ${s.minute}`}
                  className={`absolute inset-y-0 flex items-center overflow-hidden border-r-2 border-surface px-1.5 text-xs font-semibold whitespace-nowrap text-on-primary ${i % 2 === 0 ? "bg-primary" : "bg-primary/65"}`}
                  style={{ left: pct(s.from), width: `calc(${pct(Math.min(s.to, end))} - ${pct(s.from)})` }}
                >
                  {s.label}
                </div>
              ),
            )}
            {/* Half-time. */}
            <div className="absolute inset-y-0 w-0.5 bg-foreground/40" style={{ left: `${(halfMinutes / length) * 100}%` }} />
          </div>
        </div>
      ))}
      <div className="flex text-[11px] text-muted tabular-nums">
        <span className="w-20 shrink-0" />
        <div className="relative h-3 flex-1">
          <span className="absolute left-0">0&apos;</span>
          <span className="absolute -translate-x-1/2" style={{ left: `${(halfMinutes / length) * 100}%` }}>
            {halfMinutes}&apos;
          </span>
          <span className="absolute right-0">{length}&apos;</span>
        </div>
      </div>
    </div>
  );
}
