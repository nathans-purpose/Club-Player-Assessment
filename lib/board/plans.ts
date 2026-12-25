// Recurring payments in Ekonomi (TJ, 2026-12-25): a payment that comes back
// every day, week, month or year, or every n of them, either with the same
// amount each time or as a total split into parts. The payments still to come
// are worked out here from the plan, so Prognos and Kassan can count on them.
// Pure, so it can be tested.

import type { BudgetKind, FinanceEntry } from "./model";

export type PlanUnit = "day" | "week" | "month" | "year";

export type FinancePlan = {
  id: string;
  kind: BudgetKind;
  lineName: string;
  description: string;
  sponsorId: string | null;
  everyUnit: PlanUnit;
  everyCount: number;
  firstDate: string;
  /** Same amount each time … */
  amount: number | null;
  /** … or a total in parts, one amount per payment. */
  parts: number[] | null;
  /** How many payments; null = until further notice. */
  times: number | null;
  endedOn: string | null;
};

export type PlanPayment = { index: number; date: string; amount: number };

const PLAN_UNITS: readonly PlanUnit[] = ["day", "week", "month", "year"];
export const isPlanUnit = (v: unknown): v is PlanUnit => PLAN_UNITS.includes(v as PlanUnit);

const pad = (n: number) => String(n).padStart(2, "0");

/** The date of payment number `index` (0 is the first). A month or year keeps the first day, or the month's last if it is shorter. */
export function paymentDate(plan: Pick<FinancePlan, "firstDate" | "everyUnit" | "everyCount">, index: number): string {
  const [y, m, d] = plan.firstDate.split("-").map(Number);
  const step = index * plan.everyCount;
  if (plan.everyUnit === "day" || plan.everyUnit === "week") {
    const t = new Date(Date.UTC(y, m - 1, d + step * (plan.everyUnit === "week" ? 7 : 1)));
    return t.toISOString().slice(0, 10);
  }
  const months = plan.everyUnit === "year" ? step * 12 : step;
  const total = m - 1 + months;
  const year = y + Math.floor(total / 12);
  const month = (total % 12) + 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${pad(month)}-${pad(Math.min(d, last))}`;
}

export const paymentAmount = (plan: Pick<FinancePlan, "amount" | "parts">, index: number) => plan.parts?.[index] ?? plan.amount ?? 0;

/** How many payments the plan has at most: its parts or times, or none to count (until further notice). */
export const planLength = (plan: Pick<FinancePlan, "parts" | "times">) => plan.parts?.length ?? plan.times ?? null;

/** The total of all payments, when there is an end to them. */
export function planTotal(plan: Pick<FinancePlan, "amount" | "parts" | "times">): number | null {
  if (plan.parts) return plan.parts.reduce((s, p) => s + p, 0);
  return plan.times && plan.amount ? plan.times * plan.amount : null;
}

/** The plan's payments dated from `from` to `to` (both included), at most `max` of them. */
export function planPayments(plan: FinancePlan, from: string, to: string, max = 400): PlanPayment[] {
  const length = planLength(plan);
  const out: PlanPayment[] = [];
  for (let index = 0; length === null || index < length; index++) {
    const date = paymentDate(plan, index);
    if (date > to || (plan.endedOn && date > plan.endedOn)) break;
    if (date >= from) out.push({ index, date, amount: paymentAmount(plan, index) });
    if (out.length >= max || index > 40_000) break;
  }
  return out;
}

/** A total split into n parts of whole kronor; what doesn't divide evenly goes on the last part. */
export function splitTotal(total: number, n: number): number[] {
  if (n < 1) return [];
  const part = Math.floor(total / n);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? total - part * (n - 1) : part));
}

/** "Varje månad", "Varannan vecka", "Var 3:e månad", "Vart 3:e år". */
export function describeEvery(unit: PlanUnit, count: number): string {
  const noun = { day: "dag", week: "vecka", month: "månad", year: "år" }[unit];
  if (count <= 1) return `Varje ${noun}`;
  if (count === 2) return unit === "year" ? "Vartannat år" : `Varannan ${noun}`;
  return `${unit === "year" ? "Vart" : "Var"} ${count}:e ${noun}`;
}

export type PlanStatus = {
  booked: Set<number>;
  /** Due on or before today and not booked yet. */
  due: PlanPayment[];
  /** The next payment after today that is not booked. */
  next: PlanPayment | null;
  /** All payments when the plan has an end, for showing its whole structure. */
  length: number | null;
  total: number | null;
  paid: number;
};

/** Where a plan stands: which payments are booked, which are due, which comes next. */
export function planStatus(plan: FinancePlan, entries: readonly Pick<FinanceEntry, "planId" | "planIndex" | "amount">[], today: string): PlanStatus {
  const own = entries.filter((e) => e.planId === plan.id && e.planIndex !== null && e.planIndex !== undefined);
  const booked = new Set(own.map((e) => e.planIndex as number));
  const due = planPayments(plan, plan.firstDate, today).filter((p) => !booked.has(p.index));
  const ahead = planPayments(plan, nextDay(today), "9999-12-31", 60).find((p) => !booked.has(p.index)) ?? null;
  return {
    booked,
    due,
    next: ahead,
    length: planLength(plan),
    total: planTotal(plan),
    paid: own.reduce((s, e) => s + e.amount, 0),
  };
}

function nextDay(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

export const planKey = (kind: BudgetKind, name: string) => `${kind}|${name.trim().toLowerCase()}`;

/**
 * What the plans still bring during a board year, per budget row (by kind and
 * name): every payment dated in the year that is not booked yet, the overdue
 * ones included, since the money is still expected.
 */
export function plannedByRow(
  plans: readonly FinancePlan[],
  entries: readonly Pick<FinanceEntry, "planId" | "planIndex" | "amount">[],
  range: { from: string; to: string },
): Map<string, PlanPayment[]> {
  const out = new Map<string, PlanPayment[]>();
  for (const plan of plans) {
    const booked = new Set(entries.filter((e) => e.planId === plan.id).map((e) => e.planIndex));
    const open = planPayments(plan, range.from, range.to).filter((p) => !booked.has(p.index));
    if (open.length === 0) continue;
    const key = planKey(plan.kind, plan.lineName);
    out.set(key, [...(out.get(key) ?? []), ...open]);
  }
  return out;
}

/** Every payment of the plans dated in the range that is not booked yet, for Kassan. */
export function openPayments(
  plans: readonly FinancePlan[],
  entries: readonly Pick<FinanceEntry, "planId" | "planIndex">[],
  range: { from: string; to: string },
): (PlanPayment & { planId: string; kind: BudgetKind; description: string })[] {
  return plans.flatMap((plan) => {
    const booked = new Set(entries.filter((e) => e.planId === plan.id).map((e) => e.planIndex));
    return planPayments(plan, range.from, range.to)
      .filter((p) => !booked.has(p.index))
      .map((p) => ({ ...p, planId: plan.id, kind: plan.kind, description: plan.description }));
  });
}
