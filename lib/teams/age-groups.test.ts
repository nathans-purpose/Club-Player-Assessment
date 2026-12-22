import { describe, expect, it } from "vitest";
import { ageOf, cleanTeamNames, suggestedFormat, suggestedMinors } from "./age-groups";

describe("age groups", () => {
  it("reads the age from common team names", () => {
    expect(ageOf("U17")).toBe(17);
    expect(ageOf("P15")).toBe(15);
    expect(ageOf("F12 Blå")).toBe(12);
    expect(ageOf("Herr A")).toBeNull();
    expect(ageOf("Herr U21")).toBe(21);
  });

  it("suggests the usual game format", () => {
    expect(suggestedFormat("Herr A")).toBe(11);
    expect(suggestedFormat("U16")).toBe(11);
    expect(suggestedFormat("U14")).toBe(9);
    expect(suggestedFormat("U11")).toBe(7);
    expect(suggestedFormat("U8")).toBe(5);
  });

  it("marks U19 and younger as having minors", () => {
    expect(suggestedMinors("U19")).toBe(true);
    expect(suggestedMinors("U12")).toBe(true);
    expect(suggestedMinors("Herr U21")).toBe(false);
    expect(suggestedMinors("Dam A")).toBe(false);
  });

  it("drops empty and repeated names", () => {
    expect(cleanTeamNames(["  U19 ", "u19", "", "U17", "Herr  A"], ["Herr A"])).toEqual(["U19", "U17"]);
  });
});
