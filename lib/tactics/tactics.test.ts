import { describe, expect, it } from "vitest";
import { formationLabel, formatOf, formationsOf, matchSlots, slotsOf } from "./formations";
import {
  autoPick,
  boardStartToLineup,
  changeFormation,
  cleanTactic,
  emptyLayout,
  moveSpot,
  moveSpotEverywhere,
  movePlayer,
  mainPosition,
  notPicked,
  nameSpot,
  placedSlots,
  SLOT_POSITION,
  startTokens,
  newSituation,
  outOfPossession,
  positionLevel,
  roleAbility,
  slotRole,
  type Tactic,
  type TacticPlayer,
} from "./model";
import { blendedSpots, midpoint, phasePairs } from "./phases";
import { tacticFromRow, tacticInput } from "./parse";
import { findTacticalRole } from "@/lib/playing-idea/formations";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function tactic(over: Partial<Tactic> = {}): Tactic {
  const base: Tactic = {
    id: id(999),
    name: "Taktik 1",
    formationIn: "4-3-3",
    formationOut: "4-4-2",
    mentality: "balanced",
    lineup: {},
    roles: {},
    bench: [],
    situations: [],
    notes: "",
    layout: emptyLayout(),
    ...over,
  };
  return { ...base, situations: base.situations.length ? base.situations : [newSituation(base, "Uppspel")] };
}

function player(n: number, code: TacticPlayer["positions"][number]["code"], total: number, over: Partial<TacticPlayer> = {}): TacticPlayer {
  return {
    id: id(n),
    shirtNumber: String(n),
    fullName: `Spelare ${n}`,
    total,
    positions: [{ code, level: 3 }],
    attributes: {},
    availability: null,
    matches: null,
    ...over,
  };
}

describe("formations", () => {
  it("knows the format of a formation", () => {
    expect(formatOf("4-3-3")).toBe(11);
    expect(formatOf("7:2-3-1")).toBe(7);
    expect(formationLabel("9:3-3-2")).toBe("3-3-2");
    expect(formationsOf(5)).toEqual(["5:1-2-1", "5:2-2"]);
    for (const f of formationsOf(7)) expect(slotsOf(f)).toHaveLength(7);
    for (const f of formationsOf(9)) expect(slotsOf(f)).toHaveLength(9);
  });

  it("pairs slots by key first, then by the nearest of the same group", () => {
    const pairs = matchSlots(slotsOf("4-3-3"), slotsOf("4-4-2"));
    expect(pairs.get("gk")).toBe("gk");
    expect(pairs.get("lw")).toBe("lm");
    expect(pairs.get("rw")).toBe("rm");
    expect(pairs.size).toBe(11);
  });
});

describe("lineup", () => {
  it("keeps players when the formation changes, and benches those without a place", () => {
    const t = tactic({ lineup: { gk: id(1), lw: id(2), st: id(3), dm: id(4) }, roles: { lw: "inside_forward" } });
    const next = changeFormation(t, "4-4-2");
    expect(next.lineup.gk).toBe(id(1));
    expect(next.lineup.lm).toBe(id(2));
    expect(Object.values(next.lineup)).toContain(id(3));
    // A winger's role still fits a wide midfielder.
    expect(next.roles.lm).toBe("inside_forward");
    const small = changeFormation(t, "7:2-3-1");
    expect(small.formationOut).toBe("7:2-3-1");
    expect(Object.keys(small.lineup).length + small.bench.length).toBe(4);
  });

  it("swaps two players, and moves a bench player into the eleven", () => {
    let t = tactic({ lineup: { gk: id(1), st: id(2) }, bench: [id(3)] });
    t = movePlayer(t, id(2), { kind: "slot", key: "gk" });
    expect(t.lineup).toEqual({ gk: id(2), st: id(1) });
    t = movePlayer(t, id(3), { kind: "slot", key: "st" });
    expect(t.lineup.st).toBe(id(3));
    expect(t.bench).toEqual([id(1)]);
    t = movePlayer(t, id(1), { kind: "out" });
    expect(t.bench).toEqual([]);
  });

  it("picks a keeper in goal and leaves out players who can't play", () => {
    const players = [
      player(1, "MV", 6),
      player(2, "MV", 5),
      player(3, "A", 9, { availability: "unavailable" }),
      player(4, "A", 6),
      ...[5, 6, 7, 8, 9, 10, 11, 12, 13].map((n) => player(n, "CM", 5)),
    ];
    const { lineup, bench } = autoPick(tactic(), players, {});
    expect(lineup.gk).toBe(id(1));
    expect(lineup.st).toBe(id(4));
    expect(Object.values(lineup)).not.toContain(id(3));
    expect(bench[0]).toBe(id(2));
  });

  it("drops players who left the squad", () => {
    const t = cleanTactic(tactic({ lineup: { gk: id(1), st: id(2) }, bench: [id(3), id(1)] }), new Set([id(1), id(3)]));
    expect(t.lineup).toEqual({ gk: id(1) });
    expect(t.bench).toEqual([id(3)]);
  });

  it("shows the eleven in the shape without the ball", () => {
    const out = outOfPossession(tactic());
    expect(out.get("lw")?.key).toBe("lm");
  });
});

describe("roles", () => {
  it("uses the tactic's role, then the playing idea's, then the default", () => {
    const slot = slotsOf("4-3-3").find((s) => s.key === "st")!;
    expect(slotRole(slot, { roles: {} }, {}).key).toBe("runner");
    expect(slotRole(slot, { roles: {} }, { st: "target" }).key).toBe("target");
    expect(slotRole(slot, { roles: { st: "poacher" } }, { st: "target" }).key).toBe("poacher");
  });

  it("rates a player against the role's attributes, when there are scores", () => {
    const role = findTacticalRole("ST", "target")!;
    expect(roleAbility({ attributes: {} }, role)).toBeNull();
    expect(roleAbility({ attributes: { heading: 8, strength: 8, ball_retention: 8 } }, role)).toBe(8);
  });

  it("reads the position level of a slot, either centre back for the middle one", () => {
    const p = { positions: [{ code: "HMB" as const, level: 2 as const }] };
    expect(positionLevel(p, { key: "ccb" })).toBe(2);
    expect(positionLevel(p, { key: "lcb" })).toBeNull();
  });
});

describe("parse", () => {
  it("accepts a whole tactic and refuses an unknown formation", () => {
    const t = tactic({ lineup: { gk: id(1) } });
    expect(tacticInput.safeParse(t).success).toBe(true);
    expect(tacticInput.safeParse({ ...t, formationIn: "2-2-6" }).success).toBe(false);
  });

  it("drops bad parts of a stored row", () => {
    const t = tacticFromRow({
      id: id(1),
      name: "A",
      formation_in: "nope",
      formation_out: "4-4-2",
      mentality: "wild",
      lineup: { gk: id(2), xx: id(3) },
      roles: { gk: "target", st: "poacher" },
      bench: "not a list",
      situations: [{ bad: true }],
      notes: null,
    });
    expect(t.formationIn).toBe("4-4-2");
    expect(t.mentality).toBe("balanced");
    expect(t.lineup).toEqual({ gk: id(2) });
    // A forward's role on the keeper is dropped.
    expect(t.roles).toEqual({});
    expect(t.bench).toEqual([]);
    expect(t.situations).toHaveLength(1);
  });
});

describe("positions moved by hand", () => {
  it("renames a position after where it lands, and keeps the keeper in goal", () => {
    // 4-3-3: the left winger dropped back to midfield becomes a left midfielder.
    const t = moveSpot(tactic(), "lw", "in", { x: 14, y: 47 });
    const lw = placedSlots(t).find((s) => s.key === "lw")!;
    expect(lw).toMatchObject({ kind: "lm", group: "W", label: "Vänstermittfältare", x: 14, y: 47 });
    // Back where it started, the formation's own name returns.
    const back = moveSpot(t, "lw", "in", { x: 17, y: 22 });
    expect(back.layout.kinds.lw).toBeUndefined();
    // The keeper pushed out is still the keeper.
    const gk = moveSpot(tactic(), "gk", "in", { x: 50, y: 60 });
    expect(placedSlots(gk).find((s) => s.key === "gk")!.kind).toBe("gk");
  });

  it("follows the new name for the marked position and the playing idea's role", () => {
    const t = moveSpot(tactic(), "lw", "in", { x: 14, y: 47 });
    const lw = placedSlots(t).find((s) => s.key === "lw")!;
    expect(positionLevel({ positions: [{ code: "VM", level: 3 }] }, lw)).toBe(3);
    expect(positionLevel({ positions: [{ code: "VY", level: 3 }] }, lw)).toBeNull();
    expect(slotRole(lw, t, { lm: "working_winger", lw: "wide_winger" }).key).toBe("working_winger");
  });

  it("lets the coach name a position, but never a keeper outfield", () => {
    const named = nameSpot(tactic(), "st", "am");
    expect(placedSlots(named).find((s) => s.key === "st")!.label).toBe("Offensiv mittfältare");
    expect(nameSpot(tactic(), "st", "gk").layout.kinds.st).toBeUndefined();
    expect(nameSpot(named, "st", "").layout.kinds.st).toBeUndefined();
  });

  it("moves the shape without the ball apart, and the board starts from it", () => {
    const t = moveSpot(tactic(), "st", "out", { x: 50, y: 40 });
    expect(outOfPossession(t).get("st")).toMatchObject({ x: 50, y: 40 });
    expect(placedSlots(t).find((s) => s.key === "st")!.kind).toBe("st");
    expect(startTokens(t, "out", "4-4-2")["h:st"]).toEqual({ x: 60, y: 50 });
  });

  it("starts over when the formation changes, and survives a bad stored value", () => {
    const t = moveSpot(tactic(), "lw", "in", { x: 14, y: 47 });
    expect(changeFormation(t, "4-4-2").layout).toEqual(emptyLayout());
    const row = tacticFromRow({
      id: id(1), name: "T", formation_in: "4-3-3", formation_out: "4-3-3", mentality: "balanced",
      lineup: {}, roles: {}, bench: [], situations: [], notes: null,
      layout: { in: { lw: { x: 14, y: 47 }, zz: { x: 1, y: 1 } }, out: "bad", kinds: { lw: "lm", st: "gk" } },
    });
    expect(row.layout).toEqual({ in: { lw: { x: 14, y: 47 } }, out: {}, kinds: { lw: "lm" } });
  });
});

describe("phases", () => {
  it("pairs every player once, so a changed shape adds nobody", () => {
    const pairs = phasePairs("4-3-3", "4-4-2");
    expect(pairs).toHaveLength(11);
    expect(new Set(pairs.map((p) => p.outSlot.key)).size).toBe(11);
  });

  it("puts a winger who drops back halfway between the two places", () => {
    const lw = phasePairs("4-3-3", "4-4-2").find((p) => p.inSlot.key === "lw")!;
    expect(lw.outSlot.key).toBe("lm");
    expect(lw.mix).toEqual(midpoint(lw.inSlot, lw.outSlot));
    expect(lw.mix.y).toBeGreaterThan(lw.inSlot.y);
    expect(lw.mix.y).toBeLessThan(lw.outSlot.y);
  });

  it("blends a tactic's own moves and names each dot by its position with the ball", () => {
    const tactic = { formationIn: "4-3-3", formationOut: "4-4-2", layout: { in: { lw: { x: 20, y: 20 } }, out: { lw: { x: 10, y: 50 } }, kinds: {} } };
    const out = outOfPossession(tactic);
    const spots = blendedSpots(placedSlots(tactic), (k) => out.get(k), (kind) => SLOT_POSITION[kind]);
    expect(spots).toHaveLength(11);
    const lw = spots.find((s) => s.key === "lw")!;
    expect(lw).toMatchObject({ codes: ["VY", "VM"], x: 15, y: 35 });
    expect(lw.label).toContain("utan boll");
  });
});

describe("not picked", () => {
  const person = (id: string, fullName: string, positions: TacticPlayer["positions"]) => ({ id, fullName, positions });
  const players = [
    person("a", "Adam Anfall", [{ code: "A", level: 3 }]),
    person("b", "Bo Ingen", []),
    person("c", "Carl Back", [{ code: "MV", level: 1 }, { code: "VB", level: 3 }]),
    person("d", "Dan Vakt", [{ code: "MV", level: 3 }]),
    person("e", "Erik Mitt", [{ code: "CM", level: 2 }, { code: "OM", level: 2 }]),
  ];

  it("takes the main position from the highest level, goalkeeper first on a tie", () => {
    expect(mainPosition(players[2]!)).toBe("VB");
    expect(mainPosition(players[4]!)).toBe("CM");
    expect(mainPosition(players[1]!)).toBeNull();
  });

  it("lists everyone left out from goalkeeper to forward, without position last", () => {
    const list = notPicked({ lineup: { gk: "d" }, bench: ["", "e"] }, players);
    expect(list.map((p) => p.id)).toEqual(["c", "a", "b"]);
  });
});

describe("the tactics board's first step and the lineup", () => {
  it("lets players left in the first step become the lineup's places, and other situations follow", () => {
    const base = tactic();
    const a = newSituation(base, "A");
    const b = newSituation(base, "B");
    const c = newSituation(base, "C", "out");
    // The left winger dragged inside on the board in situation A.
    a.steps[0]!.tokens["h:lw"] = { x: 53, y: 14 };
    a.steps.push({ ...a.steps[0]!, id: "later", tokens: { ...a.steps[0]!.tokens, "h:lw": { x: 90, y: 10 } } });
    const t = boardStartToLineup({ ...base, situations: [a, b, c] }, a.id);
    // The lineup (and Hem, which reads it) has the winger where it was left, named after where it landed.
    const lw = placedSlots(t).find((s) => s.key === "lw")!;
    expect(lw).toMatchObject({ x: 14, y: 47, kind: "lm" });
    // Situation B starts from the same shape and follows; C starts without the ball and does not.
    expect(t.situations[1]!.steps[0]!.tokens["h:lw"]).toEqual({ x: 53, y: 14 });
    expect(t.situations[2]!.steps[0]!.tokens["h:lw"]).toEqual(c.steps[0]!.tokens["h:lw"]);
    // Players nobody moved stay where they were.
    expect(t.layout.in.st).toBeUndefined();
  });

  it("moves the board's first step when a position is dragged in the lineup", () => {
    const base = tactic();
    const s = newSituation(base, "A", "out");
    const t = moveSpotEverywhere({ ...base, situations: [s] }, "st", "out", { x: 50, y: 40 });
    expect(t.situations[0]!.steps[0]!.tokens["h:st"]).toEqual({ x: 60, y: 50 });
  });
});
