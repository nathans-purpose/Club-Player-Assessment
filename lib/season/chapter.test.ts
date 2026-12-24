import { describe, expect, it } from "vitest";
import { currentSeason, currentSeasonLabel, nextSeason, previousSeason, seasonLabel, startState } from "./chapter";

describe("season chapters", () => {
  it("names calendar and autumn-to-spring seasons", () => {
    expect(seasonLabel("calendar", 2027)).toBe("2027");
    expect(seasonLabel("split", 2026)).toBe("2026/27");
    expect(seasonLabel("split", 2099)).toBe("2099/00");
  });

  it("the next season follows the club's format", () => {
    expect(nextSeason("calendar", 1, "2026-12-31")).toEqual({ label: "2027", startsOn: "2027-01-01", endsOn: "2027-12-31" });
    expect(nextSeason("split", 7, "2027-06-30")).toEqual({ label: "2027/28", startsOn: "2027-07-01", endsOn: "2028-06-30" });
    // A club that switches to autumn-spring starts at the next July after the year.
    expect(nextSeason("split", 7, "2026-12-31").label).toBe("2027/28");
    // And back to the calendar year at the next January.
    expect(nextSeason("calendar", 1, "2027-06-30")).toMatchObject({ label: "2028", startsOn: "2028-01-01" });
  });

  it("a new club starts in the season of today", () => {
    expect(currentSeasonLabel("calendar", 1, new Date(2026, 11, 22))).toBe("2026");
    expect(currentSeasonLabel("split", 7, new Date(2026, 11, 22))).toBe("2026/27");
    expect(currentSeasonLabel("split", 7, new Date(2027, 2, 1))).toBe("2026/27");
    expect(currentSeasonLabel("split", 7, new Date(2027, 6, 1))).toBe("2027/28");
  });

  it("offers the next season in the last month and starts it once the season is over", () => {
    const season = { endsOn: "2026-12-31" };
    expect(startState(season, new Date(2026, 10, 15))).toBe("early");
    expect(startState(season, new Date(2026, 11, 1))).toBe("soon");
    expect(startState(season, new Date(2026, 11, 31))).toBe("soon");
    expect(startState(season, new Date(2027, 0, 1))).toBe("over");
    expect(startState({ endsOn: null }, new Date(2030, 0, 1))).toBe("early");
    expect(startState(null, new Date())).toBe("early");
  });
});

describe("current season", () => {
  it("gives the dates of the season going on", () => {
    expect(currentSeason("split", 8, new Date(2026, 11, 22))).toEqual({ label: "2026/27", startsOn: "2026-08-01", endsOn: "2027-07-31" });
    expect(currentSeason("calendar", 1, new Date(2026, 11, 22))).toEqual({ label: "2026", startsOn: "2026-01-01", endsOn: "2026-12-31" });
  });
});

describe("previous season", () => {
  const s = (id: string, label: string, startsOn: string | null, closed: boolean) => ({ id, label, startsOn, closed });
  it("is the latest closed season before the current one", () => {
    const seasons = [s("27", "2027", "2027-01-01", false), s("26", "2026", "2026-01-01", true), s("25", "2025", "2025-01-01", true)];
    expect(previousSeason(seasons, seasons[0])).toEqual({ id: "26", label: "2026" });
  });
  it("is null in a team's first season", () => {
    const seasons = [s("26", "2026", "2026-01-01", false)];
    expect(previousSeason(seasons, seasons[0])).toBeNull();
    expect(previousSeason(seasons, null)).toBeNull();
  });
  it("never picks a later season", () => {
    const seasons = [s("27", "2027", "2027-01-01", true), s("26", "2026", "2026-01-01", true)];
    expect(previousSeason(seasons, seasons[1])).toBeNull();
  });
});
