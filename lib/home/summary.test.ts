import { describe, expect, it } from "vitest";
import { homeCards, homeLayout, matchSummary, nextUnplayed, scoutingSummary, trainingSummary } from "./summary";

describe("homeCards", () => {
  it("follows the menu", () => {
    expect(homeCards(["home", "notices", "squad", "scouting", "training", "match", "playingIdea", "season"])).toEqual([
      "squad",
      "pitch",
      "match",
      "training",
      "scouting",
      "club",
    ]);
    // The board: no Träning or Match on Hem.
    expect(homeCards(["home", "notices", "squad", "scouting", "playingIdea", "season"])).toEqual([
      "squad",
      "pitch",
      "scouting",
      "club",
    ]);
    // Medical staff: only Träning.
    expect(homeCards(["home", "notices", "training"])).toEqual(["training"]);
  });
});

describe("homeLayout", () => {
  it("gives the board its own five cards, Närmaste standing on the right", () => {
    const menu = ["home", "notices", "board", "finance", "datahub", "playingIdea", "season"] as const;
    expect(homeLayout(menu, "board")).toEqual([
      { card: "meetings", size: "small" },
      { card: "decisions", size: "small" },
      { card: "upcoming", size: "tall" },
      { card: "finance", size: "small" },
      { card: "wheel", size: "small" },
    ]);
    // Ekonomi only when the menu has it.
    expect(homeLayout(["home", "board"], "board").map((s) => s.card)).not.toContain("finance");
  });

  it("gives the sporting director Rapporter over Scouting, Datahub over Trupp and Match standing (TJ, 2026-12-26)", () => {
    const menu = ["home", "notices", "squad", "datahub", "tactics", "scouting", "match", "playingIdea", "season"] as const;
    expect(homeLayout(menu, "sporting")).toEqual([
      { card: "reports", size: "small" },
      { card: "pitch", size: "small" },
      { card: "match", size: "tall" },
      { card: "scouting", size: "small" },
      { card: "squad", size: "small" },
    ]);
    // Reading Styrelse adds no card: its meetings are in the calendar strip.
    expect(homeLayout([...menu, "board"], "sporting").map((s) => s.card)).toEqual(["reports", "pitch", "match", "scouting", "squad"]);
  });

  describe("with Tabell on (TJ, 2026-12-24)", () => {
    const cards = (slots: ReturnType<typeof homeLayout>) => slots.map((s) => `${s.card}${s.size === "tall" ? "↕" : ""}`);

    it("gives coaches Borta over Tabell, Nästa motståndare and Taktik standing (TJ, 2026-12-25)", () => {
      const menu = ["home", "notices", "squad", "datahub", "tactics", "scouting", "training", "match", "table", "playingIdea", "season"] as const;
      expect(cards(homeLayout(menu, "coaching"))).toEqual(["away", "nextOpponent↕", "tactics↕", "table"]);
      // Taktik turned off: the pitch stands there instead.
      expect(cards(homeLayout(menu.filter((m) => m !== "tactics"), "coaching"))).toEqual(["away", "nextOpponent↕", "pitch↕", "table"]);
      // Without Tabell, Borta stands over both rows.
      expect(cards(homeLayout(menu.filter((m) => m !== "table"), "coaching"))).toEqual(["away↕", "nextOpponent↕", "tactics↕"]);
      // Without Match, Träning takes the middle.
      expect(cards(homeLayout(menu.filter((m) => m !== "match"), "coaching"))).toEqual(["away", "training↕", "tactics↕", "table"]);
    });

    it("gives the sporting director Rapporter over Scouting, Datahub over Trupp, Tabell over Match", () => {
      const menu = ["home", "notices", "squad", "datahub", "tactics", "scouting", "match", "table", "playingIdea"] as const;
      expect(cards(homeLayout(menu, "sporting"))).toEqual(["reports", "pitch", "table", "scouting", "squad", "match"]);
    });

    it("gives the board Möten and Beslut together, Årshjul over Närmaste and Tabell over Match", () => {
      const menu = ["home", "notices", "board", "finance", "datahub", "table", "playingIdea", "season"] as const;
      expect(cards(homeLayout(menu, "board"))).toEqual(["decisions", "wheel", "table", "finance", "upcoming", "match"]);
    });

    it("never shows Tabell without it, and keeps six places for other roles", () => {
      const all = ["home", "squad", "datahub", "scouting", "training", "match", "playingIdea"] as const;
      expect(cards(homeLayout(all, null))).not.toContain("table");
      expect(cards(homeLayout([...all, "table"], null))).toEqual(["squad", "pitch", "match", "training", "scouting", "table"]);
    });
  });

  describe("the roles' own Hem (TJ, 2026-12-25)", () => {
    const cards = (slots: ReturnType<typeof homeLayout>) =>
      slots.map((s) => `${s.card}${s.size === "tall" ? "↕" : s.size === "wide" ? "↔" : ""}`);
    // Places a layout takes: a tall or wide card takes two of the grid's six.
    const places = (slots: ReturnType<typeof homeLayout>) => slots.reduce((n, s) => n + (s.size === "small" ? 1 : 2), 0);

    it("gives the Ekonom Kassan wide, then what to book, the budget, sponsors and entries", () => {
      const slots = homeLayout(["home", "notices", "finance", "table", "playingIdea"], "finance");
      expect(cards(slots)).toEqual(["cash↔", "toBook", "deviations", "sponsors", "entries"]);
      expect(places(slots)).toBe(6);
    });

    it("gives the Marknadsansvarig the week's posts wide, with or without Match", () => {
      const menu = ["home", "notices", "marketing", "match", "table", "playingIdea"] as const;
      expect(cards(homeLayout(menu, "marketing"))).toEqual(["posts↔", "comments", "match", "stats", "sponsorNames"]);
      const noMatch = homeLayout(["home", "marketing"], "marketing");
      expect(cards(noMatch)).toEqual(["posts↔", "comments", "stats↔", "sponsorNames"]);
      expect(places(noMatch)).toBe(6);
    });

    it("gives the Medicinskt ansvarig the squad standing, and fills six places with or without Tabell", () => {
      const withTable = homeLayout(["home", "notices", "training", "table"], "medical");
      expect(cards(withTable)).toEqual(["availability↕", "matchday", "returning", "load", "table"]);
      const without = homeLayout(["home", "notices", "training"], "medical");
      expect(cards(without)).toEqual(["availability↕", "matchday", "returning", "load↔"]);
      expect([places(withTable), places(without)]).toEqual([6, 6]);
    });

    it("gives the recruitment team its own Hem: assignments standing, priorities, followed, opponent", () => {
      const menu = ["home", "notices", "squad", "datahub", "tactics", "scouting", "match", "table", "playingIdea"] as const;
      expect(cards(homeLayout(menu, "scouting"))).toEqual(["assignments↕", "priorities", "followed", "opponent", "table"]);
      const without = homeLayout(menu.filter((m) => m !== "table"), "scouting");
      expect(cards(without)).toEqual(["assignments↕", "priorities", "followed↕", "opponent"]);
      expect(places(without)).toBe(6);
    });

    it("falls back on the menu's cards when the role's page is off", () => {
      expect(cards(homeLayout(["home", "notices", "table"], "finance"))).toEqual(["table"]);
      expect(cards(homeLayout(["home", "squad", "match"], "scouting"))).toEqual(["squad", "pitch", "match"]);
    });
  });

  it("keeps the menu's cards for other roles", () => {
    expect(homeLayout(["home", "squad", "match"], "other")).toEqual([
      { card: "squad", size: "small" },
      { card: "pitch", size: "small" },
      { card: "match", size: "small" },
    ]);
  });
});

describe("matchSummary", () => {
  const m = (gf: number | null, ga: number | null, hasReport = true, opponent = "X") => ({
    opponent,
    playedOn: null,
    goalsFor: gf,
    goalsAgainst: ga,
    hasReport,
  });

  it("counts results, points, form and the next match", () => {
    const s = matchSummary([m(2, 0), m(1, 1), m(0, 3, false), m(3, 2), m(1, 0), m(2, 2), m(null, null, false, "Nästa IF")]);
    expect(s).toMatchObject({ played: 6, wins: 3, draws: 2, losses: 1, points: 11, goalsFor: 9, goalsAgainst: 8 });
    expect(s.form).toEqual(["draw", "loss", "win", "win", "draw"]);
    expect(s.next).toEqual({ opponent: "Nästa IF", playedOn: null });
    expect(s.withoutReport).toBe(1);
  });

  it("is empty without played matches", () => {
    expect(matchSummary([])).toMatchObject({ played: 0, points: 0, form: [], next: null });
  });
});

describe("trainingSummary", () => {
  it("shows the latest sessions oldest first and counts availability", () => {
    const players = ["a", "b", "c", "d"];
    const s = trainingSummary(
      [
        { heldOn: "2026-05-02", absent: ["a"] },
        { heldOn: "2026-05-01", absent: [] },
        { id: "s3", heldOn: "2026-05-03", absent: ["a", "b", "gone"] },
      ],
      players,
      ["limited", "unavailable", "available"],
    );
    expect(s.sessions.map((x) => x.heldOn)).toEqual(["2026-05-01", "2026-05-02", "2026-05-03"]);
    expect(s.sessions.map((x) => x.share)).toEqual([1, 0.75, 0.5]);
    expect(s.attendance).toBeCloseTo(0.75);
    // Hem opens a session from its column: its id, and only squad players as missing.
    expect(s.sessions[2]).toMatchObject({ id: "s3", absent: ["a", "b"] });
    expect(s.sessions[0]!.id).toBeNull();
    expect(s).toMatchObject({ available: 2, limited: 1, unavailable: 1 });
  });

  it("has no attendance without sessions", () => {
    expect(trainingSummary([], ["a"], []).attendance).toBeNull();
  });
});

describe("scoutingSummary", () => {
  it("counts the open columns", () => {
    expect(scoutingSummary(["found", "found", "watching", "target"])).toEqual({ found: 2, watching: 1, target: 1 });
  });
});

describe("nextUnplayed", () => {
  const m = (round: number, playedOn: string | null, goals: number | null = null) => ({
    round,
    playedOn,
    goalsFor: goals,
    goalsAgainst: goals,
  });

  it("takes the earliest date, not the lowest round (cup rounds count apart)", () => {
    const list = [m(7, "2027-01-21"), m(16, "2026-12-19", 1), m(17, "2027-01-02"), m(18, "2027-01-05")];
    expect(nextUnplayed(list)?.round).toBe(17);
  });

  it("leaves out matches before today and puts undated last", () => {
    const list = [m(1, "2026-12-01"), m(2, null), m(3, "2027-01-09")];
    expect(nextUnplayed(list, "2026-12-31")?.round).toBe(3);
    expect(nextUnplayed([m(2, null)], "2026-12-31")?.round).toBe(2);
    expect(nextUnplayed([m(1, "2026-12-01", 2)])).toBeNull();
  });
});
