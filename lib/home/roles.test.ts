import { describe, expect, it } from "vitest";
import { bestPost, blockCounts, loadWatch, type MedicalPlayer, paymentsToBook, returning, squadAttendance } from "./roles";

const player = (over: Partial<MedicalPlayer> & { id: string }): MedicalPlayer => ({
  name: over.id,
  block: "midfield",
  status: "available",
  since: null,
  expectedBack: null,
  sessions: 8,
  attended: 8,
  matches: 0,
  minutes: 0,
  ...over,
});

describe("paymentsToBook", () => {
  const p = (date: string, description = "Planhyra") => ({ planId: "x", index: 0, date, amount: 100, kind: "expense" as const, description });

  it("splits overdue payments from those due within two weeks, and leaves later ones out", () => {
    const { due, soon } = paymentsToBook([p("2026-12-30"), p("2026-12-01"), p("2026-12-25"), p("2027-02-01")], "2026-12-25");
    expect(due.map((x) => x.date)).toEqual(["2026-12-01", "2026-12-25"]);
    expect(soon.map((x) => x.date)).toEqual(["2026-12-30"]);
  });
});

describe("bestPost", () => {
  it("picks the post that reached most, else most likes, else most comments", () => {
    expect(bestPost([{ id: "a", reach: 10, likes: 9, comments: 0 }, { id: "b", reach: 20, likes: 1, comments: 0 }])?.id).toBe("b");
    expect(bestPost([{ id: "a", reach: null, likes: null, comments: 1 }, { id: "b", reach: null, likes: null, comments: 3 }])?.id).toBe("b");
    expect(bestPost([])).toBeNull();
  });
});

describe("blockCounts", () => {
  it("counts who can play per part of the team, and players without a position last", () => {
    const counts = blockCounts([
      player({ id: "gk", block: "keepers" }),
      player({ id: "cb", block: "defence", status: "unavailable" }),
      player({ id: "fb", block: "defence", status: "limited" }),
      player({ id: "x", block: null }),
    ]);
    expect(counts.map((c) => [c.block, c.available, c.limited, c.unavailable])).toEqual([
      ["keepers", 1, 0, 0],
      ["defence", 0, 1, 1],
      ["midfield", 0, 0, 0],
      ["attack", 0, 0, 0],
      [null, 1, 0, 0],
    ]);
  });
});

describe("returning", () => {
  it("lists those away, with a return date first and nearest first, then the longest away", () => {
    const list = returning([
      player({ id: "ok" }),
      player({ id: "late", status: "unavailable", expectedBack: "2027-03-01" }),
      player({ id: "soon", status: "limited", expectedBack: "2027-01-05" }),
      player({ id: "old", status: "unavailable", since: "2026-11-01" }),
      player({ id: "new", status: "unavailable", since: "2026-12-20" }),
    ]);
    expect(list.map((p) => p.id)).toEqual(["soon", "late", "old", "new"]);
  });
});

describe("loadWatch", () => {
  it("flags those who play far more than the squad, then those who miss most training", () => {
    const list = loadWatch([
      player({ id: "a", minutes: 900 }),
      player({ id: "b", minutes: 400 }),
      player({ id: "c", minutes: 450 }),
      player({ id: "d", minutes: 0, attended: 2 }),
      player({ id: "e", minutes: 300, attended: 3 }),
    ]);
    expect(list.map((p) => `${p.id}:${p.flag}`)).toEqual(["a:high", "d:low", "e:low"]);
    expect(list[1].attendance).toBe(0.25);
  });

  it("flags nobody's minutes before any match is evaluated", () => {
    expect(loadWatch([player({ id: "a" }), player({ id: "b" })])).toEqual([]);
  });
});

describe("squadAttendance", () => {
  it("is the mean share of sessions attended, null without sessions", () => {
    expect(squadAttendance([player({ id: "a", attended: 4 }), player({ id: "b" })])).toBe(0.75);
    expect(squadAttendance([player({ id: "a", sessions: 0, attended: 0 })])).toBeNull();
  });
});
