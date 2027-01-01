import { describe, expect, it } from "vitest";
import { dayCause, formatShare, playerHistory, scheduledTrainings, squadByWeek, teamHistory, type HistoryEvent, type HistoryStretch } from "./absence-history";

const today = "2027-05-31";
const range = { from: "2027-05-01", to: today };
const events: HistoryEvent[] = [
  { date: "2027-05-03", kind: "training" },
  { date: "2027-05-05", kind: "training" },
  { date: "2027-05-08", kind: "match" },
  { date: "2027-05-10", kind: "training" },
  { date: "2027-05-15", kind: "match" },
  { date: "2027-05-20", kind: "training" },
  { date: "2027-06-05", kind: "match" }, // after today: not counted
];

const stretches: HistoryStretch[] = [
  { playerId: "a", fromOn: "2027-05-02", untilOn: "2027-05-09", source: "status", status: "unavailable", setByCoach: false },
  { playerId: "a", fromOn: "2027-05-02", untilOn: "2027-05-09", source: "injury", kind: "injury", typeKey: "groin_adductor", label: null },
  { playerId: "a", fromOn: "2027-05-15", untilOn: "2027-05-16", source: "absence", reason: "vacation" },
  { playerId: "b", fromOn: "2027-05-19", untilOn: null, source: "status", status: "limited", setByCoach: true },
];
const players = [
  { id: "a", name: "Ada" },
  { id: "b", name: "Bo" },
  { id: "c", name: "Cy" },
];

describe("dayCause", () => {
  it("shows an injury's cause only to the medical staff", () => {
    const own = stretches.filter((s) => s.playerId === "a");
    expect(dayCause(own, "2027-05-05", today, "medical")?.label).toBe("Ljumske");
    expect(dayCause(own, "2027-05-05", today, "staff")?.label).toBe("Skada eller sjukdom");
    expect(dayCause(own, "2027-05-05", today, "member")?.label).toBe("Ej spelbar");
    expect(dayCause(own, "2027-05-15", today, "member")?.label).toBe("Semester");
    expect(dayCause(own, "2027-05-12", today, "staff")).toBeNull();
  });

  it("names a coach's mark Skada for staff, Ej spelbar for others", () => {
    const s: HistoryStretch[] = [{ playerId: "x", fromOn: "2027-05-01", untilOn: null, source: "status", status: "unavailable", setByCoach: true }];
    expect(dayCause(s, "2027-05-02", today, "staff")?.label).toBe("Skada");
    expect(dayCause(s, "2027-05-02", today, "member")?.label).toBe("Ej spelbar");
  });
});

describe("playerHistory", () => {
  it("counts matches and trainings the player was away for, and the reasons", () => {
    const h = playerHistory(players[0], stretches, events, range, today, "staff");
    // Away for two trainings and a match (injury), and a match (holiday).
    expect(h.matches).toEqual({ total: 2, away: 2, limited: 0 });
    expect(h.trainings).toEqual({ total: 4, away: 2, limited: 0 });
    expect(h.available).toBeCloseTo(2 / 6);
    expect(h.daysAway).toBe(10);
    expect(h.causes.map((c) => [c.label, c.matches, c.trainings, c.days])).toEqual([
      ["Skada eller sjukdom", 1, 2, 8],
      ["Semester", 1, 0, 2],
    ]);
    expect(h.spans.map((s) => [s.fromOn, s.untilOn])).toEqual([
      ["2027-05-02", "2027-05-09"],
      ["2027-05-15", "2027-05-16"],
    ]);
    expect(h.today).toBeNull();
  });

  it("counts Osäker as available but keeps it apart", () => {
    const h = playerHistory(players[1], stretches, events, range, today, "staff");
    expect(h.available).toBe(1);
    expect(h.trainings.limited).toBe(1);
    expect(h.today?.label).toBe("Osäker");
    expect(h.spans).toEqual([{ fromOn: "2027-05-19", untilOn: today, cause: expect.objectContaining({ key: "limited" }) }]);
  });
});

describe("teamHistory", () => {
  it("sums the squad and lists the most absent first", () => {
    const t = teamHistory(players, stretches, events, range, today, "member");
    expect(t.players.map((p) => p.name)).toEqual(["Ada", "Bo", "Cy"]);
    expect(t.matches).toBe(2);
    expect(t.trainings).toBe(4);
    expect(t.available).toBeCloseTo((18 - 4) / 18);
    expect(t.limitedToday).toBe(1);
    expect(t.causes[0]).toMatchObject({ label: "Ej spelbar", matches: 1, trainings: 2 });
    expect(formatShare(t.available)).toBe("78 %");
    expect(formatShare(null)).toBe("–");
  });
});

describe("scheduledTrainings", () => {
  it("uses the period covering each month", () => {
    const days = scheduledTrainings(
      [
        { name: "Försäsong", fromMonth: "2027-01", toMonth: "2027-03", weekdays: [1], perWeek: null },
        { name: "Säsong", fromMonth: null, toMonth: null, weekdays: [2, 4], perWeek: null },
      ],
      { from: "2027-03-29", to: "2027-04-04" },
    );
    expect(days).toEqual(["2027-03-29", "2027-04-01"]);
  });
});

describe("squadByWeek", () => {
  it("averages the players away per day of each week", () => {
    const t = teamHistory(players, stretches, events, range, today, "staff");
    const weeks = squadByWeek(t.players, range);
    // 2027-05-01 is a Saturday: the first week has two days.
    expect(weeks[0]).toMatchObject({ weekStart: "2027-04-26", days: 2, health: 0.5 });
    expect(weeks[1]).toMatchObject({ weekStart: "2027-05-03", days: 7, health: 1 });
    expect(weeks.at(-1)).toMatchObject({ weekStart: "2027-05-31", days: 1, limited: 1 });
  });
});
