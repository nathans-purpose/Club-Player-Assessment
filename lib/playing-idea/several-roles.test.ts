import { describe, expect, it } from "vitest";
import { clubMenu } from "@/lib/navigation/menu";
import { buildNotices } from "@/lib/navigation/notices";
import { staffAccess } from "@/lib/staff-tabs/access";
import { actingRoles, canReadPart, ownParts, roleChoices, topLevel, writableParts, type Part, type StaffRole } from "./staff";

// One person can hold several roles (TJ, 2026-12-25): they may do and see
// what each of their roles may, and the menu holds every role's pages.

const role = (area: StaffRole["area"], key: string | null, level: StaffRole["level"]): StaffRole => ({ id: key ?? area, key, name: key ?? area, level, area });
const HEAD = role("coaching", "head_coach", 3);
const BOARD = role("board", "board", 1);
const MARKETING = role("marketing", "marketing", 3);
const noRules = { club_line: [], goals: [], finance: [], squad: [], game: [], physical: [] } as Record<Part, string[]>;

describe("several roles", () => {
  it("the identity parts add up, and the highest level counts for hiding answers", () => {
    expect(ownParts([HEAD, BOARD])).toEqual(["club_line", "goals", "squad", "game", "physical"]);
    expect(writableParts({ myRole: [MARKETING, BOARD], isAdmin: false, heldRoles: [] })).toEqual(["club_line", "goals"]);
    expect(canReadPart([MARKETING], "goals", noRules)).toBe(false);
    expect(canReadPart([MARKETING, BOARD], "goals", noRules)).toBe(true);
    expect(topLevel([HEAD, BOARD])).toBe(1);
    expect(topLevel([])).toBeNull();
  });

  it("Identitet fills in one role's part at a time, the one chosen, else the main role's (TJ, 2026-12-26)", () => {
    const ASSISTANT = role("coaching", "assistant_coach", 3);
    expect(actingRoles([HEAD, BOARD], null)).toEqual([HEAD]);
    expect(actingRoles([HEAD, BOARD], "board")).toEqual([BOARD]);
    expect(actingRoles([HEAD, BOARD], "medical")).toEqual([HEAD]);
    expect(actingRoles([HEAD, ASSISTANT, BOARD], "coaching")).toEqual([HEAD, ASSISTANT]);
    expect(actingRoles([], "board")).toEqual([]);
    expect(writableParts({ myRole: actingRoles([HEAD, BOARD], null), isAdmin: true, heldRoles: [HEAD, BOARD] })).toEqual(["squad", "game", "physical"]);
    expect(writableParts({ myRole: actingRoles([HEAD, BOARD], "board"), isAdmin: true, heldRoles: [HEAD, BOARD] })).toEqual(["club_line", "goals"]);
    expect(roleChoices([HEAD, ASSISTANT, BOARD])).toEqual([
      { area: "coaching", name: "head_coach" },
      { area: "board", name: "board" },
    ]);
  });

  it("the rights in Scouting, Match and Träning add up", () => {
    expect(staffAccess(["medical"], false).writeMatches).toBe(false);
    expect(staffAccess(["medical", "coaching"], false)).toMatchObject({ writeMatches: true, writeAvailability: true, writeFitness: true });
    expect(staffAccess([], false).scouting).toBe(false);
  });

  it("the menu holds every role's pages, in the usual order", () => {
    const base = { isAdmin: false, hasTeam: true, canScout: false };
    expect(clubMenu({ ...base, areas: ["medical", "finance"], canSeeFinance: true }).main).toEqual([
      "home",
      "notices",
      "messages", "calendar",
      "finance",
      "training",
      "playingIdea",
    ]);
    expect(clubMenu({ ...base, area: "medical", areas: [] }).main).toEqual(["home", "notices", "messages", "calendar", "training"]);
  });

  it("notices follow every role", () => {
    const facts = {
      clubId: "c",
      area: "board" as const,
      isAdmin: false,
      access: staffAccess(["board", "coaching"], false),
      playersLeft: 4,
      unavailable: 0,
      limited: 0,
      matchesWithoutReport: 0,
      signingTargets: 0,
      hasProfile: true,
      guardianInfoPending: false,
      openInvites: 0,
      squadToConfirm: null,
      seasonDatesMissing: false,
    };
    expect(buildNotices(facts).map((n) => n.key)).not.toContain("assess");
    expect(buildNotices({ ...facts, areas: ["board", "coaching"] }).map((n) => n.key)).toContain("assess");
  });
});
