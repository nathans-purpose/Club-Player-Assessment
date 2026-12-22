import { describe, expect, it } from "vitest";
import {
  addMonths,
  confirmWindow,
  formatSeasonDate,
  makeDate,
  monthChoices,
  parseCalendarInput,
  periodForMonth,
  seasonStatus,
  seasonStatusLine,
  suggestPeriods,
  suggestedSeasonLabel,
  timeline,
  weekLabel,
  type SeasonDate,
} from "./calendar";

const dates: SeasonDate[] = [
  { kind: "preseason_start", date: "2027-01-01", exact: false, note: null },
  { kind: "cup_match", date: "2027-02-14", exact: true, note: "Mot Norrby" },
  { kind: "league_start", date: "2027-04-11", exact: true, note: null },
];

describe("months and dates", () => {
  it("adds months across years", () => {
    expect(addMonths("2026-11", 3)).toBe("2027-02");
    expect(addMonths("2027-01", -1)).toBe("2026-12");
  });
  it("a month alone is the 1st and not exact; a day past the month's end is clamped", () => {
    expect(makeDate("2027-04", null)).toEqual({ date: "2027-04-01", exact: false });
    expect(makeDate("2027-02", 31)).toEqual({ date: "2027-02-28", exact: true });
  });
  it("writes dates the Swedish way", () => {
    expect(formatSeasonDate(dates[0])).toBe("januari 2027");
    expect(formatSeasonDate(dates[2])).toBe("11 april 2027");
  });
  it("offers a year back and ahead, and keeps saved months", () => {
    const months = monthChoices("2026-12-22", ["2020-03"]);
    expect(months[0]).toBe("2020-03");
    expect(months).toContain("2025-12");
    expect(months).toContain("2028-06");
  });
  it("suggests next year's season from October", () => {
    expect(suggestedSeasonLabel("2026-12-22")).toBe("2027");
    expect(suggestedSeasonLabel("2026-03-01")).toBe("2026");
  });
});

describe("where in the season we are", () => {
  it("before, during preseason and in the league", () => {
    expect(seasonStatus({ dates }, "2026-12-22").phase).toBe("before");
    expect(seasonStatus({ dates }, "2027-01-15").phase).toBe("preseason");
    expect(seasonStatus({ dates }, "2027-04-11").phase).toBe("league");
    expect(seasonStatus({ dates: [] }, "2027-04-11").phase).toBe("unknown");
  });
  it("names the next date", () => {
    expect(seasonStatusLine({ dates }, "2027-03-22")).toBe("Försäsong · serien börjar om 20 dagar");
    expect(seasonStatusLine({ dates }, "2026-12-22")).toBe("Försäsongen börjar i januari");
    expect(seasonStatusLine({ dates: [] }, "2026-12-22")).toBeNull();
  });
});

describe("training", () => {
  it("suggests a preseason and a season period from the dates", () => {
    expect(suggestPeriods(dates)).toEqual([
      { name: "Försäsong", fromMonth: "2027-01", toMonth: "2027-03", weekdays: [1, 2, 4, 5], perWeek: null },
      { name: "Säsong", fromMonth: "2027-04", toMonth: "2027-10", weekdays: [2, 4], perWeek: null },
    ]);
  });
  it("finds the period for a month, falling back to the whole year", () => {
    const periods = [...suggestPeriods(dates), { name: "Hela året", fromMonth: null, toMonth: null, weekdays: [3], perWeek: null }];
    expect(periodForMonth(periods, "2027-02")?.name).toBe("Försäsong");
    expect(periodForMonth(periods, "2027-12")?.name).toBe("Hela året");
  });
  it("labels the week", () => {
    expect(weekLabel({ weekdays: [5, 1, 2, 4], perWeek: null })).toBe("Mån, Tis, Tors, Fre");
    expect(weekLabel({ weekdays: [], perWeek: 3 })).toBe("3 gånger i veckan");
  });
});

describe("confirming the squad", () => {
  it("opens the chosen number of days before the league starts and stays open a month after", () => {
    const cal = { dates, confirmDays: 21 };
    expect(confirmWindow(cal, "2027-03-20")?.open).toBe(false);
    expect(confirmWindow(cal, "2027-03-21")).toMatchObject({ open: true, deadline: "2027-04-11", daysLeft: 21 });
    expect(confirmWindow(cal, "2027-05-20")?.open).toBe(false);
    expect(confirmWindow({ dates: [], confirmDays: 21 }, "2027-03-21")).toBeNull();
  });
});

describe("the timeline", () => {
  it("places the phases and marks between the first and last month", () => {
    const t = timeline(dates, "2027-02-01")!;
    expect(t.months[0]).toBe("2027-01");
    expect(t.months.at(-1)).toBe("2027-10");
    expect(t.segments.map((s) => s.kind)).toEqual(["preseason", "league"]);
    expect(t.today).toBeGreaterThan(0);
    expect(timeline([], "2027-02-01")).toBeNull();
  });
});

describe("the form", () => {
  const base = {
    label: "2027",
    hasCup: true,
    confirmDays: 21,
    dates: [
      { kind: "preseason_start", month: "2027-01", day: null, note: null },
      { kind: "league_start", month: "2027-04", day: 11, note: null },
      { kind: "cup_match", month: "2027-02", day: 14, note: "Mot Norrby" },
    ],
    periods: [{ name: "Hela året", fromMonth: null, toMonth: null, weekdays: [2, 4, 2], perWeek: 5 }],
  };
  it("turns the form into rows", () => {
    const r = parseCalendarInput(base);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.dates.map((d) => d.date)).toEqual(["2027-01-01", "2027-04-11", "2027-02-14"]);
    expect(r.periods[0]).toMatchObject({ weekdays: [2, 4], perWeek: null });
  });
  it("drops cup dates when there is no cup", () => {
    const r = parseCalendarInput({ ...base, hasCup: false });
    expect(r.ok && r.dates.map((d) => d.kind)).toEqual(["preseason_start", "league_start"]);
  });
  it("refuses a preseason after the league start and a period that ends before it starts", () => {
    expect(parseCalendarInput({ ...base, dates: [{ kind: "preseason_start", month: "2027-05", day: null, note: null }, base.dates[1]] }).ok).toBe(false);
    expect(
      parseCalendarInput({ ...base, periods: [{ name: "Vår", fromMonth: "2027-05", toMonth: "2027-02", weekdays: [], perWeek: null }] }),
    ).toMatchObject({ ok: false, message: expect.stringContaining("Vår") });
  });
});
