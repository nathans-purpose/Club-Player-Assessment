import { describe, expect, it } from "vitest";
import { staffAccess } from "@/lib/staff-tabs/access";
import { buildNotices, todoCount, withoutDismissed, type NoticeFacts } from "./notices";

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
  squadToConfirm: null,
  seasonDatesMissing: false,
  ...over,
});

describe("buildNotices", () => {
  it("tells the head scout, the scouts and the sender about assignments", () => {
    const notices = buildNotices(facts({ area: "scouting", scoutAssignments: { toDistribute: 2, mine: 1, free: 1, doneForMe: 1 } }));
    const assign = notices.filter((n) => n.key.startsWith("assign-"));
    expect(assign.map((n) => [n.key, n.kind])).toEqual([
      ["assign-distribute", "todo"],
      ["assign-mine", "todo"],
      ["assign-free", "info"],
      ["assign-done", "info"],
    ]);
    expect(assign[0].text).toBe("2 nya uppdrag från sportchefen väntar på att du fördelar dem.");
    expect(assign.every((n) => n.href === "/klubb/c1/scouting/uppdrag")).toBe(true);
    expect(buildNotices(facts({ scoutAssignments: { toDistribute: 0, mine: 0, free: 0, doneForMe: 0 } }))).toEqual([]);
  });

  it("tells the sporting director about unread reports from the recruitment team", () => {
    const notices = buildNotices(facts({ area: "sporting", scoutAssignments: { toDistribute: 0, mine: 0, free: 0, doneForMe: 0, unreadReports: 2 } }));
    expect(notices.map((n) => [n.key, n.kind, n.text, n.href])).toEqual([
      ["scout-reports", "todo", "2 nya rapporter från rekryteringsteamet.", "/klubb/c1/scouting/rapporter"],
    ]);
  });

  it("tells the recruitment team about unread answers from the sporting director", () => {
    const notices = buildNotices(facts({ area: "scouting", scoutAssignments: { toDistribute: 0, mine: 0, free: 0, doneForMe: 0, unreadReplies: 1 } }));
    expect(notices.map((n) => [n.key, n.text, n.href])).toEqual([["scout-replies", "1 nytt svar på era rapporter.", "/klubb/c1/scouting/rapporter"]]);
  });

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

describe("season notices", () => {
  it("asks those who confirm the squad to mark the players left", () => {
    const notices = buildNotices(facts({ squadToConfirm: { left: 6, total: 24, leagueStart: "11 april 2027" } }));
    expect(notices).toContainEqual(
      expect.objectContaining({
        key: "squad",
        kind: "todo",
        text: "Serien börjar 11 april 2027. Markera vilka spelare som är kvar i truppen: 6 av 24 återstår.",
      }),
    );
    expect(buildNotices(facts({ squadToConfirm: { left: 0, total: 24, leagueStart: "11 april 2027" } }))).toEqual([]);
  });

  it("asks admins to fill in the season's dates", () => {
    expect(buildNotices(facts({ isAdmin: true, seasonDatesMissing: true })).map((n) => n.key)).toContain("season");
    expect(buildNotices(facts({ seasonDatesMissing: true })).map((n) => n.key)).not.toContain("season");
  });

  it("asks to start the next season first, linking to the start steps", () => {
    const notices = buildNotices(facts({ playersLeft: 2, seasonToStart: { current: "2026", next: "2027" } }));
    expect(notices[0]).toMatchObject({ key: "new-season", href: "/klubb/c1/ny-sasong", action: "Starta säsong 2027" });
  });
});

describe("withoutDismissed (Rensa, TJ 2026-12-29)", () => {
  const assess = (left: number) => buildNotices(facts({ playersLeft: left })).filter((n) => n.key === "assess");

  it("hides a removed notice while its number stays the same or goes down", () => {
    const [notice] = assess(5);
    const removed = [{ key: "assess", count: 5, text: notice.text }];
    expect(withoutDismissed(assess(5), removed)).toEqual([]);
    expect(withoutDismissed(assess(3), removed)).toEqual([]);
  });

  it("brings it back when something new happens", () => {
    const removed = [{ key: "assess", count: 5, text: assess(5)[0].text }];
    expect(withoutDismissed(assess(6), removed).map((n) => n.key)).toEqual(["assess"]);
  });

  it("goes by the text for a notice without a number", () => {
    const notices = buildNotices(facts({ unavailable: 1 }));
    const text = notices.find((n) => n.key === "availability")!.text;
    expect(withoutDismissed(notices, [{ key: "availability", count: null, text }])).toEqual([]);
    const changed = buildNotices(facts({ unavailable: 1, limited: 1 }));
    expect(withoutDismissed(changed, [{ key: "availability", count: null, text }]).map((n) => n.key)).toEqual(["availability"]);
  });

  it("leaves other notices alone", () => {
    const notices = buildNotices(facts({ playersLeft: 2, unavailable: 1 }));
    expect(withoutDismissed(notices, [{ key: "assess", count: 2, text: "" }]).map((n) => n.key)).toEqual(["availability"]);
  });
});
