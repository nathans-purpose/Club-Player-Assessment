// How a team's players are assessed (Inställningar › Bedömning, TJ 2026-12-27):
//   "position": per position, from the requirement profile (Identitet › Kravprofil);
//   "all":      every player on every attribute; goalkeeping ones only for goalkeepers;
//   "custom":   every player on the team's own list, picked from the same attributes.
// Null (not chosen) keeps the earlier behaviour: per position once a profile
// is saved, otherwise the team's categories.
// The card asks a Profile in every case, so "all" and "custom" are turned
// into one: the same attributes for every position group.

import {
  ATTRIBUTE_KEYS,
  ATTRIBUTES,
  type AttributeKey,
  type Importance,
  isAttributeKey,
  POSITION_GROUPS,
} from "@/lib/playing-idea/attributes";
import type { Profile } from "@/lib/playing-idea/fit";

export const ASSESSMENT_MODES = ["position", "all", "custom"] as const;
export type AssessmentMode = (typeof ASSESSMENT_MODES)[number];

export function isAssessmentMode(value: unknown): value is AssessmentMode {
  return typeof value === "string" && (ASSESSMENT_MODES as readonly string[]).includes(value);
}

/** The team's own list: attribute → 3 (Viktigt) or 2 (Bra). */
export type AssessmentList = Partial<Record<AttributeKey, Importance>>;

/** Reads teams.assessment_list, dropping anything unknown. */
export function parseAssessmentList(value: unknown): AssessmentList {
  const list: AssessmentList = {};
  if (typeof value !== "object" || value === null || Array.isArray(value)) return list;
  for (const [key, importance] of Object.entries(value)) {
    if (isAttributeKey(key) && (importance === 2 || importance === 3)) list[key] = importance;
  }
  return list;
}

/** Every attribute, all "Bra". */
export function allAttributesList(): AssessmentList {
  return Object.fromEntries(ATTRIBUTE_KEYS.map((k) => [k, 2])) as AssessmentList;
}

/**
 * One list for every position: goalkeeping attributes only for goalkeepers,
 * every other attribute for everyone, goalkeepers included.
 */
export function listProfile(list: AssessmentList): Profile {
  const outfield = Object.fromEntries(
    (Object.entries(list) as [AttributeKey, Importance][]).filter(([k]) => ATTRIBUTES[k].group !== "goalkeeping"),
  ) as AssessmentList;
  return Object.fromEntries(POSITION_GROUPS.map((g) => [g, g === "GK" ? { ...list } : { ...outfield }])) as Profile;
}

function isEmpty(profile: Profile | null): boolean {
  return !profile || POSITION_GROUPS.every((g) => Object.keys(profile[g]).length === 0);
}

/**
 * What the card asks: a Profile, or null for the team's categories (nothing
 * chosen yet and no profile saved, or a chosen way that is still empty).
 */
export function effectiveProfile(mode: AssessmentMode | null, stored: Profile | null, list: AssessmentList): Profile | null {
  const profile = mode === "all" ? listProfile(allAttributesList()) : mode === "custom" ? listProfile(list) : stored;
  return isEmpty(profile) ? null : profile;
}

/** The way shown as chosen: not chosen yet counts as per position once a profile is saved. */
export function shownMode(mode: AssessmentMode | null, stored: Profile | null): AssessmentMode | null {
  return mode ?? (isEmpty(stored) ? null : "position");
}
