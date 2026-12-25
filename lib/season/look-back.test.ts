import { describe, expect, it } from "vitest";
import { lookBackCookiesToRenew } from "./look-back";

describe("lookBackCookiesToRenew", () => {
  const cookies = [
    { name: "cpa-view-season", value: "a1" },
    { name: "cpa-board-year-club1", value: "2026" },
    { name: "cpa-team-club1", value: "t1" },
    { name: "sb-auth-token", value: "x" },
  ];

  it("renews the chosen season and board year on a page view", () => {
    expect(lookBackCookiesToRenew(cookies, false).map((c) => c.name)).toEqual(["cpa-view-season", "cpa-board-year-club1"]);
  });

  it("leaves them alone during a server action, which may be going back to the current year", () => {
    expect(lookBackCookiesToRenew(cookies, true)).toEqual([]);
  });

  it("does not bring back an emptied cookie", () => {
    expect(lookBackCookiesToRenew([{ name: "cpa-view-season", value: "" }], false)).toEqual([]);
  });
});
