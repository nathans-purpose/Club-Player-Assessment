import { describe, expect, it } from "vitest";
import {
  biggestDeviations,
  budgetTotals,
  type BudgetLine,
  decisionCounts,
  FINANCE_OTHER_COLOR,
  FINANCE_PART_COLORS,
  financeParts,
  type Decision,
  filterDecisions,
  kronor,
  lineTone,
  expectedShare,
  impliedThrough,
  shownStatus,
  wheelEntries,
  yearEntries,
} from "./model";

const today = "2026-12-23";
const decision = (over: Partial<Decision>): Decision => ({
  id: over.id ?? "d",
  meetingId: null,
  agendaItemId: null,
  text: "Beslut",
  ownerId: null,
  dueOn: null,
  status: "not_started",
  doneOn: null,
  linkedTo: null,
  boardOnly: false,
  createdAt: "2026-10-01T00:00:00Z",
  year: 2026,
  carriedFrom: null,
  dropped: false,
  ...over,
});

describe("decisions", () => {
  const list = [
    decision({ id: "late", dueOn: "2026-12-15", ownerId: "anna" }),
    decision({ id: "soon", dueOn: "2027-01-14", status: "in_progress", ownerId: "me" }),
    decision({ id: "nodate", ownerId: "me" }),
    decision({ id: "done", status: "done", doneOn: "2026-11-02", dueOn: "2026-10-01" }),
    decision({ id: "old", status: "done", doneOn: "2025-12-01" }),
  ];

  it("counts open, mine, late and done this year, late ones only once", () => {
    expect(decisionCounts(list, "me", today)).toEqual({
      open: 3,
      mine: 2,
      late: 1,
      done: 2,
      notStarted: 1,
      inProgress: 1,
      doneThisYear: 1,
    });
  });

  it("filters and sorts: open by date with no date last, done newest first", () => {
    expect(filterDecisions(list, "open", "me", today).map((d) => d.id)).toEqual(["late", "soon", "nodate"]);
    expect(filterDecisions(list, "mine", "me", today).map((d) => d.id)).toEqual(["soon", "nodate"]);
    expect(filterDecisions(list, "late", "me", today).map((d) => d.id)).toEqual(["late"]);
    expect(filterDecisions(list, "done", "me", today).map((d) => d.id)).toEqual(["done", "old"]);
  });

  it("shows a decision past its date as late, but never a done one", () => {
    expect(shownStatus(list[0], today)).toBe("late");
    expect(shownStatus(list[3], today)).toBe("done");
  });
});

describe("year wheel", () => {
  it("puts each item at its next date within a year, with meetings and season dates", () => {
    const entries = wheelEntries(
      {
        items: [
          { id: "agm", title: "Årsmöte", month: 3, day: null, kind: "board", note: null },
          { id: "lok", title: "LOK-stöd", month: 8, day: 25, kind: "finance", note: null },
          { id: "dec", title: "Julavslutning", month: 12, day: 20, kind: "board", note: null },
        ],
        meetings: [
          { id: "m1", title: "Styrelsemöte", heldOn: "2027-01-14" },
          { id: "m0", title: "Styrelsemöte", heldOn: "2026-12-10" },
        ],
        seasonDates: [{ key: "league_start", title: "Seriestart", date: "2027-04-11", exact: true }],
      },
      today,
    );
    expect(entries.map((e) => [e.title, e.date])).toEqual([
      ["Styrelsemöte", "2027-01-14"],
      ["Årsmöte", "2027-03-31"],
      ["Seriestart", "2027-04-11"],
      ["LOK-stöd", "2027-08-25"],
      ["Julavslutning", "2027-12-20"],
    ]);
  });
});

describe("finances", () => {
  const line = (over: Partial<BudgetLine>): BudgetLine => ({ id: "l", kind: "income", name: "Rad", budget: 100_000, actual: null, manual: null, entryCount: 0, position: 0, ...over });

  it("judges income against where it should be by now, and costs against the year's budget", () => {
    const expected = 11 / 12;
    expect(lineTone(line({ actual: 96_000 }), expected)).toBe("good");
    expect(lineTone(line({ actual: 80_000 }), expected)).toBe("behind");
    expect(lineTone(line({ actual: 70_000 }), expected)).toBe("bad");
    expect(lineTone(line({ kind: "expense", actual: 99_000 }), expected)).toBe("good");
    expect(lineTone(line({ kind: "expense", actual: 108_000 }), expected)).toBe("bad");
    expect(lineTone(line({ actual: null }), expected)).toBeNull();
  });

  it("sums the year and finds the rows furthest from plan", () => {
    const lines = [
      line({ id: "spons", name: "Sponsorer", budget: 150_000, actual: 120_000 }),
      line({ id: "kiosk", name: "Kiosk", budget: 60_000, actual: 71_300 }),
      line({ id: "resor", kind: "expense", name: "Resor", budget: 70_000, actual: 82_500 }),
      line({ id: "plan", kind: "expense", name: "Planhyra", budget: 160_000, actual: 158_400 }),
    ];
    expect(budgetTotals(lines)).toMatchObject({ income: 191_300, expense: 240_900, result: -49_600, resultBudget: -20_000 });
    expect(biggestDeviations(lines, 11 / 12).map((d) => [d.name, d.diff, d.good])).toEqual([
      ["Sponsorer", -17_500, false],
      ["Kiosk", 16_300, true],
      ["Resor", 12_500, false],
    ]);
  });

  it("splits a bar into coloured parts by share, folding small rows into Övrigt", () => {
    const costs = [10, 50, 40, 30, 20, 5, 4].map((budget, i) =>
      line({ id: `c${i}`, kind: "expense", name: `Kostnad ${i}`, position: i, budget: budget * 1000, actual: i === 2 ? null : budget * 500 }),
    );
    const parts = financeParts([...costs, line({ id: "in", actual: 1 })], "expense");
    // The five largest budgets keep a colour in row order; the row with nothing in yet is not drawn but keeps its colour.
    expect(parts.map((p) => [p.name, p.color])).toEqual([
      ["Kostnad 0", FINANCE_PART_COLORS[0]],
      ["Kostnad 1", FINANCE_PART_COLORS[1]],
      ["Kostnad 3", FINANCE_PART_COLORS[3]],
      ["Kostnad 4", FINANCE_PART_COLORS[4]],
      ["Övrigt", FINANCE_OTHER_COLOR],
    ]);
    const total = (10 + 50 + 30 + 20 + 5 + 4) * 500;
    expect(parts[1].ofTotal).toBeCloseTo(25_000 / total);
    expect(parts.reduce((s, p) => s + p.ofTotal, 0)).toBeCloseTo(1);
    expect(parts[4]).toMatchObject({ actual: 4_500, rows: [{ name: "Kostnad 5" }, { name: "Kostnad 6" }] });
    expect(financeParts([], "income")).toEqual([]);
  });

  it("writes kronor the Swedish way", () => {
    expect(kronor(165_400, { sign: true })).toBe("+165\u202f400 kr");
    expect(kronor(-3_000)).toBe("−3\u202f000 kr");
  });
});

describe("board years", () => {
  it("leaves dropped decisions out of the open ones", () => {
    const list = [decision({ id: "a" }), decision({ id: "b", dropped: true, dueOn: "2026-01-01" })];
    expect(filterDecisions(list, "open", "me", today).map((d) => d.id)).toEqual(["a"]);
    expect(filterDecisions(list, "late", "me", today)).toEqual([]);
    expect(shownStatus(list[1], today)).toBe("dropped");
  });

  it("counts how far into a year starting in July the figures run", () => {
    expect(expectedShare(12)).toBe(1);
    expect(expectedShare(11, 7)).toBeCloseTo(5 / 12);
    expect(expectedShare(6, 7)).toBe(1);
    expect(impliedThrough(2026, "2027-03-10", true, 7)).toBe(3);
    expect(impliedThrough(2025, "2027-03-10", true, 7)).toBe(6);
  });

  it("places an earlier year's wheel on that year's dates", () => {
    const entries = yearEntries(
      [{ id: "i", title: "Årsmöte", month: 3, day: null, kind: "board", note: null }],
      [
        { id: "m", title: "Styrelsemöte", heldOn: "2026-02-12" },
        { id: "x", title: "Nästa år", heldOn: "2027-02-11" },
      ],
      { from: "2026-01-01", to: "2026-12-31" },
    );
    expect(entries.map((e) => [e.title, e.date])).toEqual([
      ["Styrelsemöte", "2026-02-12"],
      ["Årsmöte", "2026-03-31"],
    ]);
  });
});

describe("reminder before a meeting", () => {
  it("shows from the chosen minutes before until two hours after the start", async () => {
    const { reminderWindow } = await import("./model");
    const w = reminderWindow("2027-02-10", "19:00", 15)!;
    expect(w.start).toEqual(new Date(2027, 1, 10, 19, 0));
    expect(w.from).toEqual(new Date(2027, 1, 10, 18, 45));
    expect(w.to).toEqual(new Date(2027, 1, 10, 21, 0));
    expect(reminderWindow("2027-02-10", "19:00", 1440)!.from).toEqual(new Date(2027, 1, 9, 19, 0));
    expect(reminderWindow("2027-02-10", null, 15)).toBeNull();
    expect(reminderWindow("2027-02-10", "19:00", null)).toBeNull();
  });
});
