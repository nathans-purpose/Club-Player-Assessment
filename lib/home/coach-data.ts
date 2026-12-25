import "server-only";
import type { ClubContext } from "@/lib/assessment/data";
import { loadPlayers } from "@/lib/assessment/data";
import { loadReport } from "@/lib/opponent-scouting/data";
import { summarize } from "@/lib/opponent-scouting/summary";
import { loadAvailability, loadExpectedBack, type MatchRow } from "@/lib/staff-tabs/data";
import { awayLists, opponentBrief, type OpponentBrief } from "./coach";

// What the head coach's Hem reads (TJ, 2026-12-25): who is away and roughly
// when they are back (player_availability, which every member reads, never
// the cause), and the scouts' latest report on the coming opponent.

type Supabase = ClubContext["supabase"];

export async function loadCoachHome(
  supabase: Supabase,
  teamId: string,
  season: ClubContext["season"],
  matches: readonly { match: MatchRow }[] | null,
  today: string,
) {
  const squad = await loadPlayers(supabase, teamId, season);
  const ids = squad.map((p) => p.id);
  const next =
    matches?.map((m) => m.match).find((m) => (m.goalsFor === null || m.goalsAgainst === null) && (!m.playedOn || m.playedOn >= today)) ?? null;
  const [status, back, report] = await Promise.all([
    loadAvailability(supabase, ids),
    loadExpectedBack(supabase, ids),
    next ? loadOpponentReport(supabase, teamId, next) : null,
  ]);
  const players = squad.map((p) => ({ id: p.id, name: p.fullName, status: status.get(p.id) ?? "available", expectedBack: back.get(p.id) ?? null }));
  return { total: squad.length, ...awayLists(players), next, report };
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
