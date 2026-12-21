import { describe, expect, it } from "vitest";
import { type FormCategory, scoreKey } from "./form";
import { bestSoFar, type GivenScore, ratingColumns, scaleView } from "./scale";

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

const given = (entries: [string, number][]): GivenScore[] =>
  entries.map(([name, score]) => ({ playerId: name.toLowerCase(), name, score }));

describe("ratingColumns", () => {
  it("has one rating per category, or per subcategory when deepened, in form order", () => {
    expect(ratingColumns(categories).map((c) => [c.key, c.label])).toEqual([
      [scoreKey(cat1, sub1), "Teknik – Passningar"],
      [scoreKey(cat1, sub2), "Teknik – Avslut"],
      [cat2, "Fysik"],
    ]);
  });
});

describe("scaleView", () => {
  const scores = given([
    ["Lucas", 9],
    ["Noah", 8],
    ["Melvin", 8],
    ["Albin", 7],
    ["Theo", 5],
    ["Hugo", 5],
    ["Isak", 4],
  ]);

  it("shows the three highest and three lowest, best first", () => {
    const view = scaleView(scores, "sixten", undefined);
    expect(view.top.map((s) => s.name)).toEqual(["Lucas", "Melvin", "Noah"]);
    expect(view.bottom.map((s) => s.name)).toEqual(["Hugo", "Theo", "Isak"]);
    expect(view).toMatchObject({ place: null, total: 7 });
  });

  it("places the current player; ties share the better place", () => {
    expect(scaleView(scores, "sixten", 7)).toMatchObject({ place: 4, total: 8 });
    expect(scaleView(scores, "sixten", 10)).toMatchObject({ place: 1, total: 8 });
    expect(scaleView(scores, "sixten", 1)).toMatchObject({ place: 8, total: 8 });
  });

  it("leaves the current player's saved score out of the others", () => {
    const view = scaleView(scores, "lucas", 6);
    expect(view.top.map((s) => s.name)).toEqual(["Melvin", "Noah", "Albin"]);
    expect(view).toMatchObject({ place: 4, total: 7 });
  });

  it("never repeats a player in top and bottom on a short scale", () => {
    const view = scaleView(
      given([
        ["A", 9],
        ["B", 7],
        ["C", 5],
        ["D", 3],
      ]),
      "x",
      undefined,
    );
    expect(view.top.map((s) => s.name)).toEqual(["A", "B", "C"]);
    expect(view.bottom.map((s) => s.name)).toEqual(["D"]);
    expect(scaleView([], "x", 5)).toMatchObject({ top: [], bottom: [], place: 1, total: 1 });
  });
});

describe("bestSoFar", () => {
  it("is the highest score, or none", () => {
    expect(
      bestSoFar(
        given([
          ["Noah", 8],
          ["Lucas", 9],
        ]),
      )?.name,
    ).toBe("Lucas");
    expect(bestSoFar([])).toBeNull();
  });
});
