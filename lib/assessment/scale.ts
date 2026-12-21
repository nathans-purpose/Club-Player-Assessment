// The leader's own scale: for each rating (a category, or a subcategory of a
// deepened one) the scores this leader has given so far. The player card shows
// the highest score in the team and in the player's squad group, so the scale
// holds from the first player to the last. "Sätt ribban" starts it: the leader
// first rates the best player on each rating.

import type { SquadGroup } from "../players/squad-groups";
import { type FormCategory, scoreKey } from "./form";

/** One rating: a category, or one subcategory of a deepened category. */
export type RatingColumn = {
  key: string;
  categoryId: string;
  subcategoryId: string | null;
  /** "Teknik", or "Teknik – Passningar" for a subcategory. */
  label: string;
  question: string | null;
};

export function ratingColumns(categories: readonly FormCategory[]): RatingColumn[] {
  return categories.flatMap((c): RatingColumn[] =>
    c.subcategories.length > 0
      ? c.subcategories.map((s) => ({
          key: scoreKey(c.id, s.id),
          categoryId: c.id,
          subcategoryId: s.id,
          label: `${c.name} – ${s.name}`,
          question: c.question,
        }))
      : [{ key: scoreKey(c.id), categoryId: c.id, subcategoryId: null, label: c.name, question: c.question }],
  );
}

/** A score this leader gave another player, on one rating. */
export type GivenScore = { playerId: string; name: string; squadGroup: SquadGroup | null; score: number };

/** Scores the leader has given, per rating key. */
export type LeaderScale = Record<string, GivenScore[]>;

export function sortScale(scores: readonly GivenScore[]): GivenScore[] {
  return [...scores].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, "sv"));
}

/** Everyone sharing the highest score, by name. */
function highest(scores: readonly GivenScore[]): GivenScore[] {
  const sorted = sortScale(scores);
  return sorted.filter((s) => s.score === sorted[0]?.score);
}

export type ScaleTops = {
  /** The highest score in the team so far, with every player who has it. */
  team: GivenScore[];
  /** The same within the player's own squad group (empty without a group). */
  group: GivenScore[];
};

/**
 * What the player card shows at a rating while the leader rates `playerId`:
 * the leader's highest score in the team and in the player's squad group,
 * among the other players.
 */
export function scaleTops(scores: readonly GivenScore[], playerId: string, group: SquadGroup | null): ScaleTops {
  const others = scores.filter((s) => s.playerId !== playerId);
  return { team: highest(others), group: group ? highest(others.filter((s) => s.squadGroup === group)) : [] };
}

/** "Sätt ribban": the leader's best player on a rating so far, if any. */
export function bestSoFar(scores: readonly GivenScore[]): GivenScore | null {
  return sortScale(scores)[0] ?? null;
}
