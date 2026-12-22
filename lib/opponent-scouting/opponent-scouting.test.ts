import { describe, expect, it } from "vitest";
import {
  adjustClock,
  clockLabel,
  clockSeconds,
  minuteLabel,
  NEW_CLOCK,
  pauseClock,
  startFromMinute,
  resumeClock,
  seenShirts,
  startNextHalf,
  type ScoutEvent,
} from "./model";
import { summarize } from "./summary";

const ev = (e: Partial<ScoutEvent> & Pick<ScoutEvent, "kind" | "half" | "second">): ScoutEvent => ({
  id: crypto.randomUUID(),
  tag: null,
  label: null,
  shirt: null,
  shirtIn: null,
  note: null,
  ...e,
});

describe("match clock", () => {
  it("counts from wall-clock time and pauses at half-time", () => {
    const t0 = 1_000_000;
    let c = startNextHalf(NEW_CLOCK, t0);
    expect(c.half).toBe(1);
    expect(clockSeconds(c, t0 + 83_500)).toBe(83);
    c = pauseClock(c, t0 + 47 * 60_000);
    expect(clockSeconds(c, t0 + 60 * 60_000)).toBe(47 * 60);
    c = startNextHalf(c, t0 + 62 * 60_000);
    expect(c.half).toBe(2);
    expect(clockSeconds(c, t0 + 63 * 60_000)).toBe(60);
  });

  it("resumes the same half and can be corrected", () => {
    const t0 = 0;
    let c = startNextHalf(NEW_CLOCK, t0);
    c = pauseClock(c, 10_000);
    c = resumeClock(c, 20_000);
    expect(clockSeconds(c, 30_000)).toBe(20);
    c = adjustClock(c, 30_000, 60);
    expect(clockSeconds(c, 30_000)).toBe(80);
    c = adjustClock(c, 30_000, -500);
    expect(clockSeconds(c, 30_000)).toBe(0);
  });

  it("starts late from a typed minute, in the right half", () => {
    expect(startFromMinute(0, 15, 45)).toEqual({ half: 1, running: true, startedAt: 0, offset: 900 });
    expect(clockLabel(1, clockSeconds(startFromMinute(0, 15, 45), 10_000), 45)).toBe("15:10");
    const second = startFromMinute(0, 60, 45);
    expect([second.half, clockLabel(second.half, clockSeconds(second, 0), 45)]).toEqual([2, "60:00"]);
    expect(startFromMinute(0, 25, 25).half).toBe(2);
  });

  it("shows the time and the minute as football does", () => {
    expect(clockLabel(1, 0, 45)).toBe("00:00");
    expect(clockLabel(1, 22 * 60 + 13, 45)).toBe("22:13");
    expect(clockLabel(2, 60, 45)).toBe("46:00");
    expect(clockLabel(1, 47 * 60 + 5, 45)).toBe("45:00 +02:05");
    expect(minuteLabel(1, 22 * 60 + 13, 45)).toBe("23'");
    expect(minuteLabel(1, 45 * 60 + 70, 45)).toBe("45+2'");
    expect(minuteLabel(2, 0, 45)).toBe("46'");
    expect(minuteLabel(2, 46 * 60, 45)).toBe("90+2'");
    expect(minuteLabel(2, 0, 30)).toBe("31'");
    expect(minuteLabel(3, 0, 45)).toBe("91'");
  });
});

describe("report summary", () => {
  const events = [
    ev({ kind: "team", half: 1, second: 120, tag: "long_balls", label: "Långbollar" }),
    ev({ kind: "team", half: 1, second: 600, tag: "long_balls", label: "Långbollar" }),
    ev({ kind: "team", half: 2, second: 1800, tag: "long_balls", label: "Långbollar", note: "mot nian" }),
    ev({ kind: "team", half: 1, second: 300, tag: "high_press", label: "Hög press" }),
    ev({ kind: "player", half: 1, second: 400, tag: "key_player", label: "Nyckelspelare", shirt: 10 }),
    ev({ kind: "player", half: 1, second: 500, tag: "runs_wide", label: "Springer på kanten", shirt: 7 }),
    ev({ kind: "player", half: 1, second: 900, tag: "runs_wide", label: "Springer på kanten", shirt: 7 }),
    ev({ kind: "player", half: 1, second: 950, tag: "technical", label: "Teknisk", shirt: 10 }),
    ev({ kind: "sub", half: 2, second: 17 * 60, shirt: 7, shirtIn: 17 }),
    ev({ kind: "goal_for", half: 1, second: 30 * 60, shirt: 10 }),
    ev({ kind: "goal_against", half: 2, second: 5 * 60 }),
    ev({ kind: "note", half: 2, second: 10 * 60, note: "Byter till 4-4-2" }),
  ];
  const s = summarize(events, 45);

  it("ranks the team's patterns and spreads them over the match", () => {
    expect(s.team.map((t) => [t.label, t.count])).toEqual([
      ["Långbollar", 3],
      ["Hög press", 1],
    ]);
    expect(s.team[0].byPeriod).toEqual([2, 0, 0, 0, 0, 1]);
    expect(s.team[0].notes).toEqual(["76' mot nian"]);
  });

  it("puts key players first and keeps changes", () => {
    expect(s.players.map((p) => p.shirt)).toEqual([10, 7]);
    expect(s.players[0].isKey).toBe(true);
    expect(s.players[0].tags).toEqual([{ tag: "technical", label: "Teknisk", count: 1 }]);
    expect(s.players[1].tags[0]).toMatchObject({ label: "Springer på kanten", count: 2 });
    expect(s.players[1].changes).toEqual(["Utbytt 63'"]);
    expect(s.subs).toEqual([{ minute: "63'", off: 7, on: 17 }]);
  });

  it("counts goals and keeps loose notes", () => {
    expect(s.score).toEqual({ for: 1, against: 1 });
    expect(s.notes).toEqual([{ minute: "56'", text: "Byter till 4-4-2" }]);
  });

  it("lists the most noted shirt numbers first", () => {
    expect(seenShirts(events)).toEqual([7, 10, 17]);
  });
});

describe("phases", () => {
  it("holds each state until the next one in the same row, and merges repeats", () => {
    const s = summarize(
      [
        ev({ kind: "phase", half: 1, second: 0, tag: "tempo:low", label: "Lågt" }),
        ev({ kind: "phase", half: 1, second: 0, tag: "formation:4-4-2", label: "4-4-2" }),
        ev({ kind: "phase", half: 1, second: 20 * 60, tag: "tempo:low", label: "Lågt" }),
        ev({ kind: "phase", half: 1, second: 30 * 60, tag: "tempo:high", label: "Högt" }),
        ev({ kind: "phase", half: 2, second: 15 * 60, tag: "formation:custom", label: "5-4-1" }),
      ],
      45,
    );
    expect(s.length).toBe(90);
    expect(s.phases.map((p) => p.category)).toEqual(["tempo", "formation"]);
    expect(s.phases[0].segments).toEqual([
      { label: "Lågt", from: 0, to: 30, minute: "1'" },
      { label: "Högt", from: 30, to: 90, minute: "31'" },
    ]);
    expect(s.phases[1].segments.map((x) => [x.label, x.from, x.to])).toEqual([
      ["4-4-2", 0, 60],
      ["5-4-1", 60, 90],
    ]);
  });
});
