import Link from "next/link";
import type { ReactNode } from "react";
import { cashByMonth, forecastLines, forecastTotals, sponsorYear, yearElapsed } from "@/lib/board/finance";
import type { Sponsor } from "@/lib/board/data";
import { type FinancePlan, openPayments, plannedByRow } from "@/lib/board/plans";
import { biggestDeviations, budgetTotals, type BudgetLine, expectedShare, type FinanceEntry, kronor, MONTHS_SHORT, shortDate } from "@/lib/board/model";
import { InfoLine } from "@/components/info-tip";
import { t } from "@/lib/i18n";
import { FitList } from "./budget-fold";
import { financeHref, type FinanceTab } from "./finance-nav";

// Ekonomi's Översikt (TJ, 2026-12-25): the whole year on one screen, in the
// spirit of the Football Manager picture TJ sent but our own. Each part is a
// tile that lights up under the mouse and leads to its tab: Kassan, Budget,
// Prognos, Sponsorer and Poster.

export function FinanceOverview({
  clubId,
  year,
  startMonth,
  today,
  lines,
  entries,
  opening,
  actualThrough,
  sponsors,
  plans,
  range,
}: {
  clubId: string;
  year: number;
  startMonth: number;
  today: string;
  lines: BudgetLine[];
  entries: FinanceEntry[];
  opening: number | null;
  actualThrough: number | null;
  sponsors: Sponsor[];
  plans: FinancePlan[];
  range: { from: string; to: string };
}) {
  const href = (tab: FinanceTab) => financeHref(clubId, tab, year);
  const open = openPayments(plans, entries, range);
  const due = open.filter((p) => p.date <= today).length;
  const months = cashByMonth(entries, lines, year, startMonth, opening, today, open);
  const past = months.filter((m) => m.balance !== null);
  const cashNow = past.at(-1)?.balance ?? opening ?? 0;
  const totals = budgetTotals(lines);
  const expected = expectedShare(actualThrough, startMonth);
  const deviations = biggestDeviations(lines, expected, 3);
  const elapsed = yearElapsed(year, startMonth, today);
  const forecast = forecastTotals(forecastLines(lines, elapsed, plannedByRow(plans, entries, range))).result;
  const result = cashByMonth(entries, lines, year, startMonth, 0, today).filter((m) => m.balance !== null);
  const sponsorYears = sponsors.map((s) => ({ ...s, y: sponsorYear(s, entries, year, startMonth, today) }));
  const agreed = sponsorYears.reduce((s, r) => s + r.y.agreed, 0);
  const paid = sponsorYears.reduce((s, r) => s + r.y.paid, 0);
  const renew = sponsorYears.filter((r) => r.y.endsSoon);
  const kindOf = new Map(lines.map((l) => [l.id, l.kind]));
  const lineName = new Map(lines.map((l) => [l.id, l.name]));
  const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

  return (
    <div className="finance-fit grid min-h-0 flex-1 gap-4 lg:grid-cols-3 lg:grid-rows-2">
      <Tile href={href("kassa")} title={t("board.finance.viewCash", "Kassan")} className="lg:col-span-2">
        <div className="flex flex-wrap items-end gap-x-8 gap-y-2">
          <Figure label={t("board.finance.cashNow", "I kassan nu")} value={kronor(cashNow)} tone={cashNow < 0 ? "text-danger" : "text-primary-ink"} big />
          <Figure label={t("board.finance.inSoFar", "In hittills")} value={kronor(totals.income)} />
          <Figure label={t("board.finance.outSoFar", "Ut hittills")} value={kronor(totals.expense)} />
        </div>
        <Spark
          points={months.map((m) => m.balance)}
          labels={months.map((m) => MONTHS_SHORT[m.month - 1])}
          base={0}
          fill
          ahead={months.some((m) => m.planned.length > 0) ? months.map((m) => m.projected) : undefined}
          label={t("board.finance.balance", "Kassan efter varje månad")}
        />
      </Tile>

      <Tile href={href("budget")} title={t("board.finance.viewBudget", "Budget")}>
        <Figure
          label={t("board.finance.resultSoFar", "Resultat hittills")}
          value={kronor(totals.result, { sign: true })}
          tone={totals.result >= 0 ? "text-primary-ink" : "text-danger"}
          note={`${t("board.finance.budgetCap", "Budget")} ${kronor(totals.resultBudget, { sign: true })}`}
          big
        />
        <div className="flex flex-col gap-2.5 text-sm">
          <Meter
            label={t("board.finance.incomeCap", "Intäkter")}
            value={pct(totals.income, totals.incomeBudget)}
            note={`${kronor(totals.income)} ${t("board.finance.of", "av")} ${kronor(totals.incomeBudget)}`}
          />
          <Meter
            label={t("board.finance.expenseCap", "Kostnader")}
            value={pct(totals.expense, totals.expenseBudget)}
            note={`${kronor(totals.expense)} ${t("board.finance.of", "av")} ${kronor(totals.expenseBudget)}`}
          />
        </div>
        {deviations.length > 0 && (
          <FitList className="mt-auto flex flex-col gap-1 border-t border-border pt-2 text-sm">
            {deviations.map((d) => (
              <li key={d.id} className="flex justify-between gap-3">
                <span className="truncate">{d.name}</span>
                <span className={`num whitespace-nowrap ${d.good ? "text-primary-ink" : "text-danger"}`}>
                  {kronor(Math.abs(d.diff))} {d.diff >= 0 ? t("board.finance.over", "över") : t("board.finance.under", "under")}
                </span>
              </li>
            ))}
          </FitList>
        )}
      </Tile>

      <Tile href={href("prognos")} title={t("board.finance.viewForecast", "Prognos")}>
        <Figure
          label={t("board.finance.forecastResult", "Prognos för året")}
          value={kronor(forecast.forecast, { sign: true })}
          tone={forecast.forecast >= 0 ? "text-primary-ink" : "text-danger"}
          note={`${kronor(forecast.forecast - forecast.budget, { sign: true })} ${t("board.finance.vsBudget", "mot budget")} · ${t("board.finance.paceShort", "Om takten håller")} ${kronor(forecast.pace, { sign: true })}`}
          big
        />
        <Spark
          points={months.map((m) => result.find((r) => r.index === m.index)?.balance ?? null)}
          labels={months.map((m) => MONTHS_SHORT[m.month - 1])}
          base={0}
          end={elapsed < 1 ? forecast.forecast : undefined}
          target={forecast.budget}
          label={t("board.finance.resultOverYear", "Resultat över året")}
        />
      </Tile>

      <Tile href={href("sponsorer")} title={t("board.finance.viewSponsors", "Sponsorer")}>
        {sponsors.length === 0 ? (
          <InfoLine
            className="text-sm text-muted"
            text={t("board.finance.noSponsorsShort.short", "Inga sponsoravtal ännu.")}
            info={t("board.finance.noSponsorsShort.info", "Lägg till dem under Sponsorer.")}
          />
        ) : (
          <>
            <Figure
              label={t("board.finance.paid", "Betalt")}
              value={kronor(paid)}
              tone="text-primary-ink"
              note={`${t("board.finance.of", "av")} ${kronor(agreed)} ${t("board.finance.agreedLower", "avtalat")} · ${t("board.finance.left", "Kvar att få in")} ${kronor(Math.max(0, agreed - paid))}`}
              big
            />
            <FitList className="flex flex-col gap-2">
              {sponsorYears
                .filter((r) => r.y.agreed > 0)
                .sort((a, b) => b.y.agreed - a.y.agreed)
                .slice(0, 4)
                .map((r) => (
                  <li key={r.id}>
                    <Meter label={r.name} value={pct(r.y.paid, r.y.agreed)} note={`${kronor(r.y.paid)} ${t("board.finance.of", "av")} ${kronor(r.y.agreed)}`} />
                  </li>
                ))}
            </FitList>
            {renew.length > 0 && (
              <p className="mt-auto flex shrink-0 items-center gap-2 border-t border-border pt-2 text-sm">
                <span className="rounded-full bg-[color-mix(in_srgb,var(--scale-low)_24%,var(--surface))] px-2 py-0.5 text-xs font-semibold text-danger">
                  {t("board.finance.renew", "Förnya")}
                </span>
                <span className="truncate">{renew.map((r) => r.name).join(", ")}</span>
              </p>
            )}
          </>
        )}
      </Tile>

      <Tile href={href("poster")} title={`${t("board.finance.latest", "Senaste poster")} (${entries.length})`}>
        {due > 0 && (
          <p className="-mt-1 flex shrink-0 items-center gap-2 text-sm">
            <span className="rounded-full bg-[color-mix(in_srgb,var(--scale-low)_24%,var(--surface))] px-2 py-0.5 text-xs font-semibold text-danger">
              {due}
            </span>
            {due === 1
              ? t("board.finance.dueRecurringOne", "återkommande betalning att bokföra")
              : t("board.finance.dueRecurring", "återkommande betalningar att bokföra")}
          </p>
        )}
        {entries.length === 0 ? (
          <p className="text-sm text-muted">{t("board.finance.noEntriesShort", "Inga poster ännu.")}</p>
        ) : (
          <FitList className="flex flex-1 flex-col text-sm">
            {entries.slice(0, 12).map((e) => {
              const value = kindOf.get(e.lineId) === "expense" ? -e.amount : e.amount;
              return (
                <li
                  key={e.id}
                  className="grid shrink-0 grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-x-2 border-t border-border py-1.5 first:border-t-0"
                >
                  <span className="num text-xs text-muted">{shortDate(e.date, today)}</span>
                  <span className="min-w-0">
                    <span className="block truncate">{e.description}</span>
                    <span className="block truncate text-xs text-muted">{lineName.get(e.lineId)}</span>
                  </span>
                  <span className={`num whitespace-nowrap ${value < 0 ? "" : "text-primary-ink"}`}>{kronor(value, { sign: true })}</span>
                </li>
              );
            })}
          </FitList>
        )}
      </Tile>
    </div>
  );
}

/** A part of the overview: the whole card leads to its tab and lights up under the mouse. */
function Tile({ href, title, className = "", children }: { href: string; title: string; className?: string; children: ReactNode }) {
  return (
    <Link href={href} className={`card peek group flex min-h-0 flex-col gap-3 overflow-hidden !rounded-2xl p-5 ${className}`}>
      <span className="flex items-center justify-between text-xs font-semibold tracking-wide text-muted uppercase">
        {title}
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:text-primary-ink"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </span>
      {children}
    </Link>
  );
}

function Figure({ label, value, tone = "", note, big = false }: { label: string; value: string; tone?: string; note?: string; big?: boolean }) {
  return (
    <span className="flex min-w-0 flex-col">
      <span className="text-xs text-muted">{label}</span>
      <span className={`num mt-0.5 whitespace-nowrap ${big ? "text-3xl leading-none" : "text-xl"} ${tone}`}>{value}</span>
      {note && <span className="mt-1 truncate text-xs text-muted">{note}</span>}
    </span>
  );
}

/** Share of the budget used: a bar with the figure beside it. */
export function Meter({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <span className="flex flex-col gap-1 text-sm">
      <span className="flex items-baseline justify-between gap-3">
        <span className="truncate">{label}</span>
        <span className="num whitespace-nowrap text-xs text-muted">
          {note && <>{note} · </>}
          <span className="text-foreground">{value} %</span>
        </span>
      </span>
      <span className="h-2 rounded-full bg-surface-muted" aria-hidden="true">
        <span
          className="block h-full rounded-full"
          style={{ width: `${Math.min(100, value)}%`, background: value > 100 ? "var(--scale-low)" : "var(--scale-high)" }}
        />
      </span>
    </span>
  );
}

/**
 * A small line over the year's months: what has happened (solid), and where
 * it is heading (dashed to the year's end) with a thin target line.
 */
export function Spark({
  points,
  labels,
  base,
  fill = false,
  end,
  target,
  ahead,
  label,
}: {
  points: (number | null)[];
  /** Where it is heading if the planned payments come (dashed). */
  ahead?: (number | null)[];
  labels: string[];
  base: number;
  fill?: boolean;
  end?: number;
  target?: number;
  label: string;
}) {
  const known = points.flatMap((p, i) => (p === null ? [] : [{ i, v: p }]));
  const coming = (ahead ?? []).flatMap((p, i) => (p === null || i < (known.at(-1)?.i ?? 0) ? [] : [{ i, v: p }]));
  const values = [base, ...known.map((k) => k.v), ...coming.map((k) => k.v), ...(end !== undefined ? [end] : []), ...(target !== undefined ? [target] : [])];
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const y = (v: number) => (hi === lo ? 50 : 6 + ((hi - v) / (hi - lo)) * 88);
  const x = (i: number) => ((i + 0.5) / labels.length) * 100;
  const line = known.map((k) => `${x(k.i)},${y(k.v)}`).join(" ");
  const last = known.at(-1);
  return (
    <span className="flex min-h-24 flex-1 flex-col">
      <span className="relative min-h-0 flex-1">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" role="img" aria-label={label}>
          <line x1="0" x2="100" y1={y(base)} y2={y(base)} stroke="var(--border)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          {target !== undefined && (
            <line
              x1="0"
              x2="100"
              y1={y(target)}
              y2={y(target)}
              stroke="currentColor"
              strokeOpacity="0.35"
              strokeDasharray="3 3"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {fill && known.length > 1 && (
            <polygon points={`${x(known[0].i)},${y(base)} ${line} ${x(last!.i)},${y(base)}`} fill="color-mix(in srgb, var(--primary) 14%, transparent)" />
          )}
          {last && end !== undefined && (
            <polyline
              points={`${x(last.i)},${y(last.v)} 100,${y(end)}`}
              fill="none"
              stroke="var(--primary)"
              strokeWidth="2"
              strokeDasharray="4 4"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {last && coming.length > 0 && (
            <polyline
              points={[`${x(last.i)},${y(last.v)}`, ...coming.filter((k) => k.i > last.i).map((k) => `${x(k.i)},${y(k.v)}`)].join(" ")}
              fill="none"
              stroke="var(--primary)"
              strokeOpacity="0.7"
              strokeWidth="2"
              strokeDasharray="4 4"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          )}
          <polyline points={line} fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
      </span>
      <span className="grid pt-1 text-center text-[0.65rem] text-muted" style={{ gridTemplateColumns: `repeat(${labels.length}, minmax(0, 1fr))` }}>
        {labels.map((l, i) => (
          <span key={i} className={points[i] === null ? "opacity-50" : ""}>
            {l}
          </span>
        ))}
      </span>
    </span>
  );
}
