import type { GameFormat } from "@/lib/onboarding/defaults";

/** Quick picks when an admin adds teams: senior teams first, then the age groups. */
export const SENIOR_TEAMS = ["Herr A", "Herr U21", "Dam A", "Dam U21"] as const;
export const AGE_GROUPS = ["U19", "U18", "U17", "U16", "U15", "U14", "U13", "U12", "U11", "U10", "U9", "U8"] as const;

/** The age in a name like "U17", "P15" or "F12 Blå", or null for a senior team. */
export function ageOf(name: string): number | null {
  const match = /(?:^|\s)[UPFJ]\s?(\d{1,2})\b/i.exec(name.trim());
  if (!match) return null;
  const age = Number(match[1]);
  return age >= 5 && age <= 23 ? age : null;
}

/**
 * The usual game format for a team: 5 a side up to 9 years, 7 up to 12, 9 for
 * 13 and 14, 11 from 15 (Swedish youth football). Senior teams play 11.
 */
export function suggestedFormat(name: string): GameFormat {
  const age = ageOf(name);
  if (age === null || age >= 15) return 11;
  if (age >= 13) return 9;
  if (age >= 10) return 7;
  return 5;
}

/**
 * Whether the team has players under 18, which turns on the guardian
 * information. U19 and younger do; a U21 or senior team usually doesn't
 * (the admin can change it).
 */
export function suggestedMinors(name: string): boolean {
  const age = ageOf(name);
  return age !== null && age <= 19;
}

/** Trims, collapses spaces and drops empty or repeated names (any case). */
export function cleanTeamNames(names: string[], existing: string[] = []): string[] {
  const seen = new Set(existing.map((n) => n.trim().toLowerCase()));
  const out: string[] = [];
  for (const raw of names) {
    const name = raw.trim().replace(/\s+/g, " ");
    if (!name || name.length > 60 || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push(name);
  }
  return out;
}
