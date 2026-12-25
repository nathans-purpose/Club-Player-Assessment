import { describe, expect, it } from "vitest";
import { addDays, formatDays, INJURY_TYPES, injuryLabel, isInjuryTypeKey, needsGuardian } from "./injuries";

describe("injury types", () => {
  it("have unique keys the database accepts and sane ranges", () => {
    const keys = INJURY_TYPES.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const t of INJURY_TYPES) {
      expect(t.key).toMatch(/^[a-z0-9_]{1,40}$/);
      expect(t.min).toBeLessThanOrEqual(t.typical);
      expect(t.typical).toBeLessThanOrEqual(t.max);
    }
    expect(isInjuryTypeKey("other")).toBe(true);
    expect(isInjuryTypeKey("broken")).toBe(false);
  });

  it("show the time the way a coach plans", () => {
    expect(formatDays(1, 3)).toBe("1–3 dagar");
    expect(formatDays(7, 22)).toBe("1–3 veckor");
    expect(formatDays(173, 238)).toBe("6–8 månader");
    expect(formatDays(21, 28)).toBe("3–4 veckor");
  });

  it("an own type keeps its own name", () => {
    expect(injuryLabel("other", "Bruten tå")).toBe("Bruten tå");
    expect(injuryLabel("cold", null)).toBe("Förkylning utan feber");
  });

  it("adds days across months and asks for a guardian under 16", () => {
    expect(addDays("2027-01-28", 5)).toBe("2027-02-02");
    expect(needsGuardian(2012, 2027)).toBe(true);
    expect(needsGuardian(2011, 2027)).toBe(false);
    expect(needsGuardian(null, 2027)).toBe(null);
  });
});
