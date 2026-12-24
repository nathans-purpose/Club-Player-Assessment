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

  it("lets the sporting roles rate, not the board, the Ekonom or marketing", () => {
    expect(mayRate("scouting")).toBe(true);
    expect(mayRate("board")).toBe(false);
    expect(mayRate("finance")).toBe(false);
    expect(mayRate("medical")).toBe(false);
    expect(mayRate("marketing")).toBe(false);
    expect(mayRate("coaching")).toBe(true);
    expect(mayRate(null)).toBe(true);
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
