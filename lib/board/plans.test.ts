import { describe, expect, it } from "vitest";
import { cashByMonth, forecastLines } from "./finance";
import { describeEvery, type FinancePlan, paymentDate, planPayments, plannedByRow, planStatus, planTotal, splitTotal } from "./plans";

const plan = (over: Partial<FinancePlan> = {}): FinancePlan => ({
  id: "p1",
  kind: "income",
  lineName: "Sponsorer",
  description: "Byggfirman",
  sponsorId: null,
  everyUnit: "month",
  everyCount: 1,
  firstDate: "2026-01-31",
  amount: 1000,
  parts: null,
  times: null,
  endedOn: null,
  ...over,
});

describe("recurring payments", () => {
  it("steps months and years from the first day, shortening it in short months", () => {
    expect(paymentDate(plan(), 1)).toBe("2026-02-28");
    expect(paymentDate(plan(), 2)).toBe("2026-03-31");
    expect(paymentDate(plan({ everyCount: 3 }), 4)).toBe("2027-01-31");
    expect(paymentDate(plan({ everyUnit: "year", everyCount: 3, firstDate: "2024-02-29" }), 1)).toBe("2027-02-28");
    expect(paymentDate(plan({ everyUnit: "week", everyCount: 2, firstDate: "2026-12-28" }), 1)).toBe("2027-01-11");
    expect(paymentDate(plan({ everyUnit: "day", firstDate: "2026-12-31" }), 1)).toBe("2027-01-01");
  });

  it("lists the payments in a range, stopping at the plan's end", () => {
    expect(planPayments(plan({ times: 3 }), "2026-01-01", "2026-12-31").map((p) => p.date)).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);
    expect(planPayments(plan({ endedOn: "2026-04-15" }), "2026-03-01", "2026-12-31")).toHaveLength(1);
    expect(planPayments(plan(), "2026-01-01", "2026-12-31")).toHaveLength(12);
  });

  it("splits a total into parts and keeps each part's own amount", () => {
    expect(splitTotal(10000, 3)).toEqual([3333, 3333, 3334]);
    const parts = plan({ amount: null, parts: [5000, 2500, 2500], times: 3, everyCount: 3 });
    expect(planPayments(parts, "2026-01-01", "2027-12-31").map((p) => p.amount)).toEqual([5000, 2500, 2500]);
    expect(planTotal(parts)).toBe(10000);
    expect(planTotal(plan())).toBeNull();
    expect(planTotal(plan({ times: 4 }))).toBe(4000);
  });

  it("names the interval in Swedish", () => {
    expect(describeEvery("month", 1)).toBe("Varje månad");
    expect(describeEvery("week", 2)).toBe("Varannan vecka");
    expect(describeEvery("month", 3)).toBe("Var 3:e månad");
    expect(describeEvery("year", 2)).toBe("Vartannat år");
    expect(describeEvery("year", 3)).toBe("Vart 3:e år");
  });

  it("knows which payments are booked, due and next", () => {
    const p = plan({ times: 6 });
    const entries = [{ planId: "p1", planIndex: 0, amount: 1000 }];
    const status = planStatus(p, entries, "2026-03-05");
    expect(status.due.map((d) => d.index)).toEqual([1]);
    expect(status.next?.date).toBe("2026-03-31");
    expect(status.paid).toBe(1000);
    expect(status.total).toBe(6000);
  });

  it("counts payments still to come in the forecast and the cash", () => {
    const p = plan({ firstDate: "2026-01-15", times: 12 });
    const entries = [
      { id: "e1", lineId: "l1", date: "2026-01-15", amount: 1000, description: "", receiptType: null, createdBy: null, planId: "p1", planIndex: 0 },
    ];
    const planned = plannedByRow([p], entries, { from: "2026-01-01", to: "2026-12-31" });
    expect(planned.get("income|sponsorer")).toHaveLength(11);
    const line = { id: "l1", kind: "income" as const, name: "Sponsorer", budget: 5000, actual: 1000, position: 0, manual: null, entryCount: 1 };
    const [f] = forecastLines([line], 0.1, planned);
    expect(f.planned).toBe(11000);
    expect(f.forecast).toBe(12000);
    const months = cashByMonth(
      entries,
      [line],
      2026,
      1,
      0,
      "2026-01-20",
      planned.get("income|sponsorer")!.map((x) => ({ ...x, kind: "income" as const, description: "Byggfirman" })),
    );
    expect(months[0].projected).toBe(1000);
    expect(months[1].projected).toBe(2000);
    expect(months[11].projected).toBe(12000);
  });
});
