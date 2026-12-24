import { describe, expect, it } from "vitest";
import { summarizePlayer } from "../calc";
import type { Profile } from "./fit";
import { attributeRatings, hasProfile, ideaCategories, ideaScoreRows, topScoreAttributes } from "./rating";

const empty: Profile = { GK: {}, CB: {}, FB: {}, CM: {}, W: {}, ST: {} };
const profile: Profile = { ...empty, CB: { heading: 3, strength: 3, passing_long: 2 }, GK: { shot_stopping: 3 } };

describe("playing-idea ratings", () => {
  it("only a saved profile switches the card to attributes", () => {
    expect(hasProfile(null)).toBe(false);
    expect(hasProfile(empty)).toBe(false);
    expect(hasProfile(profile)).toBe(true);
  });

  it("the card asks the position's attributes, important first, within the role's area", () => {
    expect(attributeRatings(profile, "CB", null).map((r) => [r.id, r.important])).toEqual([
      ["attr:heading", true],
      ["attr:strength", true],
      ["attr:passing_long", false],
    ]);
    expect(attributeRatings(profile, "CB", "coaching").map((r) => r.id)).toEqual(["attr:heading", "attr:strength", "attr:passing_long"]);
    expect(attributeRatings(profile, "CB", "board")).toEqual([]);
  });

  it("the bar is set on the important attributes", () => {
    expect(topScoreAttributes(profile, null).map((r) => r.id)).toEqual(["attr:heading", "attr:strength", "attr:shot_stopping"]);
  });

  it("summaries group the attributes per attribute group", () => {
    const categories = ideaCategories(profile);
    expect(categories.map((c) => c.name)).toEqual(["Identitet: Teknik", "Identitet: Fysik", "Identitet: Målvakt"]);
    const scores = ideaScoreRows([
      { attribute_key: "heading", score: 8 },
      { attribute_key: "passing_long", score: 6 },
      { attribute_key: "strength", score: 5 },
      { attribute_key: "gone", score: 1 },
    ]);
    const summary = summarizePlayer(categories, [
      { leaderId: "a", status: "submitted", scores, positions: [], attendance: [] },
    ]);
    expect(summary.categories.map((c) => c.average)).toEqual([7, 5, null]);
  });
});
