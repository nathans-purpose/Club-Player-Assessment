import { describe, expect, it } from "vitest";
import { MIN_PASSWORD_LENGTH } from "./config";
import { generateTemporaryPassword, tempPasswordState } from "./temp-password";

describe("temporary passwords", () => {
  it("are long enough, readable and different every time", () => {
    const a = generateTemporaryPassword();
    expect(a).toMatch(/^[a-zA-Z2-9]{4}-[a-zA-Z2-9]{4}-[a-zA-Z2-9]{4}$/);
    expect(a).not.toMatch(/[01lIO]/);
    expect(a.length).toBeGreaterThanOrEqual(MIN_PASSWORD_LENGTH);
    expect(new Set(Array.from({ length: 50 }, generateTemporaryPassword)).size).toBe(50);
  });

  it("reads the state from app_metadata", () => {
    const now = Date.parse("2026-12-29T12:00:00Z");
    expect(tempPasswordState(undefined, now)).toBe("none");
    expect(tempPasswordState({ temp_password_until: null }, now)).toBe("none");
    expect(tempPasswordState({ temp_password_until: "2027-01-05T12:00:00Z" }, now)).toBe("active");
    expect(tempPasswordState({ temp_password_until: "2026-12-28T12:00:00Z" }, now)).toBe("expired");
  });
});
