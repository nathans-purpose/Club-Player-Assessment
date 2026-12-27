import { describe, expect, it } from "vitest";
import { ATTRIBUTE_KEYS, ATTRIBUTES } from "@/lib/playing-idea/attributes";
import type { Profile } from "@/lib/playing-idea/fit";
import { effectiveProfile, listProfile, parseAssessmentList, shownMode } from "./mode";

const empty: Profile = { GK: {}, CB: {}, FB: {}, CM: {}, W: {}, ST: {} };
const stored: Profile = { ...empty, ST: { finishing: 3, off_ball_runs: 2 } };

describe("effectiveProfile", () => {
  it("per position uses the saved profile, or the categories without one", () => {
    expect(effectiveProfile("position", stored, {})).toBe(stored);
    expect(effectiveProfile("position", null, {})).toBeNull();
    expect(effectiveProfile(null, stored, {})).toBe(stored);
    expect(effectiveProfile(null, null, {})).toBeNull();
  });

  it("all: every attribute for goalkeepers, all but the goalkeeping ones for the rest", () => {
    const profile = effectiveProfile("all", stored, {})!;
    expect(Object.keys(profile.GK)).toHaveLength(ATTRIBUTE_KEYS.length);
    const outfield = ATTRIBUTE_KEYS.filter((k) => ATTRIBUTES[k].group !== "goalkeeping");
    expect(Object.keys(profile.ST).sort()).toEqual([...outfield].sort());
    expect(profile.ST.finishing).toBe(2);
  });

  it("custom: the own list for everyone, keeping Viktigt; empty falls back to the categories", () => {
    const profile = effectiveProfile("custom", stored, { passing_short: 3, speed: 2, shot_stopping: 2 })!;
    expect(profile.ST).toEqual({ passing_short: 3, speed: 2 });
    expect(profile.CB).toEqual({ passing_short: 3, speed: 2 });
    expect(profile.GK).toEqual({ passing_short: 3, speed: 2, shot_stopping: 2 });
    expect(effectiveProfile("custom", stored, {})).toBeNull();
  });
});

describe("listProfile and parseAssessmentList", () => {
  it("drops unknown attributes and importances", () => {
    expect(parseAssessmentList({ speed: 2, passing_short: 3, made_up: 2, finishing: 5 })).toEqual({ speed: 2, passing_short: 3 });
    expect(parseAssessmentList(null)).toEqual({});
    expect(parseAssessmentList(["speed"])).toEqual({});
  });

  it("gives every position group its own copy", () => {
    const profile = listProfile({ speed: 2 });
    profile.ST.speed = 3;
    expect(profile.CB.speed).toBe(2);
  });
});

describe("shownMode", () => {
  it("shows per position for a team with a saved profile that never chose", () => {
    expect(shownMode(null, stored)).toBe("position");
    expect(shownMode(null, null)).toBeNull();
    expect(shownMode(null, empty)).toBeNull();
    expect(shownMode("all", stored)).toBe("all");
  });
});
