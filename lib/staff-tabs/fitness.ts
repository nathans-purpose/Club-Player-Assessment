// Fys: age, training attendance and how much each player plays.

export const QUALITIES = ["speed", "endurance", "strength", "condition"] as const;
export type Quality = (typeof QUALITIES)[number];
export const QUALITY_LABELS: Record<Quality, string> = {
  speed: "Snabbhet",
  endurance: "Uthållighet",
  strength: "Styrka",
  condition: "Kondition",
};
export const QUALITY_TEST_HINTS: Record<Quality, string> = {
  speed: "Till exempel 30 m: 4,12 s",
  endurance: "Till exempel Yo-Yo IR1: nivå 18,2",
  strength: "Till exempel knäböj 1RM: 100 kg",
  condition: "Till exempel Cooper: 3 000 m",
};

export function isQuality(value: unknown): value is Quality {
  return typeof value === "string" && (QUALITIES as readonly string[]).includes(value);
}

export const AVAILABILITY = ["available", "limited", "unavailable"] as const;
export type Availability = (typeof AVAILABILITY)[number];
export const AVAILABILITY_LABELS: Record<Availability, string> = {
  available: "Spelbar",
  limited: "Begränsad",
  unavailable: "Ej spelbar",
};

/** Colour of the status dot (Tailwind classes from the theme's scale). */
export const AVAILABILITY_DOT: Record<Availability, string> = {
  available: "bg-scale-high",
  limited: "bg-scale-mid",
  unavailable: "bg-scale-low",
};

export function isAvailability(value: unknown): value is Availability {
  return typeof value === "string" && (AVAILABILITY as readonly string[]).includes(value);
}

/** Age during a given year, from the birth year alone. */
export function ageIn(birthYear: number | null, year: number): number | null {
  return birthYear === null ? null : year - birthYear;
}

/**
 * Share of the sessions a player attended, in percent. Everyone is present
 * unless marked absent. Null when there were no sessions.
 */
export function attendancePercent(sessionIds: string[], absentFrom: Set<string>): number | null {
  if (sessionIds.length === 0) return null;
  const absent = sessionIds.filter((id) => absentFrom.has(id)).length;
  return Math.round(((sessionIds.length - absent) / sessionIds.length) * 100);
}

export type Load = "high" | "normal" | "low";
export const LOAD_LABELS: Record<Load, string> = { high: "Mycket", normal: "Normal", low: "Lite" };

/**
 * How much a player plays compared with the squad: well above the median of
 * those who play is "Mycket", well below (or not at all) is "Lite". Null
 * until any minutes are recorded.
 */
export function loads(minutes: Map<string, number>, playerIds: string[]): Map<string, Load> | null {
  const positive = playerIds.map((id) => minutes.get(id) ?? 0).filter((m) => m > 0).sort((a, b) => a - b);
  if (positive.length === 0) return null;
  const mid = Math.floor(positive.length / 2);
  const median = positive.length % 2 ? positive[mid] : (positive[mid - 1] + positive[mid]) / 2;
  return new Map(
    playerIds.map((id) => {
      const m = minutes.get(id) ?? 0;
      return [id, m > median * 1.3 ? "high" : m < median * 0.5 ? "low" : "normal"];
    }),
  );
}

/** The date n days before today, as YYYY-MM-DD. */
export function daysAgo(n: number, now = new Date()): string {
  const d = new Date(now);
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

/** A registered training session: everyone was there except those listed. */
export type AttendanceSession = { id: string; heldOn: string; absent: readonly string[] };

/** A player's share of the sessions, in percent; null without sessions. */
export function playerAttendance(sessions: readonly AttendanceSession[], playerId: string): number | null {
  return attendancePercent(
    sessions.map((s) => s.id),
    new Set(sessions.filter((s) => s.absent.includes(playerId)).map((s) => s.id)),
  );
}

/**
 * The sessions held within a phase. A phase without any dates can't be told
 * apart from the rest of the season, so it gets none.
 */
export function sessionsInPhase<S extends AttendanceSession>(
  sessions: readonly S[],
  phase: { startsOn?: string | null; endsOn?: string | null },
): S[] {
  if (!phase.startsOn && !phase.endsOn) return [];
  return sessions.filter(
    (s) => (!phase.startsOn || s.heldOn >= phase.startsOn) && (!phase.endsOn || s.heldOn <= phase.endsOn),
  );
}
