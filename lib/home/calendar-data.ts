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
    userId,
  }: { clubId: string; teamId: string | null; seasonId: string | null; from: string; to: string; show: CalendarShow; userId: string },
): Promise<Omit<CalendarInput, "today" | "show" | "season">> {
  const [matches, sessions, meetings, wheelItems, decisions, entries] = await Promise.all([
    show.matches && seasonId
      ? supabase
          .from("season_matches")
          .select("id, played_on, opponent, venue, goals_for, goals_against, kind, starts_at, place, comment, moved_from")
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
    // Kalender's own entries: the database lets through the member's own, the team's and (for readers of Styrelse) the board's.
    // A moved training is read by its planned day too, so the planned one is hidden even when moved out of the window.
    supabase
      .from("calendar_entries")
      .select("id, team_id, kind, title, on_date, starts_at, ends_at, place, note, audience, planned_on, cancelled, created_by")
      .eq("club_id", clubId)
      .or(`and(on_date.gte.${from},on_date.lte.${to}),and(planned_on.gte.${from},planned_on.lte.${to})`)
      .order("on_date"),
  ]);
  return {
    matches: (matches?.data ?? []).map((m) => ({
      id: m.id as string,
      playedOn: m.played_on as string | null,
      opponent: m.opponent as string,
      venue: (m.venue as "home" | "away" | null) ?? null,
      goalsFor: m.goals_for as number | null,
      goalsAgainst: m.goals_against as number | null,
      kind: (m.kind as "league" | "cup" | "friendly" | null) ?? "league",
      startsAt: (m.starts_at as string | null) ?? null,
      place: (m.place as string | null) ?? null,
      comment: (m.comment as string | null) ?? null,
      movedFrom: (m.moved_from as string | null) ?? null,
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
    entries: (entries.data ?? [])
      // Team entries of another team stay out; so does training for a role that doesn't see training.
      .filter((e) => (e.team_id === null || e.team_id === teamId) && (e.kind !== "training" || show.training))
      .map((e) => ({
        id: e.id as string,
        kind: e.kind as "training" | "reminder" | "note" | "other",
        title: e.title as string,
        onDate: e.on_date as string,
        startsAt: (e.starts_at as string | null) ?? null,
        endsAt: (e.ends_at as string | null) ?? null,
        place: (e.place as string | null) ?? null,
        note: (e.note as string | null) ?? null,
        audience: e.audience as "me" | "team" | "board",
        mine: e.created_by === userId,
        plannedOn: (e.planned_on as string | null) ?? null,
        cancelled: Boolean(e.cancelled),
      })),
  };
}
