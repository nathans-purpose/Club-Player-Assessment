import { describe, expect, it } from "vitest";
import { cleanPersonName, namePath, personName } from "./profile";

describe("cleanPersonName", () => {
  it("trims and squeezes spaces", () => {
    expect(cleanPersonName("  Anna   Svensson ")).toEqual({ name: "Anna Svensson" });
  });

  it("drops invisible and direction-turning characters", () => {
    expect(cleanPersonName("An\u200Bna\u202E Svensson\u200D")).toEqual({ name: "Anna Svensson" });
    expect(cleanPersonName("Anna\tSvensson")).toEqual({ name: "Anna Svensson" });
    expect(cleanPersonName("\u200B\u200B")).toHaveProperty("error");
  });

  it("refuses blank names, email addresses and very long names", () => {
    expect(cleanPersonName("   ")).toHaveProperty("error");
    expect(cleanPersonName("anna@example.se")).toHaveProperty("error");
    expect(cleanPersonName("x".repeat(81))).toHaveProperty("error");
  });
});

describe("personName", () => {
  it("falls back to something neutral, never an address", () => {
    expect(personName(null, "Huvudtränare")).toBe("Huvudtränare");
    expect(personName(" Leo ", "Ledare")).toBe("Leo");
  });
});

describe("namePath", () => {
  it("keeps where the person was going", () => {
    expect(namePath("/klubb/1/hem")).toBe("/konto/namn?next=%2Fklubb%2F1%2Fhem");
    expect(namePath("/")).toBe("/konto/namn");
  });
});
