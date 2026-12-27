// The player profile: one screen with everything about a player that the
// leader has already assessed. Ratings are grouped in columns (by attribute
// group, or by category), the ones the requirement profile marks for the
// chosen position are highlighted, and the leader's own score sits next to
// the whole staff's average.

import { ATTRIBUTE_PREFIX, attributeRatingKey, type FormCategory, isAttributeRatingKey, scoreKey } from "../assessment/form";
import {
  ATTRIBUTE_GROUP_LABELS,
  ATTRIBUTE_GROUPS,
  ATTRIBUTE_KEYS,
  ATTRIBUTES,
  appliesTo,
  type AttributeGroup,
  type AttributeKey,
  type Importance,
  type PositionGroup,
  POSITION_GROUPS,
} from "../playing-idea/attributes";
import { fitScore, mayRate, type Profile } from "../playing-idea/fit";
import type { StaffArea } from "../playing-idea/staff";

/** Other leaders' scores on one rating (the signed-in leader's own is left out). */
export type StaffStat = { sum: number; n: number; min: number; max: number };

export type ScoreSource = {
  leader_id: string;
  assessment_scores: { category_id: string; subcategory_id: string | null; score: number }[];
  assessment_attribute_scores: { attribute_key: string; score: number }[];
};

/** Per rating key, the scores of every submitted assessment except the leader's own. */
export function othersStats(rows: readonly ScoreSource[], leaderId: string): Record<string, StaffStat> {
  const out: Record<string, StaffStat> = {};
  const add = (key: string, score: number) => {
    const s = out[key];
    out[key] = s
      ? { sum: s.sum + score, n: s.n + 1, min: Math.min(s.min, score), max: Math.max(s.max, score) }
      : { sum: score, n: 1, min: score, max: score };
  };
  for (const row of rows) {
    if (row.leader_id === leaderId) continue;
    for (const s of row.assessment_scores ?? []) add(scoreKey(s.category_id, s.subcategory_id), s.score);
    for (const a of row.assessment_attribute_scores ?? []) add(attributeRatingKey(a.attribute_key), a.score);
  }
  return out;
}

export type StaffScore = { avg: number; n: number; min: number; max: number };

/** The staff's average including the leader's own current score. */
export function staffScore(others: StaffStat | undefined, mine: number | undefined): StaffScore | null {
  if (!others && mine === undefined) return null;
  const base = others ?? { sum: 0, n: 0, min: Infinity, max: -Infinity };
  if (mine === undefined) return { avg: base.sum / base.n, n: base.n, min: base.min, max: base.max };
  return {
    avg: (base.sum + mine) / (base.n + 1),
    n: base.n + 1,
    min: Math.min(base.min, mine),
    max: Math.max(base.max, mine),
  };
}

export type ProfileRow = {
  /** The rating key: scoreKey(category, subcategory) or attributeRatingKey(attribute). */
  key: string;
  name: string;
  question: string | null;
  /** From the requirement profile of the chosen position: 3 Viktigt, 2 Bra att ha. */
  importance: Importance | null;
  /** The leader's staff role may rate it (the fitness coach only rates physical attributes). */
  editable: boolean;
};

export type ProfileColumn = {
  id: string;
  title: string;
  rows: ProfileRow[];
  /** Attributes in this group that the leader may add a score for. */
  addable: { key: string; name: string }[];
};

const MAX_ROWS_PER_COLUMN = 4;

/**
 * The rating columns. With a requirement profile: one column per attribute
 * group, holding the chosen position's attributes plus any attribute someone
 * has scored (or the leader just added). Without one: the categories, a
 * column per category with subcategories, the rest split evenly.
 */
export function profileColumns(input: {
  profile: Profile | null;
  form: readonly FormCategory[];
  group: PositionGroup | null;
  area: StaffArea | null;
  /** Rating keys that already have a score from anyone. */
  scored: ReadonlySet<string>;
}): ProfileColumn[] {
  const { profile, form, group, area, scored } = input;
  if (profile && POSITION_GROUPS.some((g) => Object.keys(profile[g]).length > 0)) {
    const wanted = group ? profile[group] : {};
    const rateAs = group ?? "CM";
    const scoredKeys = new Set(
      [...scored].filter(isAttributeRatingKey).map((k) => k.slice(ATTRIBUTE_PREFIX.length) as AttributeKey),
    );
    // Every attribute the position is rated on is listed (TJ 2026-12-27), so the
    // profile reads as one complete, tight table: the requirement profile's
    // first, then the rest with a dash until someone rates them. A score that
    // exists is never hidden, even on an attribute the position leaves out.
    const rank = (k: AttributeKey) => (wanted[k] === 3 ? 0 : wanted[k] === 2 ? 1 : scoredKeys.has(k) ? 2 : 3);
    return ATTRIBUTE_GROUPS.flatMap((attributeGroup: AttributeGroup) => {
      const keys = ATTRIBUTE_KEYS.filter(
        (k) => ATTRIBUTES[k].group === attributeGroup && (appliesTo(k, rateAs) || k in wanted || scoredKeys.has(k)),
      );
      const rows = keys
        .map((k, i) => ({ k, i }))
        .sort((a, b) => rank(a.k) - rank(b.k) || a.i - b.i)
        .map(({ k }) => ({
          key: attributeRatingKey(k),
          name: ATTRIBUTES[k].name,
          question: ATTRIBUTES[k].question,
          importance: wanted[k] ?? null,
          editable: mayRate(area),
        }));
      if (rows.length === 0) return [];
      return [{ id: attributeGroup, title: ATTRIBUTE_GROUP_LABELS[attributeGroup], rows, addable: [] }];
    });
  }

  const columns: ProfileColumn[] = [];
  const single: ProfileRow[] = [];
  for (const c of form) {
    if (c.subcategories.length > 0) {
      columns.push({
        id: c.id,
        title: c.name,
        addable: [],
        rows: c.subcategories.map((s) => ({
          key: scoreKey(c.id, s.id),
          name: s.name,
          question: c.question,
          importance: null,
          editable: true,
        })),
      });
    } else {
      single.push({ key: scoreKey(c.id), name: c.name, question: c.question, importance: null, editable: true });
    }
  }
  if (single.length > 0) {
    const chunks = Math.ceil(single.length / MAX_ROWS_PER_COLUMN);
    const size = Math.ceil(single.length / chunks);
    for (let i = 0; i < chunks; i++) {
      columns.push({ id: `categories-${i}`, title: "", addable: [], rows: single.slice(i * size, (i + 1) * size) });
    }
  }
  return columns;
}

/** "Passar identiteten" per position group with a profile: the leader's own and the staff's. */
export function groupFits(
  profile: Profile | null,
  mine: Record<string, number>,
  others: Record<string, StaffStat>,
): { group: PositionGroup; mine: number | null; others: number | null; staff: number | null }[] {
  if (!profile) return [];
  const attr = (scores: Record<string, number>) =>
    Object.fromEntries(
      Object.entries(scores)
        .filter(([k]) => isAttributeRatingKey(k))
        .map(([k, v]) => [k.slice(ATTRIBUTE_PREFIX.length), v]),
    );
  const mineAttr = attr(mine);
  const staffAttr: Record<string, number> = {};
  for (const k of new Set([...Object.keys(others), ...Object.keys(mine)])) {
    if (!isAttributeRatingKey(k)) continue;
    const s = staffScore(others[k], mine[k]);
    if (s) staffAttr[k.slice(ATTRIBUTE_PREFIX.length)] = s.avg;
  }
  // The other leaders alone, for the split shown on hover.
  const othersAttr: Record<string, number> = {};
  for (const [k, v] of Object.entries(others)) {
    if (isAttributeRatingKey(k) && v.n > 0) othersAttr[k.slice(ATTRIBUTE_PREFIX.length)] = v.sum / v.n;
  }
  return POSITION_GROUPS.filter((g) => Object.keys(profile[g]).length > 0).map((group) => ({
    group,
    mine: fitScore(profile[group], mineAttr)?.score ?? null,
    others: fitScore(profile[group], othersAttr)?.score ?? null,
    staff: fitScore(profile[group], staffAttr)?.score ?? null,
  }));
}

/** Mean of the scores shown, own and staff, for the header. */
export function averageOf(values: (number | null | undefined)[]): number | null {
  const v = values.filter((x): x is number => typeof x === "number");
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

export type FormMatch = { opponent: string; rating: number };

/** The player's last match ratings (oldest first) and season numbers from the match reports. */
export function matchSummary(
  matches: readonly {
    match: { opponentName: string; playedOn: string | null };
    report: { players: { playerId: string; started: boolean; minutes: number; rating: number | null }[] } | null;
  }[],
  playerId: string,
  last = 5,
): { played: number; started: number; minutes: number; avgRating: number | null; form: FormMatch[] } {
  let played = 0;
  let started = 0;
  let minutes = 0;
  const ratings: FormMatch[] = [];
  for (const { match, report } of matches) {
    const p = report?.players.find((x) => x.playerId === playerId);
    if (!p || (!p.started && p.minutes <= 0)) continue;
    played += 1;
    if (p.started) started += 1;
    minutes += p.minutes;
    if (p.rating !== null) ratings.push({ opponent: match.opponentName, rating: p.rating });
  }
  return {
    played,
    started,
    minutes,
    avgRating: averageOf(ratings.map((r) => r.rating)),
    form: ratings.slice(-last),
  };
}
