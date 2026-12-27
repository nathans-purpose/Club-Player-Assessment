// Frånvaro av andra skäl än skada (TJ, 2026-12-26): holiday, studies, work or
// otherwise busy. Not health data, so every member reads it. Injuries and
// illness stay with the medical staff (player_injuries).

import type { Availability } from "./fitness";

export const ABSENCE_REASONS = ["vacation", "studies", "work", "busy"] as const;
export type AbsenceReason = (typeof ABSENCE_REASONS)[number];
export const ABSENCE_LABELS: Record<AbsenceReason, string> = {
  vacation: "Semester",
  studies: "Plugg",
  work: "Jobb",
  busy: "Upptagen",
};

export function isAbsenceReason(value: unknown): value is AbsenceReason {
  return typeof value === "string" && (ABSENCE_REASONS as readonly string[]).includes(value);
}

export type Absence = {
  id: string;
  playerId: string;
  reason: AbsenceReason;
  fromOn: string;
  /** The last day away; null until further notice. */
  untilOn: string | null;
};

/** Away today (from and until are both days away). */
export function isCurrent(a: Pick<Absence, "fromOn" | "untilOn">, today: string): boolean {
  return a.fromOn <= today && (a.untilOn === null || a.untilOn >= today);
}

/** Starts after today but within the given number of days. */
export function isComing(a: Pick<Absence, "fromOn">, today: string, days = 14): boolean {
  if (a.fromOn <= today) return false;
  const limit = new Date(`${today}T00:00:00Z`);
  limit.setUTCDate(limit.getUTCDate() + days);
  return a.fromOn <= limit.toISOString().slice(0, 10);
}

/** Absences still to come or going on, soonest first. Ended ones are left out. */
export function openAbsences<T extends Pick<Absence, "fromOn" | "untilOn">>(list: readonly T[], today: string): T[] {
  return list.filter((a) => a.untilOn === null || a.untilOn >= today).sort((a, b) => a.fromOn.localeCompare(b.fromOn));
}

export type PlayerAvailability = {
  id: string;
  name: string;
  /** Green, yellow or red: the medical status, red too while away for another reason. */
  status: Availability;
  /** Set while away for another reason than injury or illness. */
  reason: AbsenceReason | null;
  /** The medical staff's estimate of when the player is back, or the last day of the absence. */
  until: string | null;
  /** An absence starting within two weeks, for a player who is still green or yellow. */
  coming: { reason: AbsenceReason; fromOn: string } | null;
  /** The medical staff's own status, whatever the absences say. */
  medical: Availability;
  /** The status was set by a coach (Osäker), not by the medical staff, so a coach may change it. */
  setByCoach: boolean;
  /** The absence going on today, if any. */
  absence: Pick<Absence, "id" | "reason" | "fromOn" | "untilOn"> | null;
};

/**
 * Each player's availability today, from the medical status and the other
 * absences. A medical "Ej spelbar" says nothing about the reason; an absence
 * for a holiday or studies does.
 */
export function playerAvailability(
  players: readonly { id: string; name: string; status: Availability; expectedBack: string | null; setByCoach?: boolean }[],
  absences: readonly Absence[],
  today: string,
): PlayerAvailability[] {
  return players.map((p) => {
    const own = openAbsences(
      absences.filter((a) => a.playerId === p.id),
      today,
    );
    const now = own.find((a) => isCurrent(a, today)) ?? null;
    const next = own.find((a) => isComing(a, today)) ?? null;
    const base = {
      id: p.id,
      name: p.name,
      medical: p.status,
      setByCoach: Boolean(p.setByCoach),
      absence: now ? { id: now.id, reason: now.reason, fromOn: now.fromOn, untilOn: now.untilOn } : null,
    };
    if (p.status === "unavailable") {
      return { ...base, status: "unavailable", reason: null, until: p.expectedBack, coming: null };
    }
    if (now) {
      return { ...base, status: "unavailable", reason: now.reason, until: now.untilOn, coming: null };
    }
    return {
      ...base,
      status: p.status,
      reason: null,
      until: p.status === "limited" ? p.expectedBack : null,
      coming: next ? { reason: next.reason, fromOn: next.fromOn } : null,
    };
  });
}

const ORDER: Record<Availability, number> = { unavailable: 0, limited: 1, available: 2 };

/**
 * Red first, then yellow, then green. Within red and yellow those with a
 * return date come first, nearest first; then by name.
 */
export function sortByAvailability<T extends Pick<PlayerAvailability, "status" | "until" | "name">>(list: readonly T[]): T[] {
  return [...list].sort((a, b) => {
    if (a.status !== b.status) return ORDER[a.status] - ORDER[b.status];
    if (a.status !== "available") {
      if (a.until && b.until && a.until !== b.until) return a.until.localeCompare(b.until);
      if (Boolean(a.until) !== Boolean(b.until)) return a.until ? -1 : 1;
    }
    return a.name.localeCompare(b.name, "sv");
  });
}
