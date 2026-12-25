// Ekonomi's Kassan, Sponsorer and Prognos (TJ, 2026-12-25): sums from the
// year's budget rows and entries. Pure, so they can be tested.

import type { BudgetKind, BudgetLine, FinanceEntry } from "./model";
import { type PlanPayment, planKey } from "./plans";
import { boardYearRange, monthOfYear } from "./year";

const pad = (n: number) => String(n).padStart(2, "0");

export type CashMonth = {
  /** 0-based position in the board year. */
  index: number;
  year: number;
  month: number;
  income: number;
  expense: number;
  /** What was in the bank at the end of the month; null for months still to come. */
  balance: number | null;
  entries: FinanceEntry[];
  /** Recurring payments still to come that fall in the month (overdue ones count in this month). */
  planned: PlannedPayment[];
  /** The balance at the month's end if the planned payments come: from this month on, otherwise null. */
  projected: number | null;
};

export type PlannedPayment = { date: string; amount: number; kind: BudgetKind; description: string };

/**
 * The year month by month: what came in, what went out and the balance after
 * each month, from the opening balance (or zero) and the entries. Months after
 * today have no balance yet.
 */
export function cashByMonth(
  entries: readonly FinanceEntry[],
  lines: readonly Pick<BudgetLine, "id" | "kind">[],
  year: number,
  startMonth: number,
  opening: number | null,
  today: string,
  planned: readonly PlannedPayment[] = [],
): CashMonth[] {
  const kindOf = new Map(lines.map((l) => [l.id, l.kind]));
  let balance = opening ?? 0;
  const thisMonth = today.slice(0, 7);
  let projected: number | null = null;
  return Array.from({ length: 12 }, (_, index) => {
    const { year: y, month } = monthOfYear(year, startMonth, index);
    const key = `${y}-${pad(month)}`;
    const own = entries.filter((e) => e.date.startsWith(key)).sort((a, b) => a.date.localeCompare(b.date));
    const sum = (kind: BudgetKind) => own.filter((e) => kindOf.get(e.lineId) === kind).reduce((s, e) => s + e.amount, 0);
    const income = sum("income");
    const expense = sum("expense");
    balance += income - expense;
    const started = `${key}-01` <= today;
    const coming = key < thisMonth ? [] : planned.filter((p) => (key === thisMonth ? p.date.slice(0, 7) <= key : p.date.startsWith(key)));
    if (key >= thisMonth) {
      // From this month on: the balance so far, then each month's entries (if any are dated ahead) and planned payments.
      const plannedNet = coming.reduce((s, p) => s + (p.kind === "income" ? p.amount : -p.amount), 0);
      projected = (projected === null ? balance : projected + income - expense) + plannedNet;
    }
    return {
      index,
      year: y,
      month,
      income,
      expense,
      balance: started ? balance : null,
      entries: own,
      planned: coming.sort((a, b) => a.date.localeCompare(b.date)),
      projected: key >= thisMonth ? projected : null,
    };
  });
}

/** How much of the board year has gone by on a date: 0 before it, 1 after it. */
export function yearElapsed(year: number, startMonth: number, today: string): number {
  const { from, to } = boardYearRange(year, startMonth);
  if (today < from) return 0;
  if (today > to) return 1;
  const day = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
  return (day(today) - day(from) + 86_400_000) / (day(to) - day(from) + 86_400_000);
}

export type ForecastLine = BudgetLine & {
  /** The year's end if the rest goes as budgeted: what is in, or the budget if more is still to come. */
  forecast: number;
  /** The year's end if the pace so far holds. */
  pace: number;
  /** Recurring payments still to come this year (lib/board/plans.ts). */
  planned: number;
  upcoming: PlanPayment[];
};

/**
 * Where each row lands at the end of the year. The main forecast assumes the
 * rest of the year goes as budgeted, because a club's money comes in lumps
 * (fees in spring, a sponsor once): a row is at least its budget, more if it
 * is already past it. Recurring payments still to come count as known money
 * (TJ, 2026-12-25): a row is at least what is in plus what is planned. The
 * pace is the other view: so far, stretched to a year.
 */
export function forecastLines(lines: readonly BudgetLine[], elapsed: number, planned: ReadonlyMap<string, PlanPayment[]> = new Map()): ForecastLine[] {
  return lines.map((l) => {
    const actual = l.actual ?? 0;
    const upcoming = elapsed >= 1 ? [] : (planned.get(planKey(l.kind, l.name)) ?? []);
    const plan = upcoming.reduce((s, p) => s + p.amount, 0);
    return {
      ...l,
      forecast: elapsed >= 1 ? actual : Math.max(actual + plan, l.budget),
      pace: elapsed <= 0 ? l.budget : elapsed >= 1 ? actual : Math.round(actual / elapsed),
      planned: plan,
      upcoming,
    };
  });
}

export function forecastTotals(lines: readonly ForecastLine[]) {
  const sum = (kind: BudgetKind, f: (l: ForecastLine) => number) => lines.filter((l) => l.kind === kind).reduce((s, l) => s + f(l), 0);
  const income = {
    budget: sum("income", (l) => l.budget),
    actual: sum("income", (l) => l.actual ?? 0),
    forecast: sum("income", (l) => l.forecast),
    pace: sum("income", (l) => l.pace),
    planned: sum("income", (l) => l.planned),
  };
  const expense = {
    budget: sum("expense", (l) => l.budget),
    actual: sum("expense", (l) => l.actual ?? 0),
    forecast: sum("expense", (l) => l.forecast),
    pace: sum("expense", (l) => l.pace),
    planned: sum("expense", (l) => l.planned),
  };
  return {
    income,
    expense,
    result: {
      budget: income.budget - expense.budget,
      actual: income.actual - expense.actual,
      forecast: income.forecast - expense.forecast,
      pace: income.pace - expense.pace,
      /** What is in plus what the recurring payments still bring. */
      known: income.actual + income.planned - expense.actual - expense.planned,
    },
  };
}

export type SponsorStatus = "paid" | "partly" | "unpaid" | "outside";

export type SponsorYear = {
  /** Agreed for this year: the yearly amount when the agreement runs during the year. */
  agreed: number;
  paid: number;
  left: number;
  status: SponsorStatus;
  /** The agreement ends during the year or within three months after it, and needs renewing. */
  endsSoon: boolean;
};

/** A sponsor's year: what was agreed, what has come in and what is left to come. */
export function sponsorYear(
  sponsor: { id: string; yearlyAmount: number; startsOn: string | null; endsOn: string | null },
  entries: readonly FinanceEntry[],
  year: number,
  startMonth: number,
  today: string,
): SponsorYear {
  const { from, to } = boardYearRange(year, startMonth);
  const runs = (!sponsor.startsOn || sponsor.startsOn <= to) && (!sponsor.endsOn || sponsor.endsOn >= from);
  const paid = entries.filter((e) => e.sponsorId === sponsor.id).reduce((s, e) => s + e.amount, 0);
  const agreed = runs ? sponsor.yearlyAmount : 0;
  const left = Math.max(0, agreed - paid);
  const status: SponsorStatus = !runs && paid === 0 ? "outside" : agreed > 0 && left === 0 ? "paid" : paid > 0 ? "partly" : "unpaid";
  const horizon = (() => {
    const d = new Date(`${today > to ? today : to}T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + 3);
    return d.toISOString().slice(0, 10);
  })();
  const endsSoon = runs && !!sponsor.endsOn && sponsor.endsOn >= today && sponsor.endsOn <= horizon;
  return { agreed, paid, left, status, endsSoon };
}
