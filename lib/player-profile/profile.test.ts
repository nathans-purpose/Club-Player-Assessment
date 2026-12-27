import { describe, expect, it } from "vitest";
import { groupFits, matchSummary, othersStats, profileColumns, staffScore } from "./profile";
import type { Profile } from "../playing-idea/fit";

const empty: Profile = { GK: {}, CB: {}, FB: {}, CM: {}, W: {}, ST: {} };
const profile: Profile = {
  ...empty,
  CM: { passing_short: 3, vision: 3, work_rate: 2 },
  GK: { shot_stopping: 3 },
};

describe("othersStats and staffScore", () => {
  const rows = [
    {
      leader_id: "me",
      assessment_scores: [{ category_id: "c1", subcategory_id: null, score: 9 }],
      assessment_attribute_scores: [{ attribute_key: "vision", score: 9 }],
    },
    {
      leader_id: "a",
      assessment_scores: [{ category_id: "c1", subcategory_id: null, score: 5 }],
      assessment_attribute_scores: [{ attribute_key: "vision", score: 6 }],
    },
    {
      leader_id: "b",
      assessment_scores: [{ category_id: "c1", subcategory_id: "s1", score: 7 }],
      assessment_attribute_scores: [{ attribute_key: "vision", score: 8 }],
    },
  ];

  it("leaves the leader's own scores out", () => {
    const stats = othersStats(rows, "me");
    expect(stats["attr:vision"]).toEqual({ sum: 14, n: 2, min: 6, max: 8 });
    expect(stats.c1).toEqual({ sum: 5, n: 1, min: 5, max: 5 });
    expect(stats["c1:s1"]).toEqual({ sum: 7, n: 1, min: 7, max: 7 });
  });

  it("adds the leader's current score to the staff average", () => {
    const stats = othersStats(rows, "me");
    expect(staffScore(stats["attr:vision"], 10)).toEqual({ avg: 8, n: 3, min: 6, max: 10 });
    expect(staffScore(stats["attr:vision"], undefined)).toEqual({ avg: 7, n: 2, min: 6, max: 8 });
    expect(staffScore(undefined, 4)).toEqual({ avg: 4, n: 1, min: 4, max: 4 });
    expect(staffScore(undefined, undefined)).toBeNull();
  });
});

describe("profileColumns", () => {
  it("lists every attribute of the position, the requirement profile's first, then scored, then the rest", () => {
    const columns = profileColumns({ profile, form: [], group: "CM", area: null, scored: new Set(["attr:speed"]) });
    expect(columns.map((c) => c.id)).toEqual(["technique", "game", "physical"]);
    const game = columns.find((c) => c.id === "game")!;
    expect(game.rows.slice(0, 2).map((r) => [r.key, r.importance])).toEqual([
      ["attr:vision", 3],
      ["attr:work_rate", 2],
    ]);
    expect(game.rows.some((r) => r.key === "attr:pressing" && r.importance === null)).toBe(true);
    expect(columns.find((c) => c.id === "physical")!.rows[0]).toMatchObject({ key: "attr:speed", importance: null });
    expect(columns.flatMap((c) => c.addable)).toEqual([]);
  });

  it("gives a goalkeeper the goalkeeping attributes but not the outfield ones they cover", () => {
    const columns = profileColumns({ profile, form: [], group: "GK", area: null, scored: new Set() });
    expect(columns.map((c) => c.id)).toContain("goalkeeping");
    const keys = columns.flatMap((c) => c.rows.map((r) => r.key));
    expect(keys).toContain("attr:gk_feet");
    expect(keys).not.toContain("attr:passing_short");
    expect(keys).toContain("attr:speed");
  });

  it("keeps an existing score on an attribute the position leaves out", () => {
    const outfield = profileColumns({ profile, form: [], group: "CM", area: null, scored: new Set(["attr:gk_feet"]) });
    expect(outfield.flatMap((c) => c.rows.map((r) => r.key))).toContain("attr:gk_feet");
    const keeper = profileColumns({ profile, form: [], group: "GK", area: null, scored: new Set(["attr:passing_long"]) });
    expect(keeper.flatMap((c) => c.rows.map((r) => r.key))).toContain("attr:passing_long");
  });

  it("leaves goalkeeping out for an outfield player", () => {
    expect(profileColumns({ profile, form: [], group: "CM", area: null, scored: new Set() }).map((c) => c.id)).not.toContain(
      "goalkeeping",
    );
  });

  it("lets the board look but not edit", () => {
    const columns = profileColumns({
      profile,
      form: [],
      group: "CM",
      area: "board",
      scored: new Set(["attr:speed"]),
    });
    const rows = columns.flatMap((c) => c.rows);
    expect(rows.find((r) => r.key === "attr:speed")!.editable).toBe(false);
    expect(rows.find((r) => r.key === "attr:vision")!.editable).toBe(false);
    expect(columns.flatMap((c) => c.addable)).toEqual([]);
  });

  it("uses the categories without a profile, splitting single ratings evenly", () => {
    const form = [
      { id: "a", name: "A", question: null, subcategories: [{ id: "x", name: "X" }] },
      ...["b", "c", "d", "e", "f", "g"].map((id) => ({ id, name: id.toUpperCase(), question: null, subcategories: [] })),
    ];
    const columns = profileColumns({ profile: null, form, group: null, area: null, scored: new Set() });
    expect(columns.map((c) => c.rows.map((r) => r.key))).toEqual([["a:x"], ["b", "c", "d"], ["e", "f", "g"]]);
  });
});

describe("groupFits", () => {
  it("scores each position with a profile, own and staff", () => {
    const fits = groupFits(profile, { "attr:vision": 8, "attr:passing_short": 6 }, { "attr:vision": { sum: 4, n: 1, min: 4, max: 4 } });
    const cm = fits.find((f) => f.group === "CM")!;
    expect(cm.mine).toBe(7);
    // Staff: vision (8+4)/2 = 6, passing 6 → 6.
    expect(cm.staff).toBe(6);
    // Others alone: only vision 4.
    expect(cm.others).toBe(4);
    expect(fits.find((f) => f.group === "GK")!.mine).toBeNull();
  });
});

describe("matchSummary", () => {
  it("counts matches played and keeps the last ratings", () => {
    const m = (rating: number | null, started = true, minutes = 90) => ({
      match: { opponentName: "X", playedOn: null },
      report: { players: [{ playerId: "p", started, minutes, rating }] },
    });
    const s = matchSummary([m(6), m(null, false, 0), m(8, false, 20), { match: { opponentName: "Y", playedOn: null }, report: null }], "p");
    expect(s).toEqual({ played: 2, started: 1, minutes: 110, avgRating: 7, form: [{ opponent: "X", rating: 6 }, { opponent: "X", rating: 8 }] });
  });
});
