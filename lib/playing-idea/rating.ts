// How the playing-idea attributes plug into the assessment: on the card they
// are ratings like categories (key "attr:<attribute>"), and in summaries
// (Översikt, Samlad bedömning) they are grouped into one category per
// attribute group: "Identitet: Teknik", "Identitet: Fysik" and so on.

import { attributeRatingKey, type FormCategory } from "../assessment/form";
import type { Category, ScoreRow } from "../calc";
import {
  ATTRIBUTE_GROUP_LABELS,
  ATTRIBUTE_GROUPS,
  ATTRIBUTE_KEYS,
  ATTRIBUTES,
  type AttributeGroup,
  type AttributeKey,
  type Importance,
  type PositionGroup,
  POSITION_GROUPS,
} from "./attributes";
import type { StaffArea } from "./staff";
import { mayRate, type Profile, profileAttributes } from "./fit";

export const IDEA_CATEGORY_PREFIX = "idea:";

export function ideaCategoryId(group: AttributeGroup): string {
  return `${IDEA_CATEGORY_PREFIX}${group}`;
}

/** Does the team have a requirement profile, so the card asks attributes? */
export function hasProfile(profile: Profile | null): profile is Profile {
  return Boolean(profile && POSITION_GROUPS.some((g) => Object.keys(profile[g]).length > 0));
}

/** Attributes used by any position in the profile. */
function usedAttributes(profile: Profile): Set<AttributeKey> {
  return new Set(POSITION_GROUPS.flatMap((g) => Object.keys(profile[g]) as AttributeKey[]));
}

/**
 * The summary categories for a team with a profile: one per attribute group,
 * with the group's attributes as subcategories (active when the profile uses
 * them). A player's group score is the mean of the attributes they were rated on.
 */
export function ideaCategories(profile: Profile | null): Category[] {
  if (!hasProfile(profile)) return [];
  const used = usedAttributes(profile);
  return ATTRIBUTE_GROUPS.filter((group) => ATTRIBUTE_KEYS.some((k) => ATTRIBUTES[k].group === group && used.has(k))).map(
    (group) => ({
      id: ideaCategoryId(group),
      name: `Identitet: ${ATTRIBUTE_GROUP_LABELS[group]}`,
      isActive: true,
      subcategories: ATTRIBUTE_KEYS.filter((k) => ATTRIBUTES[k].group === group).map((k) => ({
        id: attributeRatingKey(k),
        name: ATTRIBUTES[k].name,
        isActive: used.has(k),
      })),
    }),
  );
}

/** Attribute scores as score rows of the summary categories. */
export function ideaScoreRows(rows: readonly { attribute_key: string; score: number }[]): ScoreRow[] {
  return rows.flatMap((r) =>
    Object.hasOwn(ATTRIBUTES, r.attribute_key)
      ? [
          {
            categoryId: ideaCategoryId(ATTRIBUTES[r.attribute_key as AttributeKey].group),
            subcategoryId: attributeRatingKey(r.attribute_key),
            score: r.score,
          },
        ]
      : [],
  );
}

/** The card's ratings for one position group: what this staff role rates, important first. */
export function attributeRatings(profile: Profile, group: PositionGroup, area: StaffArea | null): FormCategory[] {
  return profileAttributes(profile[group])
    .filter(({ key }) => mayRate(area, group, key))
    .map(({ key, importance }: { key: AttributeKey; importance: Importance }) => ({
      id: attributeRatingKey(key),
      name: ATTRIBUTES[key].name,
      question: ATTRIBUTES[key].question,
      subcategories: [],
      important: importance === 3,
    }));
}

/**
 * "Sätt ribban" for a team with a profile: the attributes marked Viktigt at
 * any position, in attribute order, so the steps stay few.
 */
export function topScoreAttributes(profile: Profile, area: StaffArea | null): FormCategory[] {
  const important = new Set(
    POSITION_GROUPS.flatMap((g) =>
      (Object.entries(profile[g]) as [AttributeKey, Importance][])
        .filter(([key, importance]) => importance === 3 && mayRate(area, g, key))
        .map(([key]) => key),
    ),
  );
  return ATTRIBUTE_KEYS.filter((k) => important.has(k)).map((key) => ({
    id: attributeRatingKey(key),
    name: ATTRIBUTES[key].name,
    question: ATTRIBUTES[key].question,
    subcategories: [],
    important: true,
  }));
}
