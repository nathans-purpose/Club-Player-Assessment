import { describe, expect, it } from "vitest";
import { assignmentState, isLate, myOpenPart, profileTitle, suggestedAttributes, suggestedPriorities } from "./assignments";

describe("scouting assignments", () => {
  it("titles a player type from position and age", () => {
    expect(profileTitle("FB", 19, 24)).toBe("Ytterback, 19–24 år");
    expect(profileTitle("ST", null, 23)).toBe("Anfallare, upp till 23 år");
    expect(profileTitle(null, null, null)).toBe("Spelare");
  });

  it("starts a player type with the profile's attributes, Viktigt first", () => {
    expect(suggestedAttributes({ crossing: 2, speed: 3, endurance: 3 })).toEqual(["speed", "endurance", "crossing"]);
    expect(suggestedAttributes(undefined)).toEqual([]);
  });

  it("orders priorities: short positions first, most missing first, then thin ones", () => {
    expect(
      suggestedPriorities([
        { group: "GK", status: "thin", missing: 0 },
        { group: "FB", status: "short", missing: 1 },
        { group: "ST", status: "short", missing: 2 },
        { group: "CM", status: "ok", missing: 0 },
      ]),
    ).toEqual([
      { group: "ST", level: "urgent" },
      { group: "FB", level: "urgent" },
      { group: "GK", level: "high" },
    ]);
  });

  it("knows where an assignment stands", () => {
    expect(assignmentState({ status: "new", people: [] })).toBe("toDistribute");
    expect(assignmentState({ status: "active", people: [] })).toBe("free");
    expect(assignmentState({ status: "active", people: [{ userId: "a", name: "A", doneAt: null }] })).toBe("working");
    expect(assignmentState({ status: "done", people: [] })).toBe("done");
    expect(isLate({ status: "active", dueOn: "2027-01-01" }, "2027-01-02")).toBe(true);
    expect(isLate({ status: "done", dueOn: "2027-01-01" }, "2027-01-02")).toBe(false);
    expect(myOpenPart({ status: "active", people: [{ userId: "a", name: "A", doneAt: null }] }, "a")).toBe(true);
    expect(myOpenPart({ status: "active", people: [{ userId: "a", name: "A", doneAt: "x" }] }, "a")).toBe(false);
  });
});
