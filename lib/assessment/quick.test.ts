import { describe, expect, it } from "vitest";
import { type FormCategory, type FormState, scoreKey } from "./form";
import { answeredCount, nextPositionLevel, parseScoreInput, ratingColumns, rowStatus } from "./quick";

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

const empty: FormState = {
  positions: {},
  scores: {},
  attendance: {},
  comment: "",
};
const complete: FormState = {
  ...empty,
  positions: { CM: 3 },
  scores: { [scoreKey(cat1, sub1)]: 7, [scoreKey(cat1, sub2)]: 6, [cat2]: 8 },
};

describe("ratingColumns", () => {
  it("has one column per category, or per subcategory when deepened, in form order", () => {
    expect(ratingColumns(categories).map((c) => [c.key, c.label, c.shortLabel])).toEqual([
      [scoreKey(cat1, sub1), "Teknik – Passningar", "Passningar"],
      [scoreKey(cat1, sub2), "Teknik – Avslut", "Avslut"],
      [cat2, "Fysik", "Fysik"],
    ]);
  });
});

describe("parseScoreInput", () => {
  it("accepts whole numbers 1–10", () => {
    expect(parseScoreInput("1")).toBe(1);
    expect(parseScoreInput(" 10 ")).toBe(10);
  });
  it("treats a cleared cell as no answer", () => {
    expect(parseScoreInput("")).toBe("empty");
    expect(parseScoreInput("  ")).toBe("empty");
  });
  it("rejects anything else", () => {
    for (const text of ["0", "11", "7.5", "-3", "a", "100"]) expect(parseScoreInput(text)).toBe("invalid");
  });
});

describe("nextPositionLevel", () => {
  it("steps Naturlig → Funkar bra → Kan spela → none", () => {
    expect(nextPositionLevel(undefined)).toBe(3);
    expect(nextPositionLevel(3)).toBe(2);
    expect(nextPositionLevel(2)).toBe(1);
    expect(nextPositionLevel(1)).toBeNull();
  });
});

describe("rowStatus", () => {
  it("is none for an untouched player", () => {
    expect(rowStatus(empty, categories, "none", false)).toBe("none");
  });
  it("is draft while required answers are missing", () => {
    expect(rowStatus({ ...empty, comment: "Bra" }, categories, "none", false)).toBe("draft");
    expect(rowStatus(empty, categories, "draft", false)).toBe("draft");
  });
  it("is ready when every required answer is there", () => {
    expect(rowStatus(complete, categories, "draft", false)).toBe("ready");
    expect(rowStatus(complete, categories, "none", false)).toBe("ready");
  });
  it("is submitted until the leader changes something, then ready again", () => {
    expect(rowStatus(complete, categories, "submitted", false)).toBe("submitted");
    expect(rowStatus(complete, categories, "submitted", true)).toBe("ready");
  });
  it("keeps skipped players skipped", () => {
    expect(rowStatus(complete, categories, "skipped", true)).toBe("skipped");
  });
});

describe("answeredCount", () => {
  it("counts positions and every rating", () => {
    expect(answeredCount(empty, categories)).toEqual({ done: 0, total: 4 });
    expect(answeredCount({ ...empty, scores: { [cat2]: 5 } }, categories)).toEqual({ done: 1, total: 4 });
    expect(answeredCount(complete, categories)).toEqual({ done: 4, total: 4 });
  });
});
