import { describe, expect, it } from "vitest";
import { clubMenu } from "./menu";

const base = { isAdmin: false, hasTeam: true, canScout: true };

describe("clubMenu", () => {
  it("starts with Hem and Notiser and gives a coach every page", () => {
    const { main, more } = clubMenu({ ...base, area: "coaching" });
    expect(main).toEqual(["home", "notices", "squad", "datahub", "tactics", "scouting", "training", "match", "playingIdea", "season"]);
    expect(more).toEqual([]);
  });

  it("follows the role: the board gets its own part, the squad in numbers and the club pages", () => {
    expect(clubMenu({ ...base, area: "board", canReadBoard: true }).main).toEqual([
      "home",
      "notices",
      "board",
      "datahub",
      "playingIdea",
      "season",
    ]);
    expect(clubMenu({ ...base, area: "medical", canScout: false }).main).toEqual(["home", "notices", "training"]);
    expect(clubMenu({ ...base, area: "analysis" }).main).toEqual(["home", "notices", "squad", "datahub", "tactics", "match", "playingIdea"]);
    // Scouts also watch coming opponents, under Match.
    expect(clubMenu({ ...base, area: "scouting" }).main).toEqual(["home", "notices", "squad", "datahub", "scouting", "match", "playingIdea"]);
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

  it("leaves out the team pages when the club has no team, and Scouting without the right to scout", () => {
    expect(clubMenu({ ...base, area: "coaching", hasTeam: false }).main).toEqual([
      "home",
      "notices",
      "squad",
      "playingIdea",
      "season",
    ]);
    expect(clubMenu({ ...base, area: "analysis", canScout: false, isAdmin: false }).more).toEqual([]);
    expect(clubMenu({ ...base, area: null, canScout: false }).main).not.toContain("scouting");
  });
});
