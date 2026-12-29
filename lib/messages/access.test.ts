import { describe, expect, it } from "vitest";
import { canOpenAttachment, personReach } from "./access";
import type { AttachmentType } from "./tokens";

// Who can open what is sent along (TJ, 2026-12-29), from today's menu per role.
const open = (areas: string[], type: AttachmentType, isAdmin = false, reachesTeam = true) =>
  canOpenAttachment(type, personReach({ isAdmin, areas, reachesTeam }));

describe("attachment reach", () => {
  it("follows each role's menu", () => {
    const table = (type: AttachmentType) =>
      Object.fromEntries(
        (["coaching", "scouting", "sporting", "medical", "board", "finance", "marketing"] as const).map((a) => [a, open([a], type)]),
      );
    expect(table("match")).toEqual({ coaching: true, scouting: true, sporting: true, medical: false, board: false, finance: false, marketing: true });
    expect(table("assessment")).toEqual({ coaching: true, scouting: true, sporting: true, medical: false, board: false, finance: false, marketing: false });
    expect(table("opponent")).toEqual({ coaching: true, scouting: true, sporting: true, medical: false, board: false, finance: false, marketing: false });
  });

  it("adds up several roles, and lets admins open all", () => {
    expect(open(["board", "coaching"], "assessment")).toBe(true);
    expect(open(["board"], "match", true)).toBe(true);
    expect(open([], "opponent", true)).toBe(true);
  });

  it("needs the team", () => {
    expect(open(["coaching"], "match", false, false)).toBe(false);
    expect(open(["coaching"], "opponent", false, false)).toBe(false);
  });
});
