import "server-only";
import type { ClubContext } from "@/lib/assessment/data";
import { loadBoardYear, loadCalendarItems } from "@/lib/board/data";
import type { CalendarInput, CalendarShow } from "./calendar";

type Supabase = ClubContext["supabase"];

/**
 * The rows the calendar strip on Hem needs, only for its few days and only
 * what the member's role shows. The database still decides what may be read.
 */
export async function loadCalendarRows(
  supabase: Supabase,
  {
    clubId,
    teamId,
    seasonId,
    from,
    to,
    show,
  }: { clubId: string; teamId: string | null; seasonId: string | null; from: string; to: string; show: CalendarShow },
): Promise<Omit<CalendarInput, "today" | "show" | "season">> {
  const [matches, sessions, meetings, wheelItems, decisions] = await Promise.all([
    show.matches && seasonId
      ? supabase
          .from("season_matches")
          .select("id, played_on, opponent, venue, goals_for, goals_against")
          .eq("season_id", seasonId)
          .gte("played_on", from)
          .lte("played_on", to)
      : null,
    show.training && teamId
      ? supabase.from("training_sessions").select("id, held_on, kind").eq("team_id", teamId).gte("held_on", from).lte("held_on", to)
      : null,
    show.board
      ? supabase
          .from("board_meetings")
          .select("id, title, held_on, starts_at, place")
          .eq("club_id", clubId)
          .gte("held_on", from)
          .lte("held_on", to)
      : null,
    show.board ? loadBoardYear(clubId).then(({ current }) => loadCalendarItems(supabase, clubId, current)) : null,
    show.board
      ? supabase
          .from("board_decisions")
          .select("id, text, due_on, status")
          .eq("club_id", clubId)
          .neq("status", "done")
          .is("dropped_on", null)
          .gte("due_on", from)
          .lte("due_on", to)
      : null,
  ]);
  return {
    matches: (matches?.data ?? []).map((m) => ({
      id: m.id as string,
      playedOn: m.played_on as string | null,
      opponent: m.opponent as string,
      venue: (m.venue as "home" | "away" | null) ?? null,
      goalsFor: m.goals_for as number | null,
      goalsAgainst: m.goals_against as number | null,
    })),
    sessions: (sessions?.data ?? []).map((s) => ({
      id: s.id as string,
      heldOn: s.held_on as string,
      kind: s.kind === "gym" ? ("gym" as const) : ("training" as const),
    })),
    meetings: (meetings?.data ?? []).map((m) => ({
      id: m.id as string,
      title: m.title as string,
      heldOn: m.held_on as string,
      startsAt: m.starts_at ? (m.starts_at as string).slice(0, 5) : null,
      place: (m.place as string | null) ?? null,
    })),
    wheelItems: wheelItems ?? [],
    decisions: (decisions?.data ?? []).map((d) => ({
      id: d.id as string,
      text: d.text as string,
      dueOn: d.due_on as string | null,
      status: d.status as string,
    })),
  };
}
