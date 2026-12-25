// Styrelsens verksamhetsår: the board's own year, apart from the team's
// season. It starts in January unless the board picks another month, and is
// named by the calendar year it starts in ("2027", or "2026/27" from July).
// The database keeps which years have started
// (supabase/migrations/20270111000000_board_years.sql); these are the sums.

const pad = (n: number) => String(n).padStart(2, "0");
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** The board year an ISO date falls in. */
export function boardYearOf(iso: string, startMonth = 1): number {
  const y = Number(iso.slice(0, 4));
  const m = Number(iso.slice(5, 7));
  return m >= startMonth ? y : y - 1;
}

/** First and last day of a board year. */
export function boardYearRange(year: number, startMonth = 1): { from: string; to: string } {
  const endYear = startMonth === 1 ? year : year + 1;
  const endMonth = startMonth === 1 ? 12 : startMonth - 1;
  return { from: `${year}-${pad(startMonth)}-01`, to: `${endYear}-${pad(endMonth)}-${pad(lastDay(endYear, endMonth))}` };
}

/** "2027", or "2026/27" when the year starts after January. */
export function boardYearLabel(year: number, startMonth = 1): string {
  return startMonth === 1 ? String(year) : `${year}/${String(year + 1).slice(2)}`;
}

/** The calendar year and month of the n:th month (0-based) of a board year. */
export function monthOfYear(year: number, startMonth: number, index: number): { year: number; month: number } {
  const zero = startMonth - 1 + index;
  return { year: year + Math.floor(zero / 12), month: (zero % 12) + 1 };
}

/** The date of a month (and day, or the month's last day) inside a board year. */
export function dateInYear(year: number, startMonth: number, month: number, day: number | null): string {
  const y = month >= startMonth ? year : year + 1;
  return `${y}-${pad(month)}-${pad(Math.min(day ?? lastDay(y, month), lastDay(y, month)))}`;
}

/**
 * Which year the board should go through now, if any: the current one while
 * it started by itself and has not been gone through, otherwise the next one
 * from a month before it begins.
 */
export function yearToReview(
  today: string,
  startMonth: number,
  current: { year: number; reviewed: boolean } | null,
): number | null {
  if (!current) return null;
  if (!current.reviewed) return current.year;
  const next = current.year + 1;
  const { from } = boardYearRange(next, startMonth);
  const [y, m] = [Number(from.slice(0, 4)), Number(from.slice(5, 7))];
  const monthBefore = m === 1 ? `${y - 1}-12-01` : `${y}-${pad(m - 1)}-01`;
  return today >= monthBefore ? next : null;
}

const WEEKDAY = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();

/**
 * Meeting dates for a new year from how the board met in the last one: in
 * each month it met, the same weekday in the same week of the month (the
 * second Thursday, say), or the last such weekday when the month is short of one.
 */
export function suggestMeetings(previous: readonly string[], nextYear: number, startMonth = 1): string[] {
  const firstPerMonth = new Map<number, string>();
  for (const d of [...previous].sort()) {
    const m = Number(d.slice(5, 7));
    if (!firstPerMonth.has(m)) firstPerMonth.set(m, d);
  }
  const out: string[] = [];
  for (const [month, old] of firstPerMonth) {
    const weekday = WEEKDAY(old);
    const nth = Math.floor((Number(old.slice(8, 10)) - 1) / 7);
    const y = month >= startMonth ? nextYear : nextYear + 1;
    const first = `${y}-${pad(month)}-01`;
    const firstDay = 1 + ((weekday - WEEKDAY(first) + 7) % 7);
    let day = firstDay + nth * 7;
    while (day > lastDay(y, month)) day -= 7;
    out.push(`${y}-${pad(month)}-${pad(day)}`);
  }
  return out.sort();
}

export type GoalOutcome = "reached" | "partly" | "missed";
export const GOAL_OUTCOME_LABELS: Record<GoalOutcome, string> = { reached: "Nått", partly: "Delvis", missed: "Inte nått" };
export function isGoalOutcome(v: unknown): v is GoalOutcome {
  return typeof v === "string" && v in GOAL_OUTCOME_LABELS;
}

export type GoalNext = "keep" | "rewrite" | "end";
export const GOAL_NEXT_LABELS: Record<GoalNext, string> = { keep: "Behåll", rewrite: "Skriv om", end: "Avsluta" };
export function isGoalNext(v: unknown): v is GoalNext {
  return typeof v === "string" && v in GOAL_NEXT_LABELS;
}

export type DecisionChoice = "carry" | "done" | "drop";
export const DECISION_CHOICE_LABELS: Record<DecisionChoice, string> = { carry: "Följer med", done: "Klart", drop: "Läggs ner" };

export type BudgetStart = "same" | "rows" | "template";
export function isBudgetStart(v: unknown): v is BudgetStart {
  return v === "same" || v === "rows" || v === "template";
}

/**
 * The rows of last year's budget that follow into the new year, each with its
 * new budget (TJ, 2026-12-25): the board picks the kinds of income and costs
 * and keeps or changes each amount. The outcome never follows; it is built
 * from the new year's entries.
 */
export type BudgetCarry = { lineId: string; budget: number }[];

export function isBudgetCarry(v: unknown): v is BudgetCarry {
  return (
    Array.isArray(v) &&
    v.length <= 200 &&
    v.every(
      (r) =>
        r !== null &&
        typeof r === "object" &&
        typeof (r as { lineId: unknown }).lineId === "string" &&
        Number.isInteger((r as { budget: unknown }).budget) &&
        (r as { budget: number }).budget >= 0 &&
        (r as { budget: number }).budget <= 1_000_000_000,
    )
  );
}

/** "+12 %", "−5 %" or "" when unchanged or there was nothing before. */
export function budgetChange(before: number, after: number): string {
  if (before <= 0 || before === after) return "";
  const p = Math.round(((after - before) / before) * 100);
  return p === 0 ? "" : `${p > 0 ? "+" : "−"}${Math.abs(p)} %`;
}
