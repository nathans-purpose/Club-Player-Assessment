import { describe, expect, it } from "vitest";
import { ATTRIBUTE_KEYS, MAX_ATTRIBUTES_PER_GROUP, POSITION_GROUPS } from "./attributes";
import { findClashes } from "./clashes";
import { FORMATIONS, SLOT_KEYS, TACTICAL_ROLES } from "./formations";
import { PRESETS, presetAnswers } from "./presets";
import { buildProfile, defaultProfile, profileRows, slotRoles } from "./profile";
import { effectiveValue, FORMATION_IN, partProgress, QUESTIONS, SECTIONS, suggestedValue } from "./questions";
import { canWriteAnswer, maxLevelChoices, ownParts, writableParts } from "./staff";

describe("questions", () => {
  it("every detail derives one of its own options", () => {
    for (const section of SECTIONS) {
      for (const basic of section.basic.options) {
        const answers = { [section.basic.key]: basic.value, "game.block": "high", "game.style": "long" };
        for (const q of section.details) {
          const value = q.derive?.(answers);
          if (value !== undefined) expect(q.options.map((o) => o.value), `${q.key} from ${basic.value}`).toContain(value);
        }
      }
    }
  });

  it("question keys start with their part and are unique", () => {
    const keys = SECTIONS.flatMap((s) => [s.basic, ...s.details].map((q) => q.key));
    expect(new Set(keys).size).toBe(keys.length);
    for (const s of SECTIONS) for (const q of [s.basic, ...s.details]) expect(q.key.startsWith(`${s.part}.`)).toBe(true);
  });

  it("nothing is preselected: a detail only suggests until someone answers", () => {
    const q = QUESTIONS["game.gk_distribution"];
    expect(effectiveValue(q, {})).toBeUndefined();
    expect(effectiveValue(q, { "game.style": "long" })).toBeUndefined();
    expect(suggestedValue(q, { "game.style": "long" })).toBe("long");
    expect(effectiveValue(q, { "game.style": "long", "game.gk_distribution": "short" })).toBe("short");
    expect(suggestedValue(q, { "game.style": "long", "game.gk_distribution": "short" })).toBeUndefined();
  });

  it("an answer no longer among the options counts as not chosen", () => {
    expect(effectiveValue(QUESTIONS["club_line.style"], { "club_line.style": "mixed" })).toBeUndefined();
    expect(QUESTIONS["club_line.style"].options.map((o) => o.value)).toEqual(["results", "entertaining"]);
  });

  it("counts only answered questions", () => {
    expect(partProgress("game", {}).answered).toBe(0);
    expect(partProgress("game", { "game.style": "long", "game.dribbling": "more" }).answered).toBe(2);
  });

  it("a ready-made style answers its details too", () => {
    const direct = presetAnswers(PRESETS.find((p) => p.key === "direct")!);
    expect(direct["game.gk_distribution"]).toBe("long");
    expect(partProgress("game", direct).answered).toBeGreaterThan(20);
  });
});

describe("formations and roles", () => {
  it("every formation has eleven slots and one goalkeeper", () => {
    for (const [name, slots] of Object.entries(FORMATIONS)) {
      expect(slots, name).toHaveLength(11);
      expect(slots.filter((s) => s.group === "GK"), name).toHaveLength(1);
      expect(new Set(slots.map((s) => s.key)).size, name).toBe(11);
    }
    expect(SLOT_KEYS).toContain("gk");
  });

  it("roles only use known attributes", () => {
    for (const roles of Object.values(TACTICAL_ROLES)) {
      for (const role of roles) for (const key of Object.keys(role.attributes)) expect(ATTRIBUTE_KEYS).toContain(key);
    }
  });

  it("presets use real formations and roles", () => {
    for (const preset of PRESETS) {
      const slots = slotRoles(preset.answers);
      for (const [key, value] of Object.entries(preset.answers)) {
        if (!key.startsWith("game.role.")) continue;
        const slot = slots.find((s) => `game.role.${s.slot.key}` === key);
        expect(slot, `${preset.key} ${key}`).toBeDefined();
        expect(slot!.role?.key, `${preset.key} ${key}`).toBe(value);
      }
    }
  });
});

describe("requirement profile", () => {
  it("a long-ball team needs heading in its centre-backs and forwards", () => {
    const direct = PRESETS.find((p) => p.key === "direct")!;
    const { profile, reasons } = buildProfile(direct.answers);
    expect(profile.CB.heading).toBe(3);
    expect(profile.ST.heading).toBe(3);
    expect(reasons.CB).toContain("långt spel");
    expect(profile.CB.dribbling).toBeUndefined();
  });

  it("a possession team values composure and short passing at the back", () => {
    const possession = PRESETS.find((p) => p.key === "possession")!;
    const { profile } = buildProfile(possession.answers);
    expect(profile.CB.composure).toBe(3);
    expect(profile.GK.gk_feet).toBe(3);
    expect(profile.CB.heading).toBeUndefined();
  });

  it("keeps every position short", () => {
    for (const preset of PRESETS) {
      const { profile } = buildProfile(preset.answers);
      for (const group of POSITION_GROUPS) {
        const n = Object.keys(profile[group]).length;
        expect(n).toBeGreaterThan(0);
        expect(n).toBeLessThanOrEqual(MAX_ATTRIBUTES_PER_GROUP);
      }
    }
  });

  it("suggests nothing when nothing is answered", () => {
    expect(profileRows(buildProfile({}).profile)).toHaveLength(0);
    expect(slotRoles({})).toHaveLength(0);
  });

  it("a scout report still gets a starting profile for every position", () => {
    const rows = profileRows(defaultProfile());
    expect(new Set(rows.map((r) => r.position_group))).toEqual(new Set(POSITION_GROUPS));
  });

  it("uses the slots of both formations", () => {
    const slots = slotRoles({ [FORMATION_IN]: "3-5-2", "game.formation_out": "5-3-2" });
    expect(slots.map((s) => s.slot.key)).toContain("ccb");
  });
});

describe("clashes", () => {
  it("shows a clash only when both sides are visible", () => {
    expect(findClashes({ "club_line.age": "young", "squad.age_profile": "experienced" })).toHaveLength(1);
    expect(findClashes({ "club_line.age": "young" })).toHaveLength(0);
  });

  it("uses only chosen answers, never suggestions", () => {
    // club_line.age is only suggested by ambition 'stay', so no clash.
    expect(findClashes({ "club_line.ambition": "stay", "squad.age_profile": "young" })).toHaveLength(0);
    // physical.intensity is not answered, so no clash with the game's press.
    expect(findClashes({ "game.block": "high" })).toHaveLength(0);
  });
});

const HEAD = { area: "coaching", key: "head_coach" } as const;
const ASSISTANT = { area: "coaching", key: "assistant_coach" } as const;
const SPORTING = { area: "sporting", key: "sporting_director" } as const;
const BOARD = { area: "board", key: "board" } as const;
const role = (area: "medical" | "marketing" | "scouting") => ({ area, key: null });

describe("staff", () => {
  it("coaches answer every question of the game, others none", () => {
    expect(canWriteAnswer(HEAD, "game.gk_distribution")).toBe(true);
    expect(canWriteAnswer(ASSISTANT, "game.tempo")).toBe(true);
    expect(canWriteAnswer(role("scouting"), "game.tempo")).toBe(false);
    expect(canWriteAnswer(BOARD, "game.tempo")).toBe(false);
  });

  it("of the coaches only the head coach fills in the squad", () => {
    expect(canWriteAnswer(HEAD, "squad.size")).toBe(true);
    expect(canWriteAnswer(SPORTING, "squad.size")).toBe(true);
    expect(canWriteAnswer(ASSISTANT, "squad.size")).toBe(false);
  });

  it("authors can only hide answers from levels below them", () => {
    expect(maxLevelChoices(1)).toEqual([null, 2, 1]);
    expect(maxLevelChoices(2)).toEqual([null, 2]);
    expect(maxLevelChoices(3)).toEqual([null]);
  });
});

describe("slot labels", () => {
  it("every slot has a short Swedish label", async () => {
    const { SLOT_SHORT } = await import("./formations");
    for (const key of SLOT_KEYS) expect(SLOT_SHORT[key], key).toBeTruthy();
  });
});

describe("writableParts", () => {
  it("a role fills in its own parts only, and never the old free-text finance", () => {
    expect(writableParts({ myRole: HEAD, isAdmin: false, heldRoles: [HEAD] })).toEqual(["squad", "game", "physical"]);
    expect(writableParts({ myRole: ASSISTANT, isAdmin: false, heldRoles: [HEAD, ASSISTANT] })).toEqual(["game", "physical"]);
    expect(writableParts({ myRole: SPORTING, isAdmin: false, heldRoles: [SPORTING] })).toEqual(["squad", "game", "physical"]);
    expect(writableParts({ myRole: BOARD, isAdmin: false, heldRoles: [] })).toEqual(["club_line", "goals"]);
    expect(writableParts({ myRole: role("medical"), isAdmin: false, heldRoles: [] })).toEqual([]);
  });

  it("an admin with no role fills in the parts nobody in the club holds a role for", () => {
    // An admin who is head coach fills in the head coach's part only, also when nobody is on the board (TJ, 2026-12-26).
    expect(writableParts({ myRole: HEAD, isAdmin: true, heldRoles: [HEAD] })).toEqual(["squad", "game", "physical"]);
    expect(writableParts({ myRole: null, isAdmin: true, heldRoles: [HEAD] })).toEqual(["club_line", "goals"]);
    expect(writableParts({ myRole: null, isAdmin: true, heldRoles: [HEAD, BOARD] })).toEqual([]);
    // An assistant coach alone does not fill the squad, so the admin may.
    expect(writableParts({ myRole: null, isAdmin: true, heldRoles: [ASSISTANT, BOARD] })).toEqual(["squad"]);
  });

  it("the thread through the steps follows only the role's own parts", () => {
    expect(ownParts(BOARD)).toEqual(["club_line", "goals"]);
    expect(ownParts(HEAD)).toEqual(["squad", "game", "physical"]);
    expect(ownParts(ASSISTANT)).toEqual(["game", "physical"]);
    expect(ownParts(role("marketing"))).toEqual([]);
  });
});
