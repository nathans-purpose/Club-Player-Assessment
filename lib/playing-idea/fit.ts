// The player card per position: which requirement-profile attributes a
// player is rated on, who may rate them, and how well the player fits the
// playing idea ("Passar identiteten").

import type { PositionCode, PositionLevel } from "@/lib/positions";
import type { SquadGroup } from "@/lib/players/squad-groups";
import { ATTRIBUTES, type AttributeKey, type Importance, type PositionGroup } from "./attributes";
import type { StaffArea } from "./staff";

/** The requirement-profile group of each position on the pitch. */
export const POSITION_GROUP_OF: Record<PositionCode, PositionGroup> = {
  MV: "GK",
  VB: "FB",
  HB: "FB",
  VMB: "CB",
  HMB: "CB",
  DM: "CM",
  CM: "CM",
  OM: "CM",
  VM: "W",
  HM: "W",
  VY: "W",
  HY: "W",
  A: "ST",
};

const SQUAD_GROUP_DEFAULT: Record<SquadGroup, PositionGroup> = { MV: "GK", FÖ: "CB", MF: "CM", AN: "ST" };

/**
 * The groups a player can be rated as, best first: the groups of the
 * positions marked on the card (natural before works well before can play),
 * else the one that fits the player's squad group.
 */
export function playerGroups(
  positions: Partial<Record<PositionCode, PositionLevel>>,
  squadGroup: SquadGroup | null,
): PositionGroup[] {
  const marked = (Object.entries(positions) as [PositionCode, PositionLevel][])
    .sort((a, b) => b[1] - a[1])
    .map(([code]) => POSITION_GROUP_OF[code]);
  const groups = [...new Set(marked)];
  if (groups.length > 0) return groups;
  return squadGroup ? [SQUAD_GROUP_DEFAULT[squadGroup]] : [];
}

export type GroupProfile = Partial<Record<AttributeKey, Importance>>;
export type Profile = Record<PositionGroup, GroupProfile>;

/** The profile's attributes for a group, the important ones first. */
export function profileAttributes(profile: GroupProfile): { key: AttributeKey; importance: Importance }[] {
  return (Object.entries(profile) as [AttributeKey, Importance][])
    .map(([key, importance]) => ({ key, importance }))
    .sort((a, b) => b.importance - a.importance);
}

/**
 * Which attributes a staff role rates. Specialists rate their own area only:
 * the fitness coach the physical attributes, the goalkeeper coach goalkeepers.
 * Medical staff and the board do not rate players. Without a role, all.
 */
export function mayRate(area: StaffArea | null, group: PositionGroup, key: AttributeKey): boolean {
  switch (area) {
    case "fitness":
      return ATTRIBUTES[key].group === "physical";
    case "goalkeeping":
      return group === "GK";
    case "medical":
    case "board":
      return false;
    default:
      return true;
  }
}

/** Weight in the fit score: important attributes count double. */
const WEIGHT: Record<Importance, number> = { 3: 2, 2: 1 };

/**
 * "Passar identiteten": the weighted average (1–10) of the player's scores on the
 * group's attributes, or null when no attribute has a score. `rated` says how
 * many of the group's attributes the average is based on.
 */
export function fitScore(
  profile: Partial<Record<string, Importance>>,
  scores: Partial<Record<string, number>>,
): { score: number; rated: number; total: number } | null {
  const entries = Object.entries(profile) as [string, Importance][];
  let sum = 0;
  let weights = 0;
  let rated = 0;
  for (const [key, importance] of entries) {
    const score = scores[key];
    if (score === undefined) continue;
    sum += score * WEIGHT[importance];
    weights += WEIGHT[importance];
    rated += 1;
  }
  return weights === 0 ? null : { score: sum / weights, rated, total: entries.length };
}

/** Average score per attribute over several leaders' assessments. */
export function averageScores(
  rows: { attribute_key: string; score: number }[],
): Partial<Record<AttributeKey, number>> {
  const sums = new Map<string, { sum: number; n: number }>();
  for (const row of rows) {
    const s = sums.get(row.attribute_key) ?? { sum: 0, n: 0 };
    s.sum += row.score;
    s.n += 1;
    sums.set(row.attribute_key, s);
  }
  const out: Partial<Record<AttributeKey, number>> = {};
  for (const [key, { sum, n }] of sums) if (Object.hasOwn(ATTRIBUTES, key)) out[key as AttributeKey] = sum / n;
  return out;
}

export function isGroupWithProfile(profile: Profile | null, group: PositionGroup): boolean {
  return Boolean(profile && Object.keys(profile[group]).length > 0);
}
