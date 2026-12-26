import { describe, expect, it } from "vitest";
import { buildCalendar, type CalendarShow } from "@/lib/home/calendar";
import { isoWeek, monthWeeks, parseDay, parseMonth, shiftMonth } from "./month";

describe("monthWeeks", () => {
  it("puts the 1st in the top row and runs to the month's last day", () => {
    // March 2027 starts on a Monday and ends on a Wednesday: five weeks.
    const march = monthWeeks("2027-03");
    expect(march).toHaveLength(5);
    expect(march[0].dates[0]).toBe("2027-03-01");
    expect(march[4].dates).toContain("2027-03-31");
    expect(march[4].dates[6]).toBe("2027-04-04");
  });
  it("shows six weeks when the month touches six", () => {
    // May 2027 starts on a Saturday and ends on a Monday.
    const may = monthWeeks("2027-05");
    expect(may).toHaveLength(6);
    expect(may[0].dates[0]).toBe("2027-04-26");
    expect(may[0].dates[5]).toBe("2027-05-01");
  });
  it("counts ISO weeks", () => {
    expect(isoWeek("2027-01-01")).toBe(53);
    expect(isoWeek("2027-01-04")).toBe(1);
    expect(monthWeeks("2027-03")[0].number).toBe(9);
  });
  it("reads months and days from the address", () => {
    expect(parseMonth("2027-03")).toBe("2027-03");
    expect(parseMonth("2027-13")).toBeNull();
    expect(parseDay("2027-02-30")).toBeNull();
    expect(parseDay("2027-02-28")).toBe("2027-02-28");
    expect(shiftMonth("2027-12", 1)).toBe("2028-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
  });
});

describe("buildCalendar in Kalender", () => {
  const show: CalendarShow = { matches: true, training: true, board: false, squad: false, seasonPage: false };
  const dates = monthWeeks("2027-04").flatMap((w) => w.dates);
  const season = {
    confirmDays: 7,
    dates: [],
    periods: [{ name: "Säsong", fromMonth: null, toMonth: null, weekdays: [2, 4], perWeek: null }],
  };
  const entry = {
    kind: "training" as const,
    title: "Träning",
    startsAt: "19:00:00",
    endsAt: "20:30:00",
    place: "Konstgräset",
    note: null,
    audience: "team" as const,
    mine: true,
    cancelled: false,
  };

  it("lets a changed training stand in for the planned one, and shows a cancelled one struck through", () => {
    const days = buildCalendar({
      today: "2027-04-01",
      show,
      season,
      dates,
      entries: [
        // Tuesday 6 April moved to Wednesday 7 April.
        { ...entry, id: "e1", onDate: "2027-04-07", plannedOn: "2027-04-06" },
        // Thursday 8 April cancelled.
        { ...entry, id: "e2", onDate: "2027-04-08", plannedOn: "2027-04-08", cancelled: true },
        { ...entry, id: "e3", kind: "reminder", title: "Beställ matchställ", audience: "me", onDate: "2027-04-09", plannedOn: null, startsAt: null, endsAt: null, place: null },
      ],
    });
    const on = (d: string) => days.find((x) => x.date === d)!.events;
    expect(on("2027-04-06")).toEqual([]);
    expect(on("2027-04-07")[0]).toMatchObject({ kind: "training", time: "19:00", place: "Konstgräset" });
    expect(on("2027-04-08")).toHaveLength(1);
    expect(on("2027-04-08")[0]).toMatchObject({ cancelled: true, title: "Inställd: Träning" });
    expect(on("2027-04-13")[0]).toMatchObject({ planned: true, edit: { type: "planned", date: "2027-04-13" } });
    expect(on("2027-04-09")[0]).toMatchObject({ kind: "own", title: "Beställ matchställ" });
  });

  it("gives matches their kind, kick-off and place, and keeps training off match days", () => {
    const days = buildCalendar({
      today: "2027-04-01",
      show,
      season,
      dates,
      matches: [
        { id: "m1", playedOn: "2027-04-15", opponent: "Brage", venue: "away", goalsFor: null, goalsAgainst: null, kind: "friendly", startsAt: "18:00:00", place: "Domnarvsvallen", comment: null, movedFrom: null },
      ],
    });
    const thursday = days.find((x) => x.date === "2027-04-15")!.events;
    expect(thursday).toHaveLength(1);
    expect(thursday[0]).toMatchObject({ time: "18:00", place: "Domnarvsvallen", edit: { type: "match", matchKind: "friendly" } });
    expect(thursday[0].detail).toContain("Träningsmatch");
  });
});
