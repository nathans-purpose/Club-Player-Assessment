import { describe, expect, it } from "vitest";
import {
  fromLibrary,
  identityMatches,
  LIBRARY,
  LIBRARY_BY_KEY,
  suggest,
} from "./library";
import {
  clashes,
  dayLabel,
  emptyPart,
  minutesByFocus,
  moveExercise,
  nextWeek,
  placeZone,
  timeline,
  viewOf,
  ZONES,
  type Part,
} from "./model";
import { planFromRow, readParts } from "./parse";
import { lineOfLabel, placePlayers, shortName, type PlanPlayer } from "./teams";

const lib = (key: string) => LIBRARY_BY_KEY.get(key)!;

describe("timeline and focus", () => {
  it("gives each part its minutes in the session", () => {
    const parts = [
      { minutes: 15, focus: "technique" as const },
      { minutes: 20, focus: "tactics" as const },
      { minutes: 10, focus: "physical" as const },
    ];
    expect(timeline(parts).map((p) => [p.from, p.to])).toEqual([
      [0, 15],
      [15, 35],
      [35, 45],
    ]);
    expect(minutesByFocus(parts)).toEqual({
      technique: 15,
      tactics: 20,
      physical: 10,
    });
  });

  it("writes dates the Swedish way and finds next week's day", () => {
    expect(dayLabel("2027-01-12")).toBe("Tis 12 jan");
    expect(nextWeek("2027-01-12")).toBe("2027-01-19");
    expect(nextWeek("2027-12-28")).toBe("2028-01-04");
  });
});

describe("areas and zoom", () => {
  it("zooms in on a small area and out for two areas or a big one", () => {
    const small = { exercises: [fromLibrary(lib("rondo-4-4-2"))] };
    expect(viewOf(small)).toEqual(ZONES.centre);
    const big = { exercises: [fromLibrary(lib("game-8v8"))] };
    expect(viewOf(big)).toEqual(ZONES.full);
    const two = {
      exercises: [
        fromLibrary(lib("ssg-3v3")),
        fromLibrary(lib("finishing-wall")),
      ],
    };
    expect(viewOf(two)).toEqual(ZONES.full);
  });

  it("puts a second exercise on the other half so the areas don't clash", () => {
    const a = fromLibrary(lib("ssg-5v5")); // half
    const b = fromLibrary(lib("attack-7v5")); // half too
    let part: Part = { ...emptyPart(), exercises: [a, b] };
    expect(clashes(part)).toBe(true);
    part = placeZone(part, b.id, "half");
    expect(clashes(part)).toBe(false);
    expect(part.exercises[1]!.area).toEqual({ x0: 0, y0: 0, x1: 52.5, y1: 68 });
    // The drawing moved with it.
    expect(part.exercises[1]!.items.every((i) => i.x <= 53)).toBe(true);
  });

  it("moves the drawing along with its area", () => {
    const ex = fromLibrary(lib("rondo-4-4-2"));
    const moved = moveExercise(ex, {
      x0: ex.area.x0 + 10,
      y0: ex.area.y0,
      x1: ex.area.x1 + 10,
      y1: ex.area.y1,
    });
    expect(moved.items[0]!.x).toBeCloseTo(ex.items[0]!.x + 10, 5);
    expect(moved.items[0]!.y).toBe(ex.items[0]!.y);
  });
});

describe("library", () => {
  it("has unique keys and draws inside each area", () => {
    expect(new Set(LIBRARY.map((e) => e.key)).size).toBe(LIBRARY.length);
    expect(LIBRARY.length).toBeGreaterThanOrEqual(20);
    for (const e of LIBRARY)
      for (const d of e.drawing)
        expect(d.u >= 0 && d.u <= 1 && d.v >= 0 && d.v <= 1).toBe(true);
  });

  it("suggests what trains the chosen thing, fitting the identity first", () => {
    const answers = { "game.block": "high", "game.press_triggers": "high" };
    const out = suggest("defending", { zone: "half", answers });
    expect(out.every((s) => s.exercise.trains.includes("defending"))).toBe(
      true,
    );
    expect(out[0]!.exercise.key).toBe("high-press-6v4");
    expect(out[0]!.identity).toContain("Hög press, deras planhalva");
  });

  it("leaves out matches for answers the club hasn't given", () => {
    expect(identityMatches(lib("rondo-4-4-2"), {})).toEqual([]);
  });

  it("puts exercises that need more players than came last", () => {
    const out = suggest("smallsided", { players: 8, limit: 10 });
    expect(out.at(-1)!.exercise.players).toBeGreaterThan(8);
  });
});

describe("placing players", () => {
  const squad: PlanPlayer[] = [
    { id: "g1", name: "Gustav M", shirtNumber: "1", line: "gk" },
    { id: "g2", name: "Göran N", shirtNumber: "12", line: "gk" },
    ...["d1", "d2", "d3", "d4"].map((id) => ({
      id,
      name: id,
      shirtNumber: null,
      line: "def" as const,
    })),
    ...["m1", "m2", "m3", "m4"].map((id) => ({
      id,
      name: id,
      shirtNumber: null,
      line: "mid" as const,
    })),
    ...["a1", "a2", "a3", "a4"].map((id) => ({
      id,
      name: id,
      shirtNumber: null,
      line: "att" as const,
    })),
  ];

  it("puts goalkeepers in goal and lines on the dots that ask for them", () => {
    const part: Part = {
      ...emptyPart(),
      exercises: [fromLibrary(lib("attack-7v5"))],
    };
    const { part: placed, missing } = placePlayers(part, squad, 3);
    expect(missing).toBe(0);
    const items = placed.exercises[0]!.items;
    const keeper = items.find((i) => i.kind === "keeper")!;
    expect(["g1", "g2"]).toContain(keeper.playerId);
    const nine = items.find((i) => i.label === "9")!;
    expect(nine.playerId?.startsWith("a")).toBe(true);
    const four = items.find((i) => i.label === "4")!;
    expect(four.playerId?.startsWith("d")).toBe(true);
    // Each player on one dot only.
    const ids = items.flatMap((i) => (i.playerId ? [i.playerId] : []));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("spreads lines evenly over the two teams and reports who is left over", () => {
    const part: Part = {
      ...emptyPart(),
      exercises: [fromLibrary(lib("ssg-5v5"))],
    };
    const { part: placed, over } = placePlayers(part, squad, 7);
    expect(over).toHaveLength(squad.length - 10);
    const team = (kind: string) =>
      placed.exercises[0]!.items.filter((i) => i.kind === kind).map(
        (i) => squad.find((p) => p.id === i.playerId)!.line,
      );
    for (const line of ["def", "mid", "att"]) {
      const diff = Math.abs(
        team("player").filter((l) => l === line).length -
          team("opponent").filter((l) => l === line).length,
      );
      expect(diff).toBeLessThanOrEqual(1);
    }
    // No goalkeeper outfield while outfield players are left.
    expect(team("player").concat(team("opponent"))).not.toContain("gk");
  });

  it("counts the dots left without a player", () => {
    const part: Part = {
      ...emptyPart(),
      exercises: [fromLibrary(lib("game-8v8"))],
    };
    expect(placePlayers(part, squad.slice(0, 12)).missing).toBe(4);
  });

  it("reads lines from shirt numbers and shortens names", () => {
    expect(lineOfLabel("MV")).toBe("gk");
    expect(lineOfLabel("5")).toBe("def");
    expect(lineOfLabel("10")).toBe("mid");
    expect(lineOfLabel("11")).toBe("att");
    expect(lineOfLabel("Kalle")).toBeUndefined();
    expect(shortName("Kalle Anders Andersson")).toBe("Kalle A");
  });
});

describe("parse", () => {
  it("drops broken parts, items and areas but keeps the rest", () => {
    const good = fromLibrary(lib("rondo-4-4-2"));
    const parts = readParts([
      {
        id: "p1",
        minutes: 15,
        focus: "technique",
        exercises: [
          good,
          { id: "x", area: { x0: 1, y0: 1, x1: 1.5, y1: 1.5 } },
        ],
      },
      "nonsense",
      {
        id: "p2",
        minutes: 999,
        focus: "weird",
        exercises: [
          {
            ...good,
            items: [
              { id: "i", kind: "run", x: 1, y: 1 },
              { id: "j", kind: "cone", x: 2, y: 2 },
            ],
          },
        ],
      },
    ]);
    expect(parts).toHaveLength(2);
    expect(parts[0]!.exercises).toHaveLength(1);
    expect(parts[1]!.minutes).toBe(15);
    expect(parts[1]!.focus).toBe("technique");
    expect(parts[1]!.exercises[0]!.items.map((i) => i.kind)).toEqual(["cone"]);
  });

  it("reads a row with its absent players and short time", () => {
    const plan = planFromRow({
      id: "a",
      held_on: "2027-01-12",
      starts_at: "18:30:00",
      title: "T",
      expected_players: null,
      absent: ["x", 3],
      parts: [],
    });
    expect(plan.startsAt).toBe("18:30");
    expect(plan.absent).toEqual(["x"]);
  });
});
