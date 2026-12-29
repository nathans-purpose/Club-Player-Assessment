import { describe, expect, it } from "vitest";
import { accessMessage, clubInviteIntro, formatInviteExpiry, invitePath, loginMessage, mailtoHref } from "./invites";

describe("invites", () => {
  it("builds the old invite path", () => {
    expect(invitePath("abc123")).toBe("/inbjudan/abc123");
  });

  it("formats the expiry date in Swedish, in Swedish time", () => {
    expect(formatInviteExpiry("2026-10-16T23:30:00Z")).toBe("17 oktober");
  });

  it("builds a mailto link with the sign-in details in the body", () => {
    const body = loginMessage({
      intro: clubInviteIntro("Exempelklubben IF", "Regia", "leader"),
      loginUrl: "https://app.example/logga-in",
      email: "ny+test@example.com",
      password: "abcd-efgh-jkmn",
      expires: "17 oktober",
    });
    const url = new URL(mailtoHref("ny+test@example.com", "Inbjudan till Exempelklubben IF i Regia", body));
    expect(url.protocol).toBe("mailto:");
    expect(decodeURIComponent(url.pathname)).toBe("ny+test@example.com");
    expect(url.searchParams.get("subject")).toBe("Inbjudan till Exempelklubben IF i Regia");
    const sent = url.searchParams.get("body")!;
    expect(sent).toContain("som ledare i Exempelklubben IF");
    expect(sent).toContain("Tillfälligt lösenord: abcd-efgh-jkmn");
    expect(sent).toContain("https://app.example/logga-in");
    expect(sent).not.toContain("/inbjudan/");
  });

  it("tells someone with an account to sign in as usual", () => {
    expect(accessMessage({ intro: "Du är inbjuden.", loginUrl: "https://a.b/logga-in" })).toContain("Logga in som vanligt");
  });
});
