import { describe, expect, it } from "vitest";
import { type FormCategory, scoreKey } from "./form";
import type { SquadGroup } from "../players/squad-groups";
import { bestSoFar, type GivenScore, ratingColumns, scaleTops } from "./scale";

const cat1 = "11111111-1111-4111-8111-111111111111";
const cat2 = "22222222-2222-4222-8222-222222222222";
const sub1 = "33333333-3333-4333-8333-333333333333";
const sub2 = "44444444-4444-4444-8444-444444444444";

const categories: FormCategory[] = [
  {
    id: cat1,
    name: "Teknik",
    question: "Bollen?",
    subcategories: [
      { id: sub1, name: "Passningar" },
      { id: sub2, name: "Avslut" },
    ],
  },
  { id: cat2, name: "Fysik", question: null, subcategories: [] },
];

const given = (entries: [string, number, SquadGroup | null][]): GivenScore[] =>
  entries.map(([name, score, squadGroup]) => ({ playerId: name.toLowerCase(), name, squadGroup, score }));

describe("ratingColumns", () => {
  it("has one rating per category, or per subcategory when deepened, in form order", () => {
    expect(ratingColumns(categories).map((c) => [c.key, c.label])).toEqual([
      [scoreKey(cat1, sub1), "Teknik – Passningar"],
      [scoreKey(cat1, sub2), "Teknik – Avslut"],
      [cat2, "Fysik"],
    ]);
  });
});

describe("scaleTops", () => {
  const scores = given([
    ["Lucas", 9, "MF"],
    ["Noah", 8, "MF"],
    ["Melvin", 9, "AN"],
    ["Albin", 7, "MV"],
    ["Hugo", 6, "MV"],
    ["Isak", 4, "FÖ"],
    ["Okänd", 5, null],
  ]);

  it("shows the highest in the team and in the player's group, with ties", () => {
    const tops = scaleTops(scores, "sixten", "MV");
    expect(tops.team.map((s) => s.name)).toEqual(["Lucas", "Melvin"]);
    expect(tops.group.map((s) => [s.name, s.score])).toEqual([["Albin", 7]]);
  });

  it("leaves out the player being rated", () => {
    const tops = scaleTops(scores, "lucas", "MF");
    expect(tops.team.map((s) => s.name)).toEqual(["Melvin"]);
    expect(tops.group.map((s) => s.name)).toEqual(["Noah"]);
  });

  it("has no group line for a player without a group, or a group nobody is rated in yet", () => {
    expect(scaleTops(scores, "x", null).group).toEqual([]);
    expect(scaleTops(given([["Lucas", 9, "MF"]]), "x", "MV")).toMatchObject({ group: [] });
    expect(scaleTops([], "x", "MV")).toEqual({ team: [], group: [] });
  });
});

describe("bestSoFar", () => {
  it("is the highest score, or none", () => {
    expect(
      bestSoFar(
        given([
          ["Noah", 8, "MF"],
          ["Lucas", 9, "MF"],
        ]),
      )?.name,
    ).toBe("Lucas");
    expect(bestSoFar([])).toBeNull();
  });
});
