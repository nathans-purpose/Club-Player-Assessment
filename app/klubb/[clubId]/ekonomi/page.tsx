import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { InfoTip } from "@/components/info-tip";
import { APP_NAME } from "@/lib/config";
import { loadBoardYear, loadBudget, loadMemberNames, requireFinance } from "@/lib/board/data";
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
import { saveBudget, startBudgetYear } from "../styrelse/actions";
import { DeleteEntry, NewEntry, ReceiptIcon } from "./entry-form";
import { buttonPrimary, buttonQuiet, LockPill } from "../styrelse/ui";

export const metadata: Metadata = { title: `Ekonomi – ${APP_NAME}` };

type Props = PageProps<"/klubb/[clubId]/ekonomi">;

const TONE_COLORS: Record<LineTone, string> = { good: "var(--scale-high)", behind: "var(--scale-mid)", bad: "var(--scale-low)" };
const KIND_LABELS: Record<BudgetKind, string> = { income: "Intäkter", expense: "Kostnader" };

// Ekonomi: the year's budget against what has come in and gone out, row by
// row. During the year, payments are added one at a time as entries ("Ny
// post", with a receipt if there is one); a row's outcome is what was typed
// in by hand plus its entries. The books stay in the club's own
// bookkeeping. Only the board and the Ekonom see it.
export default function FinancePage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<p className="text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Finance params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Finance({ params, searchParams }: Props) {
  const { clubId } = await params;
  const query = await searchParams;
  const { supabase } = await requireFinance(clubId);
  const today = new Date().toISOString().slice(0, 10);
  // Ekonomi follows the board's year, which may start in another month than January.
  const { current: thisYear, startMonth } = await loadBoardYear(clubId);
  const asked = Number(query.ar);
  const year = Number.isInteger(asked) && asked > 2000 && asked < 2100 ? asked : thisYear;
  const yearLabel = boardYearLabel(year, startMonth);
  const range = boardYearRange(year, startMonth);
  const [budget, people] = await Promise.all([loadBudget(supabase, clubId, year, today, startMonth), loadMemberNames(supabase, clubId)]);
  const editing = query.redigera === "1" && budget.lines.length > 0;
  const showEntries = !editing && query.vy === "poster" && budget.lines.length > 0;
  const entryLines = budget.lines.map(({ id, kind, name }) => ({ id, kind, name }));
  const onlyLine = showEntries ? budget.lines.find((l) => l.id === query.rad) : undefined;
  const expected = expectedShare(budget.actualThrough, startMonth);
  const totals = budgetTotals(budget.lines);
  const deviations = biggestDeviations(budget.lines, expected);
  const years = [...new Set([thisYear + 1, thisYear, ...budget.years])].sort((a, b) => b - a).slice(0, 4);
  const base = `/klubb/${clubId}/ekonomi`;
  const updatedBy = people.find((p) => p.userId === budget.updatedBy)?.name;
  const share = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)} %` : "–");

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-[1fr_1fr_1fr_1.3fr]">
        <Kpi value={kronor(totals.income)} label={`${t("board.finance.income", "intäkter")}, ${share(totals.income, totals.incomeBudget)} ${t("board.finance.ofBudget", "av budget")}`} />
        <Kpi value={kronor(totals.expense)} label={`${t("board.finance.expenses", "kostnader")}, ${share(totals.expense, totals.expenseBudget)} ${t("board.finance.ofBudget", "av budget")}`} />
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

      <section aria-label={`${t("board.tab.finance", "Ekonomi")} ${yearLabel}`} className="card flex-1 p-5 pt-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {budget.lines.length > 0 && !editing && (
              <nav aria-label={t("board.finance.view", "Visa")} className="mr-2 flex rounded-full bg-surface-muted p-1">
                {[
                  { key: "budget", label: t("board.finance.viewBudget", "Budget"), href: `${base}?ar=${year}`, current: !showEntries },
                  {
                    key: "poster",
                    label: `${t("board.finance.viewEntries", "Poster")} (${budget.entries.length})`,
                    href: `${base}?ar=${year}&vy=poster`,
                    current: showEntries,
                  },
                ].map((v) => (
                  <Link
                    key={v.key}
                    href={v.href}
                    aria-current={v.current ? "page" : undefined}
                    className={`inline-flex min-h-8 items-center rounded-full px-3.5 text-sm font-semibold ${v.current ? "bg-surface shadow-sm" : "text-muted hover:text-foreground"}`}
                  >
                    {v.label}
                  </Link>
                ))}
              </nav>
            )}
            <nav aria-label={t("board.finance.year", "År")} className="flex gap-2">
              {years.map((y) => (
                <Link
                  key={y}
                  href={`${base}?ar=${y}${showEntries ? "&vy=poster" : ""}`}
                  aria-current={y === year ? "page" : undefined}
                  className={`inline-flex min-h-9 items-center rounded-full border px-3.5 text-sm ${
                    y === year ? "border-primary bg-primary font-semibold text-on-primary" : "border-border bg-surface hover:bg-surface-muted"
                  }`}
                >
                  {boardYearLabel(y, startMonth)}
                </Link>
              ))}
            </nav>
            <LockPill>{t("board.financeOnly", "Bara styrelsen och ekonom")}</LockPill>
          </div>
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
                  <NewEntry clubId={clubId} year={year} lines={entryLines} range={range} />
                </span>
                <span className="sm:hidden">
                  <NewEntry clubId={clubId} year={year} lines={entryLines} range={range} floating />
                </span>
              </>
            )}
          </div>
        </div>

        {budget.lines.length === 0 ? (
          <div className="flex flex-col items-start gap-3 rounded-xl bg-surface-muted p-4 text-sm">
            <p className="max-w-prose">
              {budget.years.includes(year - 1)
                ? t("board.finance.startFromLast", "Ingen budget för {year} ännu. Börja med fjolårets rader och belopp och ändra det som är nytt.").replace("{year}", yearLabel)
                : t("board.finance.startTemplate", "Ingen budget för {year} ännu. Börja med de rader en förening brukar ha och ändra dem så de passar er.").replace("{year}", yearLabel)}
            </p>
            <form action={startBudgetYear.bind(null, clubId, year)}>
              <button className={buttonPrimary}>{t("board.finance.start", "Lägg upp budgeten")}</button>
            </form>
          </div>
        ) : editing ? (
          <EditForm clubId={clubId} year={year} lines={budget.lines} actualThrough={budget.storedThrough} cancel={`${base}?ar=${year}`} />
        ) : showEntries ? (
          <EntryList
            clubId={clubId}
            entries={onlyLine ? budget.entries.filter((e) => e.lineId === onlyLine.id) : budget.entries}
            lines={budget.lines}
            onlyLine={onlyLine}
            allHref={`${base}?ar=${year}&vy=poster`}
            people={people}
            today={today}
          />
        ) : (
          <div className="grid gap-7 lg:grid-cols-2">
            {(["income", "expense"] as const).map((kind) => (
              <LineTable
                key={kind}
                kind={kind}
                lines={budget.lines.filter((l) => l.kind === kind)}
                expected={expected}
                entriesHref={`${base}?ar=${year}&vy=poster&rad=`}
              />
            ))}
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

function LineTable({
  kind,
  lines,
  expected,
  entriesHref,
}: {
  kind: BudgetKind;
  lines: BudgetLine[];
  expected: number | null;
  /** Ends with "rad=": the row's id is added to show its entries. */
  entriesHref: string;
}) {
  const budget = lines.reduce((s, l) => s + l.budget, 0);
  const actual = lines.reduce((s, l) => s + (l.actual ?? 0), 0);
  const MAX = 1.15;
  const pos = (share: number) => `${(Math.min(share, MAX) / MAX) * 100}%`;
  return (
    <table className="w-full border-collapse text-sm">
      <thead>
        <tr className="text-xs text-muted">
          <th scope="col" className="px-2 pb-2 text-left font-medium">{KIND_LABELS[kind]}</th>
          <th scope="col" className="px-2 pb-2 text-right font-medium">{t("board.finance.budget", "Budget")}</th>
          <th scope="col" className="px-2 pb-2 text-right font-medium">{t("board.finance.actual", "Utfall")}</th>
          <th scope="col" className="w-[34%] px-2 pb-2"><span className="sr-only">{t("board.finance.bar", "Utfall mot budget")}</span></th>
          <th scope="col" className="px-2 pb-2 text-right font-medium"><span className="sr-only">%</span></th>
        </tr>
      </thead>
      <tbody>
        {lines.map((l) => {
          const tone = lineTone(l, expected);
          const share = l.actual !== null && l.budget > 0 ? l.actual / l.budget : null;
          return (
            <tr key={l.id} className="border-t border-border">
              <td className="px-2 py-3">
                {l.entryCount > 0 ? (
                  <Link href={`${entriesHref}${l.id}`} className="group inline-flex items-baseline gap-1.5 hover:text-primary-ink">
                    <span className="group-hover:underline">{l.name}</span>
                    <span className="text-xs text-muted">
                      {l.entryCount} {l.entryCount === 1 ? t("board.finance.entry", "post") : t("board.finance.entries", "poster")}
                    </span>
                  </Link>
                ) : (
                  l.name
                )}
              </td>
              <td className="num px-2 py-3 text-right whitespace-nowrap">{kronor(l.budget).replace(" kr", "")}</td>
              <td className="num px-2 py-3 text-right whitespace-nowrap">{l.actual === null ? "–" : kronor(l.actual).replace(" kr", "")}</td>
              <td className="px-2 py-3">
                <div className="relative h-2.5 rounded-full bg-surface-muted" aria-hidden="true">
                  {share !== null && tone && <div className="h-full rounded-full" style={{ width: pos(share), background: TONE_COLORS[tone] }} />}
                  {expected !== null && expected < 1 && <span className="absolute -top-0.5 -bottom-0.5 w-px bg-muted" style={{ left: pos(expected) }} />}
                  <span className="absolute -top-1 -bottom-1 w-0.5 rounded bg-foreground" style={{ left: pos(1) }} />
                </div>
              </td>
              <td className={`num px-2 py-3 text-right whitespace-nowrap ${tone === "bad" ? "text-danger" : ""}`}>{share === null ? "" : `${Math.round(share * 100)} %`}</td>
            </tr>
          );
        })}
        <tr className="border-t-[1.5px] border-muted/50 font-semibold">
          <td className="px-2 py-3">{kind === "income" ? t("board.finance.sumIncome", "Summa intäkter") : t("board.finance.sumExpense", "Summa kostnader")}</td>
          <td className="num px-2 py-3 text-right whitespace-nowrap">{kronor(budget).replace(" kr", "")}</td>
          <td className="num px-2 py-3 text-right whitespace-nowrap">{kronor(actual).replace(" kr", "")}</td>
          <td />
          <td className="num px-2 py-3 text-right whitespace-nowrap">{budget > 0 ? `${Math.round((actual / budget) * 100)} %` : ""}</td>
        </tr>
      </tbody>
    </table>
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
  return (
    <form action={saveBudget.bind(null, clubId, year)} className="flex flex-col gap-4">
      <label className="flex flex-wrap items-center gap-2 text-sm">
        {t("board.finance.throughField", "Utfallet gäller till och med")}
        <select name="actual_through" defaultValue={actualThrough ?? ""} className={`${input} w-auto`}>
          <option value="">–</option>
          {Array.from({ length: 12 }, (_, i) => (
            <option key={i} value={i + 1}>
              {monthName(i + 1)}
            </option>
          ))}
        </select>
      </label>
      <div className="grid gap-7 lg:grid-cols-2">
        {(["income", "expense"] as const).map((kind) => (
          <table key={kind} className="w-full border-collapse text-sm">
            <thead>
              <tr className="text-xs text-muted">
                <th scope="col" className="px-1 pb-2 text-left font-medium">{KIND_LABELS[kind]}</th>
                <th scope="col" className="w-32 px-1 pb-2 text-right font-medium">{t("board.finance.budget", "Budget")}</th>
                <th scope="col" className="w-32 px-1 pb-2 text-right font-medium">{t("board.finance.manual", "Utfall för hand")}</th>
                <th scope="col" className="w-10 px-1 pb-2 text-center font-medium"><span aria-hidden="true">×</span><span className="sr-only">{t("board.remove", "Ta bort")}</span></th>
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
                      <input name={`budget-${l.id}`} defaultValue={l.budget || ""} inputMode="numeric" aria-label={`${l.name}, ${t("board.finance.budget", "budget")}`} className={money} />
                    </td>
                    <td className="p-1">
                      <input name={`actual-${l.id}`} defaultValue={l.manual ?? ""} inputMode="numeric" aria-label={`${l.name}, ${t("board.finance.actual", "utfall")}`} className={money} />
                    </td>
                    <td className="p-1 text-center">
                      {l.entryCount > 0 ? (
                        <span title={t("board.finance.hasEntries", "Raden har poster. Ta bort dem först.")} className="text-xs text-muted">
                          {l.entryCount}
                          <span className="sr-only"> {t("board.finance.entries", "poster")}</span>
                        </span>
                      ) : (
                        <input type="checkbox" name={`remove-${l.id}`} aria-label={`${t("board.remove", "Ta bort")} ${l.name}`} className="size-4 accent-[var(--danger)]" />
                      )}
                    </td>
                  </tr>
                ))}
              {[0, 1].map((n) => (
                <tr key={`new-${n}`}>
                  <td className="p-1">
                    <input name={`new-${kind}-${n}-name`} maxLength={60} placeholder={t("board.finance.newRow", "Ny rad")} aria-label={t("board.finance.newRow", "Ny rad")} className={input} />
                  </td>
                  <td className="p-1">
                    <input name={`new-${kind}-${n}-budget`} inputMode="numeric" aria-label={`${t("board.finance.newRow", "Ny rad")}, ${t("board.finance.budget", "budget")}`} className={money} />
                  </td>
                  <td className="p-1">
                    <input name={`new-${kind}-${n}-actual`} inputMode="numeric" aria-label={`${t("board.finance.newRow", "Ny rad")}, ${t("board.finance.actual", "utfall")}`} className={money} />
                  </td>
                  <td />
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </div>
      {lines.some((l) => l.entryCount > 0) && (
        <p className="text-xs text-muted">
          {t("board.finance.manualHint", "Utfallet för en rad är det ni fyller i här plus radens poster. Lämna fältet tomt om allt finns som poster.")}
        </p>
      )}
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
        <p className="rounded-xl bg-surface-muted p-4 text-sm text-muted">
          {t("board.finance.noEntries", "Inga poster ännu. Tryck på Ny post när en sponsor betalar eller ni köper något, och lägg till kvittot.")}
        </p>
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
                <th scope="col" className="px-2 pb-2 text-left font-medium">{t("board.finance.date", "Datum")}</th>
                <th scope="col" className="px-2 pb-2 text-left font-medium">{t("board.finance.what", "Vad")}</th>
                <th scope="col" className="px-2 pb-2 text-left font-medium">{t("board.finance.row", "Rad")}</th>
                <th scope="col" className="px-2 pb-2 text-right font-medium">{t("board.finance.amount", "Belopp")}</th>
                <th scope="col" className="px-2 pb-2 text-center font-medium">{t("board.finance.receipt", "Kvitto")}</th>
                <th scope="col" className="w-10 px-1 pb-2"><span className="sr-only">{t("board.remove", "Ta bort")}</span></th>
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
                      {receiptLink(e) ?? <span className="text-muted" aria-label={t("board.finance.noReceipt", "Inget kvitto")}>–</span>}
                    </td>
                    <td className="px-1 py-2.5 text-center">
                      <DeleteEntry clubId={clubId} entryId={e.id} description={e.description} />
                    </td>
                  </tr>
                );
              })}
              <tr className="border-t-[1.5px] border-muted/50 font-semibold">
                <td className="px-2 py-2.5" colSpan={3}>{t("board.finance.sumEntries", "Summa poster")}</td>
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
