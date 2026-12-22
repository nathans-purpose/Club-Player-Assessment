// Trupp's first page: the whole squad as one list, top to bottom, goalkeepers
// first and forwards last. Pure functions that turn stored rows into the rows
// the list shows; the data comes from lib/squad/list-data.ts.

import type { AssessmentStatus } from "@/lib/calc";
import type { SquadGroup } from "@/lib/players/squad-groups";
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
      status: input.statuses.get(p.id) ?? "none",
    }),
  );
  rows.sort(compareByLine);
  return { rows, matchesFrom, trainingFrom, sessionCount: sessions.length };
}

function roundOrNull(value: number | null): number | null {
  return value === null ? null : Math.round(value);
}
