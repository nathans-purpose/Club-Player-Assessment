import { describe, expect, it } from "vitest";
import { clubLabel, parseShortName } from "./label";

describe("clubLabel", () => {
  it("uses the short name when set", () => {
    expect(clubLabel({ name: "Solna FC", shortName: "SFC" })).toBe("SFC");
  });
  it("falls back to the club name", () => {
    expect(clubLabel({ name: "Solna FC", shortName: null })).toBe("Solna FC");
    expect(clubLabel({ name: "Solna FC", shortName: " " })).toBe("Solna FC");
  });
});

describe("parseShortName", () => {
  it("upper-cases and trims", () => {
    expect(parseShortName(" sfc ")).toBe("SFC");
    expect(parseShortName("åik")).toBe("ÅIK");
  });
  it("treats empty as no short name", () => {
    expect(parseShortName("  ")).toBeNull();
  });
  it("refuses spaces, signs and wrong lengths", () => {
    expect(parseShortName("S")).toBe("invalid");
    expect(parseShortName("SOLNAF")).toBe("invalid");
    expect(parseShortName("S FC")).toBe("invalid");
    expect(parseShortName("S-FC")).toBe("invalid");
  });
});
