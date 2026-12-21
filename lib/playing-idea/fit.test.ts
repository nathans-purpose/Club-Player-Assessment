import { describe, expect, it } from "vitest";
import { averageScores, fitScore, mayRate, playerGroups, profileAttributes } from "./fit";

describe("player card per position", () => {
  it("rates a player as the groups of their positions, natural first", () => {
    expect(playerGroups({ A: 2, VMB: 3, HMB: 3 }, "AN")).toEqual(["CB", "ST"]);
    expect(playerGroups({}, "MF")).toEqual(["CM"]);
    expect(playerGroups({}, null)).toEqual([]);
  });

  it("lists important attributes first", () => {
    expect(profileAttributes({ speed: 2, heading: 3 }).map((a) => a.key)).toEqual(["heading", "speed"]);
  });

  it("lets specialists rate only their own area", () => {
    expect(mayRate("fitness", "CB", "speed")).toBe(true);
    expect(mayRate("fitness", "CB", "heading")).toBe(false);
    expect(mayRate("goalkeeping", "GK", "shot_stopping")).toBe(true);
    expect(mayRate("goalkeeping", "CB", "heading")).toBe(false);
    expect(mayRate("medical", "CB", "speed")).toBe(false);
    expect(mayRate("coaching", "CB", "heading")).toBe(true);
    expect(mayRate(null, "ST", "finishing")).toBe(true);
  });

  it("weighs important attributes double in the fit score", () => {
    const fit = fitScore({ heading: 3, speed: 2, passing_long: 2 }, { heading: 9, speed: 3 });
    expect(fit).toEqual({ score: (9 * 2 + 3) / 3, rated: 2, total: 3 });
    expect(fitScore({ heading: 3 }, {})).toBeNull();
  });

  it("averages several leaders and ignores unknown attributes", () => {
    expect(
      averageScores([
        { attribute_key: "heading", score: 8 },
        { attribute_key: "heading", score: 6 },
        { attribute_key: "gone", score: 3 },
      ]),
    ).toEqual({ heading: 7 });
  });
});
