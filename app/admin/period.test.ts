import { describe, expect, it } from "vitest";
import { swedishMidnight } from "./period";

describe("swedishMidnight", () => {
  it("is 23:00 UTC the day before in winter and 22:00 in summer", () => {
    expect(swedishMidnight(new Date("2026-12-29T13:00:00Z")).toISOString()).toBe("2026-12-28T23:00:00.000Z");
    expect(swedishMidnight(new Date("2026-07-01T10:00:00Z")).toISOString()).toBe("2026-06-30T22:00:00.000Z");
  });
});
