import { describe, expect, it } from "vitest";
import { cashByMonth, forecastLines, forecastTotals, sponsorYear, yearElapsed } from "./finance";
import type { BudgetLine, FinanceEntry } from "./model";

const line = (id: string, kind: "income" | "expense", budget: number, actual: number | null): BudgetLine => ({
  id,
  kind,
  name: id,
  budget,
  actual,
  manual: null,
  entryCount: 0,
  position: 1,
});
const entry = (lineId: string, date: string, amount: number, sponsorId: string | null = null): FinanceEntry => ({
  id: `${lineId}-${date}`,
  lineId,
  date,
  amount,
  description: "x",
  receiptType: null,
  createdBy: null,
  sponsorId,
});

describe("cashByMonth", () => {
  const lines = [line("in", "income", 0, null), line("out", "expense", 0, null)];
  it("adds the months up from the opening balance and leaves future months empty", () => {
    const months = cashByMonth(
      [entry("in", "2026-01-10", 1000), entry("out", "2026-01-20", 300), entry("out", "2026-03-02", 200)],
      lines,
      2026,
      1,
      5000,
      "2026-03-15",
    );
    expect(months.slice(0, 4).map((m) => m.balance)).toEqual([5700, 5700, 5500, null]);
    expect(months[0]).toMatchObject({ income: 1000, expense: 300 });
  });
  it("follows a year that starts in July", () => {
    const months = cashByMonth([entry("in", "2027-02-01", 100)], lines, 2026, 7, null, "2027-06-30");
    expect(months[0]).toMatchObject({ year: 2026, month: 7 });
    expect(months[7]).toMatchObject({ year: 2027, month: 2, income: 100, balance: 100 });
  });
});

describe("forecast", () => {
  it("keeps the budget for what is still to come, and what is already past it", () => {
    const [fees, kit] = forecastLines([line("fees", "income", 100, 40), line("kit", "expense", 50, 70)], 0.5);
    expect(fees).toMatchObject({ forecast: 100, pace: 80 });
    expect(kit).toMatchObject({ forecast: 70, pace: 140 });
    expect(forecastTotals([fees, kit]).result).toMatchObject({ budget: 50, forecast: 30, pace: -60 });
  });
  it("is the outcome once the year is over", () => {
    expect(forecastLines([line("fees", "income", 100, 40)], 1)[0]).toMatchObject({ forecast: 40, pace: 40 });
  });
  it("measures the year gone by", () => {
    expect(yearElapsed(2026, 1, "2025-12-31")).toBe(0);
    expect(yearElapsed(2026, 1, "2026-12-31")).toBe(1);
    expect(yearElapsed(2026, 1, "2026-07-02")).toBeCloseTo(0.5, 1);
  });
});

describe("sponsorYear", () => {
  const sponsor = { id: "s", yearlyAmount: 30000, startsOn: "2025-01-01", endsOn: "2027-02-28" };
  it("counts what the sponsor has paid against the year's agreement", () => {
    const y = sponsorYear(sponsor, [entry("in", "2026-03-01", 10000, "s"), entry("in", "2026-04-01", 500, "other")], 2026, 1, "2026-06-01");
    expect(y).toMatchObject({ agreed: 30000, paid: 10000, left: 20000, status: "partly", endsSoon: true });
  });
  it("is outside the year when the agreement doesn't run then", () => {
    expect(sponsorYear({ ...sponsor, endsOn: "2025-12-31" }, [], 2026, 1, "2026-06-01")).toMatchObject({ agreed: 0, status: "outside" });
  });
});
