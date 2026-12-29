import type { Metadata } from "next";
import { Suspense } from "react";
import { Peek } from "@/components/peek";
import { APP_NAME } from "@/lib/config";
import { loadPlans, loadSponsors } from "@/lib/board/data";
import { openPayments } from "@/lib/board/plans";
import { cashByMonth, type CashMonth } from "@/lib/board/finance";
import { type BudgetKind, kronor, MONTHS_SHORT, monthName, shortDate } from "@/lib/board/model";
import { InfoLine } from "@/components/info-tip";
import { t } from "@/lib/i18n";
import { NewEntry } from "../entry-form";
import { OpeningBalanceButton } from "../finance-forms";
import { FinanceNav, loadFinanceYear } from "../finance-nav";
import { axisTicks, shortKronor } from "../chart";
import { keepPage, type SearchQuery } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Kassan – ${APP_NAME}` };

type Props = PageProps<"/klubb/[clubId]/ekonomi/kassa">;

// Kassan (TJ, 2026-12-25): how the money goes up and down over the year,
// month by month, built from the entries and what was in the bank when the
// year began. Each month opens what came in and went out.
export default function CashPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Cash params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Cash({ params, searchParams }: Props) {
  const { clubId } = await params;
  return <CashKept clubId={clubId} query={{ ...(await searchParams) }} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function CashKept({ clubId, query }: { clubId: string; query: SearchQuery }) {
  "use cache: private";
  keepPage();
  const f = await loadFinanceYear(clubId, query.ar);
  const { budget, year, startMonth, today } = f;
  const sponsors = (await loadSponsors(f.supabase, clubId)).map(({ id, name }) => ({ id, name }));
  const plans = await loadPlans(f.supabase, clubId);
  const open = openPayments(plans, budget.entries, f.range);
  const months = cashByMonth(budget.entries, budget.lines, year, startMonth, budget.openingBalance, today, open);
  const yearEnd = open.length > 0 ? months.at(-1)?.projected : null;
  const past = months.filter((m) => m.balance !== null);
  const now = past.at(-1)?.balance ?? budget.openingBalance ?? 0;
  const income = months.reduce((s, m) => s + m.income, 0);
  const expense = months.reduce((s, m) => s + m.expense, 0);
  const lowest = past.reduce<CashMonth | null>((low, m) => (low === null || (m.balance ?? 0) < (low.balance ?? 0) ? m : low), null);
  const entryLines = budget.lines.map(({ id, kind, name }) => ({ id, kind, name }));

  return (
    <section aria-label={`${t("board.finance.viewCash", "Kassan")} ${f.yearLabel}`} className="card finance-fit flex min-h-0 flex-1 flex-col gap-4 p-5 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <FinanceNav
          clubId={clubId}
          year={year}
          years={f.years}
          startMonth={startMonth}
          current="kassa"
          entryCount={budget.entries.length}
          hasBudget={budget.lines.length > 0}
        />
        {budget.lines.length > 0 && (
          <>
            <span className="max-sm:hidden">
              <NewEntry clubId={clubId} year={year} lines={entryLines} range={f.range} sponsors={sponsors} />
            </span>
            <span className="sm:hidden">
              <NewEntry clubId={clubId} year={year} lines={entryLines} range={f.range} sponsors={sponsors} floating />
            </span>
          </>
        )}
      </div>

      <dl className={`grid grid-cols-2 gap-x-6 gap-y-3 ${yearEnd !== null && yearEnd !== undefined ? "sm:grid-cols-6" : "sm:grid-cols-5"}`}>
        <Stat label={t("board.finance.cashNow", "I kassan nu")} value={kronor(now)} tone={now < 0 ? "text-danger" : "text-primary-ink"} big />
        <Stat
          label={t("board.finance.opening", "Ingående kassa")}
          value={budget.openingBalance === null ? "–" : kronor(budget.openingBalance)}
          extra={<OpeningBalanceButton clubId={clubId} year={year} label={f.yearLabel} value={budget.openingBalance} />}
        />
        <Stat label={t("board.finance.inSoFar", "In hittills")} value={kronor(income)} />
        <Stat label={t("board.finance.outSoFar", "Ut hittills")} value={kronor(expense)} />
        <Stat
          label={t("board.finance.lowest", "Lägst under året")}
          value={lowest ? kronor(lowest.balance ?? 0) : "–"}
          extra={lowest ? <span className="text-xs text-muted">{monthName(lowest.month)}</span> : null}
        />
        {yearEnd !== null && yearEnd !== undefined && (
          <Stat label={t("board.finance.yearEndPlanned", "Väntat vid årets slut")} value={kronor(yearEnd)} tone={yearEnd < 0 ? "text-danger" : ""} />
        )}
      </dl>
      {budget.openingBalance === null && budget.entries.length > 0 && (
        <p className="-mt-1 text-xs text-muted">
          {t("board.finance.noOpening", "Utan ingående kassa börjar kurvan på noll och visar hur mycket som kommit in mer än ut.")}
        </p>
      )}

      {budget.entries.length === 0 ? (
        <InfoLine
          className="rounded-xl bg-surface-muted p-4 text-sm text-muted"
          text={t("board.finance.cashEmpty.short", "Inga poster ännu.")}
          info={t("board.finance.cashEmpty.info", "Kassan byggs av posterna. När de första posterna finns syns här hur pengarna går upp och ner under året.")}
        />
      ) : (
        <CashChart months={months} today={today} kinds={new Map(budget.lines.map((l) => [l.id, l.kind]))} />
      )}
    </section>
  );
}

function Stat({ label, value, tone = "", big = false, extra }: { label: string; value: string; tone?: string; big?: boolean; extra?: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`num mt-0.5 flex items-baseline gap-2 whitespace-nowrap ${big ? "text-3xl leading-none" : "text-xl"} ${tone}`}>
        {value}
        {extra}
      </dd>
    </div>
  );
}

const INCOME = "var(--primary)";
const COST = "color-mix(in srgb, var(--foreground) 38%, transparent)";

/**
 * Two charts on one row of months: the balance on top and what came in and
 * went out below, each on its own scale. A month is one column that lights up
 * under the mouse and opens its entries.
 */
function CashChart({ months, today, kinds }: { months: CashMonth[]; today: string; kinds: Map<string, BudgetKind> }) {
  const balances = months.flatMap((m) => [...(m.balance === null ? [] : [m.balance]), ...(m.planned.length && m.projected !== null ? [m.projected] : [])]);
  const ticks = axisTicks(Math.min(0, ...balances), Math.max(0, ...balances));
  const lo = ticks[0];
  const hi = ticks.at(-1)!;
  const y = (v: number) => (hi === lo ? 50 : ((hi - v) / (hi - lo)) * 100);
  const plannedIn = (m: CashMonth) => m.planned.filter((p) => p.kind === "income").reduce((s, p) => s + p.amount, 0);
  const plannedOut = (m: CashMonth) => m.planned.filter((p) => p.kind === "expense").reduce((s, p) => s + p.amount, 0);
  const flow = Math.max(1, ...months.map((m) => Math.max(m.income + plannedIn(m), m.expense + plannedOut(m))));
  const lastReal = months.filter((m) => m.balance !== null).at(-1);
  const ahead =
    lastReal && months.some((m) => m.planned.length > 0)
      ? [
          `${((lastReal.index + 0.5) / 12) * 100},${y(lastReal.balance!)}`,
          ...months.filter((m) => m.index > lastReal.index && m.projected !== null).map((m) => `${((m.index + 0.5) / 12) * 100},${y(m.projected!)}`),
        ]
      : [];
  const flowTicks = axisTicks(0, flow);
  const flowMax = flowTicks.at(-1)!;
  const points = months.filter((m) => m.balance !== null).map((m) => `${((m.index + 0.5) / 12) * 100},${y(m.balance!)}`);
  const zero = y(0);

  const AXIS = "num relative w-14 shrink-0 text-right text-muted";
  return (
    <div className="flex min-h-[22rem] flex-1 flex-col text-xs">
      <div className="pb-2 pl-16 font-semibold">{t("board.finance.balance", "Kassan efter varje månad")}</div>
      <div className="relative flex min-h-0 flex-1 flex-col">
        {/* Balance */}
        <div className="flex min-h-0 flex-[3] gap-2">
          <div className={AXIS}>
            {ticks.map((v) => (
              <span key={v} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(v)}%` }}>
                {shortKronor(v)}
              </span>
            ))}
          </div>
          <div className="relative flex-1">
            {ticks.map((v) => (
              <span
                key={v}
                className={`absolute inset-x-0 border-t ${v === 0 ? "border-muted/60" : "border-border/70"}`}
                style={{ top: `${y(v)}%` }}
                aria-hidden="true"
              />
            ))}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 size-full overflow-visible"
              aria-hidden="true"
            >
              {points.length > 1 && (
                <>
                  <polygon
                    points={`${points[0].split(",")[0]},${zero} ${points.join(" ")} ${points.at(-1)!.split(",")[0]},${zero}`}
                    fill="color-mix(in srgb, var(--primary) 14%, transparent)"
                  />
                  <polyline points={points.join(" ")} fill="none" stroke={INCOME} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
                </>
              )}
              {ahead.length > 1 && (
                <polyline
                  points={ahead.join(" ")}
                  fill="none"
                  stroke={INCOME}
                  strokeOpacity="0.7"
                  strokeWidth="2"
                  strokeDasharray="5 4"
                  vectorEffect="non-scaling-stroke"
                  strokeLinejoin="round"
                />
              )}
            </svg>
            {months.map((m) =>
              m.balance === null ? null : (
                <span
                  key={m.index}
                  aria-hidden="true"
                  className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface"
                  style={{ left: `${((m.index + 0.5) / 12) * 100}%`, top: `${y(m.balance)}%`, background: m.balance < 0 ? "var(--danger)" : INCOME }}
                />
              ),
            )}
          </div>
        </div>

        <div className="flex items-center gap-4 pt-4 pb-2 pl-16 text-muted">
          <span className="font-semibold text-foreground">{t("board.finance.flows", "In och ut per månad")}</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: INCOME }} aria-hidden="true" />
            {t("board.finance.in", "In")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: COST }} aria-hidden="true" />
            {t("board.finance.out", "Ut")}
          </span>
          {months.some((m) => m.planned.length > 0) && (
            <span className="inline-flex items-center gap-1.5">
              <span className="planned-bar size-2.5 rounded-sm" style={{ color: INCOME }} aria-hidden="true" />
              {t("board.finance.plannedLegend", "Återkommande, kommer")}
            </span>
          )}
        </div>

        {/* In and out */}
        <div className="flex min-h-0 flex-[2] gap-2">
          <div className={AXIS}>
            {flowTicks.map((v) => (
              <span key={v} className="absolute right-0 translate-y-1/2" style={{ bottom: `${(v / flowMax) * 100}%` }}>
                {shortKronor(v)}
              </span>
            ))}
          </div>
          <div className="relative grid flex-1 grid-cols-12">
            {flowTicks.map((v) => (
              <span key={v} className="absolute inset-x-0 border-t border-border/70" style={{ bottom: `${(v / flowMax) * 100}%` }} aria-hidden="true" />
            ))}
            {months.map((m) => (
              <span key={m.index} className="relative flex items-end justify-center gap-0.5 px-[14%]" aria-hidden="true">
                <span className="flex h-full w-1/2 max-w-4 flex-col justify-end">
                  {plannedIn(m) > 0 && <span className="planned-bar rounded-t" style={{ height: `${(plannedIn(m) / flowMax) * 100}%`, color: INCOME }} />}
                  <span className={plannedIn(m) > 0 ? "" : "rounded-t"} style={{ height: `${(m.income / flowMax) * 100}%`, background: INCOME }} />
                </span>
                <span className="flex h-full w-1/2 max-w-4 flex-col justify-end">
                  {plannedOut(m) > 0 && <span className="planned-bar rounded-t" style={{ height: `${(plannedOut(m) / flowMax) * 100}%`, color: COST }} />}
                  <span className={plannedOut(m) > 0 ? "" : "rounded-t"} style={{ height: `${(m.expense / flowMax) * 100}%`, background: COST }} />
                </span>
              </span>
            ))}
          </div>
        </div>

        {/* The months themselves: one column over both charts that lights up and opens the month. */}
        <div className="absolute inset-y-0 right-0 left-16 grid grid-cols-12">
          {months.map((m) => (
            <Peek
              key={m.index}
              label={`${monthName(m.month)} ${m.year}: ${t("board.finance.showMonth", "visa månadens poster")}`}
              title={`${monthName(m.month)} ${m.year}`}
              closeLabel={t("common.close", "Stäng")}
              tip={m.balance !== null ? kronor(m.balance) : m.projected !== null && m.planned.length ? `≈ ${kronor(m.projected)}` : undefined}
              className="h-full !rounded-lg"
              detail={<MonthDetail month={m} today={today} kinds={kinds} />}
            >
              <span className="sr-only">{monthName(m.month)}</span>
            </Peek>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-12 pt-1.5 pl-16 text-center text-muted">
        {months.map((m) => (
          <span key={m.index} className={m.balance === null ? "opacity-50" : ""}>
            <span className="max-sm:hidden">{MONTHS_SHORT[m.month - 1]}</span>
            <span className="sm:hidden" aria-hidden="true">
              {MONTHS_SHORT[m.month - 1][0]}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

function MonthDetail({ month, today, kinds }: { month: CashMonth; today: string; kinds: Map<string, BudgetKind> }) {
  return (
    <div className="flex flex-col gap-3 text-sm">
      <dl className="num grid grid-cols-3 gap-2 rounded-xl bg-surface-muted p-3 text-center">
        <div>
          <dt className="font-sans text-xs text-muted">{t("board.finance.in", "In")}</dt>
          <dd className="font-semibold text-primary-ink">{kronor(month.income)}</dd>
        </div>
        <div>
          <dt className="font-sans text-xs text-muted">{t("board.finance.out", "Ut")}</dt>
          <dd className="font-semibold">{kronor(month.expense)}</dd>
        </div>
        <div>
          <dt className="font-sans text-xs text-muted">{t("board.finance.after", "Kassan efter")}</dt>
          <dd className="font-semibold">{month.balance === null ? "–" : kronor(month.balance)}</dd>
        </div>
      </dl>
      {month.planned.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="text-xs font-semibold text-muted">{t("board.finance.plannedMonth", "Återkommande som ska komma")}</h3>
          <ul className="flex flex-col rounded-lg bg-surface-muted px-3 py-1">
            {month.planned.map((p, i) => (
              <li key={i} className="flex items-center gap-2 border-t border-border/60 py-1.5 first:border-t-0">
                <span className={`num w-14 shrink-0 text-xs ${p.date <= today ? "font-semibold text-danger" : "text-muted"}`}>{shortDate(p.date, today)}</span>
                <span className="min-w-0 flex-1 truncate">{p.description}</span>
                <span className={`num whitespace-nowrap ${p.kind === "expense" ? "" : "text-primary-ink"}`}>
                  {kronor(p.kind === "expense" ? -p.amount : p.amount, { sign: true })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {month.entries.length === 0 ? (
        <p className="text-muted">{t("board.finance.noMonthEntries", "Inga poster den här månaden.")}</p>
      ) : (
        <ul className="flex max-h-[45dvh] flex-col overflow-y-auto">
          {month.entries.map((e) => (
            <li key={e.id} className="flex items-center gap-2 border-t border-border py-2 first:border-t-0">
              <span className="num w-14 shrink-0 text-xs text-muted">{shortDate(e.date, today)}</span>
              <span className="min-w-0 flex-1 truncate">{e.description}</span>
              <span className={`num whitespace-nowrap ${kinds.get(e.lineId) === "expense" ? "" : "text-primary-ink"}`}>
                {kronor(kinds.get(e.lineId) === "expense" ? -e.amount : e.amount, { sign: true })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
