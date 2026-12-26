import { describe, expect, it } from "vitest";
import { arrangeMenu, cleanHidden, cleanSections, sameSections, standardSections, withoutHidden } from "./layout";
import type { MenuItem } from "./menu";

const ITEMS: MenuItem[] = ["home", "notices", "squad", "tactics", "match", "playingIdea", "season"];

describe("standardSections", () => {
  it("is today's menu: daily pages, then Klubben", () => {
    expect(standardSections(ITEMS, "Klubben")).toEqual([
      { name: "", items: ["home", "notices", "squad", "tactics", "match"] },
      { name: "Klubben", items: ["playingIdea", "season"] },
    ]);
  });
});

describe("arrangeMenu", () => {
  it("keeps the standard menu without a layout, leaving out an empty Klubben", () => {
    expect(arrangeMenu(["home", "squad"], null, "Klubben")).toEqual([{ name: "", items: ["home", "squad"] }]);
  });

  it("follows the member's order and headings", () => {
    const layout = [
      { name: "", items: ["match", "home"] as MenuItem[] },
      { name: "Laget", items: ["squad", "tactics", "notices"] as MenuItem[] },
      { name: "Klubben", items: ["season", "playingIdea"] as MenuItem[] },
    ];
    expect(arrangeMenu(ITEMS, layout, "Klubben")).toEqual(layout);
  });

  it("can put everything together under no heading", () => {
    const layout = [{ name: "", items: ["season", ...ITEMS.filter((i) => i !== "season")] }];
    expect(arrangeMenu(ITEMS, cleanSections(layout), "Klubben")).toEqual(layout);
  });

  it("drops items the role no longer has, and empty headings", () => {
    const layout = [
      { name: "", items: ["home", "finance"] as MenuItem[] },
      { name: "Ekonomi", items: ["finance"] as MenuItem[] },
    ];
    const out = arrangeMenu(["home"], layout, "Klubben");
    expect(out).toEqual([{ name: "", items: ["home"] }]);
  });

  it("puts a new item where the standard menu has it", () => {
    const layout = [
      { name: "", items: ["home", "squad", "match"] as MenuItem[] },
      { name: "Klubben", items: ["playingIdea"] as MenuItem[] },
    ];
    expect(arrangeMenu(ITEMS, layout, "Klubben")).toEqual([
      { name: "", items: ["home", "notices", "squad", "tactics", "match"] },
      { name: "Klubben", items: ["playingIdea", "season"] },
    ]);
    // Without a Klubben heading, a club item goes to the first part.
    expect(arrangeMenu(["home", "season"], [{ name: "Allt", items: ["home"] }], "Klubben")).toEqual([
      { name: "Allt", items: ["home", "season"] },
    ]);
  });
});

describe("cleanSections", () => {
  it("keeps known items once and trims names", () => {
    expect(
      cleanSections([
        { name: "  Laget   först ", items: ["squad", "nope", "squad"] },
        { name: "x".repeat(50), items: ["squad", "home"] },
      ]),
    ).toEqual([
      { name: "Laget först", items: ["squad"] },
      { name: "x".repeat(30), items: ["home"] },
    ]);
  });

  it("refuses what is not a layout", () => {
    expect(cleanSections(null)).toBeNull();
    expect(cleanSections([])).toBeNull();
    expect(cleanSections([{ name: 3, items: [] }])).toBeNull();
    expect(cleanSections({})).toBeNull();
  });

  it("keeps at most ten headings", () => {
    expect(cleanSections(Array.from({ length: 14 }, (_, i) => ({ name: `D${i}`, items: [] })))).toHaveLength(10);
  });
});

describe("sameSections", () => {
  it("ignores empty, unnamed parts", () => {
    const a = standardSections(ITEMS, "Klubben");
    expect(sameSections(a, [...a, { name: "", items: [] }])).toBe(true);
    expect(sameSections(a, [{ name: "", items: ITEMS }])).toBe(false);
  });
});

describe("hidden pages", () => {
  it("keeps known pages once, never Hem", () => {
    expect(cleanHidden(["datahub", "home", "datahub", "nope", 3])).toEqual(["datahub"]);
    expect(cleanHidden(null)).toEqual([]);
  });

  it("leaves hidden pages out of the menu, and a heading with nothing left", () => {
    const sections = standardSections(ITEMS, "Klubben");
    expect(withoutHidden(sections, ["notices", "playingIdea", "season"])).toEqual([
      { name: "", items: ["home", "squad", "tactics", "match"] },
    ]);
  });
});
