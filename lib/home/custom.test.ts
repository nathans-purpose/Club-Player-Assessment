import { describe, expect, it } from "vitest";
import { catalogFor, cleanLayout, fitsGrid, layoutArea, placeSlots, placesUsed } from "./custom";
import { homeLayout, type HomeSlot } from "./summary";
import type { MenuItem } from "@/lib/navigation/menu";

const coachMenu: MenuItem[] = ["home", "notices", "squad", "datahub", "tactics", "training", "match", "table", "playingIdea"];
const s = (card: HomeSlot["card"], size: HomeSlot["size"] = "small"): HomeSlot => ({ card, size });

describe("catalogFor", () => {
  it("offers only the cards of pages in the menu", () => {
    const cards = catalogFor(coachMenu).map((e) => e.card);
    expect(cards).toContain("tactics");
    expect(cards).toContain("nextOpponent");
    expect(cards).toContain("away");
    expect(cards).not.toContain("decisions");
    expect(cards).not.toContain("cash");
    expect(cards).not.toContain("posts");
    expect(cards).not.toContain("scouting");
  });

  it("gives a card through another menu item too", () => {
    expect(catalogFor(["datahub"]).map((e) => e.card)).toEqual(expect.arrayContaining(["squad", "pitch"]));
    expect(catalogFor(["season"]).map((e) => e.card)).toEqual(["club"]);
  });

  it("covers every card the role layouts use", () => {
    const all: MenuItem[] = ["board", "finance", "squad", "datahub", "tactics", "scouting", "training", "match", "table", "playingIdea", "season", "marketing"];
    const offered = new Set(catalogFor(all).map((e) => e.card));
    for (const area of ["board", "sporting", "coaching", "scouting", "medical", "finance", "marketing", "other", null] as const) {
      for (const slot of homeLayout(all, area)) expect(offered.has(slot.card), `${area}: ${slot.card}`).toBe(true);
    }
  });
});

describe("placeSlots", () => {
  it("places cards row by row and fills holes like the browser's grid", () => {
    const placed = placeSlots([s("away"), s("nextOpponent", "tall"), s("tactics", "tall"), s("table")]);
    expect(placed?.map((p) => [p.slot.card, p.row, p.column])).toEqual([
      ["away", 0, 0],
      ["nextOpponent", 0, 1],
      ["tactics", 0, 2],
      ["table", 1, 0],
    ]);
  });

  it("refuses more than six places, or shapes that don't fit", () => {
    expect(fitsGrid([s("match", "wide"), s("training", "wide"), s("table", "wide")])).toBe(false);
    expect(fitsGrid([s("match", "wide"), s("tactics", "tall"), s("training", "wide")])).toBe(true);
    expect(fitsGrid([s("pitch", "tall"), s("match", "wide"), s("table")])).toBe(true);
    expect(placesUsed([s("pitch", "tall"), s("match")])).toBe(3);
  });

  it("keeps every role's own Hem inside the grid", () => {
    const all: MenuItem[] = ["board", "finance", "squad", "datahub", "tactics", "scouting", "training", "match", "table", "playingIdea", "season", "marketing"];
    for (const area of ["board", "sporting", "coaching", "scouting", "medical", "finance", "marketing"] as const) {
      expect(fitsGrid(homeLayout(all, area)), area).toBe(true);
    }
  });
});

describe("cleanLayout", () => {
  it("drops cards the member no longer sees, duplicates and junk", () => {
    const raw = [s("tactics", "tall"), s("decisions"), s("tactics"), { card: "nope", size: "small" }, { card: "match", size: "huge" }, null, s("table")];
    expect(cleanLayout(raw, coachMenu)).toEqual([s("tactics", "tall"), s("table")]);
  });

  it("is null when nothing is left or it doesn't fit", () => {
    expect(cleanLayout([s("decisions")], coachMenu)).toBeNull();
    expect(cleanLayout("x", coachMenu)).toBeNull();
    expect(cleanLayout([s("match", "wide"), s("training", "wide"), s("table", "wide")], coachMenu)).toBeNull();
  });
});

describe("layoutArea", () => {
  it("names the role's Hem, or default", () => {
    expect(layoutArea("coaching")).toBe("coaching");
    expect(layoutArea(null)).toBe("default");
    expect(layoutArea("Robert'); drop")).toBe("default");
  });
});
