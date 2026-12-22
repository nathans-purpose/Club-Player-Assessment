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
  it("groups the position's attributes and anything scored, and marks importance", () => {
    const columns = profileColumns({ profile, form: [], group: "CM", area: null, scored: new Set(["attr:speed"]) });
    expect(columns.map((c) => c.id)).toEqual(["technique", "game", "physical"]);
    const game = columns.find((c) => c.id === "game")!;
    expect(game.rows.map((r) => [r.key, r.importance])).toEqual([
      ["attr:vision", 3],
      ["attr:work_rate", 2],
    ]);
    expect(columns.find((c) => c.id === "physical")!.rows[0]).toMatchObject({ key: "attr:speed", importance: null });
    expect(game.addable.some((a) => a.key === "attr:pressing")).toBe(true);
  });

  it("shows goalkeeping for a goalkeeper only", () => {
    expect(profileColumns({ profile, form: [], group: "GK", area: null, scored: new Set() }).map((c) => c.id)).toContain(
      "goalkeeping",
    );
  });

  it("lets the fitness coach edit physical attributes only", () => {
    const columns = profileColumns({
      profile,
      form: [],
      group: "CM",
      area: "fitness",
      scored: new Set(["attr:speed"]),
    });
    const rows = columns.flatMap((c) => c.rows);
    expect(rows.find((r) => r.key === "attr:speed")!.editable).toBe(true);
    expect(rows.find((r) => r.key === "attr:vision")!.editable).toBe(false);
    expect(columns.flatMap((c) => c.addable).every((a) => ["attr:endurance", "attr:strength", "attr:jumping", "attr:agility"].includes(a.key))).toBe(true);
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
