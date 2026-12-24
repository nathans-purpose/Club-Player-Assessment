import { describe, expect, it } from "vitest";
import { homeTable, markOwn, parseClubDetails, parseRows, parseTeamStandings, signed, tableColumns, tableWindow, zoneOf } from "./model";

describe("parseRows", () => {
  it("keeps well-formed rows in position order and drops the rest", () => {
    const rows = parseRows([
      { position: 2, team: "B", played: 1, wins: 0, draws: 1, losses: 0, goalsFor: 1, goalsAgainst: 1, points: 1 },
      { position: 1, team: "A", played: 1, wins: 1, draws: 0, losses: 0, goalsFor: 2, goalsAgainst: 0, points: 3, own: true },
      { position: 3, team: "", played: 1 },
      "x",
    ]);
    expect(rows.map((r) => r.team)).toEqual(["A", "B"]);
    expect(rows[0].own).toBe(true);
    expect(rows[1].own).toBe(false);
  });
});

describe("FOGIS answers", () => {
  it("reads the club's teams", () => {
    const club = parseClubDetails({ clubId: 7, clubName: "Exempelklubben IF", teams: [{ teamId: 11, teamName: "Exempelklubben IF", ageCategoryName: "Senior" }, { teamId: 0 }] });
    expect(club).toEqual({ clubId: 7, clubName: "Exempelklubben IF", teams: [{ id: 11, name: "Exempelklubben IF", ageCategory: "Senior" }] });
  });

  it("turns team engagements into tables, marking the team by its id", () => {
    const json = {
      team: {
        teamEngagementsWithStandings: [
          {
            competitionId: 5,
            competitionName: "Herrar Division 4",
            competition: { competitionTypeName: "Serie" },
            standingsExtended: {
              seasonName: "2026",
              teamsPromoted: 1,
              teamsRelegated: 2,
              teamEngagements: [
                { position: 2, teamId: 11, teamName: "Exempelklubben IF", games: 22, wins: 13, draws: 5, losses: 4, goalsScored: 41, goalsConceded: 22, points: 44 },
                { position: 1, teamId: 12, teamName: "Norrviks BK", games: 22, wins: 15, draws: 4, losses: 3, goalsScored: 48, goalsConceded: 19, points: 49 },
              ],
            },
          },
          { competitionId: 6, competitionName: "Distriktscupen", standingsExtended: { teamEngagements: [] } },
        ],
      },
    };
    const [league, cup] = parseTeamStandings(json, 11);
    expect(league.kind).toBe("league");
    expect(league.season).toBe("2026");
    expect(league.rows.map((r) => [r.position, r.team, r.own])).toEqual([
      [1, "Norrviks BK", false],
      [2, "Exempelklubben IF", true],
    ]);
    expect([league.promoted, league.relegated]).toEqual([1, 2]);
    expect(cup.kind).toBe("cup");
    expect(parseTeamStandings(null, 1)).toEqual([]);
  });
});

describe("markOwn", () => {
  const row = (team: string, position: number) => ({ position, team, played: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, points: 0 });
  it("finds the club by name, exact first", () => {
    expect(markOwn([row("Apollon Solna FK", 1), row("Solna FC", 2)], ["Solna FC"]).map((r) => r.own)).toEqual([false, true]);
    expect(markOwn([row("Solna FC 2", 1)], ["Solna FC"]).map((r) => r.own)).toEqual([true]);
    expect(markOwn([row("Apollon Solna FK", 1)], ["Solna FC"]).map((r) => r.own)).toEqual([false]);
  });
});

describe("zones and layout", () => {
  it("marks places that go up and down", () => {
    const table = { promoted: 1, relegated: 2 };
    expect([1, 2, 10, 11, 12].map((position) => zoneOf({ position }, table, 12))).toEqual(["up", null, null, "down", "down"]);
    expect(zoneOf({ position: 1 }, { promoted: 0, relegated: 0 }, 12)).toBeNull();
  });
  it("lays one table over the page and two side by side", () => {
    expect([0, 1, 2, 3].map(tableColumns)).toEqual([1, 1, 2, 2]);
  });
  it("shows a league on Hem before a cup", () => {
    const cup = { kind: "cup" as const, rows: [{}] as never[] };
    const league = { kind: "league" as const, rows: [{}] as never[] };
    expect(homeTable([cup, league])).toBe(league);
    expect(homeTable([cup])).toBe(cup);
  });
  it("writes goal difference with a sign", () => {
    expect([5, 0, -3].map(signed)).toEqual(["+5", "0", "\u22123"]);
  });
});

describe("tableWindow", () => {
  const rows = Array.from({ length: 12 }, (_, i) => ({ position: i + 1, own: i + 1 === 10 }));
  it("keeps the own team in view", () => {
    expect(tableWindow(rows, 6).map((r) => r.position)).toEqual([7, 8, 9, 10, 11, 12]);
    expect(tableWindow(rows.map((r) => ({ ...r, own: r.position === 1 })), 6).map((r) => r.position)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(tableWindow(rows.map((r) => ({ ...r, own: r.position === 6 })), 5).map((r) => r.position)).toEqual([4, 5, 6, 7, 8]);
    expect(tableWindow(rows, 20)).toHaveLength(12);
  });
});
