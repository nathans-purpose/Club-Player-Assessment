import type { Metadata } from "next";
import { Suspense } from "react";
import { Peek } from "@/components/peek";
import { APP_NAME } from "@/lib/config";
import { cashByMonth, forecastLines, forecastTotals, yearElapsed, type ForecastLine } from "@/lib/board/finance";
import { loadPlans } from "@/lib/board/data";
import { kronor, MONTHS_SHORT, monthName, shortDate } from "@/lib/board/model";
import { plannedByRow } from "@/lib/board/plans";
import { t } from "@/lib/i18n";
import { axisTicks, shortKronor } from "../chart";
import { FinanceNav, loadFinanceYear } from "../finance-nav";
import { keepPage, type SearchQuery } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Prognos – ${APP_NAME}` };

type Props = PageProps<"/klubb/[clubId]/ekonomi/prognos">;

// Prognos (TJ, 2026-12-25): where the year is heading. The main forecast
// takes what has come in and gone out and lets the rest of the year go as
// budgeted, because a club's money comes in lumps; the pace so far is shown
// beside it as the other view. Each row opens how its forecast is made.
export default function ForecastPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Forecast params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Forecast({ params, searchParams }: Props) {
  const { clubId } = await params;
  return <ForecastKept clubId={clubId} query={{ ...(await searchParams) }} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function ForecastKept({ clubId, query }: { clubId: string; query: SearchQuery }) {
  "use cache: private";
  keepPage();
  const f = await loadFinanceYear(clubId, query.ar);
  const { budget, year, startMonth, today } = f;
  const elapsed = yearElapsed(year, startMonth, today);
  const plans = await loadPlans(f.supabase, clubId);
  const lines = forecastLines(budget.lines, elapsed, plannedByRow(plans, budget.entries, f.range));
  const anyPlanned = lines.some((l) => l.planned > 0);
  const totals = forecastTotals(lines);
  const months = cashByMonth(budget.entries, budget.lines, year, startMonth, 0, today);
  const sorted = [...lines].sort((a, b) => Math.abs(b.forecast - b.budget) - Math.abs(a.forecast - a.budget) || a.position - b.position);
  const r = totals.result;

  return (
    <section
      aria-label={`${t("board.finance.viewForecast", "Prognos")} ${f.yearLabel}`}
      className="card finance-fit flex min-h-0 flex-1 flex-col gap-4 p-5 pt-4"
    >
      <FinanceNav
        clubId={clubId}
        year={year}
        years={f.years}
        startMonth={startMonth}
        current="prognos"
        entryCount={budget.entries.length}
        hasBudget={budget.lines.length > 0}
      />

      {budget.lines.length === 0 ? (
        <p className="rounded-xl bg-surface-muted p-4 text-sm text-muted">
          {t("board.finance.forecastEmpty", "Prognosen bygger på budgeten. Lägg upp budgeten först.")}
        </p>
      ) : (
        <>
          <dl className={`grid grid-cols-2 gap-x-6 gap-y-3 ${anyPlanned ? "sm:grid-cols-5" : "sm:grid-cols-4"}`}>
            <Stat
              label={t("board.finance.forecastResult", "Prognos för året")}
              value={kronor(r.forecast, { sign: true })}
              tone={r.forecast >= 0 ? "text-primary-ink" : "text-danger"}
              big
              note={`${kronor(r.forecast - r.budget, { sign: true })} ${t("board.finance.vsBudget", "mot budget")}`}
            />
            <Stat label={t("board.finance.budgetResult", "Budgeterat resultat")} value={kronor(r.budget, { sign: true })} />
            <Stat
              label={t("board.finance.paceResult", "Om takten håller i sig")}
              value={kronor(r.pace, { sign: true })}
              tone={r.pace >= 0 ? "" : "text-danger"}
              note={t("board.finance.paceNote", "Hittills, uppräknat till helår")}
            />
            <Stat
              label={t("board.finance.soFar", "Resultat hittills")}
              value={kronor(r.actual, { sign: true })}
              note={`${Math.round(elapsed * 100)} % ${t("board.finance.ofYear", "av året har gått")}`}
            />
            {anyPlanned && (
              <Stat
                label={t("board.finance.knownResult", "Om bara det planerade kommer")}
                value={kronor(r.known, { sign: true })}
                tone={r.known >= 0 ? "" : "text-danger"}
                note={t("board.finance.knownNote", "Bokfört plus återkommande, inget annat")}
              />
            )}
          </dl>

          <div className="grid min-h-0 flex-1 gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            <ResultChart months={months} forecast={r.forecast} pace={r.pace} budget={r.budget} elapsed={elapsed} />
            <div className="flex min-h-0 flex-col">
              <h2 className="mb-1 px-2 text-xs font-semibold text-muted">{t("board.finance.rowsForecast", "Rader, störst skillnad mot budget först")}</h2>
              <div className="min-h-0 flex-1 overflow-y-auto">
                <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem] sm:grid-cols-[minmax(0,1fr)_5rem_5rem_5.5rem] gap-x-2 px-2 pb-1.5 text-xs text-muted">
                  <span>{t("board.finance.row", "Rad")}</span>
                  <span className="text-right max-sm:hidden">{t("board.finance.budget", "Budget")}</span>
                  <span className="text-right">{t("board.finance.forecast", "Prognos")}</span>
                  <span className="text-right">{t("board.finance.diff", "Skillnad")}</span>
                </div>
                {sorted.map((l) => (
                  <div key={l.id} className="border-t border-border py-px">
                    <Peek
                      label={`${l.name}: ${t("board.finance.howForecast", "visa hur prognosen räknas")}`}
                      title={l.name}
                      closeLabel={t("common.close", "Stäng")}
                      className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem] sm:grid-cols-[minmax(0,1fr)_5rem_5rem_5.5rem] items-center gap-x-2 rounded-lg px-2 py-1.5 text-sm"
                      detail={<LineForecast line={l} elapsed={elapsed} today={today} />}
                    >
                      <span className="flex min-w-0 items-baseline gap-1.5">
                        <span className="truncate">{l.name}</span>
                        {l.planned > 0 && (
                          <span className="shrink-0 text-xs text-primary-ink" title={t("board.finance.hasRecurring", "Har återkommande betalningar")}>
                            ↻<span className="sr-only">{t("board.finance.hasRecurring", "Har återkommande betalningar")}</span>
                          </span>
                        )}
                        <span className="shrink-0 text-xs text-muted">
                          {l.kind === "income" ? t("board.finance.inShort", "in") : t("board.finance.outShort", "ut")}
                        </span>
                      </span>
                      <span className="num text-right whitespace-nowrap max-sm:hidden">{shortKronor(l.budget)}</span>
                      <span className="num text-right whitespace-nowrap">{shortKronor(l.forecast)}</span>
                      <Diff line={l} />
                    </Peek>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

/** Better or worse for the club: more in, or less out, is good. */
function Diff({ line }: { line: ForecastLine }) {
  const diff = line.forecast - line.budget;
  if (diff === 0) return <span className="num text-right text-muted">–</span>;
  const good = line.kind === "income" ? diff > 0 : diff < 0;
  return <span className={`num text-right whitespace-nowrap ${good ? "text-primary-ink" : "text-danger"}`}>{shortKronor(diff).replace(/^(?!−)/, "+")}</span>;
}

function LineForecast({ line, elapsed, today }: { line: ForecastLine; elapsed: number; today: string }) {
  const actual = line.actual ?? 0;
  const rest = Math.max(0, line.budget - actual - line.planned);
  return (
    <div className="flex flex-col gap-3 text-sm">
      <dl className="num grid grid-cols-3 gap-2 rounded-xl bg-surface-muted p-3 text-center">
        <div>
          <dt className="font-sans text-xs text-muted">{t("board.finance.budget", "Budget")}</dt>
          <dd className="font-semibold">{kronor(line.budget)}</dd>
        </div>
        <div>
          <dt className="font-sans text-xs text-muted">{t("board.finance.actual", "Utfall")}</dt>
          <dd className="font-semibold">{kronor(actual)}</dd>
        </div>
        <div>
          <dt className="font-sans text-xs text-muted">{t("board.finance.forecast", "Prognos")}</dt>
          <dd className="font-semibold">{kronor(line.forecast)}</dd>
        </div>
      </dl>
      {line.planned > 0 && elapsed < 1 && (
        <div className="flex flex-col gap-1">
          <p>
            {t("board.finance.plannedLine", "{actual} har kommit hittills och {planned} till kommer i återkommande betalningar.")
              .replace("{actual}", kronor(actual))
              .replace("{planned}", kronor(line.planned))}
            {rest > 0 && " " + t("board.finance.plannedRest", "Resten upp till budgeten, {rest}, räknas komma enligt budget.").replace("{rest}", kronor(rest))}
          </p>
          <ul className="num flex max-h-40 flex-col overflow-y-auto rounded-lg bg-surface-muted px-3 py-1 text-xs">
            {line.upcoming.map((p, i) => (
              <li key={i} className="flex justify-between border-t border-border/60 py-1 first:border-t-0">
                <span className={p.date <= today ? "font-semibold text-danger" : "text-muted"}>
                  {shortDate(p.date, today)}
                  {p.date <= today ? ` · ${t("board.finance.notBooked", "inte bokförd")}` : ""}
                </span>
                <span>{kronor(p.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className={line.planned > 0 && elapsed < 1 ? "hidden" : ""}>
        {elapsed >= 1
          ? t("board.finance.yearOver", "Året är slut, så prognosen är utfallet.")
          : rest > 0
            ? t("board.finance.restAsBudget", "{actual} har kommit hittills. Resten, {rest}, räknas komma enligt budget.")
                .replace("{actual}", kronor(actual))
                .replace("{rest}", kronor(rest))
            : t("board.finance.pastBudget", "Raden är redan förbi budgeten, så prognosen är utfallet hittills.")}
      </p>
      <p className="text-muted">{t("board.finance.paceLine", "Om takten håller i sig landar raden på {pace}.").replace("{pace}", kronor(line.pace))}</p>
    </div>
  );
}

function Stat({ label, value, tone = "", big = false, note }: { label: string; value: string; tone?: string; big?: boolean; note?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`num mt-0.5 whitespace-nowrap ${big ? "text-3xl leading-none" : "text-xl"} ${tone}`}>{value}</dd>
      {note && <dd className="mt-0.5 truncate text-xs text-muted">{note}</dd>}
    </div>
  );
}

/**
 * The result over the year: what has happened so far (solid), and two lines
 * on to the year's end, one where the rest goes as budgeted and one where the
 * pace holds (dashed). The budgeted result is a thin line across.
 */
function ResultChart({
  months,
  forecast,
  pace,
  budget,
  elapsed,
}: {
  months: ReturnType<typeof cashByMonth>;
  forecast: number;
  pace: number;
  budget: number;
  elapsed: number;
}) {
  const so = months.filter((m) => m.balance !== null);
  const last = so.at(-1);
  const values = [0, budget, forecast, pace, ...so.map((m) => m.balance!)];
  const ticks = axisTicks(Math.min(...values), Math.max(...values));
  const lo = ticks[0];
  const hi = ticks.at(-1)!;
  const y = (v: number) => (hi === lo ? 50 : ((hi - v) / (hi - lo)) * 100);
  const x = (i: number) => ((i + 1) / 12) * 100;
  const solid = [`0,${y(0)}`, ...so.map((m) => `${x(m.index)},${y(m.balance!)}`)].join(" ");
  const from = last ? `${x(last.index)},${y(last.balance!)}` : `0,${y(0)}`;
  const label = (v: number, text: string, cls: string) => (
    <span className={`num absolute left-0 -translate-y-1/2 text-xs whitespace-nowrap ${cls}`} style={{ top: `${y(v)}%` }}>
      {text} {shortKronor(v)}
    </span>
  );

  return (
    <figure className="flex min-h-[18rem] flex-col gap-1 text-xs">
      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted">
        <span className="font-semibold text-foreground">{t("board.finance.resultOverYear", "Resultat över året")}</span>
        <Key dash={false} color="var(--primary)" text={t("board.finance.soFarShort", "Hittills")} />
        <Key dash color="var(--primary)" text={t("board.finance.forecast", "Prognos")} />
        <Key dash color="color-mix(in srgb, var(--foreground) 45%, transparent)" text={t("board.finance.paceShort", "Om takten håller")} />
      </figcaption>
      <div className="grid min-h-0 flex-1 grid-cols-[3rem_minmax(0,1fr)] grid-rows-[minmax(0,1fr)_auto] gap-x-2 sm:grid-cols-[3.5rem_minmax(0,1fr)_7rem]">
        <div className="num relative text-right text-muted">
          {ticks.map((v) => (
            <span key={v} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(v)}%` }}>
              {shortKronor(v)}
            </span>
          ))}
        </div>
        <div className="relative">
          {ticks.map((v) => (
            <span
              key={v}
              className={`absolute inset-x-0 border-t ${v === 0 ? "border-muted/60" : "border-border/70"}`}
              style={{ top: `${y(v)}%` }}
              aria-hidden="true"
            />
          ))}
          <span className="absolute inset-y-0 w-px bg-border" style={{ left: `${elapsed * 100}%` }} aria-hidden="true" />
          <span className="absolute inset-x-0 border-t border-dashed border-foreground/40" style={{ top: `${y(budget)}%` }} aria-hidden="true" />
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
            role="img"
            aria-label={t("board.finance.resultOverYear", "Resultat över året")}
          >
            {elapsed < 1 && (
              <>
                <polyline
                  points={`${from} 100,${y(pace)}`}
                  fill="none"
                  stroke="color-mix(in srgb, var(--foreground) 45%, transparent)"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                  vectorEffect="non-scaling-stroke"
                />
                <polyline
                  points={`${from} 100,${y(forecast)}`}
                  fill="none"
                  stroke="var(--primary)"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                  vectorEffect="non-scaling-stroke"
                />
              </>
            )}
            <polyline points={solid} fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {so.map((m) => (
            <span
              key={m.index}
              title={`${monthName(m.month)}: ${kronor(m.balance!, { sign: true })}`}
              className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary"
              style={{ left: `${x(m.index)}%`, top: `${y(m.balance!)}%` }}
            />
          ))}
        </div>
        <div className="relative max-sm:hidden">
          {/* Two labels that would sit on top of each other become one. */}
          {elapsed < 1 && Math.abs(y(budget) - y(forecast)) < 7 ? (
            label(forecast, t("board.finance.forecastIsBudget", "Prognos = budget"), "font-semibold text-primary-ink")
          ) : (
            <>
              {label(budget, t("board.finance.budgetShort", "Budget"), "text-muted")}
              {elapsed < 1 && label(forecast, t("board.finance.forecast", "Prognos"), "font-semibold text-primary-ink")}
            </>
          )}
        </div>
        <span />
        <div className="grid grid-cols-12 pt-1 text-right text-muted">
          {months.map((m) => (
            <span key={m.index}>
              <span className="max-sm:hidden">{MONTHS_SHORT[m.month - 1]}</span>
              <span className="sm:hidden" aria-hidden="true">
                {MONTHS_SHORT[m.month - 1][0]}
              </span>
            </span>
          ))}
        </div>
      </div>
    </figure>
  );
}

function Key({ dash, color, text }: { dash: boolean; color: string; text: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg width="18" height="6" aria-hidden="true">
        <line x1="0" y1="3" x2="18" y2="3" stroke={color} strokeWidth="2" strokeDasharray={dash ? "4 3" : undefined} />
      </svg>
      {text}
    </span>
  );
}
