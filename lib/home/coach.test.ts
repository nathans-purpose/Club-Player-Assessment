import { describe, expect, it } from "vitest";
import { summarize } from "@/lib/opponent-scouting/summary";
import type { ScoutEvent } from "@/lib/opponent-scouting/model";
import { awayLists, opponentBrief } from "./coach";

describe("awayLists", () => {
  it("lists those away with a return date first, then the doubtful apart", () => {
    const { away, doubtful } = awayLists([
      { id: "1", name: "Bo", status: "unavailable", expectedBack: null },
      { id: "2", name: "Ali", status: "unavailable", expectedBack: "2027-01-20" },
      { id: "3", name: "Cia", status: "unavailable", expectedBack: "2027-01-08" },
      { id: "4", name: "Dan", status: "limited", expectedBack: null },
      { id: "5", name: "Eva", status: "available", expectedBack: null },
    ]);
    expect(away.map((p) => p.name)).toEqual(["Cia", "Ali", "Bo"]);
    expect(doubtful.map((p) => p.name)).toEqual(["Dan"]);
  });
});

describe("opponentBrief", () => {
  let n = 0;
  const e = (half: number, minute: number, kind: ScoutEvent["kind"], tag: string | null, label: string | null, shirt: number | null = null, note: string | null = null): ScoutEvent => ({
    id: String(n++),
    half,
    second: minute * 60,
    kind,
    tag,
    label,
    shirt,
    shirtIn: null,
    note,
  });

  it("takes the patterns tapped most, the longest phases and the key players", () => {
    const events = [
      e(1, 2, "team", "long_balls", "Slår långbollar"),
      e(1, 10, "team", "long_balls", "Slår långbollar"),
      e(1, 20, "team", "high_press", "Pressar högt"),
      e(1, 25, "team", "high_press", "Pressar högt"),
      e(1, 30, "team", "once", "Engångsgrej"),
      e(1, 0, "phase", "tempo:high", "Högt"),
      e(2, 20, "phase", "tempo:low", "Lågt"),
      e(1, 5, "player", "key_player", "Nyckelspelare", 7),
      e(1, 6, "player", "fast", "Snabb", 7),
      e(1, 8, "player", "good_header", "Bra huvudspel", 4),
      e(1, 40, "note", null, null, null, "Tröttnar efter 60 minuter"),
    ];
    const brief = opponentBrief(summarize(events, 45), { formation: "4-4-2", summary: null });
    expect(brief.keyWords).toEqual(["Pressar högt", "Slår långbollar", "Tempo: högt"]);
    expect(brief.formation).toBe("4-4-2");
    expect(brief.watch).toEqual([
      { shirt: 7, isKey: true, tags: ["Snabb"] },
      { shirt: 4, isKey: false, tags: ["Bra huvudspel"] },
    ]);
    expect(brief.assessment).toBeNull();
    expect(brief.notes).toEqual(["Tröttnar efter 60 minuter"]);
  });

  it("prefers the scout's own summary over the notes", () => {
    const brief = opponentBrief(summarize([e(1, 3, "note", null, null, null, "x")], 45), { formation: null, summary: "Spela på kanterna." });
    expect(brief.assessment).toBe("Spela på kanterna.");
    expect(brief.notes).toEqual([]);
  });
});
