import "server-only";
import { loadMyStatuses, type ClubContext } from "@/lib/assessment/data";
import { loadOverview } from "@/lib/overview-data";
import { loadSeasonCalendar } from "@/lib/season/calendar-data";
import { isMenuItemOff } from "@/lib/settings/features";
import { loadMatchesPlayed, loadSessions, loadSquad, seasonWindow } from "@/lib/staff-tabs/data";
import { buildSquadList, type SquadList } from "./list";

/**
 * Everything Trupp's squad list needs. Matches come from this season's match
 * reports (as in Taktik), training from the sessions in Träning since the
 * season began; each falls back on what the assessments hold while there is
 * nothing recorded, and a column is hidden when neither has anything.
 */
export async function loadSquadList(
  context: ClubContext & { team: NonNullable<ClubContext["team"]> },
  now = new Date(),
): Promise<SquadList> {
  const { supabase, userId, team, season, club } = context;
  const matchOn = !isMenuItemOff("match", club.features);
  const trainingOn = !isMenuItemOff("training", club.features);

  const [squad, overview, statuses, reported, calendar] = await Promise.all([
    loadSquad(supabase, team.id, null, season),
    season ? loadOverview({ ...context, team, season }) : Promise.resolve(null),
    season ? loadMyStatuses(supabase, season.id, userId) : Promise.resolve(new Map()),
    season && matchOn ? loadMatchesPlayed(supabase, season.id) : Promise.resolve(null),
    trainingOn ? loadSeasonCalendar(supabase, season?.id) : Promise.resolve(null),
  ]);
  // The season began at the first date the club gave (pre-season, cup or league).
  const { since, until } = seasonWindow(season, calendar?.dates.map((d) => d.date).sort()[0] ?? null);
  const sessions = trainingOn ? await loadSessions(supabase, team.id, since, until) : null;

  const byId = new Map((overview?.players ?? []).map((p) => [p.id, p]));
  return buildSquadList({
    players: squad.map((p) => ({
      id: p.id,
      shirtNumber: p.shirtNumber,
      fullName: p.fullName,
      squadGroup: p.squadGroup,
      birthYear: p.birthYear,
    })),
    positions: new Map([...byId].map(([id, p]) => [id, p.positions])),
    // Imported season stats only count where the club uses Match at all.
    reported: season && matchOn ? (reported ?? { reported: false, counts: new Map() }) : null,
    importedMatches: new Map([...byId].map(([id, p]) => [id, p.stats.matches])),
    sessions,
    assessedAttendance: new Map([...byId].map(([id, p]) => [id, p.attendanceAverage])),
    statuses,
    year: now.getFullYear(),
  });
}
