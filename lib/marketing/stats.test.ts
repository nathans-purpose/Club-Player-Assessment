import { describe, expect, it } from "vitest";
import { engagementRate, interactions, periodOf, testStats, totals } from "./stats";

const a = { likes: 100, comments: 10, shares: 5, saves: 5, reach: 1000, views: 1500 };
const story = { likes: null, comments: null, shares: 3, saves: null, reach: 400, views: 500 };

describe("Statistik", () => {
  it("adds up what people did with the posts", () => {
    expect(interactions(a)).toBe(120);
    expect(interactions(story)).toBe(3);
    expect(interactions(null)).toBe(0);
    expect(totals([a, story, null])).toEqual({ likes: 100, comments: 10, shares: 8, saves: 5, reach: 1400, views: 2000 });
    expect(totals([]).likes).toBeNull();
    expect(engagementRate(a)).toBe(12);
    expect(engagementRate({ ...a, reach: 0 })).toBeNull();
  });

  it("chooses 30 days unless 7 or 90 is asked for", () => {
    expect(periodOf("7")).toBe(7);
    expect(periodOf("90")).toBe(90);
    expect(periodOf("365")).toBe(30);
  });
});

describe("test mode's numbers", () => {
  const published = new Date("2027-01-02T08:00:00Z");
  it("stay the same for a post and grow over two days", () => {
    const early = testStats("test_x", "carousel", published, new Date("2027-01-02T09:00:00Z"));
    const later = testStats("test_x", "carousel", published, new Date("2027-01-04T09:00:00Z"));
    expect(testStats("test_x", "carousel", published, new Date("2027-01-02T09:00:00Z"))).toEqual(early);
    expect(later.likes!).toBeGreaterThan(early.likes!);
  });

  it("give a story no likes or saves, as Instagram does", () => {
    const s = testStats("test_y", "story", published, new Date("2027-01-03T08:00:00Z"));
    expect(s.likes).toBeNull();
    expect(s.saves).toBeNull();
    expect(s.reach).toBeGreaterThan(0);
  });
});
