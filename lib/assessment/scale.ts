// The leader's own scale: for each rating (a category, or a subcategory of a
// deepened one) the scores this leader has given so far. Shown while rating a
// player, so the scale holds from the first player to the last, and used by
// "Sätt ribban", where the leader starts by rating the best player in each.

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
export type GivenScore = { playerId: string; name: string; score: number };

/** Scores the leader has given, per rating key, best first (ties by name). */
export type LeaderScale = Record<string, GivenScore[]>;

export function sortScale(scores: readonly GivenScore[]): GivenScore[] {
  return [...scores].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, "sv"));
}

export const SCALE_SHOWN = 3;

export type ScaleView = {
  /** Highest scores so far (at most three). */
  top: GivenScore[];
  /** Lowest scores so far (at most three), lowest last; never repeats `top`. */
  bottom: GivenScore[];
  /** Where the current player lands with `score`: 1 = highest. Ties share the better place. */
  place: number | null;
  /** Players on the scale, the current player included once it has a score. */
  total: number;
};

/**
 * The scale for one rating while the leader rates `playerId`. Other players'
 * scores only; the current player's own score is `score` (undefined = none yet).
 */
export function scaleView(scores: readonly GivenScore[], playerId: string, score: number | undefined): ScaleView {
  const others = sortScale(scores.filter((s) => s.playerId !== playerId));
  const top = others.slice(0, SCALE_SHOWN);
  const bottom = others.slice(Math.max(SCALE_SHOWN, others.length - SCALE_SHOWN));
  if (score === undefined) return { top, bottom, place: null, total: others.length };
  return { top, bottom, place: others.filter((s) => s.score > score).length + 1, total: others.length + 1 };
}

/** "Sätt ribban": the leader's best player on a rating so far, if any. */
export function bestSoFar(scores: readonly GivenScore[]): GivenScore | null {
  return sortScale(scores)[0] ?? null;
}
