import { describe, expect, it } from "vitest";
import { staffAccess } from "./access";
import { ageIn, attendancePercent, loads } from "./fitness";
import { opponentTypes, playingTime, seasonPatterns, type ReportedMatch } from "./matches";
import { averageRatings, comingYears, defaultWanted, fitPercent, planCell, playerGroup } from "./scouting";

const opp = (ls: number | null, pb: number | null = null, ts: number | null = null) => ({
  oppLongShort: ls,
  oppPressBlock: pb,
  oppTallShort: ts,
  oppDirectPatient: null,
});

describe("access", () => {
  it("follows the staff area, and admins may do everything", () => {
    // Rekryteringsteam: scouting, opponents and match evaluations.
    expect(staffAccess("scouting", false)).toMatchObject({ scouting: true, writeNeeds: false, opponents: true, writeMatches: true, writeFitness: false });
    expect(staffAccess(null, true)).toMatchObject({ health: false, writeAvailability: true });
    expect(staffAccess("coaching", false)).toMatchObject({ health: false, writeAvailability: false, writeFitness: true, writeMatches: true });
    expect(staffAccess("medical", false)).toMatchObject({ health: true, writeAvailability: true, writeMatches: false, scouting: false, opponents: false });
    expect(staffAccess("board", false)).toMatchObject({ opponents: false, writeAvailability: false });
    expect(staffAccess("finance", false)).toMatchObject({ scouting: false, writeMatches: false, writeAvailability: false, opponents: false });
    expect(staffAccess("marketing", false)).toMatchObject({ scouting: false, writeMatches: false, writeAvailability: false, opponents: false });
    // Admins may do everything except read health data, which needs the medical role.
    const { health, ...rest } = staffAccess(null, true);
    expect(health).toBe(false);
    expect(Object.values(rest).every(Boolean)).toBe(true);
  });
});

describe("matches", () => {
  it("reads opponent types from the sliders", () => {
    expect(opponentTypes(opp(1, 4, 2))).toEqual(["long_ball", "low_block", "tall"]);
    expect(opponentTypes(opp(3, 3, null))).toEqual([]);
  });

  const m = (gf: number, ga: number, o: ReturnType<typeof opp>, ratings: Record<string, number>): ReportedMatch => ({
    goalsFor: gf,
    goalsAgainst: ga,
    opponent: o,
    players: Object.entries(ratings).map(([playerId, rating]) => ({ playerId, rating, minutes: 90 })),
  });

  it("finds the kinds of opponent the team struggles against and who drops", () => {
    const p = seasonPatterns([
      m(0, 2, opp(1), { a: 4, b: 7 }),
      m(1, 2, opp(1), { a: 5, b: 7 }),
      m(3, 0, opp(5), { a: 8, b: 7 }),
      m(2, 0, opp(5), { a: 8, b: 7 }),
      m(2, 1, opp(5), { a: 7, b: 7 }),
    ]);
    expect(p.overallPpm).toBe(1.8);
    expect(p.team.find((t) => t.type === "long_ball")).toEqual({ type: "long_ball", matches: 2, ppm: 0 });
    const weak = p.needs[0];
    expect(weak).toMatchObject({ kind: "team_weak", type: "long_ball" });
    expect(weak.kind === "team_weak" && weak.players.map((x) => x.playerId)).toEqual(["a"]);
    expect(p.haves[0]).toMatchObject({ kind: "team_strong", type: "short_passing" });
  });

  it("counts matches and minutes, skipping unused substitutes", () => {
    const t = playingTime([
      { players: [{ playerId: "a", minutes: 90, rating: 7 }, { playerId: "b", minutes: 0, rating: null }] },
      { players: [{ playerId: "a", minutes: 30, rating: null }] },
    ]);
    expect(t.get("a")).toEqual({ matches: 2, minutes: 120 });
    expect(t.has("b")).toBe(false);
  });
});

describe("fitness", () => {
  it("age, attendance and load", () => {
    expect(ageIn(2004, 2026)).toBe(22);
    expect(ageIn(null, 2026)).toBeNull();
    expect(attendancePercent(["s1", "s2", "s3", "s4"], new Set(["s2"]))).toBe(75);
    expect(attendancePercent([], new Set())).toBeNull();
    const l = loads(new Map([["a", 2000], ["b", 1000], ["c", 1000], ["d", 100]]), ["a", "b", "c", "d", "e"]);
    expect(l && Object.fromEntries(l)).toEqual({ a: "high", b: "normal", c: "normal", d: "low", e: "low" });
    expect(loads(new Map(), ["a"])).toBeNull();
  });
});

describe("scouting", () => {
  it("fit weighs Viktigt double and ignores unrated attributes", () => {
    const avg = averageRatings([{ heading: 8, positioning: 6 }, { heading: 6 }]);
    expect(avg).toEqual({ heading: 7, positioning: 6 });
    expect(fitPercent(avg, { heading: 3, positioning: 2, speed: 3 })).toBe(67);
    expect(fitPercent({}, { heading: 3 })).toBeNull();
  });

  it("finds an own player's group from natural positions, else the squad group", () => {
    expect(playerGroup(["VMB", "HMB", "DM"], "MF")).toBe("CB");
    expect(playerGroup([], "AN")).toBe("ST");
    expect(playerGroup([], null)).toBeNull();
  });

  it("plans coming years with and without contracts", () => {
    const squad = [
      { group: "CB" as const, birthYear: 1990, contractUntil: 2027 },
      { group: "CB" as const, birthYear: 2000, contractUntil: null },
      { group: "CB" as const, birthYear: 2001, contractUntil: 2028 },
    ];
    expect(planCell(squad, "CB", 2027, 3, false)).toEqual({ left: 3, older: 1, wanted: 3, status: "thin" });
    expect(planCell(squad, "CB", 2028, 2, true)).toEqual({ left: 2, older: 0, wanted: 2, status: "ok" });
    expect(planCell(squad, "CB", 2029, 3, true).status).toBe("short");
    expect(defaultWanted("CB", 11)).toBe(4);
    expect(defaultWanted("CB", 7)).toBe(3);
    expect(comingYears("2026")).toEqual([2027, 2028, 2029]);
    expect(comingYears("Säsong", new Date("2026-05-01"))).toEqual([2027, 2028, 2029]);
  });
});
