import { addDay, type CauseGroup, type WeekLoad } from "@/lib/staff-tabs/absence-history";
import { monthLabel, type SeasonDate } from "@/lib/season/calendar";

// The season as one bar, like the one in Kom igång's season step: pre-season
// and league as faint stretches, the days a player was away on top in the
// colour of the reason, and today as a line. For the squad, bars above show
// how many players were away on an average day of each week.

export const GROUP_STYLE: Record<CauseGroup, string> = {
  health: "bg-scale-low",
  other: "bg-foreground/45",
  limited: "bg-scale-mid",
};

const DAY = 86_400_000;
const days = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);

export type TimelineSpan = { fromOn: string; untilOn: string; group: CauseGroup; label: string };

export function shortDate(d: string): string {
  return `${Number(d.slice(8, 10))} ${monthLabel(d.slice(0, 7), true).replace(/ \d{4}$/, "")}`;
}

export function spanTitle(s: Pick<TimelineSpan, "fromOn" | "untilOn" | "label">): string {
  return s.fromOn === s.untilOn ? `${shortDate(s.fromOn)}: ${s.label}` : `${shortDate(s.fromOn)}–${shortDate(s.untilOn)}: ${s.label}`;
}

export function AbsenceTimeline({
  from,
  end,
  today,
  dates = [],
  spans = [],
  weeks,
  mini = false,
  label,
}: {
  from: string;
  end: string;
  today: string;
  dates?: readonly SeasonDate[];
  spans?: readonly TimelineSpan[];
  weeks?: readonly WeekLoad[];
  mini?: boolean;
  label: string;
}) {
  const last = end < from ? from : end;
  const total = days(from, last) + 1;
  const pos = (d: string) => Math.min(1, Math.max(0, days(from, d < from ? from : d) / total));
  const width = (a: string, b: string) => Math.max(1 / total, pos(addDay(b)) - pos(a));
  const pre = dates.find((d) => d.kind === "preseason_start")?.date;
  const league = dates.find((d) => d.kind === "league_start")?.date;
  const phases = [
    pre ? { kind: "Försäsong", fromOn: pre, untilOn: league ? addDay(league, -1) : last } : null,
    league ? { kind: "Serien", fromOn: league, untilOn: last } : null,
  ].filter((p): p is { kind: string; fromOn: string; untilOn: string } => Boolean(p));
  const months: string[] = [];
  for (let m = from.slice(0, 7); `${m}-01` <= last; ) {
    months.push(m);
    const [y, mo] = m.split("-").map(Number);
    m = mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`;
  }
  const every = Math.ceil(months.length / 12);
  const top = weeks ? Math.max(1, ...weeks.map((w) => w.health + w.other + w.limited)) : 1;
  const todayAt = today >= from && today <= last ? pos(today) : null;

  if (mini) {
    return (
      <div role="img" aria-label={label} className="relative h-2.5 w-full overflow-hidden rounded-full bg-surface-muted">
        {spans.map((s) => (
          <span
            key={`${s.fromOn}-${s.label}`}
            title={spanTitle(s)}
            className={`absolute inset-y-0 ${GROUP_STYLE[s.group]}`}
            style={{ left: `${pos(s.fromOn) * 100}%`, width: `${width(s.fromOn, s.untilOn) * 100}%` }}
          />
        ))}
        {todayAt !== null && <span className="absolute inset-y-0 w-px bg-foreground/60" style={{ left: `${todayAt * 100}%` }} />}
      </div>
    );
  }

  return (
    <figure className="flex flex-col gap-1" aria-label={label}>
      {weeks && (
        <div className="relative h-20" aria-hidden="true">
          {weeks.map((w) => {
            const sum = w.health + w.other + w.limited;
            if (!sum) return null;
            return (
              <span
                key={w.weekStart}
                title={`Veckan från ${shortDate(w.weekStart)}: ${sum.toFixed(1).replace(".", ",")} spelare borta eller osäkra per dag`}
                className="absolute bottom-0 flex flex-col-reverse overflow-hidden rounded-t-sm"
                style={{
                  left: `${pos(w.weekStart) * 100}%`,
                  width: `calc(${width(w.weekStart < from ? from : w.weekStart, addDay(w.weekStart, 6) > last ? last : addDay(w.weekStart, 6)) * 100}% - 2px)`,
                  height: `${(sum / top) * 100}%`,
                }}
              >
                <span className={GROUP_STYLE.health} style={{ flexGrow: w.health }} />
                <span className={GROUP_STYLE.other} style={{ flexGrow: w.other }} />
                <span className={GROUP_STYLE.limited} style={{ flexGrow: w.limited }} />
              </span>
            );
          })}
          {todayAt !== null && <span className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-danger/70" style={{ left: `${todayAt * 100}%` }} />}
        </div>
      )}
      <div className="relative h-7">
        <div className="absolute inset-x-0 top-2 h-3 rounded-full bg-surface-muted" />
        {phases.map((p) => (
          <div
            key={p.kind}
            title={p.kind}
            className={`absolute top-2 h-3 rounded-full ${p.kind === "Serien" ? "bg-primary/25" : "bg-scale-mid/25"}`}
            style={{ left: `${pos(p.fromOn) * 100}%`, width: `${width(p.fromOn, p.untilOn) * 100}%` }}
          />
        ))}
        {spans.map((s) => (
          <span
            key={`${s.fromOn}-${s.label}`}
            title={spanTitle(s)}
            className={`absolute top-1 h-5 rounded-sm ${GROUP_STYLE[s.group]}`}
            style={{ left: `${pos(s.fromOn) * 100}%`, width: `${width(s.fromOn, s.untilOn) * 100}%` }}
          >
            <span className="sr-only">{spanTitle(s)}</span>
          </span>
        ))}
        {todayAt !== null && (
          <span className="absolute top-0 h-7 w-0.5 -translate-x-1/2 bg-danger" style={{ left: `${todayAt * 100}%` }} title="I dag">
            <span className="sr-only">I dag</span>
          </span>
        )}
      </div>
      <div className="relative h-4 text-[11px] text-muted" aria-hidden="true">
        {months.map((m, i) =>
          i % every === 0 ? (
            <span key={m} className="absolute" style={{ left: `${pos(`${m}-01`) * 100}%` }}>
              {monthLabel(m, true).replace(/ \d{4}$/, "")}
            </span>
          ) : null,
        )}
      </div>
    </figure>
  );
}

export function TimelineLegend({ healthLabel, withPhases = true }: { healthLabel: string; withPhases?: boolean }) {
  const items: [string, string][] = [
    [GROUP_STYLE.health, healthLabel],
    [GROUP_STYLE.other, "Annan frånvaro"],
    [GROUP_STYLE.limited, "Osäker"],
  ];
  if (withPhases) items.push(["bg-scale-mid/25", "Försäsong"], ["bg-primary/25", "Serien"]);
  return (
    <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
      {items.map(([style, text]) => (
        <span key={text} className="inline-flex items-center gap-1">
          <span className={`size-2.5 rounded-sm ${style}`} aria-hidden="true" />
          {text}
        </span>
      ))}
      <span className="inline-flex items-center gap-1">
        <span className="h-3 w-0.5 bg-danger" aria-hidden="true" />I dag
      </span>
    </p>
  );
}
