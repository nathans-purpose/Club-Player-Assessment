import { describe, expect, it } from "vitest";
import { isPublicPath, mustStayOnPasswordPage } from "./proxy";

describe("isPublicPath", () => {
  it.each(["/logga-in", "/auth/callback", "/kom-igang", "/kom-igang/", "/integritet", "/villkor", "/valkommen", "/sa-fungerar-det", "/arena"])(
    "%s is public",
    (path) => {
      expect(isPublicPath(path)).toBe(true);
    },
  );

  it.each(["/", "/kom-igang/klubb", "/kom-igang/abc/spelare", "/inbjudan/abc", "/logga-inx"])(
    "%s needs a session",
    (path) => {
      expect(isPublicPath(path)).toBe(false);
    },
  );
});

describe("mustStayOnPasswordPage", () => {
  it("sends a person with a temporary password away from everything but choosing a password", () => {
    expect(mustStayOnPasswordPage("/")).toBe(true);
    expect(mustStayOnPasswordPage("/klubb/abc/hem")).toBe(true);
    expect(mustStayOnPasswordPage("/konto")).toBe(true);
    expect(mustStayOnPasswordPage("/admin")).toBe(true);
    expect(mustStayOnPasswordPage("/kom-igang")).toBe(true);
    expect(mustStayOnPasswordPage("/byt-losenord")).toBe(false);
    expect(mustStayOnPasswordPage("/logga-in")).toBe(false);
    expect(mustStayOnPasswordPage("/integritet")).toBe(false);
  });
});
