import "server-only";
import type { ClubContext } from "@/lib/assessment/data";
import { loadSeasonCalendar } from "@/lib/season/calendar-data";
import { isMenuItemOff } from "@/lib/settings/features";
import { loadSessions, type Session, seasonWindow } from "./data";

/**
 * The season's training sessions from Träning › Närvaro, the source of every
 * training attendance figure in the app (TJ 2026-12-27: attendance is no
 * longer asked in the assessment). Counted from the first date the club gave
 * for the season (pre-season, cup or league); gym sessions are left out.
 * Null when the club has Träning turned off.
 */
export async function loadSeasonTraining(
  context: Pick<ClubContext, "supabase" | "club"> & {
    team: { id: string };
    season: NonNullable<ClubContext["season"]> | null;
  },
): Promise<Session[] | null> {
  const { supabase, club, team, season } = context;
  if (isMenuItemOff("training", club.features)) return null;
  const calendar = await loadSeasonCalendar(supabase, season?.id);
  const { since, until } = seasonWindow(season, calendar?.dates.map((d) => d.date).sort()[0] ?? null);
  const sessions = await loadSessions(supabase, team.id, since, until);
  return sessions.filter((s) => s.kind === "training");
}
