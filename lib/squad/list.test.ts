import { describe, expect, it } from "vitest";
import { activeFilterCount, buildSquadList, EMPTY_FILTER, filterSquad, type SquadListInput } from "./list";

const base: SquadListInput = {
  players: [
    { id: "a", shirtNumber: "9", fullName: "Anna Anfall", squadGroup: "AN", birthYear: 2000 },
    { id: "m", shirtNumber: "1", fullName: "Maja Målvakt", squadGroup: null, birthYear: null },
    { id: "b", shirtNumber: "3", fullName: "Bea Back", squadGroup: "FÖ", birthYear: 2004 },
    { id: "x", shirtNumber: null, fullName: "Xena Ny", squadGroup: null, birthYear: null },
  ],
  positions: new Map([
    ["m", [{ code: "MV", level: 3 }]],
    ["b", [
      { code: "HB", level: 3 },
      { code: "VB", level: 3 },
      { code: "HMB", level: 2 },
    ]],
  ]),
  reported: { reported: true, counts: new Map([["a", 4], ["b", 2]]) },
  importedMatches: new Map(),
  sessions: [
    { id: "s1", absent: ["a"] },
    { id: "s2", absent: [] },
    { id: "s3", absent: ["a", "b"] },
    { id: "s4", absent: [] },
  ],
  assessedAttendance: new Map(),
  statuses: new Map([["a", "submitted"]]),
  year: 2027,
};

describe("buildSquadList", () => {
  it("lists goalkeepers first and forwards last, players without a position at the bottom", () => {
    expect(buildSquadList(base).rows.map((r) => r.id)).toEqual(["m", "b", "a", "x"]);
  });

  it("shows natural positions in pitch order, or the squad group when there are none", () => {
    const rows = buildSquadList(base).rows;
    expect(rows.find((r) => r.id === "b")!.positions).toEqual(["VB", "HB"]);
    expect(rows.find((r) => r.id === "a")!).toMatchObject({ positions: [], squadGroup: "AN", age: 27 });
  });

  it("counts matches from the reports and training from the sessions", () => {
    const list = buildSquadList(base);
    expect(list).toMatchObject({ matchesFrom: "reports", trainingFrom: "sessions", sessionCount: 4 });
    const a = list.rows.find((r) => r.id === "a")!;
    expect(a).toMatchObject({ matches: 4, training: 50, trainingAttended: 2, status: "submitted" });
    expect(list.rows.find((r) => r.id === "m")!).toMatchObject({ matches: 0, training: 100, trainingAttended: 4, status: "none" });
  });

  it("falls back on imported stats and the assessments' attendance while nothing is recorded", () => {
    const list = buildSquadList({
      ...base,
      reported: { reported: false, counts: new Map() },
      importedMatches: new Map([["a", 12], ["b", null]]),
      sessions: [],
      assessedAttendance: new Map([["a", 82.6]]),
    });
    expect(list).toMatchObject({ matchesFrom: "imported", trainingFrom: "assessed" });
    expect(list.rows.find((r) => r.id === "a")!).toMatchObject({ matches: 12, training: 83, trainingAttended: null });
    expect(list.rows.find((r) => r.id === "b")!).toMatchObject({ matches: null, training: null });
  });

  it("hides a column when there is nothing to show, and Match off hides matches", () => {
    const list = buildSquadList({ ...base, reported: null, sessions: null });
    expect(list).toMatchObject({ matchesFrom: null, trainingFrom: null });
    expect(list.rows.every((r) => r.matches === null && r.training === null)).toBe(true);
  });
});

describe("filterSquad", () => {
  const rows = buildSquadList(base).rows;
  const ids = (f: Partial<typeof EMPTY_FILTER>) => filterSquad(rows, { ...EMPTY_FILTER, ...f }).map((r) => r.id);

  it("finds a name without accents or a shirt number", () => {
    expect(ids({ text: "maja malv" })).toEqual(["m"]);
    expect(ids({ text: "9" })).toEqual(["a"]);
  });

  it("filters by line, using the squad group while a player has no positions, or by one position", () => {
    expect(ids({ position: "FÖ" })).toEqual(["b"]);
    expect(ids({ position: "AN" })).toEqual(["a"]);
    expect(ids({ position: "HB" })).toEqual(["b"]);
    expect(ids({ position: "HMB" })).toEqual([]);
  });

  it("keeps players within the age span, matches and training, and drops those without a value", () => {
    expect(ids({ ageMin: 23, ageMax: 25 })).toEqual(["b"]);
    expect(ids({ matchesMin: 3 })).toEqual(["a"]);
    expect(ids({ trainingMin: 75 })).toEqual(["m", "b", "x"]);
  });

  it("counts the parts in use", () => {
    expect(activeFilterCount(EMPTY_FILTER)).toBe(0);
    expect(activeFilterCount({ ...EMPTY_FILTER, ageMin: 20, ageMax: 30, position: "MV" })).toBe(2);
  });
});
