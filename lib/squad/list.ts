// Trupp's first page: the whole squad as one list, top to bottom, goalkeepers
// first and forwards last. Pure functions that turn stored rows into the rows
// the list shows; the data comes from lib/squad/list-data.ts.

import type { AssessmentStatus } from "@/lib/calc";
import { POSITION_SQUAD_GROUP, type SquadGroup } from "@/lib/players/squad-groups";
import { POSITION_CODES, type PositionCode, type PositionLevel } from "@/lib/positions";
import { attendancePercent } from "@/lib/staff-tabs/fitness";

export type ListInputPlayer = {
  id: string;
  shirtNumber: string | null;
  fullName: string;
  squadGroup: SquadGroup | null;
  birthYear: number | null;
};

export type SquadListInput = {
  players: readonly ListInputPlayer[];
  /** Positions from the submitted assessments, per player. */
  positions: ReadonlyMap<string, readonly { code: PositionCode; level: PositionLevel }[]>;
  /** Matches counted from this season's match reports; null when Match is off or there is no season. */
  reported: { reported: boolean; counts: ReadonlyMap<string, number> } | null;
  /** Imported season stats, used while no match report has players. */
  importedMatches: ReadonlyMap<string, number | null>;
  /** This season's training sessions from Träning; null when Träning is off (the assessments' estimate is used then). */
  sessions: readonly { id: string; absent: readonly string[] }[] | null;
  /** The leaders' own estimate of attendance in the assessments (percent), used while no session is recorded. */
  assessedAttendance: ReadonlyMap<string, number | null>;
  /** The signed-in leader's own assessment status per player. */
  statuses: ReadonlyMap<string, AssessmentStatus>;
  year: number;
};

export type SquadRow = {
  id: string;
  shirtNumber: string | null;
  fullName: string;
  /** Natural positions, or the best level the leaders gave when no position is natural. Empty before any assessment. */
  positions: PositionCode[];
  /** The squad group from the player list, shown while there are no positions. */
  squadGroup: SquadGroup | null;
  age: number | null;
  matches: number | null;
  /** Share of the sessions attended, in percent. */
  training: number | null;
  /** Sessions attended, counted from Träning; null while attendance is only the leaders' estimate. */
  trainingAttended: number | null;
  status: "none" | AssessmentStatus;
};

export type SquadList = {
  rows: SquadRow[];
  /** Where the match count comes from: match reports, imported stats, or nowhere (column hidden). */
  matchesFrom: "reports" | "imported" | null;
  /** Where training comes from: sessions in Träning, the assessments' estimate, or nowhere (column hidden). */
  trainingFrom: "sessions" | "assessed" | null;
  sessionCount: number;
};

// Where a squad group sits in the list when the player has no positions yet.
const GROUP_LINE: Record<SquadGroup, PositionCode> = { MV: "MV", FÖ: "VMB", MF: "CM", AN: "A" };

function shownPositions(list: readonly { code: PositionCode; level: PositionLevel }[]): PositionCode[] {
  if (list.length === 0) return [];
  const best = Math.max(...list.map((p) => p.level));
  return POSITION_CODES.filter((code) => list.some((p) => p.code === code && p.level === best));
}

/** Goalkeepers first, then defenders, midfielders and forwards; players without a position last. */
function lineIndex(row: Pick<SquadRow, "positions" | "squadGroup">): number {
  const code = row.positions[0] ?? (row.squadGroup ? GROUP_LINE[row.squadGroup] : null);
  return code ? POSITION_CODES.indexOf(code) : POSITION_CODES.length;
}

const numberOf = (n: string | null) => (n && /^\d+$/.test(n) ? Number(n) : Number.POSITIVE_INFINITY);

/** The default order: by line on the pitch, then shirt number, then name. */
export function compareByLine(a: SquadRow, b: SquadRow): number {
  return (
    lineIndex(a) - lineIndex(b) ||
    numberOf(a.shirtNumber) - numberOf(b.shirtNumber) ||
    a.fullName.localeCompare(b.fullName, "sv")
  );
}

export function buildSquadList(input: SquadListInput): SquadList {
  const reported = input.reported?.reported ? input.reported : null;
  const imported = [...input.importedMatches.values()].some((v) => v !== null);
  const matchesFrom = input.reported === null ? null : reported ? "reports" : imported ? "imported" : null;

  const sessions = input.sessions ?? [];
  const absentBy = new Map<string, Set<string>>();
  for (const s of sessions) for (const p of s.absent) absentBy.set(p, (absentBy.get(p) ?? new Set()).add(s.id));
  const sessionIds = sessions.map((s) => s.id);
  const assessed = [...input.assessedAttendance.values()].some((v) => v !== null);
  const trainingFrom = sessions.length > 0 ? "sessions" : assessed ? "assessed" : null;

  const rows = input.players.map(
    (p): SquadRow => ({
      id: p.id,
      shirtNumber: p.shirtNumber,
      fullName: p.fullName,
      positions: shownPositions(input.positions.get(p.id) ?? []),
      squadGroup: p.squadGroup,
      age: p.birthYear === null ? null : input.year - p.birthYear,
      matches:
        matchesFrom === "reports"
          ? (reported!.counts.get(p.id) ?? 0)
          : matchesFrom === "imported"
            ? (input.importedMatches.get(p.id) ?? null)
            : null,
      training:
        trainingFrom === "sessions"
          ? attendancePercent(sessionIds, absentBy.get(p.id) ?? new Set())
          : trainingFrom === "assessed"
            ? roundOrNull(input.assessedAttendance.get(p.id) ?? null)
            : null,
      trainingAttended:
        trainingFrom === "sessions"
          ? sessionIds.filter((id) => !(absentBy.get(p.id)?.has(id) ?? false)).length
          : null,
      status: input.statuses.get(p.id) ?? "none",
    }),
  );
  rows.sort(compareByLine);
  return { rows, matchesFrom, trainingFrom, sessionCount: sessions.length };
}

function roundOrNull(value: number | null): number | null {
  return value === null ? null : Math.round(value);
}

// ---------------------------------------------------------------------------
// Filter
// ---------------------------------------------------------------------------

/** A line on the pitch (the squad groups) or one exact position. */
export type PositionFilter = SquadGroup | PositionCode;

export type SquadFilter = {
  /** Part of a name, or a shirt number. */
  text: string;
  position: PositionFilter | null;
  ageMin: number | null;
  ageMax: number | null;
  matchesMin: number | null;
  /** Lowest training attendance, in percent. */
  trainingMin: number | null;
};

export const EMPTY_FILTER: SquadFilter = {
  text: "",
  position: null,
  ageMin: null,
  ageMax: null,
  matchesMin: null,
  trainingMin: null,
};

// Which line each position belongs to.
const CODE_LINE = POSITION_SQUAD_GROUP;

/** How many parts of the filter are in use, for the badge on the filter icon. */
export function activeFilterCount(f: SquadFilter): number {
  return [f.text.trim() !== "", f.position !== null, f.ageMin !== null || f.ageMax !== null, f.matchesMin !== null, f.trainingMin !== null].filter(Boolean).length;
}

function normalize(text: string) {
  return text.toLocaleLowerCase("sv").normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

function matchesPosition(row: SquadRow, position: PositionFilter): boolean {
  if (position in CODE_LINE) return row.positions.includes(position as PositionCode);
  const line = position as SquadGroup;
  // Players without assessed positions count by the squad group from the player list.
  return row.positions.length > 0 ? row.positions.some((c) => CODE_LINE[c] === line) : row.squadGroup === line;
}

/**
 * The rows that pass every part of the filter. A player without a value
 * (no birth year, no matches, no attendance) drops out when that part is used.
 */
export function filterSquad(rows: readonly SquadRow[], f: SquadFilter): SquadRow[] {
  const text = normalize(f.text.trim());
  return rows.filter(
    (r) =>
      (!text || normalize(r.fullName).includes(text) || (r.shirtNumber ?? "") === text) &&
      (f.position === null || matchesPosition(r, f.position)) &&
      (f.ageMin === null || (r.age !== null && r.age >= f.ageMin)) &&
      (f.ageMax === null || (r.age !== null && r.age <= f.ageMax)) &&
      (f.matchesMin === null || (r.matches !== null && r.matches >= f.matchesMin)) &&
      (f.trainingMin === null || (r.training !== null && r.training >= f.trainingMin)),
  );
}
