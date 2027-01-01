// Dynamiskt Hem (TJ, 2027-01-01): Hem follows what is going on. Regia reads
// the situation from the season's dates and the matches in the calendar, so
// nobody sets anything. Only two or three cards change with the situation;
// the rest stay where they are, so people find their way.
//
// Leaders who work around the matches follow the match week; the board and
// the Ekonom follow the board's year (meetings and the annual meeting).

import type { StaffArea } from "@/lib/playing-idea/staff";
import { addDays, seasonStatus, type SeasonCalendar } from "@/lib/season/calendar";

export const MATCH_SITUATIONS = [
  "preseason",
  "matchday",
  "daybefore",
  "dayafter",
  "doubleweek",
  "matchweek",
  "nomatch",
  "seasonend",
] as const;
export const BOARD_SITUATIONS = ["meeting", "annual", "ordinary"] as const;
export type MatchSituation = (typeof MATCH_SITUATIONS)[number];
export type BoardSituation = (typeof BOARD_SITUATIONS)[number];
export type Situation = MatchSituation | BoardSituation;

export const SITUATION_LABELS: Record<Situation, string> = {
  preseason: "Försäsong",
  matchday: "Matchdag",
  daybefore: "Dagen före match",
  dayafter: "Dagen efter match",
  doubleweek: "Dubbelmatchvecka",
  matchweek: "Matchvecka",
  nomatch: "Vecka utan match",
  seasonend: "Säsongsslut",
  meeting: "Inför styrelsemöte",
  annual: "Inför årsmöte",
  ordinary: "Löpande",
};

/** Which situations a role's Hem follows: the match week, the board's year, or none (Hem stays as it is). */
export function situationKind(area: StaffArea | null | undefined): "match" | "board" | null {
  switch (area) {
    case "coaching":
    case "sporting":
    case "scouting":
    case "medical":
    case "marketing":
      return "match";
    case "board":
    case "finance":
      return "board";
    default:
      return null;
  }
}

/** The situations a role can be in, in the order Anpassa Hem lists them. */
export function situationsFor(area: StaffArea | null | undefined): readonly Situation[] {
  const kind = situationKind(area);
  if (kind === "match") return ["preseason", "matchweek", "doubleweek", "nomatch", "daybefore", "matchday", "dayafter", "seasonend"];
  if (kind === "board") return BOARD_SITUATIONS;
  return [];
}

export function isSituation(value: unknown): value is Situation {
  return typeof value === "string" && value in SITUATION_LABELS;
}

/** Monday of the week a date (YYYY-MM-DD) is in. */
export function mondayOf(date: string): string {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(date, -((day + 6) % 7));
}

/**
 * Where the season is for a role that follows the matches. When two hold at
 * once, the one closest to a match wins:
 * Matchdag, Dagen före, Dagen efter, Dubbelmatchvecka, Matchvecka, Vecka utan match.
 * Försäsong (also before it starts) and Säsongsslut come from the season's
 * dates. Null when Regia knows nothing: no dates and no matches.
 */
export function matchSituation(
  today: string,
  calendar: Pick<SeasonCalendar, "dates"> | null,
  matchDates: readonly (string | null)[],
): MatchSituation | null {
  const phase = calendar ? seasonStatus(calendar, today).phase : "unknown";
  if (phase === "before" || phase === "preseason") return "preseason";
  if (phase === "after") return "seasonend";
  const dates = matchDates.filter((d): d is string => Boolean(d));
  if (phase === "unknown" && dates.length === 0) return null;
  const has = (d: string) => dates.includes(d);
  if (has(today)) return "matchday";
  if (has(addDays(today, 1))) return "daybefore";
  if (has(addDays(today, -1))) return "dayafter";
  const monday = mondayOf(today);
  const sunday = addDays(monday, 6);
  const thisWeek = dates.filter((d) => d >= monday && d <= sunday);
  if (thisWeek.length >= 2) return "doubleweek";
  // An ordinary week: training, and a match within the coming week.
  if (dates.some((d) => d > today && d <= addDays(today, 7))) return "matchweek";
  return "nomatch";
}

/**
 * Where the board's year is: a board meeting within a week, the annual
 * meeting within a month, otherwise the ordinary weeks.
 */
export function boardSituation(today: string, meetings: readonly { heldOn: string; annual: boolean }[]): BoardSituation {
  const ahead = meetings.filter((m) => m.heldOn >= today);
  if (ahead.some((m) => m.annual && m.heldOn <= addDays(today, 30))) return "annual";
  if (ahead.some((m) => m.heldOn <= addDays(today, 7))) return "meeting";
  return "ordinary";
}

/** The key a member's own arrangement of one situation is saved under: `coaching-daybefore`. */
export function situationKey(area: string, situation: Situation): string {
  return `${area}-${situation}`;
}
