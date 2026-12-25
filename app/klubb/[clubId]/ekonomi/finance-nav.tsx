import Link from "next/link";
import { loadBoardYear, loadBudget, requireFinance } from "@/lib/board/data";
import { boardYearLabel, boardYearRange } from "@/lib/board/year";
import { t } from "@/lib/i18n";
import { LockPill } from "../styrelse/ui";

// Ekonomi's tabs (TJ, 2026-12-25): Översikt, Budget and Poster, plus Kassan,
// Sponsorer and Prognos, each going deeper into one part, with the year beside them.

export type FinanceTab = "oversikt" | "budget" | "poster" | "kassa" | "sponsorer" | "prognos";

/** The board year a page shows (?ar=2026, else the current one) and its budget. */
export async function loadFinanceYear(clubId: string, asked: string | string[] | undefined) {
  const { supabase, ...rest } = await requireFinance(clubId);
  const today = new Date().toISOString().slice(0, 10);
  const { current: thisYear, startMonth } = await loadBoardYear(clubId);
  const n = Number(asked);
  const year = Number.isInteger(n) && n > 2000 && n < 2100 ? n : thisYear;
  const budget = await loadBudget(supabase, clubId, year, today, startMonth);
  const years = [...new Set([thisYear + 1, thisYear, ...budget.years])].sort((a, b) => b - a).slice(0, 4);
  return {
    ...rest,
    supabase,
    today,
    thisYear,
    startMonth,
    year,
    yearLabel: boardYearLabel(year, startMonth),
    range: boardYearRange(year, startMonth),
    budget,
    years,
  };
}

export function financeHref(clubId: string, tab: FinanceTab, year: number) {
  const base = `/klubb/${clubId}/ekonomi`;
  if (tab === "oversikt") return `${base}?ar=${year}`;
  if (tab === "budget") return `${base}?ar=${year}&vy=budget`;
  if (tab === "poster") return `${base}?ar=${year}&vy=poster`;
  return `${base}/${tab}?ar=${year}`;
}

export function FinanceNav({
  clubId,
  year,
  years,
  startMonth,
  current,
  entryCount,
  hasBudget,
}: {
  clubId: string;
  year: number;
  years: number[];
  startMonth: number;
  current: FinanceTab;
  entryCount: number;
  hasBudget: boolean;
}) {
  const tabs: { key: FinanceTab; label: string }[] = [
    ...(hasBudget ? ([{ key: "oversikt", label: t("board.finance.viewOverview", "Översikt") }] as const) : []),
    { key: "budget", label: t("board.finance.viewBudget", "Budget") },
    ...(hasBudget
      ? ([
          { key: "poster", label: `${t("board.finance.viewEntries", "Poster")} (${entryCount})` },
          { key: "kassa", label: t("board.finance.viewCash", "Kassan") },
        ] as const)
      : []),
    { key: "sponsorer", label: t("board.finance.viewSponsors", "Sponsorer") },
    ...(hasBudget ? ([{ key: "prognos", label: t("board.finance.viewForecast", "Prognos") }] as const) : []),
  ];
  return (
    <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">
      <nav aria-label={t("board.finance.view", "Visa")} className="mr-2 flex max-w-full overflow-x-auto rounded-full bg-surface-muted p-1">
        {tabs.map((v) => (
          <Link
            key={v.key}
            href={financeHref(clubId, v.key, year)}
            aria-current={v.key === current ? "page" : undefined}
            className={`inline-flex min-h-8 shrink-0 items-center rounded-full px-3.5 text-sm font-semibold whitespace-nowrap ${
              v.key === current ? "bg-surface shadow-sm" : "text-muted hover:text-foreground"
            }`}
          >
            {v.label}
          </Link>
        ))}
      </nav>
      <nav aria-label={t("board.finance.year", "År")} className="flex gap-2">
        {years.map((y) => (
          <Link
            key={y}
            href={financeHref(clubId, current, y)}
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
  );
}
