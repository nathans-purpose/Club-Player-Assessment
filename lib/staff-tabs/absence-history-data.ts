import "server-only";
import { loadSeasonCalendar } from "@/lib/season/calendar-data";
import { addMonths, monthOf, type SeasonCalendar } from "@/lib/season/calendar";
import { isAbsenceReason } from "./absences";
import {
  addDay,
  scheduledTrainings,
  type HistoryEvent,
  type HistoryRange,
  type HistoryStretch,
  type HistoryViewer,
} from "./absence-history";
import { loadSessions, loadSquad, seasonWindow, type SquadPlayer, type StaffTabContext } from "./data";

export type AbsenceHistoryData = {
  viewer: HistoryViewer;
  today: string;
  range: HistoryRange;
  /** The season's end (or today's date when unknown), for drawing the whole season. */
  seasonEnd: string;
  calendar: SeasonCalendar | null;
  squad: SquadPlayer[];
  stretches: HistoryStretch[];
  events: HistoryEvent[];
  /** True when the trainings are the club's schedule, since no session is registered in Träning. */
  scheduled: boolean;
};

type LogRow = { player_id: string; status: string; set_by_coach: boolean; from_on: string; until_on: string | null };
type AbsenceRow = { player_id: string; reason: string; from_on: string; until_on: string | null };
type InjuryRow = { player_id: string; kind: string; type_key: string; label: string | null; started_on: string; back_on: string | null };

/** Who sees which reason: medical staff the cause, coaches and admins "Skada", others only away. */
export function historyViewer(context: Pick<StaffTabContext, "access">): HistoryViewer {
  if (context.access.health) return "medical";
  return context.access.writeAbsence ? "staff" : "member";
}

/**
 * Everything the history page needs for the season on screen: the squad,
 * every stretch of absence that touches the season, and its matches and
 * trainings up to today.
 */
export async function loadAbsenceHistory(context: StaffTabContext, today: string): Promise<AbsenceHistoryData> {
  const { supabase, team, season } = context;
  const viewer = historyViewer(context);
  const [calendar, squad] = await Promise.all([
    loadSeasonCalendar(supabase, season?.id),
    loadSquad(supabase, team.id, season?.id ?? null, season),
    supabase.rpc("purge_old_availability_log", { p_team_id: team.id }),
  ]);
  const dates = (calendar?.dates ?? []).map((d) => d.date).sort();
  const { since } = seasonWindow(season, dates[0] ?? null);
  const from = since ?? `${today.slice(0, 4)}-01-01`;
  // The season's last day: its own end, else the league's end (a month-only
  // date runs to the end of that month).
  const leagueEnd = calendar?.dates.find((d) => d.kind === "league_end") ?? null;
  const end = season?.endsOn ?? (leagueEnd ? (leagueEnd.exact ? leagueEnd.date : addDay(`${addMonths(monthOf(leagueEnd.date), 1)}-01`, -1)) : null);
  const seasonEnd = end ?? addDay(from, 364);
  const to = end && end < today ? end : today;
  const range = { from, to: to < from ? from : to };
  const ids = squad.map((p) => p.id);
  // Rows that touch the season: not ended before its start.
  const overlap = (table: string, columns: string, fromCol: string, untilCol: string) =>
    // Up to today, also after the season, so "I dag" shows who is away now.
    supabase.from(table).select(columns).in("player_id", ids).lte(fromCol, today).or(`${untilCol}.is.null,${untilCol}.gte.${range.from}`);

  const [log, absences, injuries, matches, sessions] = await Promise.all([
    ids.length
      ? overlap("player_availability_log", "player_id, status, set_by_coach, from_on, until_on", "from_on", "until_on")
      : null,
    ids.length
      ? overlap("player_absences", "player_id, reason, from_on, until_on", "from_on", "until_on")
      : null,
    ids.length && viewer === "medical"
      ? overlap("player_injuries", "player_id, kind, type_key, label, started_on, back_on", "started_on", "back_on")
      : null,
    season
      ? supabase.from("season_matches").select("played_on").eq("season_id", season.id).gte("played_on", range.from).lte("played_on", range.to)
      : null,
    loadSessions(supabase, team.id, range.from, range.to),
  ]);

  const stretches: HistoryStretch[] = [];
  for (const r of (log?.data ?? []) as unknown as LogRow[]) {
    if (r.status !== "limited" && r.status !== "unavailable") continue;
    stretches.push({ playerId: r.player_id, fromOn: r.from_on, untilOn: r.until_on, source: "status", status: r.status, setByCoach: Boolean(r.set_by_coach) });
  }
  for (const r of (absences?.data ?? []) as unknown as AbsenceRow[]) {
    if (!isAbsenceReason(r.reason)) continue;
    stretches.push({ playerId: r.player_id, fromOn: r.from_on, untilOn: r.until_on, source: "absence", reason: r.reason });
  }
  for (const r of (injuries?.data ?? []) as unknown as InjuryRow[]) {
    if (r.kind !== "injury" && r.kind !== "illness") continue;
    // back_on is the first day back in full training.
    const untilOn = r.back_on ? (r.back_on > r.started_on ? addDay(r.back_on, -1) : r.started_on) : null;
    stretches.push({ playerId: r.player_id, fromOn: r.started_on, untilOn, source: "injury", kind: r.kind, typeKey: r.type_key, label: r.label });
  }

  const events: HistoryEvent[] = (matches?.data ?? []).flatMap((m) => (m.played_on ? [{ date: m.played_on as string, kind: "match" as const }] : []));
  const trainings = sessions.filter((s) => s.kind === "training").map((s) => s.heldOn);
  const scheduled = trainings.length === 0 && Boolean(calendar?.periods.length);
  for (const date of scheduled && calendar ? scheduledTrainings(calendar.periods, range) : trainings) events.push({ date, kind: "training" });
  events.sort((a, b) => a.date.localeCompare(b.date));

  return { viewer, today, range, seasonEnd, calendar, squad, stretches, events, scheduled };
}
