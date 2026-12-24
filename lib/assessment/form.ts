// The Spelarkort form: its state in the browser, what is still missing before
// it can be submitted, and the payload the server action receives.

import { type AttendanceValue, isAttendanceValue } from "../calc";
import { type PositionCode, type PositionLevel, isPositionCode, isPositionLevel } from "../positions";

/** Active categories and subcategories, in form order. */
export type FormCategory = {
  id: string;
  name: string;
  question: string | null;
  subcategories: { id: string; name: string }[];
  /** Set on a playing-idea attribute that the requirement profile marks Viktigt. */
  important?: boolean;
};

/**
 * Playing-idea attributes are rated like categories on the card. Their rating
 * key is "attr:<attribute key>"; they are saved as attribute scores.
 */
export const ATTRIBUTE_PREFIX = "attr:";

export function attributeRatingKey(attributeKey: string): string {
  return `${ATTRIBUTE_PREFIX}${attributeKey}`;
}

export function isAttributeRatingKey(key: string): boolean {
  return key.startsWith(ATTRIBUTE_PREFIX);
}

export type FormState = {
  positions: Partial<Record<PositionCode, PositionLevel>>;
  /** Keyed by scoreKey(categoryId, subcategoryId), or attributeRatingKey(key). */
  scores: Record<string, number>;
  /** Keyed by phase id; a missing phase is "Vet ej". */
  attendance: Record<string, AttendanceValue>;
  comment: string;
};

export type Payload = {
  comment: string;
  scores: { categoryId: string; subcategoryId: string | null; score: number }[];
  positions: { code: PositionCode; level: PositionLevel }[];
  attendance: { phaseId: string; value: AttendanceValue }[];
  /** Scores of playing-idea attributes; absent from older callers. */
  attributeScores?: { key: string; score: number }[];
};

export const MAX_COMMENT_LENGTH = 2000;

export function scoreKey(categoryId: string, subcategoryId: string | null = null): string {
  return subcategoryId ? `${categoryId}:${subcategoryId}` : categoryId;
}

/** The items a leader must answer, in form order (positions, then ratings). */
export type RequiredItem = { kind: "positions"; id: "positions" } | { kind: "score"; id: string };

export function requiredItems(categories: readonly FormCategory[]): RequiredItem[] {
  return [
    { kind: "positions", id: "positions" },
    ...categories.flatMap((c) =>
      c.subcategories.length > 0
        ? c.subcategories.map((s) => ({ kind: "score" as const, id: scoreKey(c.id, s.id) }))
        : [{ kind: "score" as const, id: scoreKey(c.id) }],
    ),
  ];
}

/** Unanswered required items, first one first. Attendance and comment are optional. */
export function missingItems(state: FormState, categories: readonly FormCategory[]): RequiredItem[] {
  return requiredItems(categories).filter((item) =>
    item.kind === "positions" ? Object.keys(state.positions).length === 0 : state.scores[item.id] === undefined,
  );
}

/**
 * Only answers to the current form go to the server: the categories' scores,
 * and every attribute score (a player rated at two positions keeps both).
 */
export function toPayload(state: FormState, categories: readonly FormCategory[]): Payload {
  const scores: Payload["scores"] = [];
  for (const c of categories) {
    const keys = c.subcategories.length > 0 ? c.subcategories.map((s) => [s.id, scoreKey(c.id, s.id)] as const) : [[null, c.id] as const];
    for (const [subcategoryId, key] of keys) {
      const score = state.scores[key];
      if (score !== undefined) scores.push({ categoryId: c.id, subcategoryId, score });
    }
  }
  return {
    comment: state.comment,
    scores,
    positions: Object.entries(state.positions).map(([code, level]) => ({
      code: code as PositionCode,
      level: level as PositionLevel,
    })),
    attendance: Object.entries(state.attendance).map(([phaseId, value]) => ({ phaseId, value })),
    attributeScores: Object.entries(state.scores)
      .filter(([key]) => isAttributeRatingKey(key))
      .map(([key, score]) => ({ key: key.slice(ATTRIBUTE_PREFIX.length), score })),
  };
}

/** The form state for answers already saved. */
export function fromPayload(payload: Payload): FormState {
  return {
    comment: payload.comment,
    scores: Object.fromEntries([
      ...payload.scores.map((s) => [scoreKey(s.categoryId, s.subcategoryId), s.score]),
      ...(payload.attributeScores ?? []).map((a) => [attributeRatingKey(a.key), a.score]),
    ]),
    positions: Object.fromEntries(payload.positions.map((p) => [p.code, p.level])),
    attendance: Object.fromEntries(payload.attendance.map((a) => [a.phaseId, a.value])),
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const ATTRIBUTE_KEY = /^[a-z0-9_]{1,40}$/;
const isScore = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 10;

/**
 * Checks a payload from the browser. Returns null when anything is malformed;
 * the database checks that the ids belong to the player's team.
 */
export function parsePayload(input: unknown): Payload | null {
  if (typeof input !== "object" || input === null) return null;
  const { comment, scores, positions, attendance, attributeScores } = input as Record<string, unknown>;
  if (typeof comment !== "string" || comment.length > MAX_COMMENT_LENGTH) return null;
  if (!Array.isArray(scores) || !Array.isArray(positions) || !Array.isArray(attendance)) return null;
  if (scores.length > 500 || positions.length > 13 || attendance.length > 50) return null;

  const validScores = scores.every(
    (s) => isUuid(s?.categoryId) && (s.subcategoryId === null || isUuid(s.subcategoryId)) && isScore(s.score),
  );
  const validPositions = positions.every((p) => isPositionCode(p?.code) && isPositionLevel(p.level));
  const validAttendance = attendance.every((a) => isUuid(a?.phaseId) && isAttendanceValue(a.value));
  if (!validScores || !validPositions || !validAttendance) return null;
  if (attributeScores !== undefined) {
    if (!Array.isArray(attributeScores) || attributeScores.length > 100) return null;
    const valid = attributeScores.every((a) => typeof a?.key === "string" && ATTRIBUTE_KEY.test(a.key) && isScore(a.score));
    if (!valid || new Set(attributeScores.map((a) => a.key)).size !== attributeScores.length) return null;
  }

  const unique = (keys: string[]) => new Set(keys).size === keys.length;
  if (
    !unique(scores.map((s) => scoreKey(s.categoryId, s.subcategoryId))) ||
    !unique(positions.map((p) => p.code)) ||
    !unique(attendance.map((a) => a.phaseId))
  ) {
    return null;
  }

  return {
    comment,
    scores: scores.map((s) => ({ categoryId: s.categoryId, subcategoryId: s.subcategoryId, score: s.score })),
    positions: positions.map((p) => ({ code: p.code, level: p.level })),
    attendance: attendance.map((a) => ({ phaseId: a.phaseId, value: a.value })),
    ...(attributeScores === undefined
      ? {}
      : { attributeScores: (attributeScores as { key: string; score: number }[]).map((a) => ({ key: a.key, score: a.score })) }),
  };
}

/**
 * "Samma som förra året": the leader's ratings from last season fill the
 * ratings on the card (`keys`) that are still empty, and the positions when
 * none are marked yet. Nothing the leader already answered is changed.
 */
export function fillFromPrevious(
  state: FormState,
  previous: Pick<FormState, "scores" | "positions">,
  keys: readonly string[],
): { state: FormState; filled: number } {
  const scores = { ...state.scores };
  let filled = 0;
  for (const key of keys) {
    const score = previous.scores[key];
    if (scores[key] === undefined && score !== undefined) {
      scores[key] = score;
      filled++;
    }
  }
  const takePositions = Object.keys(state.positions).length === 0 && Object.keys(previous.positions).length > 0;
  return {
    state: { ...state, scores, positions: takePositions ? { ...previous.positions } : state.positions },
    filled: filled + (takePositions ? 1 : 0),
  };
}

/** The rating keys a card asks, in form order. */
export function ratingKeys(categories: readonly FormCategory[]): string[] {
  return requiredItems(categories).flatMap((item) => (item.kind === "score" ? [item.id] : []));
}
