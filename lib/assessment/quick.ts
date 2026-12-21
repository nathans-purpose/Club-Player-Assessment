// Snabbtabell: every player on one page. The same answers as the Spelarkort
// form (lib/assessment/form.ts), entered row by row or one question at a time.

import { type FormCategory, type FormState, missingItems, requiredItems, scoreKey } from "./form";
import type { AssessmentStatus } from "../calc";
import { POSITION_LEVELS, type PositionLevel } from "../positions";

/** One rating column: a category, or one subcategory of a deepened category. */
export type RatingColumn = {
  key: string;
  categoryId: string;
  subcategoryId: string | null;
  /** "Teknik", or "Teknik – Passningar" for a subcategory. */
  label: string;
  /** Short header for the table: the subcategory's or category's own name. */
  shortLabel: string;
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
          shortLabel: s.name,
          question: c.question,
        }))
      : [
          {
            key: scoreKey(c.id),
            categoryId: c.id,
            subcategoryId: null,
            label: c.name,
            shortLabel: c.name,
            question: c.question,
          },
        ],
  );
}

/**
 * What a leader typed in a score cell: a whole number 1–10, an empty cell
 * (no answer), or anything else (invalid, keep the old answer).
 */
export function parseScoreInput(text: string): number | "empty" | "invalid" {
  const trimmed = text.trim();
  if (trimmed === "") return "empty";
  if (!/^\d{1,2}$/.test(trimmed)) return "invalid";
  const score = Number(trimmed);
  return score >= 1 && score <= 10 ? score : "invalid";
}

/** Tapping a position chip steps through Naturlig → Funkar bra → Kan spela → none. */
export function nextPositionLevel(level: PositionLevel | undefined): PositionLevel | null {
  if (level === undefined) return POSITION_LEVELS[0];
  const index = POSITION_LEVELS.indexOf(level);
  return index + 1 < POSITION_LEVELS.length ? POSITION_LEVELS[index + 1] : null;
}

/**
 * A row's status in the table.
 * - none / draft: not submitted, with nothing or some answers missing
 * - ready: every required answer is there, not submitted yet (or changed since)
 * - submitted: submitted and unchanged
 * - skipped: "Hoppa över", answered on the player's card
 */
export type RowStatus = "none" | "draft" | "ready" | "submitted" | "skipped";

export function rowStatus(
  state: FormState,
  categories: readonly FormCategory[],
  saved: "none" | AssessmentStatus,
  changedSinceSubmit: boolean,
): RowStatus {
  if (saved === "skipped") return "skipped";
  if (saved === "submitted" && !changedSinceSubmit) return "submitted";
  const missing = missingItems(state, categories).length;
  if (missing === 0) return "ready";
  return saved === "none" && !hasAnswers(state) ? "none" : "draft";
}

export function hasAnswers(state: FormState): boolean {
  return (
    Object.keys(state.positions).length > 0 ||
    Object.keys(state.scores).length > 0 ||
    Object.keys(state.attendance).length > 0 ||
    state.comment.trim() !== ""
  );
}

/** How many of the required answers (positions + every rating) a row has. */
export function answeredCount(state: FormState, categories: readonly FormCategory[]): { done: number; total: number } {
  const total = requiredItems(categories).length;
  return { done: total - missingItems(state, categories).length, total };
}
