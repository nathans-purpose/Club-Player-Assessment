import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { InfoLine, InfoTip } from "@/components/info-tip";
import { APP_NAME } from "@/lib/config";
import { loadBoardYear, loadBudget, loadMemberNames, loadPlans, loadSponsors, requireFinance } from "@/lib/board/data";
import { boardYearLabel, boardYearRange } from "@/lib/board/year";
import {
  biggestDeviations,
  type BudgetKind,
  type BudgetLine,
  budgetTotals,
  type FinanceEntry,
  expectedShare,
  kronor,
  lineTone,
  type LineTone,
  monthName,
  shortDate,
} from "@/lib/board/model";
import { t } from "@/lib/i18n";
import { Peek } from "@/components/peek";
import { saveBudget } from "../styrelse/actions";
import { BudgetFold, FitList } from "./budget-fold";
import { StartFromLastYear } from "./carry-picker";
import { DeleteEntry, NewEntry, ReceiptIcon } from "./entry-form";
import { FinanceNav } from "./finance-nav";
import { FinanceOverview } from "./overview";
import { PlansList } from "./plans-list";
import { buttonPrimary, buttonQuiet } from "../styrelse/ui";
import { keepPage, type SearchQuery } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Ekonomi – ${APP_NAME}` };

type Props = PageProps<"/klubb/[clubId]/ekonomi">;

const TONE_COLORS: Record<LineTone, string> = {
  good: "var(--scale-high)",
  behind: "var(--scale-mid)",
  bad: "var(--scale-low)",
};
const KIND_LABELS: Record<BudgetKind, string> = {
  income: "Intäkter",
  expense: "Kostnader",
};

// Ekonomi: the year's budget against what has come in and gone out, row by
// row. During the year, payments are added one at a time as entries ("Ny
// post", with a receipt if there is one); a row's outcome is what was typed
// in by hand plus its entries. The books stay in the club's own
// bookkeeping. Only the board and the Ekonom see it.
export default function FinancePage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Finance params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Finance({ params, searchParams }: Props) {
  const { clubId } = await params;
  return <FinanceKept clubId={clubId} query={{ ...(await searchParams) }} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function FinanceKept({ clubId, query }: { clubId: string; query: SearchQuery }) {
  "use cache: private";
  keepPage();
  const { supabase } = await requireFinance(clubId);
  const today = new Date().toISOString().slice(0, 10);
  // Ekonomi follows the board's year, which may start in another month than January.
  const { current: thisYear, startMonth } = await loadBoardYear(clubId);
  const asked = Number(query.ar);
  const year = Number.isInteger(asked) && asked > 2000 && asked < 2100 ? asked : thisYear;
  const yearLabel = boardYearLabel(year, startMonth);
  const range = boardYearRange(year, startMonth);
  const [budget, people, sponsorList, plans] = await Promise.all([
    loadBudget(supabase, clubId, year, today, startMonth),
    loadMemberNames(supabase, clubId),
    loadSponsors(supabase, clubId),
    loadPlans(supabase, clubId),
  ]);
  const sponsors = sponsorList.map(({ id, name }) => ({ id, name }));
  // A year with no budget yet starts from last year's rows, picked one by one.
  const previous = budget.lines.length === 0 ? await loadBudget(supabase, clubId, year - 1, today, startMonth) : null;
  const editing = query.redigera === "1" && budget.lines.length > 0;
  const showEntries = !editing && query.vy === "poster" && budget.lines.length > 0;
  const entryLines = budget.lines.map(({ id, kind, name }) => ({
    id,
    kind,
    name,
  }));
  const onlyLine = showEntries ? budget.lines.find((l) => l.id === query.rad) : undefined;
  const expected = expectedShare(budget.actualThrough, startMonth);
  const totals = budgetTotals(budget.lines);
  const deviations = biggestDeviations(budget.lines, expected);
  const years = [...new Set([thisYear + 1, thisYear, ...budget.years])].sort((a, b) => b - a).slice(0, 4);
  const base = `/klubb/${clubId}/ekonomi`;
  const updatedBy = people.find((p) => p.userId === budget.updatedBy)?.name;
  const share = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)} %` : "–");

  // Without a tab, Ekonomi opens on its overview of the whole year (TJ, 2026-12-25).
  if (!editing && !query.vy && budget.lines.length > 0)
    return (
      <>
        <div className="card flex flex-wrap items-center justify-between gap-2 px-5 py-3">
          <FinanceNav clubId={clubId} year={year} years={years} startMonth={startMonth} current="oversikt" entryCount={budget.entries.length} hasBudget />
          <span className="max-sm:hidden">
            <NewEntry clubId={clubId} year={year} lines={entryLines} range={range} sponsors={sponsors} />
          </span>
          <span className="sm:hidden">
            <NewEntry clubId={clubId} year={year} lines={entryLines} range={range} sponsors={sponsors} floating />
          </span>
        </div>
        <FinanceOverview
          clubId={clubId}
          year={year}
          startMonth={startMonth}
          today={today}
          lines={budget.lines}
          entries={budget.entries}
          opening={budget.openingBalance}
          actualThrough={budget.actualThrough}
          sponsors={sponsorList}
          plans={plans}
          range={range}
        />
      </>
    );

  return (
    <>
      {budget.lines.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-[1fr_1fr_1fr_1.3fr]">
          <Kpi
            value={kronor(totals.income)}
            label={`${t("board.finance.income", "intäkter")}, ${share(totals.income, totals.incomeBudget)} ${t("board.finance.ofBudget", "av budget")}`}
          />
          <Kpi
            value={kronor(totals.expense)}
            label={`${t("board.finance.expenses", "kostnader")}, ${share(totals.expense, totals.expenseBudget)} ${t("board.finance.ofBudget", "av budget")}`}
          />
          <Kpi
            value={kronor(totals.result, { sign: true })}
            tone={totals.result >= 0 ? "text-primary-ink" : "text-danger"}
            label={`${t("board.finance.result", "resultat hittills")} (${t("board.finance.budgetYear", "budget")} ${kronor(totals.resultBudget, { sign: true })} ${t("board.finance.forYear", "för året")})`}
          />
          <div className="card p-5 sm:col-span-3 xl:col-span-1">
            <div className="flex items-center justify-between text-xs text-muted">
              {t("board.finance.deviations", "Störst avvikelse")}
              <InfoTip label={t("board.finance.howTo", "Så läser du staplarna")}>
                {t(
                  "board.finance.howToText",
                  "Stapeln visar utfallet mot årets budget. Det tunna strecket är där raden borde vara efter den månad utfallet gäller, det svarta hela budgeten. Rött är över budget eller långt efter, gult lite efter.",
                )}
              </InfoTip>
            </div>
            {deviations.length === 0 ? (
              <p className="mt-2 text-sm text-muted">{t("board.finance.noDeviations", "Inget sticker ut ännu.")}</p>
            ) : (
              <ul className="mt-2 flex flex-col gap-1.5 text-sm">
                {deviations.map((d) => (
                  <li key={d.id} className="flex justify-between gap-3">
                    <span className="truncate">{d.name}</span>
                    <span className={`num whitespace-nowrap ${d.good ? "text-primary-ink" : "text-danger"}`}>
                      {kronor(Math.abs(d.diff))} {d.diff >= 0 ? t("board.finance.over", "över") : t("board.finance.under", "under")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      <section aria-label={`${t("board.tab.finance", "Ekonomi")} ${yearLabel}`} className="card flex min-h-0 flex-1 flex-col p-5 pt-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <FinanceNav
            clubId={clubId}
            year={year}
            years={years}
            startMonth={startMonth}
            current={showEntries ? "poster" : "budget"}
            entryCount={budget.entries.length}
            hasBudget={budget.lines.length > 0}
          />
          <div className="flex flex-wrap items-center gap-3">
            {budget.actualThrough && (
              <span className="text-xs text-muted">
                {t("board.finance.through", "Utfall till och med")} {monthName(budget.actualThrough)}
                {updatedBy && budget.updatedAt && ` · ${t("board.finance.by", "ifyllt av")} ${updatedBy} ${shortDate(budget.updatedAt.slice(0, 10), today)}`}
              </span>
            )}
            {budget.lines.length > 0 && !editing && (
              <>
                <Link href={`${base}?ar=${year}&redigera=1`} className={buttonQuiet}>
                  {t("board.finance.edit", "Ändra budget")}
                </Link>
                <span className="max-sm:hidden">
                  <NewEntry clubId={clubId} year={year} lines={entryLines} range={range} sponsors={sponsors} />
                </span>
                <span className="sm:hidden">
                  <NewEntry clubId={clubId} year={year} lines={entryLines} range={range} sponsors={sponsors} floating />
                </span>
              </>
            )}
          </div>
        </div>

        {budget.lines.length === 0 ? (
          <StartFromLastYear
            clubId={clubId}
            year={year}
            label={yearLabel}
            previousLabel={boardYearLabel(year - 1, startMonth)}
            rows={(previous?.lines ?? []).map(({ id, kind, name, budget: amount, actual }) => ({
              id,
              kind,
              name,
              budget: amount,
              actual,
            }))}
          />
        ) : editing ? (
          <EditForm clubId={clubId} year={year} lines={budget.lines} actualThrough={budget.storedThrough} cancel={`${base}?ar=${year}&vy=budget`} />
        ) : showEntries ? (
          <>
            {!onlyLine && <PlansList clubId={clubId} plans={plans} entries={budget.entries} today={today} />}
            <EntryList
              clubId={clubId}
              entries={onlyLine ? budget.entries.filter((e) => e.lineId === onlyLine.id) : budget.entries}
              lines={budget.lines}
              onlyLine={onlyLine}
              allHref={`${base}?ar=${year}&vy=poster`}
              people={people}
              today={today}
            />
          </>
        ) : (
          <div className="finance-fit flex flex-1 flex-col gap-4">
            <BudgetFold
              openLabel={t("board.finance.openBudget", "Visa hela budgeten")}
              closeLabel={t("board.finance.closeBudget", "Visa senaste posterna igen")}
            >
              <div className="grid gap-x-7 gap-y-4 lg:grid-cols-2">
                {(["income", "expense"] as const).map((kind) => (
                  <LineTable
                    key={kind}
                    kind={kind}
                    lines={budget.lines.filter((l) => l.kind === kind)}
                    entries={budget.entries}
                    expected={expected}
                    clubId={clubId}
                    entriesHref={`${base}?ar=${year}&vy=poster&rad=`}
                    today={today}
                  />
                ))}
              </div>
            </BudgetFold>
            <RecentEntries
              clubId={clubId}
              entries={budget.entries.slice(0, 14)}
              total={budget.entries.length}
              lines={budget.lines}
              allHref={`${base}?ar=${year}&vy=poster`}
              today={today}
            />
          </div>
        )}
      </section>
    </>
  );
}

function Kpi({ value, label, tone }: { value: string; label: string; tone?: string }) {
  return (
    <div className="card p-5">
      <div className={`num text-3xl leading-none whitespace-nowrap ${tone ?? ""}`}>{value}</div>
      <div className="mt-1.5 text-sm text-muted">{label}</div>
    </div>
  );
}

const ROW_GRID = "grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem_2.75rem] items-center gap-x-2 sm:grid-cols-[minmax(0,1fr)_5.5rem_5.5rem_minmax(4rem,30%)_3rem]";

/**
 * One side of the budget. Each row lights up under the mouse and opens what
 * its outcome is made of: the entries behind the sum (TJ, 2026-12-25).
 */
function LineTable({
  kind,
  lines,
  entries,
  expected,
  clubId,
  entriesHref,
  today,
}: {
  kind: BudgetKind;
  lines: BudgetLine[];
  entries: FinanceEntry[];
  expected: number | null;
  clubId: string;
  /** Ends with "rad=": the row's id is added to show its entries. */
  entriesHref: string;
  today: string;
}) {
  const budget = lines.reduce((s, l) => s + l.budget, 0);
  const actual = lines.reduce((s, l) => s + (l.actual ?? 0), 0);
  const MAX = 1.15;
  const pos = (share: number) => `${(Math.min(share, MAX) / MAX) * 100}%`;
  const byLine = Map.groupBy(entries, (e) => e.lineId);
  const amount = (n: number) => kronor(n).replace(" kr", "");
  return (
    <div className="text-sm">
      <div className={`${ROW_GRID} px-2 pb-2 text-xs text-muted`}>
        <span className="font-medium">{KIND_LABELS[kind]}</span>
        <span className="text-right font-medium">{t("board.finance.budget", "Budget")}</span>
        <span className="text-right font-medium">{t("board.finance.actual", "Utfall")}</span>
        <span className="max-sm:hidden">
          <span className="sr-only">{t("board.finance.bar", "Utfall mot budget")}</span>
        </span>
        <span className="text-right font-medium">
          <span className="sr-only">%</span>
        </span>
      </div>
      {lines.map((l) => {
        const tone = lineTone(l, expected);
        const share = l.actual !== null && l.budget > 0 ? l.actual / l.budget : null;
        const own = byLine.get(l.id) ?? [];
        return (
          <div key={l.id} className="border-t border-border py-px">
            <Peek
              label={`${l.name}: ${t("board.finance.showParts", "visa vad summan består av")}`}
              title={l.name}
              closeLabel={t("common.close", "Stäng")}
              className={`${ROW_GRID} rounded-lg px-2 py-1.5`}
              detail={<LineDetail line={l} entries={own} clubId={clubId} href={`${entriesHref}${l.id}`} today={today} />}
            >
              <span className="flex min-w-0 flex-col sm:flex-row sm:items-baseline sm:gap-1.5">
                <span className="truncate">{l.name}</span>
                {l.entryCount > 0 && (
                  <span className="shrink-0 text-xs text-muted">
                    {l.entryCount} {l.entryCount === 1 ? t("board.finance.entry", "post") : t("board.finance.entries", "poster")}
                  </span>
                )}
              </span>
              <span className="num text-right whitespace-nowrap">{amount(l.budget)}</span>
              <span className="num text-right whitespace-nowrap">{l.actual === null ? "–" : amount(l.actual)}</span>
              <span className="max-sm:hidden">
                <span className="peek-bar relative block h-2.5 rounded-full bg-surface-muted" aria-hidden="true">
                  {share !== null && tone && (
                    <span
                      className="block h-full rounded-full"
                      style={{
                        width: pos(share),
                        background: TONE_COLORS[tone],
                      }}
                    />
                  )}
                  {expected !== null && expected < 1 && <span className="absolute -top-0.5 -bottom-0.5 w-px bg-muted" style={{ left: pos(expected) }} />}
                  <span className="absolute -top-1 -bottom-1 w-0.5 rounded bg-foreground" style={{ left: pos(1) }} />
                </span>
              </span>
              <span className={`num text-right whitespace-nowrap ${tone === "bad" ? "text-danger" : ""}`}>
                {share === null ? "" : `${Math.round(share * 100)} %`}
              </span>
            </Peek>
          </div>
        );
      })}
      <div className={`${ROW_GRID} border-t-[1.5px] border-muted/50 px-2 py-2.5 font-semibold`}>
        <span>{kind === "income" ? t("board.finance.sumIncome", "Summa intäkter") : t("board.finance.sumExpense", "Summa kostnader")}</span>
        <span className="num text-right whitespace-nowrap">{amount(budget)}</span>
        <span className="num text-right whitespace-nowrap">{amount(actual)}</span>
        <span className="max-sm:hidden" />
        <span className="num text-right whitespace-nowrap">{budget > 0 ? `${Math.round((actual / budget) * 100)} %` : ""}</span>
      </div>
    </div>
  );
}

/** What a row's outcome is made of: each entry, and any figure typed in by hand earlier. */
function LineDetail({ line, entries, clubId, href, today }: { line: BudgetLine; entries: FinanceEntry[]; clubId: string; href: string; today: string }) {
  const sum = entries.reduce((s, e) => s + e.amount, 0);
  return (
    <div className="flex flex-col gap-3 text-sm">
      <dl className="num grid grid-cols-3 gap-2 rounded-xl bg-surface-muted p-3 text-center">
        <div>
          <dt className="font-sans text-xs text-muted">{t("board.finance.budget", "Budget")}</dt>
          <dd className="font-semibold">{kronor(line.budget)}</dd>
        </div>
        <div>
          <dt className="font-sans text-xs text-muted">{t("board.finance.actual", "Utfall")}</dt>
          <dd className="font-semibold">{line.actual === null ? "–" : kronor(line.actual)}</dd>
        </div>
        <div>
          <dt className="font-sans text-xs text-muted">
            {line.kind === "income" ? t("board.finance.left", "Kvar att få in") : t("board.finance.leftSpend", "Kvar att använda")}
          </dt>
          <dd className="font-semibold">{kronor(Math.max(0, line.budget - (line.actual ?? 0)))}</dd>
        </div>
      </dl>
      {entries.length === 0 ? (
        <InfoLine
          className="text-muted"
          text={t("board.finance.noLineEntries.short", "Inga poster på raden ännu.")}
          info={t("board.finance.noLineEntries.info", "Lägg till dem med Ny post, så syns här vad summan består av.")}
        />
      ) : (
        <ul className="flex max-h-[45dvh] flex-col overflow-y-auto">
          {entries.map((e) => (
            <li key={e.id} className="flex items-center gap-2 border-t border-border py-2 first:border-t-0">
              <span className="num w-14 shrink-0 text-xs text-muted">{shortDate(e.date, today)}</span>
              <span className="min-w-0 flex-1 truncate">{e.description}</span>
              <span className="num whitespace-nowrap">{kronor(e.amount)}</span>
              {e.receiptType ? (
                <a
                  href={`/klubb/${clubId}/ekonomi/kvitto/${e.id}`}
                  target="_blank"
                  rel="noopener"
                  aria-label={`${t("board.finance.openReceipt", "Öppna kvittot")}: ${e.description}`}
                  className="inline-grid size-7 shrink-0 place-items-center rounded-full text-primary-ink hover:bg-surface-muted"
                >
                  <ReceiptIcon />
                </a>
              ) : (
                <span className="size-7 shrink-0" />
              )}
            </li>
          ))}
        </ul>
      )}
      {(entries.length > 0 || line.manual !== null) && (
        <div className="num flex flex-col gap-1 border-t-[1.5px] border-muted/50 pt-2">
          {line.manual !== null && (
            <div className="flex justify-between text-muted">
              <span className="font-sans">{t("board.finance.manualBefore", "Ifyllt för hand tidigare")}</span>
              <span>{kronor(line.manual)}</span>
            </div>
          )}
          <div className="flex justify-between font-semibold">
            <span className="font-sans">
              {entries.length} {entries.length === 1 ? t("board.finance.entry", "post") : t("board.finance.entries", "poster")}
            </span>
            <span>{kronor(sum)}</span>
          </div>
        </div>
      )}
      {entries.length > 0 && (
        <Link href={href} className="self-start text-sm font-semibold text-primary-ink hover:underline">
          {t("board.finance.openInEntries", "Öppna i Poster")}
        </Link>
      )}
    </div>
  );
}

/** The latest entries under the budget, as many as fit; all of them are in Poster. */
function RecentEntries({
  clubId,
  entries,
  total,
  lines,
  allHref,
  today,
}: {
  clubId: string;
  entries: FinanceEntry[];
  total: number;
  lines: BudgetLine[];
  allHref: string;
  today: string;
}) {
  const byId = new Map(lines.map((l) => [l.id, l]));
  return (
    <section aria-labelledby="recent-entries" className="finance-recent flex min-h-0 flex-col border-t border-border pt-3">
      <div className="mb-1 flex items-baseline justify-between gap-3 px-2">
        <h2 id="recent-entries" className="text-xs font-semibold tracking-wide text-muted uppercase">
          {t("board.finance.latest", "Senaste poster")}
        </h2>
        {total > 0 && (
          <Link href={allHref} className="text-xs font-semibold text-primary-ink hover:underline">
            {t("board.finance.allEntries", "Alla poster")} ({total})
          </Link>
        )}
      </div>
      {entries.length === 0 ? (
        <InfoLine
          className="px-2 py-2 text-sm text-muted"
          text={t("board.finance.noEntries.short", "Inga poster ännu.")}
          info={t("board.finance.noEntries.info", "Tryck på Ny post när en sponsor betalar eller ni köper något, och lägg till kvittot.")}
        />
      ) : (
        <FitList className="flex flex-1 flex-col text-sm">
          {entries.map((e) => {
            const line = byId.get(e.lineId);
            const value = line?.kind === "expense" ? -e.amount : e.amount;
            return (
              <li
                key={e.id}
                className="grid shrink-0 grid-cols-[3.25rem_minmax(0,1fr)_6.5rem_1.75rem] items-center gap-x-3 border-t border-border px-2 py-1.5 first:border-t-0 max-sm:[&:nth-child(n+7)]:hidden sm:grid-cols-[4rem_minmax(0,1.4fr)_minmax(0,1fr)_7.5rem_2rem]"
              >
                <span className="num text-xs text-muted">{shortDate(e.date, today)}</span>
                <span className="truncate">{e.description}</span>
                <span className="truncate text-muted max-sm:hidden">{line?.name}</span>
                <span className={`num text-right whitespace-nowrap ${value < 0 ? "" : "text-primary-ink"}`}>{kronor(value, { sign: true })}</span>
                {e.receiptType ? (
                  <a
                    href={`/klubb/${clubId}/ekonomi/kvitto/${e.id}`}
                    target="_blank"
                    rel="noopener"
                    aria-label={`${t("board.finance.openReceipt", "Öppna kvittot")}: ${e.description}`}
                    className="inline-grid size-7 place-items-center rounded-full text-primary-ink hover:bg-surface-muted"
                  >
                    <ReceiptIcon />
                  </a>
                ) : (
                  <span />
                )}
              </li>
            );
          })}
        </FitList>
      )}
    </section>
  );
}

function EditForm({
  clubId,
  year,
  lines,
  actualThrough,
  cancel,
}: {
  clubId: string;
  year: number;
  lines: BudgetLine[];
  actualThrough: number | null;
  cancel: string;
}) {
  const input = "min-h-9 w-full rounded-md border border-border bg-surface px-2 text-sm focus-visible:outline-2 focus-visible:outline-primary-ink";
  const money = `${input} num text-right`;
  const hasManual = lines.some((l) => l.manual !== null);
  return (
    <form action={saveBudget.bind(null, clubId, year)} className="flex flex-col gap-4">
      {/* Before entries existed the outcome was typed in by hand. What is left of it can be removed, not added to. */}
      {hasManual && (
        <label className="flex flex-wrap items-center gap-2 text-sm">
          {t("board.finance.throughField", "Utfallet för hand gäller till och med")}
          <select name="actual_through" defaultValue={actualThrough ?? ""} className={`${input} w-auto`}>
            <option value="">–</option>
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i} value={i + 1}>
                {monthName(i + 1)}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="grid gap-7 lg:grid-cols-2">
        {(["income", "expense"] as const).map((kind) => (
          <table key={kind} className="w-full border-collapse text-sm">
            <thead>
              <tr className="text-xs text-muted">
                <th scope="col" className="px-1 pb-2 text-left font-medium">
                  {KIND_LABELS[kind]}
                </th>
                <th scope="col" className="w-32 px-1 pb-2 text-right font-medium">
                  {t("board.finance.budget", "Budget")}
                </th>
                {hasManual && (
                  <th scope="col" className="w-32 px-1 pb-2 text-right font-medium">
                    {t("board.finance.manual", "Utfall för hand")}
                  </th>
                )}
                <th scope="col" className="w-10 px-1 pb-2 text-center font-medium">
                  <span aria-hidden="true">×</span>
                  <span className="sr-only">{t("board.remove", "Ta bort")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {lines
                .filter((l) => l.kind === kind)
                .map((l) => (
                  <tr key={l.id}>
                    <td className="p-1">
                      <input name={`name-${l.id}`} defaultValue={l.name} maxLength={60} aria-label={t("board.finance.row", "Rad")} className={input} />
                    </td>
                    <td className="p-1">
                      <input
                        name={`budget-${l.id}`}
                        defaultValue={l.budget || ""}
                        inputMode="numeric"
                        aria-label={`${l.name}, ${t("board.finance.budget", "budget")}`}
                        className={money}
                      />
                    </td>
                    {hasManual && (
                      <td className="p-1 text-right">
                        {l.manual !== null && (
                          <label className="inline-flex items-center gap-1.5 text-xs text-muted">
                            <span className="num text-sm text-foreground">{kronor(l.manual).replace(" kr", "")}</span>
                            <input
                              type="checkbox"
                              name={`clear-actual-${l.id}`}
                              aria-label={`${l.name}: ${t("board.finance.clearManual", "ta bort utfallet för hand")}`}
                              className="size-4 accent-[var(--danger)]"
                            />
                            {t("board.remove", "Ta bort")}
                          </label>
                        )}
                      </td>
                    )}
                    <td className="p-1 text-center">
                      {l.entryCount > 0 ? (
                        <span title={t("board.finance.hasEntries", "Raden har poster. Ta bort dem först.")} className="text-xs text-muted">
                          {l.entryCount}
                          <span className="sr-only"> {t("board.finance.entries", "poster")}</span>
                        </span>
                      ) : (
                        <input
                          type="checkbox"
                          name={`remove-${l.id}`}
                          aria-label={`${t("board.remove", "Ta bort")} ${l.name}`}
                          className="size-4 accent-[var(--danger)]"
                        />
                      )}
                    </td>
                  </tr>
                ))}
              {[0, 1].map((n) => (
                <tr key={`new-${n}`}>
                  <td className="p-1">
                    <input
                      name={`new-${kind}-${n}-name`}
                      maxLength={60}
                      placeholder={t("board.finance.newRow", "Ny rad")}
                      aria-label={t("board.finance.newRow", "Ny rad")}
                      className={input}
                    />
                  </td>
                  <td className="p-1">
                    <input
                      name={`new-${kind}-${n}-budget`}
                      inputMode="numeric"
                      aria-label={`${t("board.finance.newRow", "Ny rad")}, ${t("board.finance.budget", "budget")}`}
                      className={money}
                    />
                  </td>
                  {hasManual && <td />}
                  <td />
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </div>
      <p className="text-xs text-muted">
        {t("board.finance.onlyEntries", "Här sätts bara budgeten. Utfallet fylls på med Ny post, så att det går att följa var varje krona kommer ifrån.")}
      </p>
      <div className="flex gap-2">
        <button className={buttonPrimary}>{t("board.save", "Spara")}</button>
        <Link href={cancel} className={buttonQuiet}>
          {t("board.cancel", "Avbryt")}
        </Link>
      </div>
    </form>
  );
}

function EntryList({
  clubId,
  entries,
  lines,
  onlyLine,
  allHref,
  people,
  today,
}: {
  clubId: string;
  entries: FinanceEntry[];
  lines: BudgetLine[];
  onlyLine: BudgetLine | undefined;
  allHref: string;
  people: { userId: string; name: string }[];
  today: string;
}) {
  const byId = new Map(lines.map((l) => [l.id, l]));
  const signed = (e: FinanceEntry) => (byId.get(e.lineId)?.kind === "expense" ? -e.amount : e.amount);
  const sum = entries.reduce((s, e) => s + signed(e), 0);
  const receiptLink = (e: FinanceEntry) =>
    e.receiptType ? (
      <a
        href={`/klubb/${clubId}/ekonomi/kvitto/${e.id}`}
        target="_blank"
        rel="noopener"
        aria-label={`${t("board.finance.openReceipt", "Öppna kvittot")}: ${e.description}`}
        className="inline-grid size-8 shrink-0 place-items-center rounded-full text-primary-ink hover:bg-surface-muted"
      >
        <ReceiptIcon />
      </a>
    ) : null;
  const money = (value: number) => <span className={`num whitespace-nowrap ${value < 0 ? "" : "text-primary-ink"}`}>{kronor(value, { sign: true })}</span>;

  return (
    <div className="flex flex-col gap-3">
      {onlyLine && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="inline-flex items-center gap-2 rounded-full bg-tile px-3 py-1 font-semibold">
            {onlyLine.name}
            <Link href={allHref} aria-label={t("board.finance.showAll", "Visa alla poster")} className="text-muted hover:text-foreground">
              <svg viewBox="0 0 24 24" aria-hidden="true" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </Link>
          </span>
          {onlyLine.manual !== null && (
            <span className="text-xs text-muted">{t("board.finance.plusManual", "Plus {sum} ifyllt för hand").replace("{sum}", kronor(onlyLine.manual))}</span>
          )}
        </div>
      )}
      {entries.length === 0 ? (
        <InfoLine
          className="rounded-xl bg-surface-muted p-4 text-sm text-muted"
          text={t("board.finance.noEntries.short", "Inga poster ännu.")}
          info={t("board.finance.noEntries.info", "Tryck på Ny post när en sponsor betalar eller ni köper något, och lägg till kvittot.")}
        />
      ) : (
        <>
          {/* Phone: one entry per line, the amount at the right. */}
          <ul className="flex flex-col text-sm sm:hidden">
            {entries.map((e) => (
              <li key={e.id} className="flex items-center gap-2 border-t border-border py-2.5 first:border-t-0">
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate">{e.description}</span>
                    {money(signed(e))}
                  </div>
                  <div className="truncate text-xs text-muted">
                    {shortDate(e.date, today)} · {byId.get(e.lineId)?.name}
                  </div>
                </div>
                {receiptLink(e) ?? <span className="size-8 shrink-0" />}
                <DeleteEntry clubId={clubId} entryId={e.id} description={e.description} />
              </li>
            ))}
            <li className="flex justify-between border-t-[1.5px] border-muted/50 py-2.5 pr-20 font-semibold">
              {t("board.finance.sumEntries", "Summa poster")}
              <span className="num">{kronor(sum, { sign: true })}</span>
            </li>
          </ul>
          <table className="w-full border-collapse text-sm max-sm:hidden">
            <thead>
              <tr className="text-xs text-muted">
                <th scope="col" className="px-2 pb-2 text-left font-medium">
                  {t("board.finance.date", "Datum")}
                </th>
                <th scope="col" className="px-2 pb-2 text-left font-medium">
                  {t("board.finance.what", "Vad")}
                </th>
                <th scope="col" className="px-2 pb-2 text-left font-medium">
                  {t("board.finance.row", "Rad")}
                </th>
                <th scope="col" className="px-2 pb-2 text-right font-medium">
                  {t("board.finance.amount", "Belopp")}
                </th>
                <th scope="col" className="px-2 pb-2 text-center font-medium">
                  {t("board.finance.receipt", "Kvitto")}
                </th>
                <th scope="col" className="w-10 px-1 pb-2">
                  <span className="sr-only">{t("board.remove", "Ta bort")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => {
                const by = people.find((p) => p.userId === e.createdBy)?.name;
                return (
                  <tr key={e.id} className="border-t border-border">
                    <td className="num px-2 py-2.5 whitespace-nowrap text-muted">{shortDate(e.date, today)}</td>
                    <td className="px-2 py-2.5">
                      <div>{e.description}</div>
                      {by && <div className="text-xs text-muted">{by}</div>}
                    </td>
                    <td className="px-2 py-2.5">{byId.get(e.lineId)?.name}</td>
                    <td className="px-2 py-2.5 text-right">{money(signed(e))}</td>
                    <td className="px-2 py-2.5 text-center">
                      {receiptLink(e) ?? (
                        <span className="text-muted" aria-label={t("board.finance.noReceipt", "Inget kvitto")}>
                          –
                        </span>
                      )}
                    </td>
                    <td className="px-1 py-2.5 text-center">
                      <DeleteEntry clubId={clubId} entryId={e.id} description={e.description} />
                    </td>
                  </tr>
                );
              })}
              <tr className="border-t-[1.5px] border-muted/50 font-semibold">
                <td className="px-2 py-2.5" colSpan={3}>
                  {t("board.finance.sumEntries", "Summa poster")}
                </td>
                <td className="num px-2 py-2.5 text-right whitespace-nowrap">{kronor(sum, { sign: true })}</td>
                <td colSpan={2} />
              </tr>
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
