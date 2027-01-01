import "server-only";
import type { ClubContext } from "@/lib/assessment/data";
import { loadPlayers } from "@/lib/assessment/data";
import { loadReport } from "@/lib/opponent-scouting/data";
import { summarize } from "@/lib/opponent-scouting/summary";
import { sortByAvailability } from "@/lib/staff-tabs/absences";
import { loadPlayerAvailability, type MatchRow } from "@/lib/staff-tabs/data";
import { opponentBrief, type OpponentBrief } from "./coach";
import { addDays } from "@/lib/season/calendar";
import { nextUnplayed } from "./summary";

// What the head coach's Hem reads (TJ, 2026-12-25): every player's
// availability (player_availability, which every member reads, never the
// cause of an injury, plus absences for a holiday, studies and the like,
// TJ 2026-12-26), and the scouts' latest report on the coming opponent.

type Supabase = ClubContext["supabase"];

export async function loadCoachHome(
  supabase: Supabase,
  teamId: string,
  season: ClubContext["season"],
  matches: readonly { match: MatchRow }[] | null,
  today: string,
) {
  const squad = await loadPlayers(supabase, teamId, season);
  const rows = matches?.map((m) => m.match) ?? [];
  const next = nextUnplayed(rows, today);
  // A week with two matches (TJ, 2027-01-01): the match after the next one, when it comes within four days.
  const after = next?.playedOn ? nextUnplayed(rows.filter((m) => m.id !== next.id), next.playedOn) : null;
  const then = after?.playedOn && next?.playedOn && after.playedOn <= addDays(next.playedOn, 4) ? after : null;
  const [available, report] = await Promise.all([
    loadPlayerAvailability(
      supabase,
      squad.map((p) => ({ id: p.id, name: p.fullName })),
      today,
    ),
    next ? loadOpponentReport(supabase, teamId, next) : null,
  ]);
  const players = sortByAvailability(available);
  // Notes on today's absences: only those who may record absences get any rows (RLS).
  const absenceIds = players.flatMap((p) => (p.absence ? [p.absence.id] : []));
  const { data: noteRows } = absenceIds.length
    ? await supabase.from("player_absence_notes").select("absence_id, note").in("absence_id", absenceIds)
    : { data: [] as { absence_id: string; note: string }[] };
  const notes = new Map((noteRows ?? []).map((r) => [r.absence_id as string, r.note as string]));
  return { players, notes: Object.fromEntries(notes), next, then, report };
}
export type CoachHome = Awaited<ReturnType<typeof loadCoachHome>>;

export type CoachReport = {
  id: string;
  playedOn: string;
  against: string | null;
  live: boolean;
  /** Every report on this opponent, the one shown included. */
  count: number;
  brief: OpponentBrief;
};

/**
 * The report to show for the coming match: the newest one made for it, else
 * the newest on the same team. A finished report goes before one still live.
 */
async function loadOpponentReport(supabase: Supabase, teamId: string, next: MatchRow): Promise<CoachReport | null> {
  const columns = "id, played_on, status, against";
  const [forMatch, sameTeam] = await Promise.all([
    supabase.from("opponent_reports").select(columns).eq("team_id", teamId).eq("match_id", next.id),
    supabase.from("opponent_reports").select(columns).eq("team_id", teamId).ilike("opponent", next.opponentName.replace(/[%_\\]/g, "")),
  ]);
  const rows = [...new Map([...(forMatch.data ?? []), ...(sameTeam.data ?? [])].map((r) => [r.id as string, r])).values()];
  if (rows.length === 0) return null;
  const matchIds = new Set((forMatch.data ?? []).map((r) => r.id as string));
  const pick = [...rows].sort(
    (a, b) =>
      Number(b.status === "done") - Number(a.status === "done") ||
      Number(matchIds.has(b.id as string)) - Number(matchIds.has(a.id as string)) ||
      (b.played_on as string).localeCompare(a.played_on as string),
  )[0]!;
  const full = await loadReport(supabase, teamId, pick.id as string);
  if (!full) return null;
  return {
    id: full.head.id,
    playedOn: full.head.playedOn,
    against: full.head.against,
    live: full.head.status === "live",
    count: rows.length,
    brief: opponentBrief(summarize(full.events, full.head.halfMinutes), full.head),
  };
}
