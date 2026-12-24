// Builds the requirement profile (kravprofil) from the playing idea: the roles
// on the pitch give each position group its core attributes, and the answers
// about how the team plays raise the ones the style depends on.

import {
  ATTRIBUTE_KEYS,
  MAX_ATTRIBUTES_PER_GROUP,
  POSITION_GROUPS,
  type AttributeKey,
  type Importance,
  type PositionGroup,
} from "./attributes";
import { DEFAULT_FORMATION, DEFAULT_ROLE, FORMATIONS, findTacticalRole, isFormation } from "./formations";
import { effectiveValue, FORMATION_IN, FORMATION_OUT, QUESTIONS, roleKey, type Answers } from "./questions";

export type Profile = Record<PositionGroup, Partial<Record<AttributeKey, Importance>>>;

/** Why an attribute was raised, shown under each position. */
export type Reasons = Record<PositionGroup, string[]>;

type Boost = { when: (v: (key: string) => string | undefined) => boolean; reason: string; raise: Partial<Record<PositionGroup, AttributeKey[]>> };

const BOOSTS: Boost[] = [
  {
    when: (v) => v("game.style") === "long" || v("game.passing") === "much_direct",
    reason: "långt spel",
    raise: { CB: ["heading", "passing_long"], ST: ["heading", "ball_retention"], CM: ["second_balls"], GK: ["gk_long_kicks"] },
  },
  {
    when: (v) => v("game.style") === "possession" || v("game.build_up") === "through_press",
    reason: "uppspel genom pressen",
    raise: { CB: ["composure", "passing_short"], CM: ["first_touch", "passing_short"], GK: ["gk_feet"], FB: ["composure"] },
  },
  {
    when: (v) => v("game.block") === "high" || v("game.press_triggers") === "high",
    reason: "hög press",
    raise: { CM: ["pressing", "endurance"], ST: ["pressing"], W: ["pressing"], CB: ["speed"], GK: ["sweeping"] },
  },
  {
    when: (v) => v("game.block") === "low",
    reason: "lågt block",
    raise: { CB: ["heading", "positioning"], CM: ["positioning"], FB: ["one_v_one_defending"] },
  },
  {
    when: (v) => v("game.crosses") === "high",
    reason: "höga inlägg",
    raise: { W: ["crossing"], FB: ["crossing"], ST: ["heading"] },
  },
  {
    when: (v) => v("game.transition_attack") === "counter",
    reason: "snabbt på djupet",
    raise: { ST: ["speed", "off_ball_runs"], W: ["speed"], CM: ["passing_long"] },
  },
  {
    when: (v) => v("game.transition_defence") === "counter_press",
    reason: "återerövring direkt",
    raise: { CM: ["pressing"], ST: ["work_rate"], W: ["work_rate"] },
  },
  {
    when: (v) => v("game.set_piece_focus") === "high",
    reason: "fasta situationer",
    raise: { CB: ["heading", "jumping"], ST: ["heading"], GK: ["handling_crosses"] },
  },
  {
    when: (v) => v("game.dribbling") === "more",
    reason: "fler dribblingar",
    raise: { W: ["dribbling"], CM: ["dribbling"] },
  },
  {
    when: (v) => v("physical.endurance") === "high" || v("physical.intensity") === "high",
    reason: "hög intensitet",
    raise: { FB: ["endurance"], CM: ["endurance"], W: ["endurance"], ST: ["endurance"] },
  },
  {
    when: (v) => v("physical.strength") === "high",
    reason: "duellspel",
    raise: { CB: ["strength"], CM: ["strength"], ST: ["strength"] },
  },
];

/**
 * The slots on the pitch, with and without the ball, each with its chosen
 * role (undefined until someone picks one). No formation chosen: no slots.
 */
export function slotRoles(answers: Answers) {
  if (!isFormation(answers[FORMATION_IN])) return [];
  const formationIn = answers[FORMATION_IN];
  const formationOut = isFormation(answers[FORMATION_OUT]) ? answers[FORMATION_OUT] : formationIn;
  const seen = new Set<string>();
  const slots = [...FORMATIONS[formationIn], ...FORMATIONS[formationOut]].filter((s) =>
    seen.has(s.key) ? false : (seen.add(s.key), true),
  );
  return slots.map((slot) => {
    const role = findTacticalRole(slot.group, answers[roleKey(slot.key)]);
    return { slot, role };
  });
}

export function buildProfile(answers: Answers): { profile: Profile; reasons: Reasons } {
  const value = (key: string) => {
    const q = QUESTIONS[key];
    return q ? effectiveValue(q, answers) : answers[key];
  };

  const profile = Object.fromEntries(POSITION_GROUPS.map((g) => [g, {}])) as Profile;
  const reasons = Object.fromEntries(POSITION_GROUPS.map((g) => [g, [] as string[]])) as Reasons;
  // Order of appearance, so ties keep the role's own order.
  const order = Object.fromEntries(POSITION_GROUPS.map((g) => [g, [] as AttributeKey[]])) as Record<PositionGroup, AttributeKey[]>;
  const set = (group: PositionGroup, key: AttributeKey, importance: Importance) => {
    const current = profile[group][key];
    if (!current) order[group].push(key);
    if (!current || current < importance) profile[group][key] = importance;
  };

  for (const { slot, role } of slotRoles(answers)) {
    if (!role) continue;
    for (const [key, importance] of Object.entries(role.attributes) as [AttributeKey, Importance][]) {
      set(slot.group, key, importance);
    }
    if (!reasons[slot.group].includes(role.name.toLowerCase())) reasons[slot.group].push(role.name.toLowerCase());
  }

  for (const boost of BOOSTS) {
    if (!boost.when(value)) continue;
    for (const [group, keys] of Object.entries(boost.raise) as [PositionGroup, AttributeKey[]][]) {
      for (const key of keys) set(group, key, profile[group][key] ? 3 : 2);
      if (!reasons[group].includes(boost.reason)) reasons[group].push(boost.reason);
    }
  }

  // Keep the card short: the most important first, then in order of appearance.
  for (const group of POSITION_GROUPS) {
    const kept = order[group]
      .map((key, i) => ({ key, importance: profile[group][key]!, i }))
      .sort((a, b) => b.importance - a.importance || a.i - b.i)
      .slice(0, MAX_ATTRIBUTES_PER_GROUP);
    profile[group] = Object.fromEntries(kept.map((k) => [k.key, k.importance]));
  }

  return { profile, reasons };
}

/** Rows for position_profiles. */
export function profileRows(profile: Profile) {
  return POSITION_GROUPS.flatMap((group) =>
    (Object.entries(profile[group]) as [AttributeKey, Importance][])
      .filter(([key]) => ATTRIBUTE_KEYS.includes(key))
      .map(([attribute_key, importance]) => ({ position_group: group, attribute_key, importance })),
  );
}

/**
 * A starting profile for places that need attributes before the club has
 * chosen anything (a scout report): the default formation with its default
 * roles. Never shown as the club's answer in Identitet.
 */
export function defaultProfile(): Profile {
  const answers: Answers = { [FORMATION_IN]: DEFAULT_FORMATION };
  for (const slot of FORMATIONS[DEFAULT_FORMATION]) answers[roleKey(slot.key)] = DEFAULT_ROLE[slot.group];
  return buildProfile(answers).profile;
}
