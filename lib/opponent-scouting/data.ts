import "server-only";
import type { ClubContext } from "@/lib/assessment/data";
import {
  isEventKind,
  ownButtons,
  type ButtonKind,
  type ReportHead,
  type ScoutButton,
  type ScoutEvent,
} from "./model";

type Supabase = ClubContext["supabase"];

const HEAD_COLUMNS = "id, opponent, against, played_on, match_id, half_minutes, status, formation, summary";

type HeadRow = {
  id: string;
  opponent: string;
  against: string | null;
  played_on: string;
  match_id: string | null;
  half_minutes: number;
  status: string;
  formation: string | null;
  summary: string | null;
};

function toHead(r: HeadRow): ReportHead {
  return {
    id: r.id,
    opponent: r.opponent,
    against: r.against,
    playedOn: r.played_on,
    matchId: r.match_id,
    halfMinutes: r.half_minutes,
    status: r.status === "done" ? "done" : "live",
    formation: r.formation,
    summary: r.summary,
  };
}

export type ReportListRow = ReportHead & { taps: number };

/** The team's opponent reports, newest match first. Old ones are removed first (12 months). */
export async function loadReports(supabase: Supabase, teamId: string): Promise<ReportListRow[]> {
  await supabase.rpc("purge_old_opponent_reports", { p_team_id: teamId });
  const { data } = await supabase
    .from("opponent_reports")
    .select(`${HEAD_COLUMNS}, opponent_report_events(count)`)
    .eq("team_id", teamId)
    .order("played_on", { ascending: false })
    .order("created_at", { ascending: false });
  return (data ?? []).map((r) => ({
    ...toHead(r as HeadRow),
    taps: ((r.opponent_report_events as { count: number }[] | null)?.[0]?.count as number | undefined) ?? 0,
  }));
}

export async function loadReport(
  supabase: Supabase,
  teamId: string,
  reportId: string,
): Promise<{ head: ReportHead; events: ScoutEvent[] } | null> {
  const { data } = await supabase
    .from("opponent_reports")
    .select(`${HEAD_COLUMNS}, opponent_report_events(id, half, second, kind, tag, label, shirt, shirt_in, note)`)
    .eq("team_id", teamId)
    .eq("id", reportId)
    .maybeSingle();
  if (!data) return null;
  const events = ((data.opponent_report_events ?? []) as {
    id: string;
    half: number;
    second: number;
    kind: string;
    tag: string | null;
    label: string | null;
    shirt: number | null;
    shirt_in: number | null;
    note: string | null;
  }[]).flatMap((e) =>
    isEventKind(e.kind)
      ? [{ id: e.id, half: e.half, second: e.second, kind: e.kind, tag: e.tag, label: e.label, shirt: e.shirt, shirtIn: e.shirt_in, note: e.note }]
      : [],
  );
  return { head: toHead(data as HeadRow), events };
}

/** The club's own buttons, in their order. */
export async function loadOwnButtons(supabase: Supabase, teamId: string): Promise<(ScoutButton & { id: string })[]> {
  const { data } = await supabase
    .from("opponent_buttons")
    .select("id, kind, label")
    .eq("team_id", teamId)
    .order("sort_order")
    .order("created_at");
  const rows = (data ?? []).filter((r) => r.kind === "team" || r.kind === "player") as { id: string; kind: ButtonKind; label: string }[];
  return ownButtons(rows).map((b, i) => ({ ...b, id: rows[i].id }));
}

export type UpcomingMatch = { id: string; label: string };

/** The season's matches not played yet, to link a report to our own match against that opponent. */
export async function loadUpcomingMatches(supabase: Supabase, seasonId: string | null): Promise<UpcomingMatch[]> {
  if (!seasonId) return [];
  const { data } = await supabase
    .from("season_matches")
    .select("id, round, played_on, opponent")
    .eq("season_id", seasonId)
    .is("goals_for", null)
    .order("played_on", { nullsFirst: false })
    .order("round", { nullsFirst: false });
  return (data ?? []).map((m) => ({
    id: m.id as string,
    label: [m.round !== null ? `Omg. ${m.round}` : null, m.opponent as string, m.played_on as string | null].filter(Boolean).join(" · "),
  }));
}

/** Reports linked to one of our matches, for the match page. */
export async function loadReportsForMatch(supabase: Supabase, matchId: string): Promise<{ id: string; opponent: string; playedOn: string }[]> {
  const { data } = await supabase
    .from("opponent_reports")
    .select("id, opponent, played_on")
    .eq("match_id", matchId)
    .order("played_on", { ascending: false });
  return (data ?? []).map((r) => ({ id: r.id as string, opponent: r.opponent as string, playedOn: r.played_on as string }));
}
