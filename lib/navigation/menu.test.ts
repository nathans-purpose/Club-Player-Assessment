import { describe, expect, it } from "vitest";
import { clubMenu, currentSubPage, MENU_SUBPAGES } from "./menu";

const base = { isAdmin: false, hasTeam: true, canScout: true };

describe("clubMenu", () => {
  it("starts with Hem and Notiser and gives a coach every page", () => {
    const { main, more } = clubMenu({ ...base, area: "coaching" });
    expect(main).toEqual(["home", "notices", "messages", "calendar", "squad", "datahub", "tactics", "scouting", "training", "match", "playingIdea", "season"]);
    expect(more).toEqual([]);
  });

  it("follows the role: the board gets its own part, the squad in numbers and the club pages", () => {
    expect(clubMenu({ ...base, area: "board", canReadBoard: true, canSeeFinance: true }).main).toEqual([
      "home",
      "notices",
      "messages", "calendar",
      "board",
      "finance",
      "staff",
      "datahub",
      "playingIdea",
      "season",
    ]);
    // Rekryteringsteam: scouting, and as analysts tactics and Match.
    expect(clubMenu({ ...base, area: "scouting" }).main).toEqual(["home", "notices", "messages", "calendar", "squad", "datahub", "tactics", "scouting", "match", "playingIdea"]);
    expect(clubMenu({ ...base, area: "medical", canScout: false }).main).toEqual(["home", "notices", "messages", "calendar", "training"]);
    expect(clubMenu({ ...base, area: "finance", canScout: false, canSeeFinance: true }).main).toEqual(["home", "notices", "messages", "calendar", "finance", "playingIdea"]);
    expect(clubMenu({ ...base, area: "marketing", canScout: false }).main).toEqual(["home", "notices", "messages", "calendar", "match", "playingIdea"]);
  });

  it("moves an admin's other pages to Fler sidor instead of hiding them", () => {
    const { main, more } = clubMenu({ ...base, area: "board", isAdmin: true, canReadBoard: true });
    expect(main).toContain("board");
    expect(more).toEqual(["squad", "tactics", "scouting", "training", "match"]);
  });

  it("shows Styrelse only to those who may read it, never because of the admin rights", () => {
    expect(clubMenu({ ...base, area: "coaching", isAdmin: true }).main).not.toContain("board");
    expect(clubMenu({ ...base, area: "coaching", isAdmin: true }).more).not.toContain("board");
    expect(clubMenu({ ...base, area: "sporting", canReadBoard: true }).main).toContain("board");
  });

  it("gives Personal to whoever reads Styrelse, never to an admin outside the board", () => {
    expect(clubMenu({ ...base, area: "sporting", canReadBoard: true }).main).toContain("staff");
    expect(clubMenu({ ...base, area: "coaching", isAdmin: true }).main).not.toContain("staff");
    expect(clubMenu({ ...base, area: "coaching", isAdmin: true }).more).not.toContain("staff");
    expect(clubMenu({ ...base, area: "finance", canSeeFinance: true }).main).not.toContain("staff");
  });

  it("gives Ekonomi its own item, for the board's members only", () => {
    expect(clubMenu({ ...base, area: "sporting", canReadBoard: true }).main).not.toContain("finance");
    expect(clubMenu({ ...base, area: "coaching", isAdmin: true }).more).not.toContain("finance");
    expect(clubMenu({ ...base, area: "board", canReadBoard: true, canSeeFinance: true }).main).toContain("finance");
  });

  it("gives Marknadsföring to the Marknadsansvarig, the board and admins who may use it", () => {
    expect(clubMenu({ ...base, area: "marketing", canScout: false, canMarket: true }).main).toEqual([
      "home",
      "notices",
      "messages", "calendar",
      "match",
      "playingIdea",
      "marketing",
    ]);
    expect(clubMenu({ ...base, area: "board", canReadBoard: true, canMarket: true }).main).toContain("marketing");
    expect(clubMenu({ ...base, area: "coaching", isAdmin: true, canMarket: true }).main).toContain("marketing");
    expect(clubMenu({ ...base, area: "sporting", isAdmin: true, canMarket: true }).more).toContain("marketing");
    // Without the right, or with the part turned off, it is nowhere.
    expect(clubMenu({ ...base, area: "coaching" }).main).not.toContain("marketing");
    const off = clubMenu({ ...base, area: "marketing", canMarket: true, features: ["match"] });
    expect([...off.main, ...off.more]).not.toContain("marketing");
  });

  it("leaves out the team pages when the club has no team, and Scouting without the right to scout", () => {
    expect(clubMenu({ ...base, area: "coaching", hasTeam: false }).main).toEqual([
      "home",
      "notices",
      "messages", "calendar",
      "squad",
      "playingIdea",
      "season",
    ]);
    expect(clubMenu({ ...base, area: "marketing", canScout: false, isAdmin: false }).more).toEqual([]);
    expect(clubMenu({ ...base, area: null, canScout: false }).main).not.toContain("scouting");
  });
});

describe("currentSubPage", () => {
  const at = (item: keyof typeof MENU_SUBPAGES, url: string) => {
    const { pathname, searchParams } = new URL(url, "https://x");
    return currentSubPage(MENU_SUBPAGES[item]!, "/klubb/c", pathname, searchParams);
  };

  it("picks the page that matches the address most closely", () => {
    expect(at("board", "/klubb/c/styrelse")).toBe(0);
    expect(at("board", "/klubb/c/styrelse/beslut")).toBe(1);
    // A meeting of its own is part of Möten.
    expect(at("board", "/klubb/c/styrelse/moten/42")).toBe(0);
    expect(at("match", "/klubb/c/matcher/motstandare/7")).toBe(2);
    expect(at("board", "/klubb/c/trupp")).toBeNull();
  });

  it("follows a tab kept in the query", () => {
    expect(at("datahub", "/klubb/c/datahub")).toBe(0);
    expect(at("datahub", "/klubb/c/datahub?flik=data")).toBe(1);
    expect(at("tactics", "/klubb/c/taktik?flik=tavla")).toBe(1);
  });
});
