import { describe, expect, it } from "vitest";
import { clubMenu } from "@/lib/navigation/menu";
import { ALL_FEATURES, isMenuItemOff, parseFeatures } from "./features";

describe("parseFeatures", () => {
  it("keeps known parts once, in the standard order", () => {
    expect(parseFeatures(["season", "scouting", "season", "x", 3, null])).toEqual(["scouting", "season"]);
  });
  it("gives nothing for nothing", () => {
    expect(parseFeatures(null)).toEqual([]);
    expect(parseFeatures([])).toEqual([]);
  });
});

describe("isMenuItemOff", () => {
  it("never turns off the core", () => {
    for (const item of ["home", "notices", "messages", "squad", "playingIdea"] as const) expect(isMenuItemOff(item, [])).toBe(false);
  });
  it("turns off parts the club didn't choose", () => {
    expect(isMenuItemOff("scouting", ["match"])).toBe(true);
    expect(isMenuItemOff("match", ["match"])).toBe(false);
    expect(isMenuItemOff("tactics", ["match"])).toBe(true);
  });
});

describe("clubMenu with the club's parts", () => {
  const base = { isAdmin: true, hasTeam: true, canScout: true };
  it("shows every part when all are on", () => {
    expect(clubMenu({ ...base, area: null, features: ALL_FEATURES }).main).toEqual([
      "home",
      "notices",
      "messages", "calendar",
      "squad",
      "datahub",
      "tactics",
      "scouting",
      "training",
      "match",
      "playingIdea",
      "season",
    ]);
  });
  it("hides parts that are off, also from an admin's Fler sidor", () => {
    const menu = clubMenu({ ...base, area: "board", features: ["season"] });
    expect(menu.main).toEqual(["home", "notices", "messages", "calendar", "datahub", "playingIdea", "season"]);
    expect(menu.more).toEqual(["squad"]);
  });
});
