import { describe, expect, it } from "vitest";
import { staffAccess } from "@/lib/staff-tabs/access";
import { buildNotices, todoCount, type NoticeFacts } from "./notices";

const facts = (over: Partial<NoticeFacts> = {}): NoticeFacts => ({
  clubId: "c1",
  area: "coaching",
  isAdmin: false,
  access: staffAccess(over.area === undefined ? "coaching" : over.area, over.isAdmin ?? false),
  playersLeft: 0,
  unavailable: 0,
  limited: 0,
  matchesWithoutReport: 0,
  signingTargets: 0,
  hasProfile: true,
  guardianInfoPending: false,
  openInvites: 0,
  ...over,
});

describe("buildNotices", () => {
  it("is empty when nothing is waiting", () => {
    expect(buildNotices(facts())).toEqual([]);
  });

  it("tells a coach what is left to do, with links into the club", () => {
    const notices = buildNotices(facts({ playersLeft: 4, matchesWithoutReport: 1, unavailable: 2, limited: 1 }));
    expect(notices.map((n) => n.key)).toEqual(["assess", "matches", "availability"]);
    expect(notices[0]).toMatchObject({
      text: "Du har 4 spelare kvar att bedöma den här säsongen.",
      href: "/klubb/c1/spelare",
    });
    expect(notices[1].text).toBe("1 spelad match saknar utvärdering.");
    expect(notices[2].text).toBe("2 spelare är inte spelbara och 1 spelare är begränsade.");
    expect(todoCount(notices)).toBe(2);
  });

  it("follows the role: the board gets signings, not assessments or availability", () => {
    const notices = buildNotices(
      facts({ area: "board", playersLeft: 4, unavailable: 2, matchesWithoutReport: 3, signingTargets: 2 }),
    );
    expect(notices.map((n) => n.key)).toEqual(["targets"]);
  });

  it("gives admins the club's open tasks", () => {
    const notices = buildNotices(
      facts({ area: "board", isAdmin: true, hasProfile: false, guardianInfoPending: true, openInvites: 1 }),
    );
    expect(notices.map((n) => [n.key, n.kind])).toEqual([
      ["profile", "info"],
      ["guardian", "todo"],
      ["invites", "info"],
    ]);
    expect(notices.at(-1)).toMatchObject({ text: "1 inbjudan väntar på svar.", href: "/kom-igang/c1/ledare" });
  });
});

describe("buildNotices for an admin without a role", () => {
  it("asks for the kravprofil as a to-do", () => {
    const [notice] = buildNotices(facts({ area: null, isAdmin: true, hasProfile: false }));
    expect(notice).toMatchObject({ key: "profile", kind: "todo" });
  });
});
