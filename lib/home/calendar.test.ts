import { describe, expect, it } from "vitest";
import { buildCalendar, calendarDates, isoWeekday, type CalendarShow } from "./calendar";

const all: CalendarShow = { matches: true, training: true, board: true, squad: true, seasonPage: true };
const coach: CalendarShow = { ...all, board: false };
const boardOnly: CalendarShow = { matches: false, training: false, board: true, squad: false, seasonPage: true };
// 2027-04-07 is a Wednesday.
const today = "2027-04-07";

describe("calendarDates", () => {
  it("shows two days back, today and thirteen days ahead", () => {
    const dates = calendarDates(today);
    expect(dates).toHaveLength(16);
    expect(dates[0]).toBe("2027-04-05");
    expect(dates[2]).toBe(today);
    expect(dates[15]).toBe("2027-04-20");
  });
  it("knows the weekday", () => {
    expect(isoWeekday(today)).toBe(3);
    expect(isoWeekday("2027-04-11")).toBe(7);
  });
});

describe("buildCalendar", () => {
  const season = {
    confirmDays: 7,
    dates: [
      { kind: "league_start" as const, date: "2027-04-12", exact: true, note: null },
      { kind: "league_end" as const, date: "2027-10-01", exact: false, note: null },
    ],
    periods: [{ name: "Säsong", fromMonth: null, toMonth: null, weekdays: [1, 3, 5], perWeek: null }],
  };
  const input = {
    today,
    season,
    matches: [
      { id: "m1", playedOn: "2027-04-12", opponent: "AIK", venue: "home" as const, goalsFor: null, goalsAgainst: null },
      { id: "m0", playedOn: "2027-04-06", opponent: "Brage", venue: "away" as const, goalsFor: 2, goalsAgainst: 1 },
      { id: "far", playedOn: "2027-05-30", opponent: "Far", venue: null, goalsFor: null, goalsAgainst: null },
    ],
    sessions: [{ id: "s1", heldOn: "2027-04-05", kind: "training" as const }],
    meetings: [{ id: "b1", title: "Styrelsemöte", heldOn: "2027-04-08", startsAt: "18:30", place: null }],
    wheelItems: [{ id: "w1", title: "LOK-stöd", month: 4, day: 15, kind: "finance" as const }],
    decisions: [
      { id: "d1", text: "Ny tränare", dueOn: "2027-04-09", status: "in_progress" },
      { id: "d2", text: "Klar sak", dueOn: "2027-04-09", status: "done" },
    ],
  };
  const day = (days: ReturnType<typeof buildCalendar>, date: string) => days.find((d) => d.date === date)!;

  it("gives a coach matches, training and season dates but no board", () => {
    const days = buildCalendar({ ...input, show: coach });
    expect(day(days, today).isToday).toBe(true);
    expect(day(days, "2027-04-05").isPast).toBe(true);
    expect(day(days, "2027-04-06").events.map((e) => e.title)).toEqual(["Brage (B) 2–1"]);
    // League start is a Monday, a training day, but the match takes it.
    expect(day(days, "2027-04-12").events.map((e) => e.kind)).toEqual(["match", "season"]);
    // Recorded training in the past; planned training on Wednesdays and Fridays ahead.
    expect(day(days, "2027-04-05").events.find((e) => e.kind === "training")?.path).toBe("fys/narvaro?pass=s1");
    expect(day(days, today).events[0]).toMatchObject({ kind: "training", planned: true });
    expect(day(days, "2027-04-09").events.map((e) => e.kind)).toEqual(["training"]);
    expect(day(days, "2027-04-05").events.some((e) => e.planned)).toBe(false);
    // Fastställ truppen, a week before the league starts.
    expect(day(days, "2027-04-05").events.some((e) => e.title === "Fastställ truppen")).toBe(true);
    expect(days.flatMap((d) => d.events).some((e) => e.kind === "meeting" || e.kind === "board")).toBe(false);
    expect(days.flatMap((d) => d.events).some((e) => e.title.startsWith("Far"))).toBe(false);
  });

  it("gives the board meetings, year-wheel dates and open decisions, not matches or training", () => {
    const days = buildCalendar({ ...input, show: boardOnly });
    const events = days.flatMap((d) => d.events);
    expect(events.some((e) => e.kind === "match" || e.kind === "training")).toBe(false);
    expect(day(days, "2027-04-08").events[0]).toMatchObject({ kind: "meeting", time: "18:30", path: "styrelse/moten/b1" });
    expect(day(days, "2027-04-15").events[0].title).toBe("LOK-stöd");
    expect(day(days, "2027-04-09").events.map((e) => e.title)).toEqual(["Ny tränare"]);
    expect(day(days, "2027-04-12").events.map((e) => e.title)).toEqual(["Serien börjar"]);
    expect(events.some((e) => e.title === "Fastställ truppen")).toBe(false);
  });

  it("puts no training before an exact pre-season start", () => {
    const days = buildCalendar({
      today,
      show: coach,
      season: { ...season, dates: [{ kind: "preseason_start", date: "2027-04-14", exact: true, note: null }] },
    });
    expect(day(days, "2027-04-09").events).toEqual([]);
    expect(day(days, "2027-04-14").events.map((e) => e.title)).toEqual(["Försäsongen börjar", "Träning"]);
  });
});
