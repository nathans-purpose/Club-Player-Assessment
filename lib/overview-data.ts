import "server-only";
import {
  ASSESSMENT_SELECT,
  type AssessmentRow,
  type ClubContext,
  loadCategories,
  loadPhases,
  loadPlayers,
  loadPositionTargets,
  toCalcAssessment,
} from "@/lib/assessment/data";
import { buildOverview, type Overview } from "@/lib/overview";
import { IDEA_CATEGORY_PREFIX } from "@/lib/playing-idea/rating";
import { loadSeasonTraining } from "@/lib/staff-tabs/season-training";

/**
 * The squad overview for the team's active season, from submitted
 * assessments only. Used by Datahub (the full overview) and by Hem.
 */
export async function loadOverview(
  context: Pick<ClubContext, "supabase" | "club"> & {
    team: NonNullable<ClubContext["team"]>;
    season: NonNullable<ClubContext["season"]>;
  },
): Promise<Overview> {
  const { supabase, club, team, season } = context;
  const [players, categories, phases, targets, { data: rows }, { data: stats }, { count: leaderCount }, sessions] =
    await Promise.all([
      loadPlayers(supabase, team.id, season),
      loadCategories(supabase, team.id),
      loadPhases(supabase, season.id),
      loadPositionTargets(supabase, team.id),
      supabase
        .from("assessments")
        .select(ASSESSMENT_SELECT)
        .eq("season_id", season.id)
        .eq("status", "submitted")
        .returns<AssessmentRow[]>(),
      supabase
        .from("player_season_stats")
        .select("player_id, matches, goals, assists, yellow_cards")
        .eq("season_id", season.id),
      supabase.from("club_members").select("user_id", { count: "exact", head: true }).eq("club_id", club.id),
      loadSeasonTraining(context),
    ]);

  // Players who have left the squad keep their history but leave the overview.
  const playerIds = new Set(players.map((p) => p.id));
  return buildOverview({
    players,
    // The team's own categories only. The requirement profile's groups
    // ("Identitet: Teknik" and so on) repeat them, so they stay out (TJ 2026-12-25).
    categories: categories.all.filter((c) => !c.id.startsWith(IDEA_CATEGORY_PREFIX)),
    phases,
    targets,
    assessments: (rows ?? [])
      .filter((r) => playerIds.has(r.player_id))
      .map((r) => ({ playerId: r.player_id, assessment: toCalcAssessment(r) })),
    stats: (stats ?? []).map((s) => ({
      playerId: s.player_id as string,
      matches: s.matches as number | null,
      goals: s.goals as number | null,
      assists: s.assists as number | null,
      yellowCards: s.yellow_cards as number | null,
    })),
    leaderCount: leaderCount ?? 0,
    sessions,
  });
}
