import { describe, expect, it } from "vitest";
import type { MenuItem } from "@/lib/navigation/menu";
import { catalogFor, placesUsed, fitsGrid } from "./custom";
import { situationLayout } from "./dynamic";
import { boardSituation, matchSituation, mondayOf, situationsFor } from "./situation";
import { homeLayout } from "./summary";

const season = (pre: string, league: string, end: string) => ({
  dates: [
    { kind: "preseason_start" as const, date: pre, exact: true, note: null },
    { kind: "league_start" as const, date: league, exact: true, note: null },
    { kind: "league_end" as const, date: end, exact: true, note: null },
  ],
});
const cal = season("2027-01-10", "2027-04-10", "2027-10-20");

describe("matchSituation", () => {
  it("reads preseason (also before it starts) and the season's end from the dates", () => {
    expect(matchSituation("2027-01-01", cal, [])).toBe("preseason");
    expect(matchSituation("2027-02-15", cal, ["2027-02-16"])).toBe("preseason");
    expect(matchSituation("2027-11-01", cal, [])).toBe("seasonend");
  });

  it("puts the situation closest to a match first", () => {
    // Wednesday 2027-05-05; matches Sunday 2027-05-02 and Sunday 2027-05-09.
    expect(matchSituation("2027-05-09", cal, ["2027-05-02", "2027-05-09"])).toBe("matchday");
    expect(matchSituation("2027-05-08", cal, ["2027-05-02", "2027-05-09"])).toBe("daybefore");
    expect(matchSituation("2027-05-03", cal, ["2027-05-02", "2027-05-09"])).toBe("dayafter");
    expect(matchSituation("2027-05-05", cal, ["2027-05-02", "2027-05-09"])).toBe("matchweek");
  });

  it("knows a week with two matches, and a week with none", () => {
    // Wednesday 2027-05-12 and Sunday 2027-05-16 in the same week.
    expect(matchSituation("2027-05-10", cal, ["2027-05-12", "2027-05-16"])).toBe("doubleweek");
    expect(matchSituation("2027-05-14", cal, ["2027-05-12", "2027-05-16"])).toBe("doubleweek");
    expect(matchSituation("2027-05-13", cal, ["2027-05-12", "2027-05-16"])).toBe("dayafter");
    expect(matchSituation("2027-05-05", cal, ["2027-05-20"])).toBe("nomatch");
  });

  it("knows nothing without dates and matches", () => {
    expect(matchSituation("2027-05-05", null, [])).toBeNull();
    expect(matchSituation("2027-05-05", null, ["2027-05-06"])).toBe("daybefore");
  });

  it("finds the Monday of a week", () => {
    expect(mondayOf("2027-05-16")).toBe("2027-05-10");
    expect(mondayOf("2027-05-10")).toBe("2027-05-10");
  });
});

describe("boardSituation", () => {
  it("follows the board's year", () => {
    expect(boardSituation("2027-02-20", [{ heldOn: "2027-03-10", annual: true }])).toBe("annual");
    expect(boardSituation("2027-02-20", [{ heldOn: "2027-02-25", annual: false }])).toBe("meeting");
    expect(boardSituation("2027-02-20", [{ heldOn: "2027-04-25", annual: false }])).toBe("ordinary");
  });
});

describe("situationLayout", () => {
  const all: MenuItem[] = ["board", "finance", "squad", "datahub", "tactics", "scouting", "training", "match", "table", "playingIdea", "season", "marketing"];

  it("fills all six places with cards the member may see, in every role and situation", () => {
    for (const area of ["board", "sporting", "coaching", "scouting", "medical", "finance", "marketing"] as const) {
      const offered = new Set(catalogFor(all).map((e) => e.card));
      for (const situation of situationsFor(area)) {
        const slots = situationLayout(all, area, situation);
        expect(fitsGrid(slots), `${area} ${situation}`).toBe(true);
        expect(placesUsed(slots), `${area} ${situation}`).toBe(6);
        expect(new Set(slots.map((s) => s.card)).size, `${area} ${situation}: a card twice`).toBe(slots.length);
        for (const slot of slots) expect(offered.has(slot.card), `${area} ${situation}: ${slot.card}`).toBe(true);
      }
    }
  });

  it("changes the coach's Hem with the week", () => {
    const before = situationLayout(all, "coaching", "daybefore").map((s) => s.card);
    const preseason = situationLayout(all, "coaching", "preseason").map((s) => s.card);
    expect(before).toContain("tactics");
    expect(preseason).toContain("trainingPlan");
    expect(situationLayout(all, "coaching", "doubleweek").map((s) => s.card)).toContain("load");
  });

  it("falls back to the role's own Hem when a card isn't in the member's menu", () => {
    const noTraining: MenuItem[] = ["squad", "datahub", "tactics", "match", "table"];
    expect(situationLayout(noTraining, "coaching", "preseason")).toEqual(homeLayout(noTraining, "coaching"));
    expect(situationLayout(all, "other", "preseason")).toEqual(homeLayout(all, "other"));
    expect(situationLayout(all, "coaching", null)).toEqual(homeLayout(all, "coaching"));
  });
});
